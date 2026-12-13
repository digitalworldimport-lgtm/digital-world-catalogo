import {chromium} from 'playwright-core';
import {mkdir} from 'node:fs/promises';
import {setTimeout as sleep} from 'node:timers/promises';
import assert from 'node:assert/strict';

const repo=process.env.GITHUB_REPOSITORY,sha=process.env.GITHUB_SHA,token=process.env.GITHUB_TOKEN,evidence=process.env.O58_EVIDENCE_DIR||'o58-evidence';
assert(repo&&sha&&token,'Faltan datos del workflow GitHub');
await mkdir(evidence,{recursive:true});
const deadline=Date.now()+600000;let check,previewUrl;
while(Date.now()<deadline){
 const r=await fetch(`https://api.github.com/repos/${repo}/commits/${sha}/check-runs?per_page=100`,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});
 assert(r.ok,'GitHub checks HTTP '+r.status);const j=await r.json();check=(j.check_runs||[]).find(x=>x.name==='Cloudflare Pages: digital-world-catalogo-v2-lab');
 if(check?.status==='completed'){assert.equal(check.head_sha,sha,'Cloudflare desplegó otro SHA');assert.equal(check.conclusion,'success','Cloudflare: '+check.conclusion);previewUrl=String(check.output?.summary||'').match(/https:\/\/[-a-z0-9]+\.digital-world-catalogo-v2-lab\.pages\.dev/i)?.[0];break}
 await sleep(10000)
}
assert(previewUrl,'Cloudflare no confirmó el preview del SHA candidato');
const preview=new URL(previewUrl);assert(preview.hostname.endsWith('.digital-world-catalogo-v2-lab.pages.dev'),'Host fuera del laboratorio');
const [pageResponse,appResponse]=await Promise.all([fetch(new URL('admin/m2/',preview)),fetch(new URL('admin/m2/app.js',preview))]);
assert(pageResponse.ok&&appResponse.ok,'No se sirvieron M2 HTML y JS');
const pageHtml=await pageResponse.text(),appCode=await appResponse.text();
assert(pageHtml.includes('v13-logo.png')&&pageHtml.includes('/admin/m2/app.js'),'M2 no sirve recursos oficiales');
assert(!/Maqueta aislada|const parents=|simulación/.test(appCode),'Se detectó contenido de demostración');
const unauthorized=await fetch(new URL('api/admin/categories',preview),{cache:'no-store'});
assert.equal(unauthorized.status,401,'API de categorías permitió lectura sin sesión');

