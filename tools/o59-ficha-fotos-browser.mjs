// Isolated browser regression. Requires playwright-core and a Chromium executable.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import path from "node:path";
const {chromium}=createRequire(import.meta.url)("playwright-core");
const root=process.cwd(), attempts=new Map();
const products=Array.from({length:24},(_,i)=>({
 id:"TEST-"+i,record_type:"product",name:"Producto de sonido para vehículos "+i,
 category_id:"audio",managed_o58:true,description:"Descripción extensa del producto. ".repeat(90),
 image:"/api/o58-media/"+String(i).padStart(64,"0"),
 images:["/api/o58-media/"+String(i).padStart(64,"0")],
 specifications:[{label:"Potencia",value:"500 W MAX"}]
}));
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#25374d"/><circle cx="300" cy="400" r="160" fill="#0095f6"/></svg>';
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,"http://localhost"),p=url.pathname;
 const json=data=>{res.writeHead(200,{"Content-Type":"application/json"});res.end(JSON.stringify(data))};
 if(p==="/api/catalog-content")return json({categories:[{category_id:"audio",label:"Audio",active:1,sort_order:0}],products,variants:[]});
 if(p==="/api/catalog-prices")return json({products:products.map(x=>({product_id:x.id,active:1,regular_cents:2600,promo_cents:null,promo_active:0}))});
 if(p==="/api/product-interactions"){await new Promise(r=>setTimeout(r,4000));return json({likes:{},views:{},publicViews:false})}
 if(p.startsWith("/api/o58-media/")){
  const count=(attempts.get(p)||0)+1;attempts.set(p,count);
  if(p.endsWith("0".repeat(64))&&count===1){res.writeHead(503);return res.end()}
  res.writeHead(200,{"Content-Type":"image/svg+xml"});return res.end(svg)
 }
 if(p.startsWith("/assets/")&&!p.endsWith(".svg")){res.writeHead(200,{"Content-Type":"image/svg+xml"});return res.end(svg)}
 const file=path.resolve(root,"."+(p==="/"?"/index.html":p));
 if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end()}
 try{
  const bytes=await readFile(file);
  const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml",".webmanifest":"application/manifest+json"};
  res.writeHead(200,{"Content-Type":types[path.extname(file)]||"application/octet-stream"});res.end(bytes)
 }catch{res.writeHead(404);res.end()}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||"/usr/bin/chromium",args:["--no-sandbox"]});
try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844},{width:360,height:640},{width:320,height:568},{width:844,height:390}]){
  attempts.clear();
  const page=await browser.newPage({viewport,serviceWorkers:"block"});
  const errors=[];page.on("pageerror",e=>errors.push(String(e)));
  await page.goto(origin,{waitUntil:"domcontentloaded"});
  await page.locator(".zoomPhoto").first().waitFor({timeout:3000});
  const priorities=await page.locator(".zoomPhoto img").evaluateAll(imgs=>imgs.slice(0,5).map(i=>[i.loading,i.getAttribute("fetchpriority")]));
  assert.deepEqual(priorities,[["eager","high"],["eager","high"],["eager","auto"],["eager","auto"],["lazy","low"]]);
  await page.waitForFunction(()=>{const i=document.querySelector(".zoomPhoto img");return i?.complete&&i.naturalWidth>0},{timeout:4000});
  assert.ok(attempts.get("/api/o58-media/"+"0".repeat(64))>=2,"transient image recovered without reload");
  await page.locator(".zoomPhoto").first().click();
  if(viewport.width<=700)await page.locator(".detailMore summary").click();
  const result=await page.evaluate(()=>{
   const q=s=>document.querySelector(s),rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
   const dialog=rect(q("#productDialog")),buy=rect(q("#productView .detailBuy")),actions=rect(q("#productView .detailActions"));
   const icons=[...document.querySelectorAll("#productView .detailActions>:not(.detailBuy)")].map(rect);
   const content=q("#productView .detailContent");content.scrollTop=content.scrollHeight;
   return {dialog,buy,actions,icons,scrollable:content.scrollHeight>content.clientHeight,after:rect(q("#productView .detailBuy")),overflow:document.documentElement.scrollWidth>innerWidth}
  });
  assert.equal(result.icons.length,4);
  assert.ok(result.icons.every(i=>Math.abs(i.y-result.icons[0].y)<2&&i.bottom<=result.buy.y+1),"icons aligned above buy");
  assert.ok(Math.abs(result.buy.width-result.actions.width)<2,"buy spans actions");
  assert.ok(result.buy.y>=0&&result.buy.bottom<=viewport.height+1,"buy visible");
  assert.ok(Math.abs(result.after.y-result.buy.y)<2,"buy remains visible while scrolling");
  assert.ok(result.scrollable,"long description scrolls");
  assert.equal(result.overflow,false);assert.deepEqual(errors,[]);
  console.log("PASS",viewport.width+"x"+viewport.height);
  await page.close()
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
