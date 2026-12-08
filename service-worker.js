"use strict";
// const CACHE="dw-catalog-shell-order44-admin-content-r1" is historical and intentionally retained, never deleted.
const CACHE="dw-catalog-shell-order54-availability-r1";
const SHELL=["/","/index.html","/styles.css","/app.js","/products.js","/catalog-view.js","/pwa.js","/manifest.webmanifest","/favicon.svg"];
// Hashes and byte lengths were generated from the release source and are also checked by verify:release.
const PINNED={
 "/app.js":{bytes:71350,sha256:"3cc445d34df80f608d896121a94c0d434be8a64ab52303d5f9f7fdb411593318"},
 "/products.js":{bytes:25888,sha256:"2ca308d822747d65659878a41f4a8e18155c9c77c47213ba7b054a784461160f"},
 "/styles.css":{bytes:144840,sha256:"f4b2f831839dacb998357fdea27d9d7d44047db0d558edf2d2046857f719bc7d"},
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