const roots=[
 {category_id:'cat-munecas',parent_id:null,label:'Muñecas',sort_order:1,active:1},
 {category_id:'cat-otros-juguetes',parent_id:null,label:'Otros juguetes',sort_order:2,active:1},
 {category_id:'cat-sonido-para-carros',parent_id:null,label:'Sonido para carros',sort_order:3,active:1},
 {category_id:'cat-amplificadores-de-casa',parent_id:null,label:'Amplificadores de casa',sort_order:4,active:1}
];
const children=['Reproductores','Reproductor + adaptador de tablero','Cornetas','Medios','Amplificadores','Bajos','Procesadores y accesorios','Combos de sonido'].map((label,i)=>({category_id:'sub-sound-'+(i+1),parent_id:'cat-sonido-para-carros',label,sort_order:i+1,active:1}));
let categories=[...roots,...[
 {category_id:'sub-reborn',parent_id:'cat-munecas',label:'Muñecas Reborn interactivas',sort_order:1,active:1},
 {category_id:'sub-realistas',parent_id:'cat-munecas',label:'Muñecas realistas no interactivas',sort_order:2,active:1},
 ...children
]];
const apiCalls=[];
const context=await (await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-dev-shm-usage']})).newContext({viewport:{width:1861,height:909},deviceScaleFactor:1});
const browser=context.browser();const page=await context.newPage();const pageErrors=[];page.on('pageerror',e=>pageErrors.push(e.message));
const reply=(route,status,data)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
await page.route('**/api/admin/auth',async route=>{if(route.request().method()==='GET')return reply(route,200,{configured:true,authenticated:false,setup_available:false});return reply(route,200,{ok:true})});
await page.goto(new URL('admin/',preview).href,{waitUntil:'domcontentloaded',timeout:30000});
await page.locator('#login').waitFor({state:'visible',timeout:15000});
const headerLayout=await page.evaluate(()=>{const h=document.querySelector('body>header'),a=h.querySelector('a[href="/"]'),t=h.querySelector('h1');return{width:h.getBoundingClientRect().width,left:a.getBoundingClientRect().left,right:a.getBoundingClientRect().right,titleCenter:t.getBoundingClientRect().left+t.getBoundingClientRect().width/2,computedBg:getComputedStyle(document.body).backgroundColor,linkBg:getComputedStyle(a).backgroundColor}});
assert.equal(headerLayout.computedBg,'rgb(13, 15, 18)','No cargó el tema oscuro del acceso');
assert(headerLayout.left>headerLayout.width*.65,'El acceso al catálogo no quedó en el lado derecho');
assert(Math.abs(headerLayout.titleCenter-headerLayout.width/2)<2,'El título del encabezado no quedó centrado');
await page.screenshot({path:evidence+'/admin-inicio-boton-derecha.png',fullPage:true});
await page.route('**/api/admin/o58-load*',route=>reply(route,200,{categories,drafts:[],deliveryGlobal:true,products:[]}));
await page.route('**/api/admin/prices*',route=>reply(route,200,{products:[]}));
await page.route('**/api/admin/products*',route=>reply(route,200,{products:[]}));
await page.route('**/api/admin/categories',async route=>{
 const req=route.request(),method=req.method();let body={};try{body=req.postDataJSON()||{}}catch{}
 apiCalls.push({method,body});
 if(method==='GET')return reply(route,200,{categories});
 if(method==='POST'){const id=(body.parent_id?'sub-':'cat-')+String(body.label).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,35);if(categories.some(x=>x.category_id===id||x.parent_id===(body.parent_id||null)&&x.label.toLowerCase()===body.label.toLowerCase()))return reply(route,409,{error:'Ya existe una categoría con esa etiqueta.'});const c={category_id:id,parent_id:body.parent_id||null,label:body.label,sort_order:body.sort_order||99,active:1};categories.push(c);return reply(route,201,{ok:true,category:c})}
 if(method==='PUT'){const c=categories.find(x=>x.category_id===body.category_id);if(!c)return reply(route,404,{error:'Categoría no encontrada.'});Object.assign(c,{label:body.label,sort_order:body.sort_order,active:body.active});return reply(route,200,{ok:true,category:c})}
 if(method==='DELETE'){const c=categories.find(x=>x.category_id===body.category_id);if(categories.some(x=>x.parent_id===c?.category_id))return reply(route,409,{error:'No se puede eliminar: primero mueve o elimina las subcategorías dependientes.'});categories=categories.filter(x=>x.category_id!==body.category_id);return reply(route,200,{ok:true,deleted:body.category_id})}
 return reply(route,405,{error:'Método no permitido'});
});
await page.goto(new URL('admin/m2/',preview).href,{waitUntil:'domcontentloaded',timeout:30000});
await page.locator('#stageTitle').waitFor({state:'visible',timeout:15000});
assert.equal(await page.locator('.card-wrap').count(),4,'El inicio debe mostrar cuatro categorías raíz');
const rootBox=await page.locator('.card-wrap').first().boundingBox();assert.equal(rootBox.width,170);assert.equal(rootBox.height,225);
await page.screenshot({path:evidence+'/m2-b04-desktop-categorias.png',fullPage:true});
await page.locator('.card').filter({hasText:'Sonido para carros'}).click();
assert.equal(await page.locator('.card-wrap').count(),8,'Sonido para carros debe mostrar ocho subcategorías');
const positions=await page.locator('.card-wrap').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}}));
assert(positions.every(x=>x.w===170&&x.h===225),'Dimensiones B04 de escritorio incorrectas');
assert.equal(positions.filter(x=>Math.abs(x.y-positions[0].y)<2).length,4,'La primera fila debe tener cuatro tarjetas');
await page.screenshot({path:evidence+'/m2-b04-desktop-subcategorias.png',fullPage:true});
const more=page.locator('.card-more').first();await more.click();assert.equal(await page.locator('#cardMenu').isHidden(),false,'Menú contextual no abrió');await page.keyboard.press('Escape');assert.equal(await page.locator('#cardMenu').isHidden(),true,'Escape no cerró menú');
await more.click();await page.locator('#stageTitle').click();assert.equal(await page.locator('#cardMenu').isHidden(),true,'Click fuera no cerró menú');
await page.locator('.card').filter({hasText:'Reproductores'}).click();
await page.waitForURL(url=>url.pathname==='/admin/carga/'&&url.searchParams.get('category')==='cat-sonido-para-carros'&&url.searchParams.get('subcategory')==='sub-sound-1'&&url.searchParams.get('m2')==='1', {timeout:15000});
await page.locator('#title').waitFor({state:'visible',timeout:15000});
assert.equal(await page.locator('#category').inputValue(),'cat-sonido-para-carros','M3 no cargó la categoría seleccionada');
assert.equal(await page.locator('#subcategory').inputValue(),'sub-sound-1','M3 no cargó la subcategoría seleccionada');
await page.screenshot({path:evidence+'/m3-integrado-desde-m2.png',fullPage:false});
await page.locator('#closeEditor').click();
await page.waitForURL(url=>url.pathname==='/admin/m2/',{timeout:15000});
await page.locator('#stageTitle').waitFor({state:'visible',timeout:15000});
assert.match(await page.locator('#stageTitle').textContent(),/Sonido para carros/,'El retorno no restauró el panel de categorías');

