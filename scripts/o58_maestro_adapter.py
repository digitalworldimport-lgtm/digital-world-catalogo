#!/usr/bin/env python3
"""Validate and map the 03 O58 Sheets export to the local insert-only importer.

This tool is fail-closed: it writes no manifests unless every row has an explicit
technical review, prices are resolved, photos are selected (max 10), and local
WebP files pass the importer validation. It never assigns product or variant IDs.
Input JSON shape: {"products": [dict rows], "media": [dict rows]}.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from urllib.parse import urlparse, unquote

IMPORTER_DIR = Path(__file__).resolve().parents[1].parent / "relevo_v8" / "O58-opcion-B-local"
sys.path.insert(0, str(IMPORTER_DIR))
from importer import BASE, canonical, local_path, normalize


def map_rows(products, media, approvals, media_root):
    by_id = {}
    for row in products:
        pid = str(row.get("product_id existente", "")).strip()
        if not pid or pid in by_id:
            raise ValueError(f"product_id vacío o duplicado: {pid!r}")
        by_id[pid] = row
    galleries = {pid: [] for pid in by_id}
    for row in media:
        pid = str(row.get("product_id existente", "")).strip()
        if pid not in by_id:
            raise ValueError(f"medio huérfano: {pid}")
        order = int(row["Orden de galería"])
        url = str(row["URL pública de foto"]).strip()
        parsed = urlparse(url)
        if parsed.scheme != "https" or not parsed.path.startswith("/assets/"):
            raise ValueError(f"URL de medio fuera del contrato: {url}")
        rel = unquote(parsed.path.removeprefix("/assets/"))
        galleries[pid].append((order, url, rel))

    output = {}
    excluded_rows = {}
    errors = []
    for pid, row in by_id.items():
        approval = approvals.get(pid)
        if not isinstance(approval, dict):
            errors.append(f"{pid}: falta sidecar de revisión explícita")
            continue
        if approval.get("excluded") is True:
            if pid != "DW-JUG-014" or approval.get("review_status") != "EXCLUDED_TEMPORARILY" or not approval.get("exclusion_reason"):
                errors.append(f"{pid}: exclusión temporal no autorizada o sin motivo")
                continue
            gallery = sorted(galleries[pid])
            if len(gallery) != 11 or [x[0] for x in gallery] != list(range(1, 12)):
                errors.append(f"{pid}: deben conservarse y documentarse las 11 referencias originales")
                continue
            excluded_rows[pid] = {
                "batch_id": row["Lote preparado"],
                "reason": approval["exclusion_reason"],
                "preserved_original_photo_urls": [x[1] for x in gallery],
            }
            continue
        if approval.get("excluded") is not False or approval.get("review_status") != "APPROVED_FOR_PILOT":
            errors.append(f"{pid}: revisión técnica y decisión de inclusión explícitas requeridas")
            continue
        selected = approval.get("selected_photo_urls")
        gallery = sorted(galleries[pid])
        if [x[0] for x in gallery] != list(range(1, len(gallery) + 1)):
            errors.append(f"{pid}: orden de galería no continuo")
            continue
        allowed_urls = {x[1] for x in gallery}
        if selected is None:
            selected = [x[1] for x in gallery]
        if not isinstance(selected, list) or not selected or len(selected) > 10:
            errors.append(f"{pid}: selección fotográfica explícita requerida (1–10)")
            continue
        if any(u not in allowed_urls for u in selected) or len(set(selected)) != len(selected):
            errors.append(f"{pid}: selección contiene referencias ajenas o repetidas")
            continue
        path_by_url = {u: rel for _, u, rel in gallery}
        photos = []
        for url in selected:
            rel = Path(path_by_url[url])
            if rel.suffix.lower() != ".webp":
                rel = rel.with_suffix(".webp")
            photos.append(rel.as_posix())
        regular = row.get("Precio regular (centavos)")
        promo = row.get("Precio promocional (centavos)")
        regular = None if regular in (None, "") else int(regular)
        promo = None if promo in (None, "") else int(promo)
        offer = str(row.get("Oferta activa", "")).strip().upper() in ("SÍ", "SI", "TRUE", "1")
        item = {
            "source_key": f"ExcelMaestro:O58:{pid}", "product_id": pid,
            "title": row["Título comercial"],
            "description": row["Descripción técnica vigente"],
            "category_id": row.get("category_id") or None,
            "subcategory_id": row.get("subcategory_id") or None,
            "regular_cents": regular, "promo_cents": promo,
            "promo_active": bool(offer and promo is not None and regular is not None and promo < regular),
            "availability": row["Disponibilidad registrada"],
            "delivery": row["Delivery"], "price_status": approval.get("price_status"),
            "photos": photos, "review_status": approval.get("review_status"),
            "excluded": approval.get("excluded"),
            "variant_group_id": approval.get("variant_group_id"),
            "variant_order": approval.get("variant_order", 0),
        }
        try:
            normalize(item, media_root)
        except (ValueError, OSError, KeyError) as exc:
            errors.append(f"{pid}: {exc}")
            continue
        output[pid] = item
    if errors:
        raise ValueError("\n".join(errors))
    if set(approvals) != set(by_id):
        raise ValueError("El sidecar debe cubrir exactamente los IDs preparados, sin entradas extra")
    return output, excluded_rows


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("source_json", type=Path)
    p.add_argument("approvals_json", type=Path)
    p.add_argument("media_root", type=Path)
    p.add_argument("output_dir", type=Path)
    a = p.parse_args()
    source = json.loads(a.source_json.read_text(encoding="utf-8"))
    approvals = json.loads(a.approvals_json.read_text(encoding="utf-8"))
    mapped, excluded = map_rows(source["products"], source["media"], approvals, a.media_root)
    batches = {}
    for row in source["products"]:
        pid = row["product_id existente"]
        if pid in excluded:
            continue
        batches.setdefault(row["Lote preparado"], []).append(mapped[pid])
    expected = {"O58-01": 24, "O58-02": 25, "O58-03": 25, "O58-04": 23}
    if len(mapped) != 97 or set(excluded) != {"DW-JUG-014"} or {k: len(v) for k, v in batches.items()} != expected:
        raise ValueError("Se esperaba excluir solo DW-JUG-014 y preparar 97 fichas en lotes 24/25/25/23")
    a.output_dir.mkdir(parents=True, exist_ok=False)
    for batch_id, products in batches.items():
        payload = {"base_sha": BASE, "scope": "O58-B-LOCAL-ONLY", "batch_id": batch_id, "products": products}
        (a.output_dir / f"{batch_id}.json").write_text(canonical(payload) + "\n", encoding="utf-8")
    (a.output_dir / "exclusions.json").write_text(canonical(excluded) + "\n", encoding="utf-8")
    media_slots = sum(len(row["photos"]) for products in batches.values() for row in products)
    print(f"PASS: {len(mapped)} fichas; {media_slots} medios incluidos; 4 manifiestos locales; 1 exclusión con 11 URLs originales preservadas.")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, OSError, json.JSONDecodeError) as exc:
        print(f"BLOQUEADO: {exc}", file=sys.stderr)
        raise SystemExit(2)
