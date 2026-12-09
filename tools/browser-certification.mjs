import {createServer} from "node:http";
import {readFile,writeFile,mkdir,rm} from "node:fs/promises";
import {spawn,spawnSync,execFileSync} from "node:child_process";
import path from "node:path";
import {createRequire} from "node:module";
import {setTimeout as delay} from "node:timers/promises";
import {once} from "node:events";
import {createHash} from "node:crypto";

const root=process.cwd(),dist=path.join(root,"dist"),evidence=path.resolve(root,"..","evidence-order53");
const expectedAppBytes=(await readFile(path.join(dist,"app.js"))).byteLength;
const require=createRequire(import.meta.url);
function browserRuns(executable){
 if(!executable)return false;
 const result=spawnSync(executable,["--version"],{encoding:"utf8",timeout:10000,windowsHide:true,stdio:["ignore","pipe","pipe"]});
 return result.status===0;
}
function chromiumFromPath(){
 const names=process.platform==="win32"?["chrome.exe","chromium.exe","chromium-browser.exe"]:["chromium","chromium-browser","google-chrome","google-chrome-stable","chrome"];
 const resolver=process.platform==="win32"?"where.exe":"which";
 for(const name of names){
  const result=spawnSync(resolver,[name],{encoding:"utf8",timeout:3000,windowsHide:true,stdio:["ignore","pipe","ignore"]});
  const candidate=result.status===0?result.stdout.split(/\r?\n/).find(Boolean)?.trim():null;
  if(candidate&&browserRuns(candidate))return candidate;
 }
 return null;
}
function resolveChromium(){
 const explicit=process.env.CHROME_PATH||process.env.CHROMIUM_PATH||process.env.BROWSER_BIN;
 if(explicit){if(browserRuns(explicit))return explicit;throw new Error(`El navegador indicado por CHROME_PATH/CHROMIUM_PATH no se puede ejecutar: ${explicit}`);}
 const system=chromiumFromPath();if(system)return system;
 try{const candidate=require("playwright").chromium.executablePath();if(browserRuns(candidate))return candidate;}catch{}
 throw new Error("No hay Chromium compatible instalado. Define CHROME_PATH o instala Chromium desde una fuente oficial disponible.");
}
const chrome=resolveChromium();
await mkdir(evidence,{recursive:true});
await import("../products.js");
const products=globalThis.DW_CATALOG_METADATA?.products;
if(!Array.isArray(products)||products.length<20)throw new Error("Static catalog fixture unavailable");
const priceFixture=products.filter(p=>!p.collection).map(p=>({product_id:p.id,regular_cents:Number.isFinite(p.price)?Math.round(p.price*100):null,promo_cents:Number.isFinite(p.promoPrice)?Math.round(p.promoPrice*100):null,promo_active:p.promoActive?1:0,active:p.active===false?0:1}));
const requests={static:0,apis:{},blockedWrites:0,notFound:[]};
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json; charset=utf-8",".webmanifest":"application/manifest+json; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".jpg":"image/jpeg",".jpeg":"image/jpeg"};
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,"http://127.0.0.1");
 if(u.pathname.startsWith("/api/")){
  requests.apis[u.pathname]=(requests.apis[u.pathname]||0)+1;
  res.setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","no-store");
  if(req.method!=="GET"){requests.blockedWrites++;res.writeHead(403);res.end(JSON.stringify({error:"Certification mock blocks every write"}));return}
  if(u.pathname==="/api/catalog-content"){res.writeHead(200);res.end(JSON.stringify({categories:[],products:[],variants:[]}));return}
  if(u.pathname==="/api/catalog-prices"){res.writeHead(200);res.end(JSON.stringify({products:priceFixture}));return}
  if(u.pathname==="/api/product-interactions"){res.writeHead(200);res.end(JSON.stringify({likes:{},views:{},publicViews:false}));return}
  if(u.pathname==="/api/public-download-settings"){res.writeHead(200);res.end(JSON.stringify({enabled:false}));return}
  res.writeHead(404);res.end("{}");return;
 }
 let relative=decodeURIComponent(u.pathname==="/"?"/index.html":u.pathname).replace(/^\/+|\\/g,"");
 if(relative.split("/").includes("..")){res.writeHead(400);res.end();return}
 const file=path.join(dist,relative);
 try{const bytes=await readFile(file);requests.static++;res.writeHead(200,{"Content-Type":types[path.extname(file).toLowerCase()]||"application/octet-stream","Cache-Control":"public, max-age=3600","Content-Length":String(bytes.length)});res.end(bytes)}
 catch{requests.notFound.push(u.pathname);res.writeHead(404,{"Cache-Control":"no-store"});res.end("not found")}
});
server.listen(0,"127.0.0.1");await once(server,"listening");
const port=server.address().port,base="http://127.0.0.1:"+port;
const result={date:new Date().toISOString(),baseURL:base,productsFixture:priceFixture.length,profiles:[],checks:[],blockedWrites:0};
function assert(ok,message,details){if(!ok)throw new Error(message+(details?" | "+JSON.stringify(details):""))}
async function waitForDevTools(port){for(let i=0;i<60;i++){try{const r=await fetch("http://127.0.0.1:"+port+"/json/version");if(r.ok)return await r.json()}catch{}await delay(250)}throw new Error("Chrome DevTools did not start")}
async function runProfile(name,width,height,mobile,port,simulateOldCache=false){
 const profile=path.join(evidence,".browser-"+name);
 await rm(profile,{recursive:true,force:true});
 const proc=spawn(chrome,["--headless=new","--no-first-run","--no-default-browser-check","--disable-extensions","--disable-background-networking","--disable-component-update","--disable-sync","--disable-features=Translate,BackForwardCache","--remote-allow-origins=*","--remote-debugging-port="+port,"--user-data-dir="+profile,"about:blank"],{stdio:"ignore",windowsHide:true,detached:process.platform!=="win32"});
 let ws,seq=0,pending=new Map(),events=[];
 try{
  await waitForDevTools(port);
  const target=await (await fetch("http://127.0.0.1:"+port+"/json/new?about:blank",{method:"PUT"})).json();
  ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true})});
  ws.addEventListener("message",event=>{const data=JSON.parse(event.data);if(data.id&&pending.has(data.id)){const p=pending.get(data.id);pending.delete(data.id);data.error?p.reject(new Error(data.error.message)):p.resolve(data.result)}else events.push(data)});
  const cmd=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
  const evalv=async(expression)=>{const r=await cmd("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(JSON.stringify({text:r.exceptionDetails.text,exception:r.exceptionDetails.exception?.description,line:r.exceptionDetails.lineNumber,column:r.exceptionDetails.columnNumber}));return r.result?.value};
  await cmd("Page.enable");await cmd("Runtime.enable");await cmd("Network.enable");await cmd("Log.enable");
  await cmd("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile});
  const nav=async(ignoreCache=false)=>{await cmd("Page.navigate",{url:base+"/"});for(let i=0;i<80;i++){const state=await evalv("({ready:document.readyState,cards:document.querySelectorAll('#products .card').length})").catch(()=>null);if(state?.cards>0&&state.ready==="complete")return;await delay(250)}throw new Error(name+" catalog initialization timed out")};
  const metrics=async(label)=>evalv("(()=>{const n=performance.getEntriesByType('navigation')[0],p=performance.getEntriesByType('paint').find(x=>x.name==='first-contentful-paint');return {label:"+JSON.stringify(label)+",domContentLoadedMs:Math.round(n?.domContentLoadedEventEnd||0),loadMs:Math.round(n?.loadEventEnd||0),firstContentfulPaintMs:Math.round(p?.startTime||0),cards:document.querySelectorAll('#products .card').length,images:document.querySelectorAll('#products .card .photo img').length,loadedImages:[...document.querySelectorAll('#products .card .photo img')].filter(x=>x.complete&&x.naturalWidth>0).length,productNames:[...document.querySelectorAll('#products .card h3')].slice(0,3).map(x=>x.textContent.trim()),prices:[...document.querySelectorAll('#products .card .price')].slice(0,3).map(x=>x.textContent.trim()),categories:document.querySelectorAll('#categories .visualChip').length,variantControls:document.querySelectorAll('#products [data-card-navigation-count]').length,overflow:document.documentElement.scrollWidth>innerWidth+1,view:document.documentElement.dataset.catalogView,theme:document.documentElement.dataset.theme}})()");
  await nav();
  await evalv("navigator.serviceWorker.ready.then(()=>true)");
  for(let i=0;i<40;i++){const sw=await evalv("({controller:!!navigator.serviceWorker.controller,keys:[]})").catch(()=>null);if(sw)break;await delay(100)}
  const cold=await metrics("cold");
  assert(cold.cards>=20,name+" should render active products",cold);
  assert(cold.loadedImages>0,name+" should render product photographs",cold);
  assert(cold.view==="modern",name+" should default to Moderna",cold);
  await cmd("Page.captureScreenshot",{format:"png",captureBeyondViewport:false}).then(x=>writeFile(path.join(evidence,name+"-cold.png"),Buffer.from(x.data,"base64")));
  if(simulateOldCache){
   const seeded=await evalv("(async()=>{const c=await caches.open('dw-catalog-shell-order44-admin-content-r1');await c.put('/app.js',new Response('truncated app.js'));return (await c.match('/app.js')).headers.get('content-length')||'seeded'})()");
   assert(!!seeded,"could not seed prior defective cache");
  }
  await cmd("Page.reload",{ignoreCache:false});let warmReady=false;for(let i=0;i<80;i++){const state=await evalv("({ready:document.readyState,cards:document.querySelectorAll('#products .card').length})").catch(()=>null);if(state?.ready==="complete"&&state.cards===cold.cards){warmReady=true;break}await delay(250)}assert(warmReady,name+" warm reload did not finish catalog initialization");
  const warm=await metrics("warm");
  assert(warm.cards===cold.cards,name+" warm render changed product count",{cold,warm});
  const state=await evalv("(async()=>({keys:await caches.keys(),controller:!!navigator.serviceWorker.controller,oldBytes:await caches.open('dw-catalog-shell-order44-admin-content-r1').then(c=>c.match('/app.js')).then(r=>r?.text()),newAppBytes:await caches.open('dw-catalog-shell-order53-actions-r1').then(c=>c.match('/app.js')).then(r=>r?.arrayBuffer()).then(b=>b?.byteLength)}))()");
  if(simulateOldCache){assert(state.keys.includes("dw-catalog-shell-order44-admin-content-r1"),"old defective cache was unexpectedly removed");assert(state.keys.includes("dw-catalog-shell-order53-actions-r1"),"new verified cache missing");assert(state.newAppBytes===expectedAppBytes,"verified app.js length does not match certified package",state);assert(state.oldBytes==="truncated app.js","old cache simulation did not persist");}
  const ui=await evalv("(()=>({compareElements:document.querySelectorAll('[id^=\\\"compare\\\"],[class*=\\\"compare\\\"],[data-compare],[data-detail-compare]').length,fav:!!document.querySelector('#products [data-favorite]'),cart:!!document.querySelector('#products [data-id]'),whatsapp:!!document.querySelector('#products a[href^=\\\"https://wa.me/\\\"]'),prices:document.querySelectorAll('#products .price').length,photos:document.querySelectorAll('#products .photo img').length}))()");
  assert(ui.compareElements===0,name+" comparison UI unexpectedly exists",ui);assert(ui.fav&&ui.cart&&ui.whatsapp,name+" commercial actions missing",ui);
  await evalv("localStorage.setItem('dw-compare-v1','[\\\"DW-SON-001\\\",\\\"DW-SON-002\\\"]');location.reload();true");
  let legacyReady=false;for(let i=0;i<80;i++){const state=await evalv("({ready:document.readyState,cards:document.querySelectorAll('#products .card').length,legacy:localStorage.getItem('dw-compare-v1')})").catch(()=>null);if(state?.ready==="complete"&&state.cards===cold.cards&&state.legacy===null){legacyReady=true;break}await delay(250)}
  assert(legacyReady,name+" old comparison preference/cache was not cleared",await evalv("({legacy:localStorage.getItem('dw-compare-v1'),scripts:[...document.scripts].map(s=>s.src),compare:document.querySelectorAll('[id^=compare],[class*=compare],[data-compare],[data-detail-compare]').length})"));
  await evalv("(()=>{const id=document.querySelector('#products .card .zoomPhoto')?.dataset.product;if(!id)return false;const saved=JSON.parse(localStorage.getItem('dw-viewed-v1')||'[]');if(!saved.includes(id))saved.push(id);localStorage.setItem('dw-viewed-v1',JSON.stringify(saved));return true})()");
  const openDetail=await evalv("(()=>{const target=document.querySelector('#products .card .zoomPhoto');if(target)target.click();return !!document.querySelector('#productDialog')?.open})()");
  assert(openDetail,name+" product detail did not open for action-row certification");
  const actionRow=await evalv("(()=>{const box=document.querySelector('#productDialog .detailActions');if(!box)return null;const items=[...box.children];const rects=items.slice(0,4).map(x=>{const r=x.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}});return {count:items.length,types:[items[0].classList.contains(\"detailLike\")?\"favorite\":\"\",items[1].classList.contains(\"detailConsult\")?\"whatsapp\":\"\",items[2].hasAttribute(\"data-detail-share\"),items[3].hasAttribute(\"data-detail-add\")],buy:items[4]?.className,rects,buyTop:items[4]?.getBoundingClientRect().top,grid:getComputedStyle(box).gridTemplateColumns}})()");
  assert(actionRow&&actionRow.count===5,name+" four actions and Comprar are not all present",actionRow);
  assert(actionRow.types[0]==="favorite"&&actionRow.types[1]==="whatsapp"&&actionRow.types[2]===true&&actionRow.types[3]===true&&actionRow.buy.includes("detailBuy"),name+" action order differs",actionRow);
  assert(actionRow.rects.every(r=>Math.abs(r.top-actionRow.rects[0].top)<2),name+" action icons span multiple rows",actionRow);
  assert(actionRow.rects[0].left<actionRow.rects[1].left&&actionRow.rects[1].left<actionRow.rects[2].left&&actionRow.rects[2].left<actionRow.rects[3].left,name+" action icons are not ordered left-to-right",actionRow);
  assert(Math.abs((actionRow.rects[1].left-actionRow.rects[0].left)-(actionRow.rects[2].left-actionRow.rects[1].left))<4&&Math.abs((actionRow.rects[2].left-actionRow.rects[1].left)-(actionRow.rects[3].left-actionRow.rects[2].left))<4,name+" action icons are not equally spaced",actionRow);
  assert(actionRow.buyTop>actionRow.rects[0].bottom,name+" Comprar moved into the icon row",actionRow);
  for(const view of ["modern","classic"])for(const theme of ["light","dark"]){
   await evalv("(()=>{const v="+JSON.stringify(view)+",t="+JSON.stringify(theme)+",b=document.querySelector('[data-catalog-view-choice=\"'+v+'\"]');b.click();const m=document.getElementById('themeMode');m.value=t;m.dispatchEvent(new Event('change',{bubbles:true}));return true})()");await delay(120);
   const matrix=await evalv("(()=>{const a=[...document.querySelector('#productDialog .detailActions').children].slice(0,4).map(x=>x.getBoundingClientRect());return {view:document.documentElement.dataset.catalogView,theme:document.documentElement.dataset.theme,rowDiff:Math.max(...a.map(x=>x.top))-Math.min(...a.map(x=>x.top)),width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth+1}})()");
   assert(matrix.view===view&&matrix.theme===theme&&matrix.rowDiff<2&&!matrix.overflow,name+" layout/theme row failed: "+view+"/"+theme,matrix);
   const shot=await cmd("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});await writeFile(path.join(evidence,name+"-O53-"+view+"-"+theme+".png"),Buffer.from(shot.data,"base64"));
  }
  await evalv("document.querySelector('[data-catalog-view-choice=\\\"modern\\\"]').click();document.getElementById('themeMode').value='dark';document.getElementById('themeMode').dispatchEvent(new Event('change',{bubbles:true}));true");
  const actions=await evalv("(async()=>{const fav=document.querySelector('#products [data-favorite]'),favoriteId=fav.dataset.favorite;fav.click();await new Promise(r=>setTimeout(r,150));const favoriteSaved=JSON.parse(localStorage.getItem('dw-favorites-v1')||'[]').includes(favoriteId),favoritePressed=document.querySelector('#products [data-favorite]')?.getAttribute('aria-pressed');const addButton=document.querySelector('#products [data-id]'),cartId=addButton.dataset.id;addButton.click();return {favoriteSaved,favoritePressed,cartCount:document.getElementById('count').textContent,cartPersisted:JSON.parse(localStorage.getItem('dw-cart-v1')||'[]').some(x=>x.id===cartId&&x.qty===1),cartRows:document.querySelectorAll('#cartItems .cartItem').length,whatsappEnabled:!document.getElementById('whatsapp').disabled}})()");
  assert(actions.favoriteSaved&&actions.favoritePressed==="true",name+" favorite did not persist locally",actions);assert(actions.cartCount==="1"&&actions.cartPersisted&&actions.cartRows===1&&actions.whatsappEnabled,name+" cart/WhatsApp preparation failed",actions);
  await evalv("document.querySelector('[data-catalog-view-choice=\"classic\"]').click();true");
  assert(await evalv("document.documentElement.dataset.catalogView")==="classic",name+" classic view failed");
  await evalv("document.getElementById('themeMode').value='dark';document.getElementById('themeMode').dispatchEvent(new Event('change',{bubbles:true}));true");
  assert(await evalv("document.documentElement.dataset.theme")==="dark",name+" dark mode failed");
  await evalv("document.getElementById('themeMode').value='light';document.getElementById('themeMode').dispatchEvent(new Event('change',{bubbles:true}));true");
  assert(await evalv("document.documentElement.dataset.theme")==="light",name+" light mode failed");
  if(mobile)assert(!await evalv("document.documentElement.scrollWidth>innerWidth+1"),"phone layout has horizontal overflow");
  await cmd("Page.captureScreenshot",{format:"png",captureBeyondViewport:false}).then(x=>writeFile(path.join(evidence,name+"-warm-features.png"),Buffer.from(x.data,"base64")));
  result.profiles.push({name,width,height,cold,warm,cacheRecovery:state,ui,actionRow,actions,serviceWorker:await evalv("({controller:!!navigator.serviceWorker.controller,url:navigator.serviceWorker.controller?.scriptURL||''})"),errors:events.filter(x=>x.method==="Runtime.exceptionThrown"||(x.method==="Log.entryAdded"&&!(x.params?.entry?.text||"").includes("403 (Forbidden)"))).map(x=>x.params?.exceptionDetails?.text||x.params?.entry?.text).filter(Boolean)});
  if(result.profiles.at(-1).errors.length)assert(false,name+" browser emitted runtime errors",result.profiles.at(-1).errors);
 }finally{
  try{await cmd("Browser.close")}catch{}
  try{ws?.close()}catch{}
  await delay(300);
  try{if(process.platform==="win32"){if(proc.exitCode===null)execFileSync("taskkill",["/PID",String(proc.pid),"/T","/F"],{stdio:"ignore"});}else process.kill(-proc.pid,"SIGTERM");}catch{try{proc.kill("SIGTERM")}catch{}}
  await Promise.race([once(proc,"exit").catch(()=>{}),delay(2500)]);
  try{if(process.platform==="win32"){if(proc.exitCode===null)execFileSync("taskkill",["/PID",String(proc.pid),"/T","/F"],{stdio:"ignore"});}else process.kill(-proc.pid,"SIGKILL");}catch{if(proc.exitCode===null)try{proc.kill("SIGKILL")}catch{}}
  await Promise.race([once(proc,"exit").catch(()=>{}),delay(1000)]);
  try{await rm(profile,{recursive:true,force:true})}catch{}
 }
}
try{
 await runProfile("pc",1440,900,false,9232,true);
 await runProfile("phone",390,844,true,9233,false);
 result.blockedWrites=requests.blockedWrites;result.http={staticFiles:requests.static,apiGetCounts:requests.apis,blockedWrites:requests.blockedWrites,notFound:requests.notFound.slice(0,20)};
 result.status="PASS";result.testedStorage="local temporary Chrome profiles";result.productionD1Writes=0;
 await writeFile(path.join(evidence,"o53-browser-matrix.json"),JSON.stringify(result,null,2)+"\n","utf8");
 console.log(JSON.stringify(result,null,2));
}catch(error){
 result.status="FAIL";result.error=String(error?.stack||error);result.blockedWrites=requests.blockedWrites;result.http={staticFiles:requests.static,apiGetCounts:requests.apis,blockedWrites:requests.blockedWrites,notFound:requests.notFound.slice(0,20)};
 await writeFile(path.join(evidence,"o53-browser-matrix.json"),JSON.stringify(result,null,2)+"\n","utf8");
 console.error(JSON.stringify(result,null,2));process.exitCode=1;
}finally{server.close()}
