
"use strict";
const CACHE="dw-catalog-shell-order34-unified-gallery-order35-arrows-swipe-commercial-bar";
const SHELL=["/","/index.html","/styles.css","/app.js","/products.js","/pwa.js","/manifest.webmanifest","/favicon.svg"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
 const request=event.request;
 const url=new URL(request.url);
 if(request.method!=="GET"||url.origin!==self.location.origin||url.pathname.startsWith("/api/")||url.pathname.startsWith("/admin/")||url.pathname.startsWith("/functions/")||url.pathname.startsWith("/p/"))return;
 if(request.mode==="navigate"){
  event.respondWith(fetch(request).catch(()=>caches.open(CACHE).then(cache=>cache.match("/"))));
  return;
 }
 if(SHELL.includes(url.pathname))event.respondWith(caches.open(CACHE).then(cache=>cache.match(request).then(cached=>cached||fetch(request).then(response=>{
  if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy))}
  return response;
 }))));
});