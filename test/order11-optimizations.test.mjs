import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const html = await readFile(new URL("../index.html", import.meta.url), "utf8");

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

test("the approved catalog exposes no comparison action", () => {
  assert.doesNotMatch(html, /id="compareOpen"|data-compare(?:=|Open)/);
});

test("comparison state and dock are not restored", () => {
  assert.doesNotMatch(app, /function clearComparison\(|dw-compare-v1|compareDockDismissed/);
  assert.doesNotMatch(html, /compareClearDock|compareOpen/);
});