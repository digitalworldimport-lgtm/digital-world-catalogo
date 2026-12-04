import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");

test("photograph click is not cancelled when it closes an open panel", () => {
  assert.match(html, /opensProduct=el\?\.closest\("#products \.card \.zoomPhoto"\)/);
  assert.match(html, /!intentionalCardControl&&!opensProduct/);
  assert.match(html, /viewport-fit=cover/);
});

test("mobile purchase actions remain sticky and respect safe areas", () => {
  assert.match(css, /\.detailActions\{order:2;position:sticky;bottom:0/);
  assert.match(css, /padding:6px 2px calc\(6px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(css, /grid-template-columns:repeat\(6,minmax\(0,1fr\)\)!important/);
});

test("detail horizontal gesture changes model only within its own collection", () => {
  const fn = app.match(/function detailHorizontalStep\(step\)\{[^\n]+/);
  assert.ok(fn);
  assert.match(fn[0], /detailModelParent\(\)/);
  assert.match(fn[0], /selectedVariants\[parent\.id\]=variant\.id/);
  assert.match(fn[0], /detailItems\[detailIndex\]=variant/);
  assert.match(fn[0], /updateCollectionCard\(parent\.id,variant\.id\)/);
  assert.match(fn[0], /recordProductView\(variant\)/);
});

test("gallery navigation updates the active photo through the shared path", () => {
  const fn = app.match(/function detailHorizontalStep\(step\)\{[^\n]+/);
  assert.ok(fn);
  const execute = new Function("gallery","detailCurrent","updateDetailPhoto","showDetailInstagramCounter",
    "let detailPhotoIndex=0;const detailModelParent=()=>null;"+fn[0]+";detailHorizontalStep(1);return detailPhotoIndex");
  const calls=[];
  const index=execute(()=>["one","two"],{id:"demo"},()=>calls.push("photo"),()=>calls.push("counter"));
  assert.equal(index,1);
  assert.deepEqual(calls,["photo","counter"]);
});

test("keyboard arrows use detail navigation without reopening a second zoom", () => {
  assert.match(app, /if\(e\.key==="ArrowLeft"\)detailHorizontalStep\(-1\);if\(e\.key==="ArrowRight"\)detailHorizontalStep\(1\)/);
  assert.doesNotMatch(app, /suppressDetailZoomClickUntil|zoomDialog.*showModal/);
});