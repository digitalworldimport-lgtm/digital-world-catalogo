import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
const sw = await readFile(new URL("../service-worker.js", import.meta.url), "utf8");

test("O35 recorre fotos antes de pasar a la variante contigua", () => {
  assert.ok(app.includes("function detailPhotoStep(step){detailHorizontalStep(step)}"));
  assert.ok(app.includes("imgs.length>1&&nextPhoto>=0&&nextPhoto<imgs.length"));
  assert.ok(app.includes("detailPhotoIndex=step>0?0:Math.max(0,nextPhotos.length-1)"));
  assert.ok(app.includes("detailPhotoIndex=(nextPhoto+imgs.length)%imgs.length"));
});

test("O35 conserva navegación de variante y sincroniza la ficha comercial", () => {
  assert.ok(app.includes("selectedVariants[parent.id]=variant.id"));
  assert.ok(app.includes("detailItems[detailIndex]=variant"));
  assert.ok(app.includes("updateCollectionCard(parent.id,variant.id)"));
  assert.ok(app.includes("renderProductFicha();recordProductView(variant)"));
});

test("O35 aplica flechas pequeñas blancas semitransparentes con trazo gris en escritorio", () => {
  assert.ok(css.includes("@media(min-width:601px)"));
  assert.ok(css.includes("width:28px!important;height:28px!important"));
  assert.ok(css.includes("background:rgba(255,255,255,.54)!important;color:#747b83!important"));
  assert.ok(css.includes("#productView .detailPhotoControls>button{position:absolute!important;top:50%!important"));
});

test("O35 oculta solo flechas en teléfono y conserva indicadores y barra Comprar visible", () => {
  const mobile = css.slice(css.lastIndexOf("@media(max-width:600px)"));
  assert.ok(mobile.includes("#productView .detailPhotoControls{"));
  assert.ok(mobile.includes("#productView .detailPhotoControls>button{display:none!important}"));
  assert.ok(mobile.includes("#productView .detailPhotoControls>span{display:block!important;position:absolute!important;"));
  assert.ok(mobile.includes("#productView .detailActions{position:sticky!important;bottom:0!important"));
  assert.ok(mobile.includes("background:var(--surface)!important"));
});

test("O35 invalida la caché previa sin borrar cachés guardadas", () => {
  assert.ok(sw.includes('const CACHE="dw-catalog-shell-order34-unified-gallery-order35-arrows-swipe-commercial-bar"'));
  assert.ok(!sw.includes("caches.delete"));
});