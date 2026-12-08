import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
const sw = await readFile(new URL("../service-worker.js", import.meta.url), "utf8");
const index = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("O36 elimina la segunda ampliación al tocar la foto de la ficha", () => {
  assert.ok(app.includes('<div class="detailZoom" role="img"'));
  assert.ok(!app.includes("box.querySelector('.detailZoom').onclick"));
  assert.ok(!app.includes("suppressDetailZoomClickUntil"));
  assert.ok(!app.includes("$('#zoomDialog').showModal()"));
});

test("O36 muestra y oculta suavemente un contador secuencial 1/n", () => {
  assert.ok(app.includes("function detailInstagramPosition"));
  assert.ok(app.includes("counter.textContent=position.current+\"/\"+position.total"));
  assert.ok(app.includes("counter.classList.add(\"is-visible\")"));
  assert.ok(app.includes("setTimeout(()=>{if(!counter.isConnected)return;counter.classList.remove(\"is-visible\")"));
  assert.ok(css.includes(".detailInstagramCounter.is-visible{opacity:1"));
  assert.ok(css.includes("transition:opacity .2s ease"));
});

test("O36 aplica zoom temporal por pinch sin anular el zoom del navegador", () => {
  assert.ok(app.includes("function bindTemporaryPinchZoom(image)"));
  assert.ok(app.includes("image.style.transform=\"scale(\"+scale.toFixed(3)+\")\""));
  assert.ok(app.includes("image.style.transform=\"scale(1)\""));
  assert.ok(app.includes("zoomImg.style.touchAction=\"pan-y pinch-zoom\""));
  assert.ok(css.includes(".detailZoom img{touch-action:pan-y pinch-zoom"));
  assert.ok(!css.includes("touch-action:none"));
  assert.ok(!index.includes("maximum-scale="));
  assert.ok(!index.includes("user-scalable=no"));
});

test("O36 conserva la versión de caché nueva sin borrar caches anteriores", () => {
  assert.ok(sw.includes('const CACHE="dw-catalog-shell-order44-admin-content-r1"'));
  assert.ok(sw.includes("caches.delete(CACHE)"));assert.ok(!sw.includes("caches.keys"));
});