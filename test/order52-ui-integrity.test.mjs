import test from "node:test";
import assert from "node:assert/strict";
import {readFile,access} from "node:fs/promises";
const read=path=>readFile(new URL(path,import.meta.url),"utf8");
const [html,app,css,worker,pwa,views]=await Promise.all([read("../index.html"),read("../app.js"),read("../styles.css"),read("../service-worker.js"),read("../pwa.js"),read("../catalog-view.js")]);
test("Moderna and Clásica remain selectable and comparison is absent",()=>{
 assert.match(html,/data-catalog-view-choice="modern"/);
 assert.match(html,/data-catalog-view-choice="classic"/);
 assert.match(html,/catalog-view\.js/);
 assert.doesNotMatch(html,/compareDock|comparePanel|comparison\.js/i);
 for(const id of ["products","cartBtn","favoritesPanel"])assert.ok(html.includes('id="'+id+'"'));
 assert.doesNotMatch(css,/(?:compare|comparison|comparador)/i);
 assert.match(views,/saved="modern"/);
});
test("product detail keeps four commercial actions in order and Comprar",()=>{
 const start=app.indexOf("detailLike"),markup=app.slice(start,start+2200);
 const positions=["detailLike","detailConsult","data-detail-share","data-detail-add","detailBuy"].map(x=>markup.indexOf(x));
 assert.ok(positions.every((n,i)=>n>=0&&(!i||n>positions[i-1])));
 assert.match(css,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
 assert.match(css, /\.detailActions \.detailBuy\{grid-column:1\/-1\}/);
});
test("legacy comparison state is removed and the fresh cache cannot load old modules",async()=>{
 assert.match(app,/localStorage\.removeItem\(["']dw-compare-v1/);
 assert.doesNotMatch(worker,/compare|comparison/i);
 assert.match(worker,/dw-catalog-shell-order54-availability-r1/);
 assert.doesNotMatch(worker,/order52-app-integrity-r1/);
 for(const f of ["../comparison.js","../compare-core.js"])await assert.rejects(access(new URL(f,import.meta.url)));
 assert.match(pwa,/updateViaCache:\s*["']none["']/);
});