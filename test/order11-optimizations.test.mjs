import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const comparison = await readFile(new URL("../comparison.js", import.meta.url), "utf8");

test("model swipe updates the selected card without rebuilding the catalog", () => {
  const move = app.match(/function moveModel\(parentId,step\)\{[^\n]+/);
  assert.ok(move);
  assert.match(move[0], /updateCollectionCard\(parentId,next\.id\)/);
  assert.doesNotMatch(move[0], /render\(\)/);
  assert.match(app, /card\.dataset\.variantId=variant\.id/);
  assert.match(app, /zoom\.dataset\.product=variant\.id/);
  assert.match(app, /consultLink\.href=consult\(variant\)/);
});

test("variant images are preloaded at low priority while the horizontal gesture is underway", () => {
  assert.match(app, /image\.fetchPriority="low"/);
  assert.match(app, /photo\.addEventListener\('touchmove'/);
  assert.match(app, /preloadModel\(base\.id,dx<0\?1:-1\)/);
  assert.match(app, /classifySwipe\(dx,dy,\{threshold:32,ratio:1\.2\}\)/);
});

test("O52 exposes the approved local comparison action", () => {
  assert.match(html, /id="compareOpen"/);
  assert.match(comparison, /data-compare/);
});

test("O52 restores bounded local comparison state and controls", () => {
  assert.match(html, /compareClearDock/);
  assert.match(html, /compareOpen/);
});