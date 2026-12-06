import test from "node:test";
import assert from "node:assert/strict";
import {readFile,access} from "node:fs/promises";
import vm from "node:vm";
const read=path=>readFile(new URL(path,import.meta.url),"utf8");
const [html,view,pwa,worker,manifest,products,app,css]=await Promise.all([
 read("../index.html"),read("../catalog-view.js"),read("../pwa.js"),read("../service-worker.js"),read("../manifest.webmanifest"),read("../products.js"),read("../app.js"),read("../styles.css")
]);
await import("../products.js");
const catalog=globalThis.DW_CATALOG_METADATA;

test("el catálogo conserva los controles comerciales y ofrece Moderna y Clásica",()=>{
 assert.equal(html.split('<script src="products.js"></script>').length-1,1);
 assert.match(html,/data-catalog-view-choice="modern"/);
 assert.match(html,/data-catalog-view-choice="classic"/);
 for(const id of ["products","search","promoOnly","favoritesOnly","cartBtn","favoritesPanel",])assert.ok(html.includes('id="'+id+'"'));
 assert.ok(css.includes("overflow-wrap:anywhere"),"el encabezado móvil debe ajustarse al ancho disponible");
});

function runViewScript(initialValue=null){
 const controls=["classic","modern"].map(value=>({dataset:{catalogViewChoice:value},attrs:{},setAttribute(k,v){this.attrs[k]=v},classList:{toggle(){}}}));
 const listeners={};const store=new Map(initialValue===null?[]:[["dw_catalog_view_v1",initialValue]]);
 const document={documentElement:{dataset:{}},body:{dataset:{}},querySelectorAll:()=>controls,addEventListener:(name,fn)=>listeners[name]=fn};
 const context={document,window:{addEventListener:(name,fn)=>listeners["window:"+name]=fn},localStorage:{getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,value)}};
 vm.runInNewContext(view,context);
 return {controls,listeners,store,document};
}
test("clientes nuevos reciben Moderna y el selector guarda la vista elegida",()=>{
 const {controls,listeners,store,document}=runViewScript();
 assert.equal(document.documentElement.dataset.catalogView,"modern");
 listeners.click({target:{closest:()=>controls[0]}});
 assert.equal(document.body.dataset.catalogView,"classic");
 assert.equal(store.get("dw_catalog_view_v1"),"classic");
 listeners.click({target:{closest:()=>controls[1]}});
 assert.equal(store.get("dw_catalog_view_v1"),"modern");
});
test("se respeta la preferencia guardada y se sincroniza entre pestañas",()=>{
 const {listeners,document}=runViewScript("classic");
 assert.equal(document.documentElement.dataset.catalogView,"classic");
 listeners["window:storage"]({key:"dw_catalog_view_v1",newValue:"modern"});
 assert.equal(document.body.dataset.catalogView,"modern");
 listeners["window:storage"]({key:"dw_catalog_view_v1",newValue:"invalid"});
 assert.equal(document.body.dataset.catalogView,"modern");
});

test("la preparación PWA no intercepta ni guarda respuestas comerciales/API",async()=>{
 const parsed=JSON.parse(manifest);
 assert.equal(parsed.start_url,"/");
 assert.equal(parsed.display,"standalone");
 assert.ok(html.includes('rel="manifest" href="manifest.webmanifest"'));
 assert.ok(pwa.includes("serviceWorker.register"));
 assert.ok(worker.includes('url.pathname.startsWith("/api/")'));
 assert.ok(worker.includes('request.mode==="navigate"'));
 const handlers={};const serviceWorker={location:{origin:"https://catalog.test"},clients:{claim:()=>Promise.resolve()},addEventListener:(name,fn)=>handlers[name]=fn};
 const apiContext={self:serviceWorker,URL,Response,caches:{match:async()=>undefined,open:async()=>({addAll:async()=>{},match:async()=>undefined,put:async()=>{}})},fetch:async()=>new Response("verified fixture",{status:200})};
 vm.runInNewContext(worker,apiContext);
 let apiIntercepted=false;handlers.fetch({request:{method:"GET",url:"https://catalog.test/api/catalog-prices",mode:"cors"},respondWith(){apiIntercepted=true}});
 assert.equal(apiIntercepted,false,"la API no debe quedar bajo caché/offline");
 let assetIntercepted=false,assetPromise;handlers.fetch({request:{method:"GET",url:"https://catalog.test/manifest.webmanifest",mode:"cors"},respondWith(promise){assetIntercepted=true;assetPromise=promise}});
 assert.equal(assetIntercepted,true,"se permite interceptar el manifiesto estático");
 await assetPromise;
 assert.ok(!products.includes("dw_catalog_view_v1"));
});

test("IDs de productos, fotografías locales y asociaciones de colecciones conservan correspondencia",async()=>{
 const ids=catalog.products.map(p=>p.id);
 assert.equal(ids.length,new Set(ids).size,"no debe haber IDs duplicados");
 const images=new Set();
 for(const p of catalog.products){
  for(const image of [p.image,...(p.images||[])].filter(Boolean)){
   images.add(image);
   const relative=image.startsWith("/")?image.slice(1):image;
   await access(new URL("../"+relative,import.meta.url));
  }
  if(p.collection)assert.ok(catalog.products.some(model=>!model.collection&&model.category===p.category),"colección sin variantes enlazadas: "+p.id);
 }
 assert.equal(catalog.products.length,62);
 assert.equal(images.size,202);
});

test("la vista no replica los precios: conserva la conversión de centavos de la API existente",()=>{
 assert.ok(app.includes("const price=row?.regular_cents===null||!row?null:row.regular_cents/100"));
 assert.ok(app.includes("const promoPrice=row?.promo_cents===null||!row?null:row.promo_cents/100"));
 assert.ok(app.includes("rows.get(p.id)"));
});