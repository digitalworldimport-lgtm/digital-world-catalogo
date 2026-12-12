import { chromium } from "playwright-core";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

const repo=process.env.GITHUB_REPOSITORY,sha=process.env.GITHUB_SHA,token=process.env.GITHUB_TOKEN;
const pass=[],fail=[];
const assert=(value,message)=>{if(!value)throw Error(message)};
async function check(name,fn){try{await fn();pass.push(name);console.log("PASS "+name)}catch(error){fail.push(name+": "+error.message);console.error("FAIL "+name+" — "+error.message)}}
let run,previewUrl;
const deadline=Date.now()+600000;
while(Date.now()<deadline){
 const response=await fetch(`https://api.github.com/repos/${repo}/commits/${sha}/check-runs?per_page=100`,{headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json"},signal:AbortSignal.timeout(15000)});
 assert(response.ok,"GitHub checks HTTP "+response.status);
 const data=await response.json();run=(data.check_runs||[]).find(x=>x.name==="Cloudflare Pages: digital-world-catalogo-v2-lab");
 if(run?.status==="completed"){assert(run.head_sha===sha,"Cloudflare desplegó otro SHA");assert(run.conclusion==="success","Cloudflare: "+run.conclusion);previewUrl=String(run.output?.summary||"").match(/https:\/\/[-a-z0-9]+\.digital-world-catalogo-v2-lab\.pages\.dev/i)?.[0];break}
 await sleep(10000)
}
assert(previewUrl,"Cloudflare no confirmó el preview del SHA");
const preview=new URL(previewUrl);
assert(preview.hostname.endsWith(".digital-world-catalogo-v2-lab.pages.dev"),"El host no es el laboratorio");
await check("El preview coincide con el SHA aislado",()=>assert(run.head_sha===sha&&run.conclusion==="success","Despliegue no verificado"));
const htmlResponse=await fetch(new URL("admin/",preview));
const html=await htmlResponse.text();
await check("El administrador referencia los activos B07",()=>assert(htmlResponse.ok&&html.includes("o58-b07-2")&&html.includes("o58-workspace.js"),"HTML/versión de activos no coincide"));
for(const [url,path] of [["admin/o58-workspace.js?v=o58-b07-2","admin/o58-workspace.js"],["admin/o58-workspace.css?v=o58-b07-2","admin/o58-workspace.css"]]){
 await check("Activo B07 servido igual al commit: "+path,async()=>{
  const response=await fetch(new URL(url,preview));assert(response.ok,"HTTP "+response.status);
  const digest=createHash("sha256").update(Buffer.from(await response.arrayBuffer())).digest("hex");
  const expected=createHash("sha256").update(await readFile(path)).digest("hex");assert(digest===expected,"SHA distinto al commit")
 })
}
const unauthorized=await fetch(new URL("api/admin/drafts/delete",preview),{method:"POST",headers:{"Content-Type":"application/json","Origin":preview.origin},body:JSON.stringify({draftId:"00000000-0000-4000-8000-000000000058"})});
await check("La eliminación de borradores rechaza solicitudes sin sesión",()=>assert(unauthorized.status===401,"HTTP "+unauthorized.status));

const rootCategory={category_id:"cat-sonido",parent_id:null,label:"Sonido para carros",sort_order:1,active:1};
const subCategory={category_id:"sub-amplificadores",parent_id:rootCategory.category_id,label:"Amplificadores",sort_order:1,active:1};
const product={product_id:"DW-SON-001",record_type:"product",name:"Amplificador prueba O58",category_id:rootCategory.category_id,subcategory_id:subCategory.category_id,description:"Dato sintético",image_path:"assets/logo-oficial.png",images:["assets/logo-oficial.png"],specifications:[],active:1,brand:"DW",model:"TEST-001",published_at:"2026-12-11T12:00:00Z"};
const product2={...product,product_id:"DW-SON-002",name:"Amplificador de prueba 2",active:0,published_at:"2026-12-10T12:00:00Z"};
const price={product_id:product.product_id,regular_cents:12000,promo_cents:10000,promo_active:1,active:1};
const price2={product_id:product2.product_id,regular_cents:9000,promo_cents:null,promo_active:0,active:0};
const draft={draftId:"00000000-0000-4000-8000-000000000058",title:"Borrador sintético O58",code:"DW-SON-058",category:rootCategory.category_id,subcategory:subCategory.category_id,description:"Borrador",regular:11000,promo:null,available:true,deliveryMode:"ask",photos:[]};
let drafts=[draft],availabilityWrites=0,draftDeletes=0,settingsWrites=0,mockAuthenticated=false;
const reply=(route,status,data)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(data)});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||"/usr/bin/google-chrome",args:["--no-sandbox","--disable-dev-shm-usage"]});
const context=await browser.newContext({viewport:{width:1852,height:895},deviceScaleFactor:1});
const page=await context.newPage();
const errors=[],resourceFailures=[];page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error"&&!m.text().includes("Failed to load resource"))errors.push(m.text())});page.on("response",r=>{if(r.status()>=400)resourceFailures.push({status:r.status(),url:r.url()})});
const chooseRadio=async(name,value)=>{const target=page.locator("label.o58FilterChoice").filter({has:page.locator(`input[name="${name}"][value="${value}"]`)});if(!await target.isVisible()){const group=page.locator(".o58FilterGroup").filter({has:page.locator(`input[name="${name}"][value="${value}"]`)});await group.locator("summary").click()}const input=target.locator("input");if(!await input.isChecked())await input.check();assert(await input.isChecked(),`radio ${name}=${value} no quedó seleccionado`)};
await page.route("**/assets/logo-oficial.png",route=>route.fulfill({status:200,contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="#1877f2"/></svg>'}));
await page.route("**/api/admin/**",async route=>{
 const request=route.request(),url=new URL(request.url()),path=url.pathname,method=request.method();
 if(path==="/api/admin/auth"&&method==="GET")return reply(route,200,{configured:true,authenticated:mockAuthenticated,setup_available:false});
 if(path==="/api/admin/auth"&&method==="POST"){mockAuthenticated=true;return reply(route,200,{ok:true,username:"admin-lab"})}
 if(path==="/api/admin/products")return reply(route,200,{products:[product,product2]});
 if(path==="/api/admin/prices"&&method==="PUT"){
  const body=request.postDataJSON();if(body.product_id===product.product_id)Object.assign(price,body);if(body.product_id===product2.product_id)Object.assign(price2,body);availabilityWrites++;return reply(route,200,{ok:true})
 }
 if(path==="/api/admin/prices")return reply(route,200,{products:[price,price2]});
 if(path==="/api/admin/categories")return reply(route,200,{categories:[rootCategory,subCategory]});
 if(path==="/api/admin/o58-load"&&method==="PUT"){settingsWrites++;return reply(route,200,{ok:true,deliveryGlobal:request.postDataJSON().deliveryGlobal})}
 if(path==="/api/admin/o58-load")return reply(route,200,{deliveryGlobal:true,categories:[rootCategory,subCategory],products:[],drafts});
 if(path==="/api/admin/settings"&&method==="GET")return reply(route,200,{deliveryGlobal:true});
 if(path==="/api/admin/product-stats"&&method==="GET")return reply(route,200,{products:[],stats:[]});
 if(path==="/api/admin/drafts/delete"&&method==="POST"){drafts=drafts.filter(x=>x.draftId!==request.postDataJSON().draftId);draftDeletes++;return reply(route,200,{ok:true,deleted:true})}
 if(method==="OPTIONS")return route.fulfill({status:204});
 if(method!=="GET")return reply(route,200,{ok:true});
 return reply(route,404,{error:"No simulado: "+path})
});
await page.goto(new URL("admin/",preview).href,{waitUntil:"domcontentloaded",timeout:30000});
await page.locator("#login").waitFor({state:"visible",timeout:15000});
await page.locator("#loginUsername").fill("admin-lab");await page.locator("#loginPassword").fill("CertificacionLaboratorio2026!");
await page.locator("#login button[type=submit]").click();
await page.locator("#o58Workspace").waitFor({state:"visible",timeout:15000});
await page.locator("#o58Search").waitFor({state:"visible",timeout:10000});
await check("B07 conserva dimensiones de escritorio 1852×895",async()=>{
 const g=await page.evaluate(()=>({w:innerWidth,h:innerHeight,header:document.querySelector(".o58Header").getBoundingClientRect().height,side:document.querySelector(".o58Side").getBoundingClientRect().width,main:document.querySelector(".o58Main").getBoundingClientRect().width,bar:document.querySelector(".o58Top").getBoundingClientRect().width,barHeight:document.querySelector(".o58Top").getBoundingClientRect().height,search:document.querySelector(".o58Search").getBoundingClientRect().width,cols:getComputedStyle(document.querySelector("#o58Rows")).gridTemplateColumns}));
 assert(g.w===1852&&g.h===895&&g.header===65,"Resolución/encabezado "+JSON.stringify(g));
 assert(Math.abs(g.side-403.93)<1,"Ancho lateral "+g.side);assert(g.bar===898&&g.barHeight===67&&g.search===341,"Dimensiones de barra "+JSON.stringify(g))
});
await check("Orden y controles laterales coinciden con B07",async()=>{
 const labels=await page.locator(".o58Nav > button,.o58Nav > details > summary").evaluateAll(xs=>xs.map(x=>x.innerText.trim()));
 assert(JSON.stringify(labels)===JSON.stringify(["Mis productos","Borradores","Configuración general","Otros módulos administrativos","Cerrar sesión"]),JSON.stringify(labels))
});
await check("Configuración general conserva el control de delivery",async()=>{
 await page.locator(".o58Config summary").click();await page.locator(".o58GlobalDelivery input").uncheck();await page.locator(".o58GlobalDelivery input").check();
 assert(settingsWrites===2,"cambios de delivery no llegaron al servicio");await page.locator(".o58Config summary").click()
});
await check("Vista inicial y controles coinciden con B07",async()=>{
 assert(await page.getByRole("button",{name:"Lista",exact:true}).getAttribute("aria-pressed")==="true","lista inicial no activa");
 assert(await page.getByRole("button",{name:"Cuadrícula",exact:true}).getAttribute("aria-pressed")==="false","cuadrícula inicial activa");
 assert(await page.locator('input[name="o58Status"]').count()===3,"filtro de estado incorrecto");
 assert(await page.locator('input[name="o58Status"][value="drafts"]').count()===0,"borradores dentro del filtro")
});
await check("Búsqueda, filtros, orden y limpieza operan",async()=>{
 await page.locator("#o58Search").fill("DW-SON-001");assert(await page.getByText(product.name,{exact:false}).count()>0,"búsqueda por código");
 await page.locator("#o58Search").fill("no-existe");assert(await page.locator("#o58Rows .o58Item").count()===0,"búsqueda vacía");
 await page.locator(".o58SidebarFilters .o58Clear").click();assert(await page.locator("#o58Search").inputValue()==="","limpieza búsqueda");
 await chooseRadio("o58Status","available");await page.waitForFunction(()=>document.querySelector('input[name="o58Status"][value="available"]')?.checked,{timeout:5000});const shown=await page.locator("#o58Rows .o58Item").evaluateAll(xs=>xs.map(x=>({code:x.querySelector(".o58Meta")?.textContent,state:x.querySelectorAll(".o58Meta")[2]?.textContent})));assert(shown.some(x=>x.code===product.product_id),"filtro disponible no muestra producto: "+JSON.stringify(shown));assert(!shown.some(x=>x.code===product2.product_id),"agotado aparece como disponible: "+JSON.stringify(shown));
 await chooseRadio("o58Status","sold");assert(await page.getByText(product2.name,{exact:false}).count()>0,"filtro agotado");
 await chooseRadio("o58Sort","name");assert(await page.locator("#o58Rows .o58Item").first().innerText().then(x=>x.includes("Amplificador de prueba 2")),"orden A-Z");
 await page.locator(".o58SidebarFilters .o58Clear").click();assert(await page.locator('input[name="o58Status"][value="all"]').isChecked(),"borrar no restableció estado")
});
await check("Disponibilidad actualiza servicio y filtros",async()=>{
 await chooseRadio("o58Status","available");
 await page.locator("#o58Rows .o58Actions button").first().click();
 await page.waitForFunction(()=>document.querySelectorAll("#o58Rows .o58Item").length===0,{timeout:8000});assert(availabilityWrites===1,"PUT de disponibilidad no ejecutado")
});
await check("Vista de cuadrícula y selección masiva funcionan",async()=>{
 await chooseRadio("o58Status","all");await page.getByRole("button",{name:"Cuadrícula"}).click();
 const columns=await page.locator("#o58Rows").evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(" ").length);assert(columns===5,"columnas escritorio "+columns);
 await page.getByRole("button",{name:"Administrar publicaciones"}).click();
 await page.locator("#o58Rows .o58Item").first().click();assert((await page.locator(".o58BulkCount").textContent()).includes("1"),"selección no contabilizada");
 await page.getByRole("button",{name:"Acciones"}).click();await page.getByRole("button",{name:/Eliminar publicaciones \(1\)/}).click();
 assert(await page.getByRole("dialog").isVisible(),"falta confirmación");await page.getByRole("button",{name:"Cancelar"}).click();
 await page.getByRole("button",{name:"Seleccionar todas"}).click();assert((await page.locator(".o58BulkCount").textContent()).includes("2"),"selección total");
 await page.getByRole("button",{name:"Desmarcar todas"}).click();assert((await page.locator(".o58BulkCount").textContent()).startsWith("0"),"desmarcar todas");
 await page.getByRole("button",{name:"Salir de administración"}).click()
});
await check("Vista previa individual conserva edición, duplicación, estado, compartir y borrado con confirmación",async()=>{
 await page.locator("#o58Rows .o58Photo").first().click();assert(await page.getByRole("dialog",{name:"Tu publicación"}).isVisible(),"modal no abre");
 for(const name of ["Editar producto","Duplicar ficha","Eliminar publicación"])assert(await page.getByRole("button",{name,exact:true}).isVisible(),name+" falta");
 assert(await page.getByRole("button",{name:/Compartir enlace/}).isVisible(),"compartir falta");
 await page.getByRole("button",{name:"Eliminar publicación"}).click();assert(await page.getByRole("dialog").count()===1,"confirmación no aparece");
 await page.getByRole("button",{name:"Cancelar"}).click()
});
await check("Navegación de borradores y reapertura conservan estado",async()=>{
 await page.getByRole("button",{name:"Borradores"}).click();
 assert(await page.getByRole("heading",{name:"Borradores",exact:true}).isVisible(),"encabezado");
 assert(await page.locator('input[name="o58Status"]').count()===0,"filtro de estados visible en borradores");
 assert(await page.getByText(draft.title,{exact:false}).count()>0,"borrador no recuperado");
 await page.getByRole("button",{name:"Continuar editando"}).click();
 await page.waitForURL(new RegExp("/admin/carga/\\?id="+draft.draftId),{timeout:15000});
 await page.locator("#title").waitFor({state:"visible",timeout:15000});
 assert(await page.locator("#title").inputValue()===draft.title,"no precargó borrador")
});
await page.goto(new URL("admin/",preview).href,{waitUntil:"domcontentloaded",timeout:30000});await page.locator("#o58Workspace").waitFor({state:"visible",timeout:15000});
await page.getByRole("button",{name:"Mis productos",exact:true}).click();
const desktopList=page.getByRole("button",{name:"Lista",exact:true});if(await desktopList.getAttribute("aria-pressed")!=="true")await desktopList.click();
await check("Los botones quedan anclados al pie de cada tarjeta",async()=>{
 const rows=await page.locator("#o58Rows .o58Item").evaluateAll(cards=>cards.map(card=>{const info=card.querySelector(".o58Info"),actions=card.querySelector(".o58Actions"),r=card.getBoundingClientRect(),a=actions?.getBoundingClientRect();return{inside:!!info&&info.contains(actions),bottom:r.bottom-a?.bottom,next:card.nextElementSibling?.getBoundingClientRect().top,actionsBottom:a?.bottom}}));
 assert(rows.length>=2,"faltan tarjetas de prueba");
 for(let i=0;i<rows.length;i++){const r=rows[i];assert(r.inside,"acciones separadas del contenido de su tarjeta");assert(r.bottom>=10&&r.bottom<=18,"separación inferior incorrecta; geometría="+JSON.stringify(rows));if(r.next!==undefined)assert(r.actionsBottom<=r.next,"acciones invaden la tarjeta siguiente")}
});
await page.getByRole("button",{name:"Borradores"}).click();
await check("Borrar borrador pide confirmación y cancelar conserva",async()=>{
 await page.getByRole("button",{name:"Eliminar",exact:true}).click();assert(await page.getByRole("dialog").isVisible(),"sin diálogo");
 await page.getByRole("button",{name:"Cancelar"}).click();assert(await page.getByText(draft.title,{exact:false}).count()>0,"cancelar eliminó")
});
await check("Confirmar elimina solo el borrador sintético",async()=>{
 await page.getByRole("button",{name:"Eliminar",exact:true}).click();await page.getByRole("button",{name:"Eliminar",exact:true}).last().click();
 await page.waitForFunction(()=>document.querySelector("#o58Rows")?.textContent.includes("No hay borradores"),{timeout:8000});
 assert(draftDeletes===1&&drafts.length===0,"delete endpoint no ejecutado")
});
await check("Distribución móvil de B07 conserva encabezado y dos columnas",async()=>{
 await page.getByRole("button",{name:"Mis productos"}).click();await page.getByRole("button",{name:"Cuadrícula"}).click();
 await page.setViewportSize({width:390,height:844});
 const g=await page.evaluate(()=>({header:document.querySelector(".o58Header").getBoundingClientRect().height,side:document.querySelector(".o58Side").getBoundingClientRect(),search:document.querySelector(".o58Search").getBoundingClientRect().width,cols:getComputedStyle(document.querySelector("#o58Rows")).gridTemplateColumns.split(" ").length,root:document.querySelector("#o58Workspace").getBoundingClientRect()}));
 assert(g.header===65&&g.side.width>=389&&g.side.x===0&&g.cols===2&&g.search>200&&g.search<=341,"geometría móvil "+JSON.stringify(g));
 await page.getByRole("button",{name:"Lista",exact:true}).click();
 const cards=await page.locator("#o58Rows .o58Item").evaluateAll(xs=>xs.map(card=>{const info=card.querySelector(".o58Info"),actions=card.querySelector(".o58Actions"),r=card.getBoundingClientRect(),a=actions?.getBoundingClientRect();return{inside:!!info&&info.contains(actions),bottom:r.bottom-a?.bottom,next:card.nextElementSibling?.getBoundingClientRect().top,actionsBottom:a?.bottom}}));
 assert(cards.length>=2,"faltan tarjetas en lista móvil");
 for(let i=0;i<cards.length;i++){const r=cards[i];assert(r.inside,"acciones separadas del contenido en móvil");assert(r.bottom>=10&&r.bottom<=18,"margen inferior móvil incorrecto: "+r.bottom);if(r.next!==undefined)assert(r.actionsBottom<=r.next,"botones invaden tarjeta siguiente en móvil")}
});
await check("Sin errores JavaScript ni respuestas HTTP fallidas",()=>assert(errors.length===0&&resourceFailures.length===0,JSON.stringify({errors,resourceFailures})));
await browser.close();
console.log(JSON.stringify({sha,previewUrl,passed:pass.length,failed:fail.length,checks:pass,fail,resourceFailures}));
if(fail.length)process.exitCode=1;
