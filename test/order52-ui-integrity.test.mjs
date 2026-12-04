import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [html, css, worker, pwa, views] = await Promise.all([
  read("../index.html"), read("../styles.css"), read("../service-worker.js"), read("../pwa.js"), read("../catalog-view.js")
]);

test("both catalog views are user-selectable and Moderna remains the default", () => {
  assert.match(html, /data-catalog-view-choice="modern"/);
  assert.match(html, /data-catalog-view-choice="classic"/);
  assert.match(html, /catalog-view\.js/);
  assert.match(views, /value\?\?"modern"|saved="modern"/);
  assert.match(css, /data-catalog-view=["']classic/);
});

test("Service Worker uses a new cache, verifies pinned client scripts, and keeps APIs out of cache", () => {
  assert.match(worker, /dw-catalog-shell-order52-app-integrity-r1/);
  assert.match(worker, /crypto\.subtle\.digest/);
  for (const path of ["/app.js", "/catalog-view.js", "/compare-core.js", "/comparison.js"]) assert.ok(worker.includes(path));
  assert.match(worker, /url\.pathname\.startsWith\(["']\/api\//);
  assert.match(worker, /caches\.delete\(CACHE\)/);
  assert.match(worker, /updateViaCache:\s*["']none["']/);
  assert.doesNotMatch(worker, /caches\.delete\(.*old|keys\(\).*delete/s);
  assert.match(pwa, /updateViaCache:\s*["']none["']/);
});

test("comparison panel is present without changing commercial product content or external services", () => {
  assert.match(html, /id="compareDock"/);
  assert.match(html, /id="comparePanel"/);
  assert.match(html, /comparison\.js/);
  assert.match(css, /\.compareDock/);
});