import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {webcrypto} from "node:crypto";
import vm from "node:vm";

const source=await readFile(new URL("../service-worker.js",import.meta.url),"utf8");
const files=new Map();
for(const path of ["/index.html","/styles.css","/app.js","/products.js","/catalog-view.js","/pwa.js","/manifest.webmanifest","/favicon.svg"]){
 try{files.set(path,await readFile(new URL(".."+path,import.meta.url)))}catch{files.set(path,Buffer.from("fixture:"+path))}
}
async function run(corruptApp=false){
 const cacheStore=new Map([["dw-catalog-shell-order44-admin-content-r1",new Map([["/app.js",Buffer.from("previous")]])],["dw-catalog-shell-order53-actions-r1",new Map([["/app.js",Buffer.from("O53")]])]]);
 let install,skipped=false,deleted=[],installError=null;
 const self={location:{origin:"https://catalog.test"},clients:{claim:async()=>{}},skipWaiting:async()=>{skipped=true},addEventListener(name,fn){if(name==="install")install=fn}};
 const caches={async open(name){if(!cacheStore.has(name))cacheStore.set(name,new Map());const map=cacheStore.get(name);return{async put(key,response){map.set(key,Buffer.from(await response.arrayBuffer()))},async match(key){const b=map.get(key);return b?new Response(b):undefined}}},async delete(name){deleted.push(name);return cacheStore.delete(name)}};
 const fetch=async path=>{let bytes=files.get(path)||Buffer.from("fixture:"+path);if(corruptApp&&path==="/app.js")bytes=bytes.subarray(0,bytes.length-37);return new Response(bytes,{status:200})};
 vm.runInNewContext(source,{self,caches,crypto:webcrypto,Response,fetch,URL,Uint8Array});
 let pending;install({waitUntil(p){pending=p}});await pending.catch(error=>{installError=error});
 return{cacheStore,skipped,deleted,installError};
}
test("Service Worker instala el shell íntegro y conserva el cache V2 anterior",async()=>{
 const result=await run(false);assert.equal(result.installError,null,result.installError?.message);
 assert.equal(result.skipped,true);
 assert.ok(result.cacheStore.has("dw-catalog-shell-order44-admin-content-r1"));
 assert.ok(result.cacheStore.has("dw-catalog-shell-order53-actions-r1"));
 assert.ok(result.cacheStore.has("dw-catalog-shell-order54-availability-r1"));
 assert.deepEqual(result.deleted,[]);
});
test("una app truncada nunca se activa y solo elimina su cache O52 incompleto",async()=>{
 const result=await run(true);assert.equal(result.installError?.message,"Unexpected length: /app.js");
 assert.equal(result.skipped,false);
 assert.deepEqual(result.deleted,["dw-catalog-shell-order54-availability-r1"]);
 assert.ok(result.cacheStore.has("dw-catalog-shell-order44-admin-content-r1"));
 assert.ok(result.cacheStore.has("dw-catalog-shell-order53-actions-r1"));
 assert.equal(result.cacheStore.get("dw-catalog-shell-order44-admin-content-r1").get("/app.js").toString(),"previous");
 assert.equal(result.cacheStore.get("dw-catalog-shell-order53-actions-r1").get("/app.js").toString(),"O53");
});