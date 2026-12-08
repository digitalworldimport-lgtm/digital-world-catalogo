import test from "node:test";
import assert from "node:assert/strict";
import {readFile,access} from "node:fs/promises";
const read=path=>readFile(new URL(path,import.meta.url),"utf8");
const [html,app,css,worker]=await Promise.all([read("../index.html"),read("../app.js"),read("../styles.css"),read("../service-worker.js")]);
test("comparison source, controls and cache references are absent",async()=>{
 assert.doesNotMatch(html,/compareDock|comparePanel|comparison\.js/i);
 assert.doesNotMatch(css,/(?:compare|comparison|comparador)/i);
 assert.doesNotMatch(worker,/(?:compare|comparison|comparador)/i);
 await assert.rejects(access(new URL("../comparison.js",import.meta.url)));
 await assert.rejects(access(new URL("../compare-core.js",import.meta.url)));
});
test("commercial action order and purchase control are preserved",()=>{
 const start=app.indexOf("detailLike"),markup=app.slice(start,start+2200);
 const positions=["detailLike","detailConsult","data-detail-share","data-detail-add","detailBuy"].map(x=>markup.indexOf(x));
 assert.ok(positions.every((n,i)=>n>=0&&(!i||n>positions[i-1])));
 assert.match(css,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
 assert.match(css,/\.detailActions \.detailBuy\{grid-column:1\/-1\}/);
});
test("legacy preference cleanup and fresh service-worker generation are present",()=>{
 assert.match(app,/localStorage\.removeItem\(["']dw-compare-v1/);
 assert.match(worker,/dw-catalog-shell-order54-availability-r1/);
 assert.doesNotMatch(worker,/order52-app-integrity-r1/);
});