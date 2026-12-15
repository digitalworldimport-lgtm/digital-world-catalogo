import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
const app=await readFile(new URL("../app.js",import.meta.url),"utf8");
const helper=app.slice(app.indexOf("async function fetchCatalogJson("),app.indexOf("async function loadCatalogContent("));
function setup(responses){
 let calls=0;const delays=[];
 const context={AbortSignal,fetch:async()=>{const r=responses[calls++];if(r instanceof Error)throw r;return r},
  setTimeout:(fn,ms)=>{delays.push(ms);fn()}};
 vm.runInNewContext(helper,context);
 return {fetchJson:context.fetchCatalogJson,delays,calls:()=>calls}
}
test("recupera un fallo transitorio sin recargar",async()=>{
 const s=setup([Error("network"),{ok:false,status:503},{ok:true,json:async()=>({products:[1]})}]);
 assert.equal((await s.fetchJson("/api/catalog-content")).products[0],1);
 assert.deepEqual(s.delays,[500,1500]);assert.equal(s.calls(),3);
});
test("no repite errores permanentes",async()=>{
 const s=setup([{ok:false,status:403}]);
 await assert.rejects(s.fetchJson("/api/catalog-content"),/403/);assert.equal(s.calls(),1);
});
test("limita intentos si el servicio sigue caído",async()=>{
 const s=setup([Error("network"),Error("network"),Error("network")]);
 await assert.rejects(s.fetchJson("/api/catalog-content"),/network/);assert.equal(s.calls(),3);
});
