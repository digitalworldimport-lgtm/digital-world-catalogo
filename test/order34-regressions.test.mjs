import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { onRequestGet as readCatalogPrices } from "../functions/api/catalog-prices.js";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
const sw = await readFile(new URL("../service-worker.js", import.meta.url), "utf8");

test("O34 oculta el rótulo visual sin retirar la categoría interna", () => {
  assert.match(css, /#products \.cardBody>\.category\{display:none!important\}/);
  assert.ok(app.includes('<span class="category">'));
  assert.ok(app.includes("p.name,p.brand,p.model,p.manufacturer,p.category"));
  assert.ok(app.includes("categoryLabel(p.category)"));
});

test("O34 muestra completo el nombre y alinea títulos por fila", () => {
  assert.match(css, /min-height:var\(--card-title-row-height,0px\)!important/);
  assert.match(css, /max-height:none!important;display:block!important;overflow:visible!important/);
  assert.match(app, /function syncCardTitleRows\(\)/);
  assert.match(app, /cardTitleObserver\.observe\(products,\{childList:true,subtree:true\}\)/);
  assert.match(app, /addEventListener\("resize"/);
});

test("O34 unifica los controles de fotos y variantes sobre la imagen", () => {
  assert.match(app, /galleryControls cardGalleryControls/);
  assert.match(app, /data-card-navigation=/);
  assert.match(app, /function stepCardNavigation\(/);
  assert.match(app, /data-card-navigation-count/);
  assert.match(app, /if\(nextPhoto>=0&&nextPhoto<imgs\.length\)\{selectGalleryImage\(card,variant,nextPhoto\)/);
  assert.match(app, /updateCollectionCard\(base\.id,next\.id\)/);
  assert.doesNotMatch(app, /data-model=/);
  assert.doesNotMatch(app, /modelGalleryControls/);
  assert.match(css, /border-radius:50%!important;background:#080808!important;color:#fff!important/);
});

test("O34 conserva la variante elegida en favoritos, compartir, carrito y compra", () => {
  assert.ok(app.includes("data-variant-id=\"'+esc(actionId)+'\""));
  assert.ok(app.includes("data-favorite=\"'+esc(display.id)+'\""));
  assert.ok(app.includes("data-card-share=\"'+esc(display.id)+'\""));
  assert.ok(app.includes("data-id=\"'+esc(display.id)+'\""));
  assert.ok(app.includes("data-buy=\"'+esc(display.id)+'\""));
  assert.ok(app.includes("money(currentPrice(x)*x.qty)"));
  assert.ok(app.includes("shortCode(x)"));
});

test("O34 el acceso comercial público permanece en solo lectura", async () => {
  let sql = "";
  const response = await readCatalogPrices({ env: { CATALOG_DB: { prepare(query) { sql = query; return { all: async () => ({ results: [{ product_id: "DW-SON-001", regular_cents: 3000, promo_cents: 2600, promo_active: 1, active: 1 }] }) }; } } } });
  assert.equal(response.status, 200);
  assert.match(sql, /^SELECT .*FROM catalog_prices/i);
  assert.doesNotMatch(sql, /\b(INSERT|UPDATE|DELETE|REPLACE)\b/i);
  assert.equal((await response.json()).products[0].product_id, "DW-SON-001");
});

test("O35 conserva la caché vigente sin eliminar cachés anteriores", () => {
  assert.ok(sw.includes("dw-catalog-shell-order44-admin-content-r1"));
  assert.ok(sw.includes("caches.delete(CACHE)"));assert.ok(!sw.includes("caches.keys"));
});

test("O34 ajusta los tonos del texto pequeño para mejorar el contraste", () => {
  assert.ok(css.includes("color:#A94700!important"));
  assert.ok(css.includes("color:#565C64!important"));
  assert.ok(css.includes("color:#FF8A24!important"));
  assert.ok(css.includes("color:#D1D5DB!important"));
});