await page.locator('#levelBack').click();
await page.locator('#addCat').click();await page.locator('#name').fill('Categoría QA temporal');await page.locator('#edit button[type=submit]').click();
const created=categories.find(x=>x.label==='Categoría QA temporal');assert(created,'POST no creó categoría');assert(apiCalls.some(x=>x.method==='POST'),'La UI no envió POST');
await page.locator('.card-more[aria-label="Opciones de Categoría QA temporal"]').click();await page.locator('.menu-action').filter({hasText:'Editar'}).click();await page.locator('#name').fill('Categoría QA editada');await page.locator('#edit button[type=submit]').click();assert(categories.some(x=>x.label==='Categoría QA editada'),'PUT no actualizó categoría');
await page.locator('.card-more[aria-label="Opciones de Categoría QA editada"]').click();await page.locator('.menu-action').filter({hasText:'Pausar'}).click();assert.equal(categories.find(x=>x.category_id===created.category_id).active,0,'PUT no pausó categoría');
await page.locator('#pausedNav').click();await page.locator('.card-more[aria-label="Opciones de Categoría QA editada"]').click();await page.locator('.menu-action').filter({hasText:'Reactivar'}).click();assert.equal(categories.find(x=>x.category_id===created.category_id).active,1,'PUT no reactivó categoría');await page.locator('#selectNav').click();
await page.locator('.card-more[aria-label="Opciones de Categoría QA editada"]').click();await page.locator('.menu-action').filter({hasText:'Eliminar'}).click();await page.locator('#deleteYes').click();assert(!categories.some(x=>x.category_id===created.category_id),'DELETE no eliminó categoría vacía');
await page.locator('#selectNav').click();await page.locator('.card-more[aria-label="Opciones de Sonido para carros"]').click();await page.locator('.menu-action').filter({hasText:'Eliminar'}).click();await page.locator('#deleteYes').click();assert(await page.locator('#confirmDelete').isVisible(),'La dependencia debía impedir eliminar la categoría padre');
assert(categories.some(x=>x.category_id==='cat-sonido-para-carros'),'La categoría padre se eliminó con cascada');

await page.setViewportSize({width:390,height:844});await page.goto(new URL('admin/m2/',preview).href,{waitUntil:'domcontentloaded'});await page.locator('#stageTitle').waitFor();await page.locator('.card').filter({hasText:'Sonido para carros'}).click();
const mobile=await page.locator('.card-wrap').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}}));assert(mobile.length===8&&mobile.every(x=>x.w<=155&&x.h===165),'La adaptación móvil no respeta B04');
assert.equal(mobile.filter(x=>Math.abs(x.y-mobile[0].y)<2).length,2,'Móvil debe mostrar dos columnas');
await page.screenshot({path:evidence+'/m2-b04-mobile-subcategorias.png',fullPage:true});
assert.deepEqual(pageErrors,[],'Errores JS: '+pageErrors.join(' | '));
assert(apiCalls.some(x=>x.method==='PUT')&&apiCalls.some(x=>x.method==='DELETE'),'No se ejercitaron las funciones de persistencia de categorías');
await browser.close();
console.log(JSON.stringify({previewUrl,sha,checks:15,evidence:['admin-inicio-boton-derecha.png','m2-b04-desktop-categorias.png','m2-b04-desktop-subcategorias.png','m2-b04-mobile-subcategorias.png'],apiMethods:[...new Set(apiCalls.map(x=>x.method))]},null,2));
