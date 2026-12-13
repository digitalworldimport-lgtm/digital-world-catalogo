import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { onRequestGet as catalogContent } from "../functions/api/catalog-content.js";
import { onRequestGet as catalogPrices } from "../functions/api/catalog-prices.js";
import { onRequestGet as interactions } from "../functions/api/product-interactions.js";

const root=process.cwd(),dist=path.join(root,"dist"),require=createRequire(import.meta.url);
const {chromium}=require("playwright");
const browserPath=process.env.CHROME_PATH||"/usr/bin/chromium";
const browserReady=spawnSync(browserPath,["--version"],{encoding:"utf8",timeout:3000,stdio:["ignore","ignore","ignore"]}).status===0;
const schema=await readFile(new URL("../../relevo_v8/O58-opcion-B-local/schema.sql",import.meta.url),"utf8");
const db=new DatabaseSync(":memory:");db.exec(schema);
const d1={prepare(sql){let args=[];const s={bind(...v){args=v;return s},async all(){return{results:db.prepare(sql).all(...args)}},async first(){return db.prepare(sql).get(...args)||null},async run(){return{success:true,...db.prepare(sql).run(...args)}}};return s}};
const env={CATALOG_DB:d1,O58_LAB_ONLY:"1"};
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json; charset=utf-8",".webmanifest":"application/manifest+json; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".jpg":"image/jpeg",".jpeg":"image/jpeg"};

function insertProduct(id,name,category,subcategory,{type="product",group=null,order=0,active=1,image="assets/sonido/DANOM-DA-L364F-01.webp"}={}){
 db.prepare("INSERT INTO catalog_products(product_id,record_type,name,category_id,subcategory_id,description,image_path,gallery_json,variant_group_id,variant_order) VALUES(?,?,?,?,?,?,?,?,?,?)").run(id,type,name,category,subcategory,"Descripción QA aislada",image,JSON.stringify([image]),group,order);
 if(type==="product")db.prepare("INSERT INTO catalog_prices(product_id,regular_cents,active) VALUES(?,?,?)").run(id,3000,active);
}

test("O58 Option B integrates clean D1 content into the real browser without static products",{skip:!browserReady},async t=>{
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,"http://127.0.0.1");
  if(url.pathname.startsWith("/api/")){
   if(req.method!=="GET"){res.writeHead(403);res.end("write blocked");return}
   let response;
   if(url.pathname==="/api/catalog-content")response=await catalogContent({env});
   else if(url.pathname==="/api/catalog-prices")response=await catalogPrices({env});
   else if(url.pathname==="/api/product-interactions")response=await interactions({env});
   else if(url.pathname==="/api/public-download-settings")response=Response.json({enabled:false});
   else response=new Response("{}",{status:404});
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
  }
  const relative=decodeURIComponent(url.pathname==="/"?"/index.html":url.pathname).replace(/^\/+|\\/g,"");
  if(relative.split("/").includes("..")){res.writeHead(400);res.end();return}
  const file=path.join(dist,relative);
  try{const bytes=await readFile(file);res.writeHead(200,{"Content-Type":mime[path.extname(file).toLowerCase()]||"application/octet-stream","Cache-Control":"no-store","Content-Length":String(bytes.length)});res.end(bytes)}
  catch{res.writeHead(404);res.end("not found")}
 });
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 let browser=null,context=null;
 t.after(async()=>{try{await context?.close()}catch{}try{await browser?.close()}catch{}server.closeAllConnections();if(server.listening)await new Promise(resolve=>server.close(resolve));try{db.close()}catch{}});
 browser=await chromium.launch({headless:true,executablePath:browserPath,args:["--no-sandbox","--disable-dev-shm-usage"]});
 context=await browser.newContext({serviceWorkers:"block"});const page=await context.newPage(),errors=[];
 page.on("pageerror",error=>errors.push(String(error)));
 const base=`http://127.0.0.1:${server.address().port}`;
 await page.goto(base,{waitUntil:"domcontentloaded",timeout:12000});
 await page.waitForFunction(()=>document.readyState==="complete",null,{timeout:5000});
 await page.waitForTimeout(500);
 assert.equal(await page.locator("#products .card").count(),0,"a clean catalog has no embedded/static sample cards");
 assert.ok(await page.locator("#categories .visualChip").count()>0,"categories are delivered by the database");

 insertProduct("DW-SON-901","Amplificador QA D1","cat-sonido-para-carros","sub-amplificadores");
 insertProduct("DW-SON-902","Registro inactivo QA","cat-sonido-para-carros","sub-amplificadores",{active:0});
 insertProduct("DW-REB-901","Muñecas QA","cat-munecas","sub-munecas-reborn-interactivas",{type:"collection",image:"assets/Dream_Beauty_Maquillaje_Infantil_01.webp"});
 insertProduct("DW-REB-902","Muñeca QA A","cat-munecas","sub-munecas-reborn-interactivas",{group:"DW-REB-901",order:1,image:"assets/Dream_Beauty_Maquillaje_Infantil_01.webp"});
 insertProduct("DW-REB-903","Muñeca QA B","cat-munecas","sub-munecas-reborn-interactivas",{group:"DW-REB-901",order:2,image:"assets/Dream_Beauty_Maquillaje_Infantil_02.webp"});
 await page.reload({waitUntil:"domcontentloaded",timeout:12000});
 await page.locator("#products .card").first().waitFor({state:"visible"});
 const names=await page.locator("#products .card h3").allTextContents();
 assert.ok(names.includes("Amplificador QA D1"),"active D1 product renders");
 assert.ok(names.includes("Muñecas QA"),"D1 collection record renders");
 assert.ok(!names.includes("Registro inactivo QA"),"inactive D1 product stays hidden");
 assert.equal(names.length,2,"only active D1 product and its collection are shown");
 const collection=page.locator("#products .card").filter({hasText:"Muñecas QA"});
 assert.match(await collection.innerText(),/Modelo 1 de 2/,"variant links populate the collection card");
 const loaded=await page.locator("#products .card .photo img").evaluateAll(images=>images.filter(x=>x.complete&&x.naturalWidth>0).length);
 assert.ok(loaded>=2,"local product images load in browser");
 assert.deepEqual(errors,[],"browser has no runtime errors");
 assert.equal(db.prepare("SELECT COUNT(*) n FROM catalog_products").get().n,5);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM catalog_prices WHERE active=1").get().n,3);
});
