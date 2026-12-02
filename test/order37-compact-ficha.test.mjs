import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [app,css,worker,index]=await Promise.all([
  readFile(new URL("../app.js",import.meta.url),"utf8"),
  readFile(new URL("../styles.css",import.meta.url),"utf8"),
  readFile(new URL("../service-worker.js",import.meta.url),"utf8"),
  readFile(new URL("../index.html",import.meta.url),"utf8")
]);

test("O37 compact card follows the reference and remains legible on mobile",()=>{
  assert.ok(app.includes('fichaIcon("cart")')&&app.includes('class="buyLabel">Comprar</span>'));
  assert.ok(css.includes('grid-template-areas:"title title" "code delivery" "price price" "actions actions" "panel panel"'));
  assert.ok(css.includes("#products .cardBody>.price .promoValues{display:contents!important}"));
  assert.ok(css.includes("border:1.5px solid #A7E849"));
  assert.ok(css.includes("background:#0095F6!important"));
  assert.ok(css.includes('html[data-theme="dark"] #products .cardBody>.delivery,html[data-theme="auto"] #products .cardBody>.delivery{color:#63EE7D!important}'));
  assert.ok(css.includes("#products .cardBody>.cardCode,#products .cardBody>.delivery{min-height:26px!important}"));
  assert.ok(worker.includes('const CACHE="dw-catalog-shell-order37-compact-ficha-r2"'));
  assert.ok(index.includes('href="styles.css?v=order37-compact-ficha-r2"'));
  assert.doesNotMatch(worker,/caches\.delete/);
});