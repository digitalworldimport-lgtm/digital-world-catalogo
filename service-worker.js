"use strict";
// const CACHE="dw-catalog-shell-order44-admin-content-r1" is historical and intentionally retained, never deleted.
const CACHE="dw-catalog-shell-o59-cert-20261215";
const SHELL=["/","/index.html","/styles.css","/app.js","/products.js","/catalog-view.js","/catalog-images.js","/pwa.js","/manifest.webmanifest","/favicon.svg"];
// Hashes and byte lengths were generated from the release source and are also checked by verify:release.
const PINNED={
 "/catalog-images.js":{bytes:1491,sha256:"7cec4e674e232ae46b188408daeacf85f105ec4bd4fd24e16d1b04a0268c77ff"},
 "/app.js":{bytes:73380,sha256:"ce6838489953c60972d16a67f7958ce1606e6a3366e1afeb3c110f510543ecb1"},
 "/products.js":{bytes:374,sha256:"244609e27cb25c754724f918df0e811e22f1c29b80a7072733cff5d09e7b77e5"},
 "/styles.css":{bytes:148212,sha256:"c57444cb1973af36b5a2e982993b7b140540b3e2fd7316aa8d6bd057e683536b"},
 "/catalog-view.js":{bytes:1048,sha256:"fe02dc9327227eb39efc36c002d553bf997974cbd8125b2a9a4f26bb13fe8abf"},
};
async function readVerified(path){
 const response=await fetch(path,{cache:"no-store",headers:{"Accept-Encoding":"identity"}});
 if(!response.ok)throw new Error("Fetch failed: "+path+" ("+response.status+")");
 const bytes=await response.arrayBuffer(),expected=PINNED[path];
 if(expected){
  if(bytes.byteLength!==expected.bytes)throw new Error("Unexpected length: "+path);
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  const hex=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
  if(hex!==expected.sha256)throw new Error("SHA-256 mismatch: "+path);
 }
 return new Response(bytes,{status:response.status,statusText:response.statusText,headers:response.headers});
}
self.addEventListener("install",event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 try{
  for(const path of SHELL){const response=await readVerified(path);await cache.put(path,response)}
  await self.skipWaiting();
 }catch(error){await caches.delete(CACHE);throw error}
})()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=="GET"||url.origin!==self.location.origin||url.pathname.startsWith("/api/")||url.pathname.startsWith("/admin/")||url.pathname.startsWith("/functions/")||url.pathname.startsWith("/p/"))return;
 if(request.mode==="navigate"){
  event.respondWith(fetch(request).catch(()=>caches.open(CACHE).then(cache=>cache.match("/"))));
  return;
 }
 if(SHELL.includes(url.pathname))event.respondWith((async()=>{
  const cache=await caches.open(CACHE),cached=await cache.match(url.pathname);
  if(cached)return cached;
  const response=await readVerified(url.pathname);
  await cache.put(url.pathname,response.clone());
  return response;
 })());
});
// Registration sets updateViaCache:"none" so the browser checks the worker script itself without HTTP cache.
