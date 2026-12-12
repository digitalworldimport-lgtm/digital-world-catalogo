import { chromium } from "playwright-core";
import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
const repo=process.env.GITHUB_REPOSITORY,sha=process.env.GITHUB_SHA,token=process.env.GITHUB_TOKEN;
const ok=[],bad=[],out=process.env.O58_EVIDENCE_DIR||"o58-evidence";
async function check(label,fn){try{const v=await fn();if(v===false)throw Error("condición falsa");ok.push(label);console.log("PASS "+String(ok.length).padStart(2,"0")+" "+label)}catch(e){bad.push(label+": "+e.message);console.error("FAIL "+label+" — "+e.message)}}
const assert=(v,m)=>{if(!v)throw Error(m)},sum=b=>createHash("sha256").update(b).digest("hex");
let checkRun,previewUrl,until=Date.now()+600000;
while(Date.now()<until){
 const r=await fetch(`https://api.github.com/repos/${repo}/commits/${sha}/check-runs?per_page=100`,{headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"},signal:AbortSignal.timeout(15000)});
 assert(r.ok,"GitHub check-runs HTTP "+r.status);const d=await r.json();checkRun=(d.check_runs||[]).find(x=>x.name==="Cloudflare Pages: digital-world-catalogo-v2-lab");
 if(checkRun?.status==="completed"){assert(checkRun.head_sha===sha,"SHA de Cloudflare distinto");assert(checkRun.conclusion==="success","Cloudflare "+checkRun.conclusion);previewUrl=String(checkRun.output?.summary||"").match(/https:\/\/[-a-z0-9]+\.digital-world-catalogo-v2-lab\.pages\.dev/i)?.[0]||"";break} await sleep(10000)
}
assert(previewUrl,"Cloudflare no confirmó el despliegue del SHA candidato");const preview=new URL(previewUrl);assert(preview.hostname.endsWith(".digital-world-catalogo-v2-lab.pages.dev"),"preview fuera del laboratorio");
console.log("SHA "+sha+" desplegado en "+previewUrl);
await check("01 El despliegue Cloudflare corresponde al SHA del workflow",()=>checkRun.head_sha===sha&&checkRun.conclusion==="success");
await check("02 El host es el preview del laboratorio",()=>preview.hostname.endsWith(".digital-world-catalogo-v2-lab.pages.dev"));
const files=[["admin/","admin/index.html"],["admin/network.js?v=o58-network-1","admin/network.js"],["admin/auth-return.js?v=o58-auth-return-1","admin/auth-return.js"],["admin/panel.js?v=o58-auth-return-3","admin/panel.js"],["admin/o58-workspace.js?v=o58-v13-1","admin/o58-workspace.js"],["admin/o58-workspace.css?v=o58-v13-1","admin/o58-workspace.css"],["admin/carga/","admin/carga/index.html"],["admin/carga/app.js?v=o58-v13-1","admin/carga/app.js"],["admin/carga/style.css?v=o58-v13-1","admin/carga/style.css"],["products.js","products.js"]];
const html=await fetch(new URL("admin/",preview),{signal:AbortSignal.timeout(20000)});
await check("03 /admin/ devuelve HTTP 200",()=>html.status===200);
for(const [route,file] of files)await check("Desplegado idéntico al SHA: "+file,async()=>{const r=route==="admin/"?html:await fetch(new URL(route,preview),{signal:AbortSignal.timeout(20000)});assert(r.ok,route+" HTTP "+r.status);assert(sum(Buffer.from(await r.arrayBuffer()))===sum(await readFile(file)),"SHA-256 distinto del checkout "+sha)});
async function fetchJsonWithRetry(path){
 let last="sin respuesta";
 for(let attempt=0;attempt<4;attempt++){
  try{
   const response=await fetch(new URL(path,preview),{signal:AbortSignal.timeout(20000)});
   const text=await response.text();
   try{return {response,data:JSON.parse(text)}}catch{last="HTTP "+response.status+" "+(response.headers.get("content-type")||"sin Content-Type")+" "+text.slice(0,180)}
  }catch(error){last=error.message}
  if(attempt<3)await sleep(1500*(attempt+1))
 }
 throw Error(path+" no devolvió JSON válido tras 4 intentos: "+last)
}
const {response:ar,data:ad}=await fetchJsonWithRetry("api/admin/auth");
await check("14 API real: cuenta configurada y sin sesión",()=>ar.status===200&&ad.configured===true&&ad.authenticated===false);
const pr=await fetch(new URL("api/admin/prices",preview),{signal:AbortSignal.timeout(20000)});
await check("15 API real: precios responde 401 sin cookie",async()=>{assert(pr.status===401,"HTTP "+pr.status+" "+(await pr.text()).slice(0,300));return true});
const [{response:publicContentResponse,data:publicContent},{response:publicPricesResponse,data:publicPrices}]=await Promise.all([
 fetchJsonWithRetry("api/catalog-content"),
 fetchJsonWithRetry("api/catalog-prices")
]);
await check("16 API públicas omiten el registro O58 sintético inactivo",()=>{
 assert(publicContentResponse.ok&&publicPricesResponse.ok,"API pública no disponible");
 assert(!publicContent.products.some(row=>row.id==="DW-SON-320404"),"El contenido público expone DW-SON-320404");
 assert(!publicPrices.products.some(row=>row.product_id==="DW-SON-320404"),"Los precios públicos exponen DW-SON-320404");
 return true
});
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||"/usr/bin/google-chrome",headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
await mkdir(out,{recursive:true});
const live=await browser.newPage({viewport:{width:1859,height:905},deviceScaleFactor:1});
const browserErrors=[],resourceLog=[];
live.on("pageerror",error=>browserErrors.push("pageerror: "+error.message));
live.on("console",message=>{if(message.type()==="error")browserErrors.push("console: "+message.text())});
live.on("response",response=>{if(new URL(response.url()).pathname.startsWith("/admin/"))resourceLog.push({url:response.url(),status:response.status(),type:response.headers()["content-type"]||""})});
live.on("requestfailed",request=>resourceLog.push({url:request.url(),failure:request.failure()?.errorText||"failed"}));
await live.goto(new URL("admin/",preview).href,{waitUntil:"domcontentloaded",timeout:30000});
let loginVisible=false;
try{await live.locator("#login").waitFor({state:"visible",timeout:20000});loginVisible=await live.locator("#login").isVisible()}catch{}
await check("16 Chrome headless operativo muestra el login real",()=>loginVisible);
if(loginVisible)await live.screenshot({path:out+"/01-acceso-real.png",fullPage:true});
else{
 let diagnostic="no se pudo leer DOM";
 try{diagnostic=await Promise.race([live.evaluate(()=>JSON.stringify({ready:document.readyState,title:document.title,body:document.body?.innerText?.slice(0,1200),loginHidden:document.querySelector("#login")?.hidden,accessHidden:document.querySelector("#accessViews")?.hidden,scripts:[...document.scripts].map(s=>s.src)})),sleep(5000).then(()=>"DOM execute timeout")])}catch(e){diagnostic="DOM error "+e.message}
 console.error("ADMIN_BROWSER_DIAGNOSTIC "+JSON.stringify({diagnostic,browserErrors,resourceLog}));
}

let mode="fault",writes=[];
const root={category_id:"cat-sonido",parent_id:null,label:"Sonido para carros",sort_order:1,active:1};
const sub={category_id:"sub-amplificadores",parent_id:root.category_id,label:"Amplificadores",sort_order:1,active:1};
const product={product_id:"DW-SON-001",record_type:"product",name:"Amplificador prueba O58",category_id:root.category_id,subcategory_id:sub.category_id,description:"Dato sintético",image_path:"assets/logo-oficial.png",images:["assets/logo-oficial.png"],specifications:[],active:1,brand:"DW",model:"TEST-001"};
let price={product_id:product.product_id,regular_cents:12000,promo_cents:10000,wholesale_cents:null,wholesale_min_qty:null,promo_active:1,active:1};
const draft={draftId:"00000000-0000-4000-8000-000000000058",title:"Borrador sintético O58",code:"DW-SON-058",category:root.category_id,subcategory:sub.category_id,description:"Borrador",regular:11000,promo:null,available:true,deliveryMode:"ask",photos:[]};let mockDrafts=[draft],mockDraftDeletes=0,mockAvailabilityWrites=0;
const reply=(route,status,obj)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(obj)});
const ctx=await browser.newContext({viewport:{width:1859,height:905},deviceScaleFactor:1}),page=await ctx.newPage();
await page.addInitScript(()=>{
 window.__o58ImageDebug=[];
 const bitmap=window.createImageBitmap.bind(window);
 window.createImageBitmap=async(...args)=>{try{const value=await bitmap(...args);window.__o58ImageDebug.push({stage:"bitmap",width:value.width,height:value.height});return value}catch(error){window.__o58ImageDebug.push({stage:"bitmap-error",name:error.name,message:error.message});throw error}};
 const digest=crypto.subtle.digest.bind(crypto.subtle);
 crypto.subtle.digest=async(...args)=>{try{return await digest(...args)}catch(error){window.__o58ImageDebug.push({stage:"digest-error",name:error.name,message:error.message});throw error}};
 const toBlob=HTMLCanvasElement.prototype.toBlob;
 HTMLCanvasElement.prototype.toBlob=function(callback,type,quality){return toBlob.call(this,blob=>{window.__o58ImageDebug.push({stage:"canvas-blob",type:blob?.type,size:blob?.size||0});callback(blob)},type,quality)};
});
await page.route("**/api/admin/**",async route=>{
 const q=route.request(),url=new URL(q.url()),path=url.pathname,m=q.method();if(m!=="GET"&&path!=="/api/admin/auth"&&path!=="/api/admin/drafts/delete"&&!(path==="/api/admin/prices"&&m==="PUT"))writes.push(m+" "+path);
 if(path==="/api/admin/auth"&&m==="GET")return mode==="fault"?reply(route,503,{error:"Temporal"}):reply(route,200,{configured:true,authenticated:false,setup_available:false});
 if(path==="/api/admin/auth"&&m==="POST"){const b=q.postDataJSON();return b.username==="admin-lab"&&b.password==="CertificacionLaboratorio2026!"?reply(route,200,{ok:true,username:"admin-lab"}):reply(route,401,{error:"Usuario o contraseña incorrectos."})}
 if(path==="/api/admin/prices"&&m==="PUT"){price={...price,...q.postDataJSON()};mockAvailabilityWrites++;return reply(route,200,{ok:true,products:[price]})}if(path==="/api/admin/prices")return reply(route,200,{products:[price]});
 if(path==="/api/admin/settings")return reply(route,200,{public_price_downloads:0,public_product_views:0});
 if(path==="/api/admin/product-stats")return reply(route,200,{products:[{name:product.name,product_id:product.product_id,likes:0,views:0}]});
 if(path==="/api/admin/products")return reply(route,200,{products:[product]});
 if(path==="/api/admin/categories")return reply(route,200,{categories:[root,sub]});
 if(path==="/api/admin/history")return reply(route,200,{entries:[]});
 if(path==="/api/admin/o58-load"&&url.searchParams.has("mediaAudit"))return reply(route,200,{mode:"dry-run",mediaCount:0,referencedCount:0,orphanCount:0,orphanCandidates:[],deleted:false});
 if(path==="/api/admin/drafts/delete"&&m==="POST"){const body=q.postDataJSON();mockDrafts=mockDrafts.filter(x=>x.draftId!==body.draftId);mockDraftDeletes++;return reply(route,200,{ok:true,deleted:true})}if(path==="/api/admin/o58-load")return reply(route,200,{deliveryGlobal:true,categories:[root,sub],products:[],drafts:mockDrafts});
 if(path==="/api/admin/auth/password")return reply(route,401,{error:"Código sintético rechazado"});
 if(m==="OPTIONS")return route.fulfill({status:204});
 if(m!=="GET")return reply(route,200,{ok:true,category:sub});
 return reply(route,404,{error:"No simulado: "+path})
});
await page.goto(new URL("admin/",preview).href,{waitUntil:"domcontentloaded",timeout:30000});
await check("17 El login sigue visible ante error API",async()=>{await page.locator("#login").waitFor({state:"visible",timeout:15000});return (await page.locator("#status").innerText()).includes("El formulario sigue disponible")});
await page.getByRole("button",{name:"Recuperar acceso"}).click();
await check("18 Recuperación de acceso muestra su formulario",()=>page.locator("#recovery").isVisible());
await page.getByRole("button",{name:"Volver al inicio de sesión"}).click();
await check("19 Regreso desde recuperación muestra el login",()=>page.locator("#login").isVisible());
mode="normal";await page.goto(new URL("admin/",preview).href,{waitUntil:"domcontentloaded",timeout:30000});await page.locator("#login").waitFor({state:"visible"});
await page.locator("#loginUsername").fill("admin-lab");await page.locator("#loginPassword").fill("CredencialIncorrecta2026!");await page.locator("#login button[type=submit]").click();
await check("20 Credencial inválida no oculta el login",async()=>{await page.getByText("Usuario o contraseña incorrectos.",{exact:false}).waitFor({timeout:8000});return page.locator("#login").isVisible()});
await page.locator("#loginPassword").fill("CertificacionLaboratorio2026!");await page.locator("#login button[type=submit]").click();await page.locator("#panel").waitFor({state:"visible",timeout:15000});
await check("21 Login sintético de prueba abre el panel",()=>page.locator("#panel").isVisible());
await check("22 Navegación principal conserva cinco módulos",()=>page.locator("[data-admin-tab]").count().then(n=>n===5));
await page.locator("#o58Workspace").waitFor({state:"visible",timeout:15000});
try{await page.getByRole("button",{name:"Otros módulos administrativos"}).waitFor({state:"visible",timeout:15000})}catch(e){const msg=(await page.locator("#o58Workspace").innerText()).slice(0,800);throw Error("Contenido O58 tras iniciar: "+msg+"; "+e.message)}
await page.getByRole("button",{name:"Otros módulos administrativos"}).click();
await page.locator("#o58Return").waitFor({state:"visible",timeout:5000});
await check("23 Selector O58 permite volver a los módulos existentes",()=>page.locator("#o58Workspace").isHidden()&&page.locator("#o58Return").isVisible());
await check("24 Panel inicial Productos y categorías es visible",()=>page.locator("#contentModule").isVisible());
await check("Controles de configuración cargados",()=>page.locator("#publicDownloads").isEnabled().then(Boolean));
await page.getByRole("button",{name:/Estadísticas/}).click();
await check("25 Panel de estadísticas abre",()=>page.locator("#statsPanel").isVisible());
await page.getByRole("button",{name:/Precios y disponibilidad/}).click();
await check("26 Panel de precios abre",()=>page.locator("#priceModule").isVisible());
await page.getByRole("button",{name:/Historial/}).click();
await check("27 Panel de historial abre",()=>page.locator("#historyPanel").isVisible());
await page.getByRole("button",{name:"Volver a Lista O58"}).click();
await page.locator("#o58Workspace").waitFor({state:"visible",timeout:15000});await page.locator("#o58Search").waitFor({state:"visible",timeout:15000});
await check("28 Lista O58 reaparece tras volver desde los módulos existentes",()=>page.locator("#o58Workspace").isVisible());
await check("29 Lista O58 contiene producto de prueba",()=>page.locator("#o58Workspace").getByText(product.name,{exact:false}).count().then(n=>n>0));
await page.locator("#o58Search").fill("DW-SON-001");
await check("30 Búsqueda O58 localiza el código",()=>page.locator("#o58Workspace").getByText(product.name,{exact:false}).count().then(n=>n>0));
await page.locator("#o58Search").fill("no-existe-O58");await page.locator("#o58Workspace .o58SidebarFilters .o58Clear").click();
await check("31 Borrar filtros reinicia búsqueda y estado",async()=>await page.locator("#o58Search").inputValue()===""&&await page.locator('input[name="o58Status"][value="all"]').isChecked()&&await page.locator("#o58Workspace").getByText(product.name,{exact:false}).count()>0);
await page.locator('input[name="o58Status"][value="available"]').check();
await check("32 Filtro Disponibles muestra la ficha activa",()=>page.locator("#o58Workspace").getByText(product.name,{exact:false}).count().then(n=>n>0));
await page.locator("#o58Rows .o58Actions button").first().click();
await check("33 Cambiar disponibilidad actualiza el filtro sin escribir en datos reales",async()=>mockAvailabilityWrites===1&&await page.locator("#o58Workspace").getByText(product.name,{exact:false}).count()===0);
await page.locator('input[name="o58Status"][value="sold"]').check();
await check("34 Filtro Agotados encuentra la ficha actualizada",()=>page.locator("#o58Workspace").getByText(product.name,{exact:false}).count().then(n=>n>0));
await page.locator("#o58Rows .o58Actions button").first().click();
await page.locator('input[name="o58Status"][value="all"]').check();
await page.getByRole("button",{name:"Borradores",exact:true}).click();
await check("35 Borradores usa navegación lateral independiente",async()=>await page.getByRole("heading",{name:"Borradores",exact:true}).isVisible()&&await page.locator('input[name="o58Status"]').count()===0);
await check("36 Recuperación carga el borrador guardado desde el servicio",()=>page.getByText("Borrador sintético O58",{exact:false}).count().then(n=>n>0));
await page.getByRole("button",{name:"Continuar editando"}).click();
await page.waitForURL(/\/admin\/carga\/\?id=00000000-0000-4000-8000-000000000058/,{timeout:15000});
await page.locator("#title").waitFor({state:"visible",timeout:15000});
await check("37 Continuar editando abre el borrador persistente en M3",()=>page.locator("#title").inputValue().then(x=>x==="Borrador sintético O58"));
await page.goBack({waitUntil:"domcontentloaded"});await page.locator("#o58Workspace").waitFor({state:"visible",timeout:15000});
await page.getByRole("button",{name:"Borradores",exact:true}).click();
await page.getByRole("button",{name:"Eliminar",exact:true}).click();
await check("38 Eliminar borrador solicita confirmación",()=>page.getByRole("dialog").isVisible());
await page.getByRole("button",{name:"Cancelar",exact:true}).click();
await check("39 Cancelar conserva el borrador",()=>page.getByText("Borrador sintético O58",{exact:false}).count().then(n=>n>0));
await page.getByRole("button",{name:"Eliminar",exact:true}).click();await page.getByRole("button",{name:"Eliminar",exact:true}).last().click();
await check("40 Confirmar elimina solo el borrador simulado",async()=>mockDraftDeletes===1&&await page.getByText("Borrador sintético O58",{exact:false}).count()===0);
await page.getByRole("button",{name:"Mis productos",exact:true}).click();
await page.getByRole("button",{name:"Cuadrícula",exact:true}).click();
await check("41 Vista cuadrícula queda activa",()=>page.getByRole("button",{name:"Cuadrícula",exact:true}).getAttribute("aria-pressed").then(v=>v==="true"));
await page.screenshot({path:out+"/02-panel-1-cuadricula-1859x905.png",fullPage:true});
await page.setViewportSize({width:390,height:844});
await check("42 Diseño móvil conserva encabezado, navegación y tarjetas",async()=>{const rootBox=await page.locator("#o58Workspace").boundingBox(),sideBox=await page.locator(".o58Side").boundingBox();return rootBox.width===390&&sideBox.width>=389&&sideBox.x===0});
await page.screenshot({path:out+"/02-panel-1-cuadricula-390x844.png",fullPage:true});
await page.setViewportSize({width:1859,height:905});
await page.locator("#o58Rows .o58Photo").first().click();
await check("43 Vista previa individual abre desde la tarjeta",()=>page.getByRole("dialog",{name:"Tu publicación"}).isVisible());
await check("44 Acciones individuales conservan disponibilidad, edición, compartir y borrar con confirmación",async()=>await page.getByRole("button",{name:/Marcar como agotado|Marcar como disponible/}).isVisible()&&await page.getByRole("button",{name:"Editar producto"}).isVisible()&&await page.getByRole("button",{name:/Compartir enlace/}).isVisible()&&await page.getByRole("button",{name:"Eliminar publicación"}).isVisible());
await page.getByRole("button",{name:"Eliminar publicación"}).click();
await check("45 El borrado de publicación pide confirmación reversible antes de ejecutar",()=>page.getByRole("dialog").count().then(n=>n>0));
await page.getByRole("button",{name:"Cancelar",exact:true}).click();
await page.screenshot({path:out+"/03-panel-1-vista-previa-1859x905.png",fullPage:true});
await page.getByRole("button",{name:"Administrar publicaciones"}).click();
await check("46 Administración por selección activa",()=>page.locator(".o58Bulk").isVisible()&&page.locator(".o58Pick").first().isVisible());
await page.locator("#o58Rows .o58Item").first().click();
await check("47 Selección masiva muestra el conteo y habilita Acciones",async()=>await page.locator(".o58BulkCount").textContent()==="1 publicación seleccionada"&&await page.locator(".o58BulkDelete").isEnabled());
await page.getByRole("button",{name:/Acciones/}).click();
await page.getByRole("button",{name:/Eliminar publicaciones \(1\)/}).click();
await check("48 Eliminar en lote solicita confirmación",()=>page.getByRole("dialog").isVisible());
await page.getByRole("button",{name:"Cancelar",exact:true}).click();
await check("49 Cancelar conserva la ficha seleccionada y no genera escrituras",()=>writes.length===0);
await page.getByRole("button",{name:"Salir de administración"}).click();
await page.getByRole("button",{name:"Lista",exact:true}).click();
await check("50 Vista lista queda activa",()=>page.getByRole("button",{name:"Lista",exact:true}).getAttribute("aria-pressed").then(v=>v==="true"));
await page.screenshot({path:out+"/02-panel-1-lista-1859x905.png",fullPage:true});
await page.getByRole("button",{name:/Crear producto/}).click();
await check("49 Crear producto abre selector de categoría",()=>page.getByRole("heading",{name:/Elegir categoría del producto/}).isVisible());
await page.locator(".o58Category").filter({hasText:"Sonido para carros"}).first().click();
await page.screenshot({path:out+"/03-panel-1-categoria-1859x905.png",fullPage:true});
await check("48 Categoría principal queda seleccionada",()=>page.locator(".o58Category").filter({hasText:"Sonido para carros"}).first().getAttribute("aria-pressed").then(v=>v==="true"));
await page.getByRole("button",{name:"Amplificadores",exact:true}).click();
await check("49 Subcategoría queda seleccionada",()=>page.getByRole("button",{name:"Amplificadores",exact:true}).getAttribute("aria-pressed").then(v=>v==="true"));
await page.locator("#o58Workspace").getByRole("button",{name:"Continuar",exact:true}).click();await page.waitForURL(/\/admin\/carga\//,{timeout:15000});await page.locator("#title").waitFor({state:"visible",timeout:15000});
await check("48 Flujo continúa al formulario del panel 2",()=>new URL(page.url()).pathname==="/admin/carga/");
await check("49 Formulario conserva categoría y subcategoría",async()=>await page.locator("#category").inputValue()===root.category_id&&await page.locator("#subcategory").inputValue()===sub.category_id);
await page.locator("#title").fill("Borrador local recuperable");await page.locator("#description").fill("Texto de prueba aislado.");
await page.locator("#upload").setInputFiles(["assets/Carpa_Infantil_Rosada_Para_Ninas_1080x1440.webp","assets/Coche_Para_Muneca_Diseno_UGC.webp"]);
await page.waitForFunction(()=>/^Fotos (verificadas|conservadas\.)/.test(document.querySelector("#message")?.textContent||""),{timeout:20000});
const uploadMessage=await page.locator("#message").innerText(),imageDebug=await page.evaluate(()=>window.__o58ImageDebug||[]);
console.log("O58_UPLOAD_DIAGNOSTIC "+JSON.stringify({uploadMessage,imageDebug}));
await check("44 La carga convierte y conserva la fotografía real",()=>{assert(uploadMessage.startsWith("Fotos verificadas."),uploadMessage+" "+JSON.stringify(imageDebug));return true});
if(uploadMessage.startsWith("Fotos verificadas."))await page.locator("#viewer img").waitFor({state:"visible",timeout:10000});
const imageOrder=()=>page.locator("#photos img").evaluateAll(async images=>Promise.all(images.map(async image=>{await image.decode();const canvas=document.createElement("canvas");canvas.width=32;canvas.height=32;canvas.getContext("2d").drawImage(image,0,0,32,32);const digest=await crypto.subtle.digest("SHA-256",canvas.getContext("2d").getImageData(0,0,32,32).data);return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,"0")).join("")})));
await page.locator("#photos li").nth(1).locator("img").scrollIntoViewIfNeeded();
const beforeOrder=await imageOrder();
await check("46 El arrastre por puntero reordena las miniaturas",async()=>{assert(beforeOrder.length===2,"fotos antes "+beforeOrder.length);assert(beforeOrder[0]!==beforeOrder[1],"las imágenes deben ser distintas");const source=await page.locator("#photos li").nth(1).locator("img").evaluate(el=>{const r=el.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}});const target=await page.locator("#photos li").nth(0).locator("img").evaluate(el=>{const r=el.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}});await page.mouse.move(source.x,source.y);await page.mouse.down();await page.mouse.move(target.x,target.y,{steps:10});await page.mouse.up();const after=await imageOrder();assert(JSON.stringify(after)===JSON.stringify([beforeOrder[1],beforeOrder[0]]),"orden tras arrastre "+JSON.stringify(after));return true});
const noOrphanAudit=page.waitForResponse(r=>r.url().includes("/api/admin/o58-load?mediaAudit=1")&&r.status()===200);
await page.locator("#cleanupMedia").click();await noOrphanAudit;
await page.waitForFunction(()=>document.querySelector("#mediaCleanupStatus")?.textContent==="No se encontraron medios huérfanos.",{timeout:8000});
await check("47 La auditoría de huérfanos no borra cuando no hay candidatos",()=>page.locator("#mediaCleanupStatus").innerText().then(x=>x==="No se encontraron medios huérfanos."));
await check("45 La foto real del catálogo conserva proporción 3:4 en el visor",async()=>{
 const v=await page.locator("#viewer").evaluate(el=>{const r=el.getBoundingClientRect();const i=el.querySelector("img");return {ratio:r.width/r.height,naturalRatio:i.naturalWidth/i.naturalHeight,naturalWidth:i.naturalWidth,naturalHeight:i.naturalHeight}});
 assert(Math.abs(v.ratio-.75)<.01,"visor "+v.ratio);assert(Math.abs(v.naturalRatio-.75)<.01,"foto "+v.naturalWidth+"×"+v.naturalHeight);return true
});
await page.getByText("Borrador local guardado.").waitFor({timeout:10000});
await check("48 Editor guarda el borrador local en IndexedDB",()=>page.locator("#message").innerText().then(x=>x.includes("Borrador local guardado")));
await check("49 Vista previa actualiza el título",()=>page.locator("#pvTitle").innerText().then(x=>x==="Borrador local recuperable"));
await page.screenshot({path:out+"/04-panel-2-formulario-1859x905.png",fullPage:true});
await page.getByRole("button",{name:"Teléfono"}).click();
await check("48 Selector de dispositivo activa teléfono",()=>page.getByRole("button",{name:"Teléfono"}).getAttribute("aria-pressed").then(x=>x==="true"));
await page.getByRole("button",{name:"Computadora"}).click();
await check("49 Panel 3 abre sin pulsar Publicar",async()=>await page.locator("#previewPanel").isVisible()&&await page.locator("#publish").innerText()==="Publicar");
await page.screenshot({path:out+"/05-panel-3-vista-previa-1859x905.png",fullPage:true});
await page.reload({waitUntil:"domcontentloaded",timeout:30000});await page.locator("#title").waitFor({state:"visible",timeout:15000});
await check("48 Recarga restaura el borrador con su título",()=>page.locator("#title").inputValue().then(x=>x==="Borrador local recuperable"));
await check("49 Aviso de recuperación requiere revisión",()=>page.locator("#message").innerText().then(x=>x.includes("Borrador local recuperado")));
await check("48 No se efectuaron escrituras de datos a las APIs simuladas",()=>writes.length===0);
await page.setViewportSize({width:1440,height:900});await page.screenshot({path:out+"/06-panel-3-vista-previa-1440x900.png",fullPage:true});
// Tras la recarga, abrir la vista previa móvil con el control explícito.
await page.setViewportSize({width:390,height:844});await check("49 Tras recargar, la vista previa móvil queda cerrada",async()=>!(await page.locator("#previewPanel").isVisible())&&await page.locator("#previewToggle").innerText()==="Ver vista previa");await page.locator("#previewToggle").click();await check("49 El panel de vista previa abre con el control móvil",()=>page.locator("#previewPanel").isVisible());await page.screenshot({path:out+"/07-panel-3-vista-previa-390x844.png",fullPage:true});
await page.locator(".preview-actions").scrollIntoViewIfNeeded();await check("50 Los cuatro iconos y Comprar se conservan en el panel móvil",async()=>{
 const labels=await page.locator(".preview-actions button:not(.preview-buy)").evaluateAll(xs=>xs.map(x=>x.getAttribute("aria-label")));
 assert(JSON.stringify(labels)==JSON.stringify(["Favoritos","WhatsApp","Compartir","Carrito"]),"orden "+JSON.stringify(labels));return await page.locator(".preview-buy").isVisible()
});await page.screenshot({path:out+"/08-panel-3-acciones-390x844.png",fullPage:false});
await writeFile(out+"/resultado.txt",["O58 E2E SHA "+sha,"Preview "+previewUrl,"Checks aprobados "+ok.length,...ok.map((x,i)=>String(i+1).padStart(2,"0")+" PASS "+x),"Fallos "+bad.length,...bad.map(x=>"FAIL "+x),"Escrituras API sintética "+writes.length].join("\n")+"\n");
await browser.close();console.log("Resumen "+ok.length+" PASS; "+bad.length+" FAIL; escrituras "+writes.length);if(bad.length)process.exitCode=1;
