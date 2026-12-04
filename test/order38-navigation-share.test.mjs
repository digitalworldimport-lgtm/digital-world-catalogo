import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [app,css,worker,index]=await Promise.all([
  readFile(new URL("../app.js",import.meta.url),"utf8"),
  readFile(new URL("../styles.css",import.meta.url),"utf8"),
  readFile(new URL("../service-worker.js",import.meta.url),"utf8"),
  readFile(new URL("../index.html",import.meta.url),"utf8")
]);

test("O38 category rails are adaptive and keep navigation controls accessible",()=>{
  assert.ok(app.includes('data-scroll-region="categories"'));
  assert.ok(app.includes('data-scroll-region="subcategories"'));
  assert.ok(app.includes('data-scroll-track="categories"'));
  assert.ok(app.includes('data-scroll-track="subcategories"'));
  assert.ok(app.includes('track.scrollWidth>track.clientWidth+1'));
  assert.ok(app.includes('direction*Math.max(160,track.clientWidth*.72)'));
  assert.ok(css.includes("#categories{box-sizing:border-box;width:100%!important;max-width:none!important"));
  assert.ok(css.includes(".categoryRail{justify-content:center!important}"));
  assert.ok(css.includes(".categoryScroll.is-overflowing .categoryRail,.categoryScroll.is-overflowing .subcategories{justify-content:flex-start!important}"));
  assert.ok(css.includes("touch-action:pan-x"));
  assert.ok(css.includes("padding:10px 8px!important"));
  assert.ok(css.includes("@media(max-width:700px){.categoryScrollArrow{display:none!important}}"));
});

test("O38 share control sends only the catalog root and supports native share or copy",()=>{
  assert.ok(index.includes('id="shareCatalog" aria-label="Compartir catálogo"'));
  assert.ok(index.includes('<path d="M5 12h14M13 6l6 6-6 6"/>'));
  assert.ok(css.includes("#shareCatalog{position:absolute"));
  assert.ok(css.includes("html[data-theme=\"dark\"] #shareCatalog{color:#fff!important}"));
  assert.ok(app.includes('new URL("/",location.origin).href'));
  assert.ok(app.includes('navigator.share(data)'));
  assert.ok(app.includes('navigator.clipboard.writeText(url)'));
  assert.ok(app.includes('document.execCommand("copy")'));
  assert.match(app,/shareCatalog\(\)[\s\S]*?async function shareProduct\(p\)/);
  assert.ok(app.includes('$("#shareCatalog")?.addEventListener("click",shareCatalog)'));
});

test("O38 advances only the lab cache and stylesheet version",()=>{
  assert.ok(worker.includes('const CACHE="dw-catalog-shell-order44-admin-content-r1"'));
  assert.ok(index.includes('href="styles.css?v=order38-navigation-share-r1"'));
  assert.match(worker,/caches\.delete\(CACHE\)/);assert.doesNotMatch(worker,/caches\.keys/);
});


test("O38 el menú nativo recibe solo la raíz del origen activo",async()=>{
  const start=app.indexOf("async function shareCatalog(){");
  const end=app.indexOf("async function shareProduct(p)",start);
  assert.ok(start>=0&&end>start);
  const source=app.slice(start,end);
  let shared=null,copied=false;
  const share=new Function("navigator","location","document","notify",source+";return shareCatalog;")({share:async payload=>{shared=payload},clipboard:{writeText:async()=>{copied=true}}},{origin:"https://digital-world-catalogo-v2-lab.pages.dev"}, {},()=>{});
  await share();
  assert.equal(shared.url,"https://digital-world-catalogo-v2-lab.pages.dev/");
  assert.equal(copied,false);
});

test("O38 copia el enlace raíz cuando el menú nativo no está disponible",async()=>{
  const start=app.indexOf("async function shareCatalog(){");
  const end=app.indexOf("async function shareProduct(p)",start);
  assert.ok(start>=0&&end>start);
  const source=app.slice(start,end);
  let copied=null,message=null;
  const share=new Function("navigator","location","document","notify",source+";return shareCatalog;")({clipboard:{writeText:async url=>{copied=url}}},{origin:"https://digital-world-catalogo-v2-lab.pages.dev"}, {},value=>{message=value});
  await share();
  assert.equal(copied,"https://digital-world-catalogo-v2-lab.pages.dev/");
  assert.equal(message,"Enlace del catálogo copiado");
});
