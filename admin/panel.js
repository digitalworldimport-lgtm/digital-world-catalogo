"use strict";
const $=id=>document.getElementById(id);let actor="",rows=[],generation=0;
const photos=new Map(CATALOG.products.map(p=>[p.id,p.image]));
const names=new Map(CATALOG.products.map(p=>[p.id,p.name]));
const fields=[["regular_cents","Precio regular USD"],["promo_cents","Promoción USD"],["wholesale_cents","Mayorista USD"],["wholesale_min_qty","Cantidad mínima"]];
async function adminJson(path,options={},timeoutMs=15000){return DWAdminNetwork.json(path,options,timeoutMs)}
async function api(method,body,path="/api/admin/prices"){const{r,d}=await adminJson(path,{method,credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});if(!r.ok)throw Error(d.error||"Error de conexión");return d}
function notifyCatalogPricesChanged(productId,active){try{const channel=new BroadcastChannel("dw-catalog-prices-v1");channel.postMessage({type:"prices-updated",productId,active});channel.close()}catch{}}
function auditPayload(){const reason=$("changeReason").value.trim();if(actor.length<2)throw Error("Indica quién realiza el cambio.");if(reason.length<3||reason.length>250)throw Error("Indica el motivo (3–250 caracteres).");return{actor,reason}}
function priceAuditPayload(before,after){const manual=$("changeReason").value.trim();if(actor.length<2)throw Error("Indica qui\u00e9n realiza el cambio.");if(manual.length>=3&&manual.length<=250)return{actor,reason:manual};const changed=fields.filter(([key])=>Object.hasOwn(after,key)&&before[key]!==after[key]).map(([,label])=>label);if(Object.hasOwn(after,"promo_active")&&before.promo_active!==after.promo_active)changed.push("promoci\u00f3n");if(Object.hasOwn(after,"active")&&before.active!==after.active)changed.push("disponibilidad "+(after.active===1?"Disponible":"No disponible"));return{actor,reason:("Cambio autom\u00e1tico en panel: "+(changed.join(", ")||"actualizaci\u00f3n comercial")+" ("+(after.product_id||before.product_id||"producto")+").").slice(0,250)}}
function renderHistory(entries){
 const box=$("historyItems");box.replaceChildren();
 const items=Array.isArray(entries)?entries:[];
 if(!items.length){box.textContent="Todavía no hay cambios registrados.";return}
 const table=document.createElement("table"),thead=document.createElement("thead"),head=document.createElement("tr");
 for(const label of ["Fecha","Producto","Responsable","Motivo","Antes","Después"]){const th=document.createElement("th");th.textContent=label;head.append(th)}
 thead.append(head);table.append(thead);
 const tbody=document.createElement("tbody");
 const prices={regular_cents:"Regular",promo_cents:"Promoción",wholesale_cents:"Mayorista",wholesale_min_qty:"Mínimo",promo_active:"Promoción activa",active:"Disponible"};
 const content={name:"Nombre",description:"Descripción",category_id:"Categoría",subcategory_id:"Subcategoría",delivery_text:"Delivery"};
 function summary(value){
  let x=value;if(typeof x==="string"){try{x=JSON.parse(x)}catch{x=null}}
  if(!x||typeof x!=="object"||Array.isArray(x))return "Sin datos";
  const isContent=Object.hasOwn(x,"description")||Object.hasOwn(x,"name"),labels=isContent?content:prices;
  const parts=Object.entries(labels).filter(([k])=>Object.hasOwn(x,k)).map(([k,label])=>label+": "+(x[k]===null?"—":k.endsWith("_cents")?"$"+(Number(x[k])/100).toFixed(2):String(x[k])));
  if(isContent){
   let images=x.images;try{if(!images&&x.gallery_json)images=JSON.parse(x.gallery_json)}catch{}
   if(Array.isArray(images)&&images.length)parts.push("Fotografías: "+images.join(", "));
   else if(x.image_path)parts.push("Fotografía: "+x.image_path);
  }
  return parts.join(" · ")||"Sin datos";
 }
 for(const entry of items){
  const row=entry&&typeof entry==="object"?entry:{},id=row.entity_id||row.product_id||"",tr=document.createElement("tr");
  for(const value of [row.changed_at,names.get(id)||id,row.changed_by||"Administrador",row.change_reason||"Sin motivo",summary(row.before_json),summary(row.after_json)]){
   const td=document.createElement("td");td.textContent=String(value??"");tr.append(td);
  }
  tbody.append(tr);
 }
 table.append(tbody);box.append(table);
}async function loadHistory(){const d=await api("GET",null,"/api/admin/history");renderHistory(d.entries||[])}
function exportPrices(){
 const money=cents=>cents===null||cents===undefined?"":(Number(cents)/100).toFixed(2);
 const quote=value=>'"'+String(value??"").replace(/"/g,'""')+'"';
 const columns=["Código","Precio regular USD","Promoción USD","Promoción activa","Mayorista USD","Cantidad mínima mayorista","Disponible","Actualizado"];
 const lines=[columns,...rows.map(r=>[r.product_id,money(r.regular_cents),money(r.promo_cents),r.promo_active===1?"Sí":"No",money(r.wholesale_cents),r.wholesale_min_qty??"",r.active===1?"Sí":"No",r.updated_at??""])];
 const csv=lines.map(line=>line.map(quote).join(",")).join("\r\n");
 const url=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");a.href=url;a.download="lista-precios-interna-digital-world-import.csv";a.hidden=true;a.setAttribute("aria-hidden","true");document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
async function loadSettings(){const d=await api("GET",null,"/api/admin/settings");$("publicDownloads").checked=d.public_price_downloads===1;$("publicViews").checked=d.public_product_views===1;$("publicDownloads").disabled=false;$("publicViews").disabled=false}
async function saveSetting(control,key){const next=Number(control.checked);control.disabled=true;try{const audit=auditPayload();await api("PUT",{setting_key:key,setting_value:next,...audit},"/api/admin/settings");$("status").textContent="Configuración guardada.";$("changeReason").value=""}catch(e){control.checked=!control.checked;$("status").textContent=e.message}finally{control.disabled=false}}
async function loadStats(){const d=await api("GET",null,"/api/admin/product-stats?sort="+encodeURIComponent($("statsSort").value));const box=$("statsItems");box.replaceChildren();const table=document.createElement("table"),thead=document.createElement("thead"),head=document.createElement("tr");for(const title of ["Producto","Código","Me gusta","Visualizaciones"]){const th=document.createElement("th");th.textContent=title;head.append(th)}thead.append(head);table.append(thead);const tbody=document.createElement("tbody");for(const row of d.products||[]){const tr=document.createElement("tr");for(const value of [row.name,row.product_id,row.likes,row.views]){const td=document.createElement("td");td.textContent=String(value);tr.append(td)}tbody.append(tr)}table.append(tbody);box.append(table)}
function clearPanel(){document.body.classList.remove("admin-authenticated");generation++;actor="";rows=[];$("loginUsername").value="";$("loginPassword").value="";$("rememberSession").checked=false;$("changeReason").value="";$("rotationPassword").value="";$("rotatedRecoveryCode").textContent="";$("rotationComplete").hidden=true;$("rotateRecovery").hidden=false;$("historyPanel").hidden=true;$("historyItems").replaceChildren();$("items").replaceChildren();$("panel").hidden=true;$("accessViews").hidden=false;$("status").textContent="Sesión cerrada."}
async function logout(){const button=$("logout");if(button)button.disabled=true;try{await api("POST",{action:"logout"},"/api/admin/auth");clearPanel();showAccessMode("login")}catch(e){$("status").textContent="No se pudo cerrar la sesión: "+e.message}finally{if(button)button.disabled=false}}
$("logout").onclick=logout;$("exportPrices").onclick=exportPrices;$("publicDownloads").onchange=()=>saveSetting($("publicDownloads"),"public_price_downloads");$("publicViews").onchange=()=>saveSetting($("publicViews"),"public_product_views");$("statsSort").onchange=()=>loadStats().catch(e=>$("status").textContent=e.message);$("refreshStats").onclick=()=>loadStats().catch(e=>$("status").textContent=e.message);$("historyButton").onclick=async()=>{const b=$("historyButton");b.disabled=true;try{await loadHistory();$("historyPanel").hidden=false}catch(e){$("status").textContent=e.message}finally{b.disabled=false}};$("closeHistory").onclick=()=>{$("historyPanel").hidden=true};

$("search").oninput=render;
const groups={"PORT-INT":"DW-REB-","PORT-REA":"DW-REA-"};
function displayRows(){const out=rows.filter(r=>!Object.values(groups).some(p=>r.product_id.startsWith(p)));for(const [id,prefix] of Object.entries(groups)){const variants=rows.filter(r=>r.product_id.startsWith(prefix));if(variants.length)out.unshift({...variants[0],product_id:id,variants})}return out}
function render(){const q=$("search").value.toLowerCase();$("items").replaceChildren();for(const row of displayRows()){const name=names.get(row.product_id)||row.product_id;if(!(name+" "+row.product_id+" "+(row.variants||[]).map(v=>names.get(v.product_id)+" "+v.product_id).join(" ")).toLowerCase().includes(q))continue;const article=document.createElement("article"),h=document.createElement("h2"),form=document.createElement("form"),grid=document.createElement("div"),msg=document.createElement("p");h.textContent=name+" · "+row.product_id;grid.className="fields";msg.className="message";msg.setAttribute("role","status");const inputs={};for(const [key,label] of fields){const l=document.createElement("label"),i=document.createElement("input");l.textContent=label;i.type="number";i.min=key==="wholesale_min_qty"?"1":"0";i.step=key==="wholesale_min_qty"?"1":"0.01";i.value=row[key]===null?"":key==="wholesale_min_qty"?row[key]:(row[key]/100).toFixed(2);inputs[key]=i;l.append(i);grid.append(l)}for(const [key,label] of (row.variants?[["promo_active","Activar promoción"]]:[["active","Disponible"],["promo_active","Activar promoción"]])){const l=document.createElement("label"),i=document.createElement("input");l.className="check";i.type="checkbox";i.checked=row[key]===1;inputs[key]=i;l.append(i,document.createTextNode(label));grid.append(l)}const b=document.createElement("button");b.textContent="Guardar cambios";grid.append(b);form.append(grid);const content=document.createElement("div"),layout=document.createElement("div");layout.className="productLayout";content.className="productDetails";const photo=photos.get(row.product_id);if(photo){const img=document.createElement("img");img.className="productPhoto";img.src="/"+photo.replace(/^\/+/, "");img.alt=name;img.loading="lazy";img.decoding="async";layout.append(img)}content.append(h,form,msg);layout.append(content);article.append(layout);if(row.variants){const warning=document.createElement("p");const keys=[...fields.map(f=>f[0]),"promo_active"];if(row.variants.some(v=>keys.some(k=>v[k]!==row[k])))warning.textContent="Hay precios diferentes entre variantes. Revisa antes de guardar el precio común.";content.append(warning);for(const v of row.variants){const l=document.createElement("label"),i=document.createElement("input"),s=document.createElement("span");l.className="check";i.type="checkbox";i.checked=v.active===1;l.append(i,document.createTextNode(names.get(v.product_id)||v.product_id),s);content.append(l);i.onchange=async()=>{i.disabled=true;try{const audit=priceAuditPayload(v,{product_id:v.product_id,active:Number(i.checked)});await api("PUT",{product_id:v.product_id,active:Number(i.checked),...audit});v.active=Number(i.checked);$("changeReason").value="";s.textContent=v.active===1?"Guardado · Disponible":"Guardado · Oculto";notifyCatalogPricesChanged(v.product_id,v.active)}catch(e){i.checked=v.active===1;s.textContent=e.message}finally{i.disabled=false}}}}$("items").append(article);form.onsubmit=async e=>{e.preventDefault();const g=generation;b.disabled=true;msg.textContent="Guardando…";try{const p={product_id:row.product_id};for(const [key] of fields){const v=inputs[key].value;p[key]=v===""?null:key==="wholesale_min_qty"?Number(v):Math.round(Number(v)*100)}if(inputs.active)p.active=Number(inputs.active.checked);p.promo_active=Number(inputs.promo_active.checked);Object.assign(p,priceAuditPayload(row,p));await api("PUT",p);if(g!==generation)return;if(row.variants){for(const v of row.variants){for(const k of [...fields.map(f=>f[0]),"promo_active"])v[k]=p[k]}}else Object.assign(row,p);notifyCatalogPricesChanged(row.product_id,p.active);msg.textContent=p.active===undefined?"Cambios guardados correctamente.":"Guardado correctamente. "+(p.active===1?"Disponible en el catálogo":"Oculto del catálogo")+"; actualización automática en hasta 60 s.";$("changeReason").value=""}catch(e){if(inputs.active)inputs.active.checked=row.active===1;msg.textContent="No se guardó: "+e.message}finally{b.disabled=false}}}}


function showAccessMode(mode){for(const id of ["sessionChecking","sessionUnavailable","login","setup","setupDisabled","recovery","setupComplete","recoveryComplete"])$(id).hidden=id!==mode}
function togglePassword(button){const input=$(button.dataset.togglePassword);if(!input)return;const showing=input.type==="password";input.type=showing?"text":"password";button.setAttribute("aria-pressed",String(showing));button.setAttribute("aria-label",showing?"Ocultar contraseña":"Mostrar contraseña")}
document.querySelectorAll("[data-toggle-password]").forEach(button=>button.addEventListener("click",()=>togglePassword(button)));
document.querySelectorAll("[data-back-login]").forEach(button=>button.addEventListener("click",()=>{showAccessMode("login");$("status").textContent=""}));
document.querySelectorAll("[data-copy-recovery]").forEach(button=>button.addEventListener("click",async()=>{const code=$(button.dataset.copyTarget)?.textContent||"";try{await navigator.clipboard.writeText(code);$("status").textContent="Código copiado. Guárdalo en un lugar seguro."}catch{$("status").textContent="Selecciona y copia el código para guardarlo de forma segura."}}));
async function openAdminBase(username){actor=username;const d=await api("GET",null,"/api/admin/prices");rows=d.products;$("accessViews").hidden=true;$("panel").hidden=false;$("status").textContent="Sesión: "+actor+" · "+displayRows().length+" productos · "+rows.length+" registros";render();try{await loadSettings();await loadStats()}catch{$("publicDownloads").disabled=true;$("publicViews").disabled=true}}
function redirectEditorAfterLogin(){
 const raw=new URLSearchParams(location.search).get("auth_return");
 const target=globalThis.DWAdminReturnToEditor?.(raw,location.origin);
 if(!target)return false;
 location.replace(target);
 return true;
}
let authAutoRetryCount=0;
async function refreshAdminAuth(){
 $("accessViews").hidden=false;$("panel").hidden=true;showAccessMode("sessionChecking");
 $("status").textContent="Verificando estado del acceso…";
 try{
  const{r,d}=await adminJson("/api/admin/auth",{credentials:"same-origin",cache:"no-store"});
  if(!r.ok)throw Error(d.error||"No se pudo consultar la configuración.");
  if(typeof d?.authenticated!=="boolean")throw Error("El servidor no confirmó el estado de la sesión.");
  if(d.authenticated){authAutoRetryCount=0;if(redirectEditorAfterLogin())return;await openAdmin(d.username);return}
  authAutoRetryCount=0;
  $("accessViews").hidden=false;$("panel").hidden=true;showAccessMode(d.configured?"login":d.setup_available?"setup":"setupDisabled");$("status").textContent=d.configured?"Ingresa con tu usuario y tu contraseña.":d.setup_available?"El acceso del propietario aún no está configurado.":"Alta inicial cerrada. El propietario debe habilitarla mediante el procedimiento seguro."
 }catch(e){
  $("accessViews").hidden=false;$("panel").hidden=true;showAccessMode("sessionUnavailable");
  $("status").textContent=authAutoRetryCount<1?"No se pudo verificar la sesión. No se ha cerrado; reintentando automáticamente…":"No se pudo verificar la sesión. No se ha cerrado; vuelve a intentarlo cuando el servicio responda.";
  if(authAutoRetryCount<1){authAutoRetryCount++;setTimeout(()=>void refreshAdminAuth(),1800)}
 }
}
$("retryAuth").onclick=()=>{authAutoRetryCount=0;$("status").textContent="Volviendo a comprobar la sesión…";void refreshAdminAuth()};
$("login").onsubmit=async e=>{
 e.preventDefault();const username=$("loginUsername").value.trim(),password=$("loginPassword").value;$("loginPassword").value="";$("status").textContent="Verificando acceso…";
  try{const d=await api("POST",{action:"login",username,password,remember:$("rememberSession").checked},"/api/admin/auth");if(redirectEditorAfterLogin())return;await openAdmin(d.username)}catch(error){$("status").textContent=error.message}
};
$("setup").onsubmit=async e=>{
 e.preventDefault();const setup_token=$("setupSecret").value,username=$("setupUsername").value.trim(),password=$("setupPassword").value;$("setupSecret").value="";$("setupPassword").value="";$("status").textContent="Creando acceso…";
 try{const d=await api("POST",{setup_token,username,password},"/api/admin/auth/setup");$("setupRecoveryCode").textContent=d.recovery_code;$("setupUsername").value=d.username;showAccessMode("setupComplete");$("status").textContent="Acceso configurado. Guarda el código de recuperación antes de continuar."}catch(error){$("status").textContent=error.message}
};
$("recovery").onsubmit=async e=>{
 e.preventDefault();const username=$("recoveryUsername").value.trim(),recovery_code=$("recoveryCode").value,new_password=$("recoveryPassword").value;$("recoveryCode").value="";$("recoveryPassword").value="";$("status").textContent="Validando recuperación…";
 try{const d=await api("POST",{action:"recover",username,recovery_code,new_password},"/api/admin/auth/password");$("recoveryCodeDisplay").textContent=d.recovery_code;$("loginUsername").value=d.username;showAccessMode("recoveryComplete");$("status").textContent="Contraseña restablecida. Guarda el nuevo código; el anterior quedó invalidado."}catch(error){$("status").textContent=error.message}
};
$("showRecovery").onclick=()=>{showAccessMode("recovery");$("recoveryUsername").value=$("loginUsername").value;$("status").textContent=""};
$("continueAdmin").onclick=async()=>{const username=$("setupUsername").value;showAccessMode("login");try{await openAdmin(username)}catch(error){$("status").textContent=error.message}};
$("changePassword").onsubmit=async e=>{
 e.preventDefault();const current_password=$("currentPassword").value,new_password=$("newPassword").value;$("currentPassword").value="";$("newPassword").value="";
 try{await api("POST",{action:"change",current_password,new_password},"/api/admin/auth/password");clearPanel();$("accessViews").hidden=false;showAccessMode("login");$("status").textContent="Contraseña cambiada. Inicia sesión nuevamente."}catch(error){$("status").textContent=error.message}
};
$("rotateRecovery").onsubmit=async e=>{
 e.preventDefault();const current_password=$("rotationPassword").value;$("rotationPassword").value="";
 const button=$("rotateRecovery").querySelector('button[type="submit"]');button.disabled=true;
 try{const d=await api("POST",{action:"rotate_recovery",current_password},"/api/admin/auth/password");$("rotatedRecoveryCode").textContent=d.recovery_code;$("rotateRecovery").hidden=true;$("rotationComplete").hidden=false;$("status").textContent="Código anterior invalidado. Guarda el código nuevo de forma segura."}
 catch(error){$("status").textContent=error.message}
 finally{button.disabled=false}
};
$("dismissRotatedCode").onclick=()=>{$("rotatedRecoveryCode").textContent="";$("rotationComplete").hidden=true;$("rotateRecovery").hidden=false;$("status").textContent="Código de recuperación guardado; ya no se muestra."};
refreshAdminAuth();
let contentProducts=[],adminCategories=[],editingProduct=false;
function activeModule(name){const targets={content:["contentModule"],prices:["priceModule"],stats:["statsPanel"],history:["historyPanel"],security:["passwordSettings","recoverySettings"]};for(const id of ["contentModule","priceModule","statsPanel","historyPanel","passwordSettings","recoverySettings"])$(id).hidden=!(targets[name]||[]).includes(id);document.querySelectorAll("[data-admin-tab]").forEach(b=>b.setAttribute("aria-current",String(b.dataset.adminTab===name)))}
document.querySelectorAll("[data-admin-tab]").forEach(b=>b.addEventListener("click",async()=>{const name=b.dataset.adminTab;activeModule(name);if(name==="history"){try{await loadHistory()}catch(e){$("status").textContent=e.message}}}));
function categorySelects(){const roots=adminCategories.filter(c=>!c.parent_id&&c.active===1);$("contentCategory").replaceChildren(...roots.map(c=>new Option(c.label,c.category_id)));const parent=$("categoryParent");parent.replaceChildren(new Option("Categoría principal",""),...roots.map(c=>new Option(c.label,c.category_id)))}
function subcategoryOptions(rootId,selected=""){const el=$("contentSubcategory");el.replaceChildren(new Option("Sin subcategoría",""),...adminCategories.filter(c=>c.parent_id===rootId&&c.active===1).map(c=>new Option(c.label,c.category_id)));el.value=selected}
function renderContentItems(){const box=$("contentProductItems");box.replaceChildren();const q=$("search").value.trim().toLocaleLowerCase();for(const p of contentProducts){const hay=(p.name+" "+p.product_id+" "+(p.category||"")).toLocaleLowerCase();if(q&&!hay.includes(q))continue;const row=document.createElement("div");row.className="contentProductRow";const info=document.createElement("span");info.textContent=p.name+" · "+p.product_id+" · "+(p.category||"Sin categoría");const edit=document.createElement("button");edit.type="button";edit.textContent="Editar contenido";edit.onclick=()=>fillContentProduct(p);row.append(info,edit);box.append(row)}}
function renderCategoryItems(){const box=$("categoryItems");box.replaceChildren();for(const c of adminCategories){const row=document.createElement("div");row.className="categoryRow";const info=document.createElement("span");info.textContent=(c.parent_id?"↳ ":"")+c.label+" · "+(c.active===1?"Activa":"Inactiva")+" · "+c.category_id;const edit=document.createElement("button");edit.type="button";edit.textContent="Editar";edit.onclick=()=>{ $("categoryId").value=c.category_id;$("categoryLabel").value=c.label;$("categoryParent").value=c.parent_id||"";$("categoryParent").disabled=true;$("categorySort").value=c.sort_order;$("categoryActive").checked=c.active===1};row.append(info,edit);box.append(row)}}
async function loadContentManagement(){
 DWAdminNetwork.json("/api/admin/o58-load?status=1",{cache:"no-store"}).then(({r})=>{if(r.ok)$("o58Loader").hidden=false;}).catch(()=>{});
const [p,c]=await Promise.all([api("GET",null,"/api/admin/products"),api("GET",null,"/api/admin/categories")]);contentProducts=(p.products||[]).filter(x=>x.record_type==="product");for(const item of contentProducts){if(item.name)names.set(item.product_id,item.name);if(item.image_path)photos.set(item.product_id,item.image_path)}const groupSelect=$("contentVariantGroup");groupSelect.replaceChildren(new Option("Sin grupo",""),...(p.products||[]).filter(x=>x.record_type==="collection").map(x=>new Option(x.name||x.product_id,x.product_id)));adminCategories=c.categories||[];categorySelects();renderContentItems();renderCategoryItems();render()}
function clearContentProduct(){editingProduct=false;$("contentProductForm").reset();$("contentId").readOnly=false;$("contentVariantOrder").value="0";if(adminCategories.length){$("contentCategory").value=adminCategories.find(c=>!c.parent_id&&c.active===1)?.category_id||"";subcategoryOptions($("contentCategory").value)}$("saveContentProduct").textContent="Crear producto"}
function fillContentProduct(p){editingProduct=true;$("contentId").value=p.product_id;$("contentId").readOnly=true;$("contentName").value=p.name||"";$("contentCategory").value=p.category_id||"";subcategoryOptions(p.category_id,p.subcategory_id||"");$("contentDescription").value=p.description||"";$("contentImage").value=p.image_path||p.image||"";$("contentImages").value=(p.images||[]).join("\n");$("contentSpecs").value=(p.specifications||[]).map(x=>x.label+": "+x.value).join("\n");$("contentSource").value=p.specification_source||"";$("contentDelivery").value=p.delivery_text||p.delivery||"Consultar";$("contentVariantGroup").value=p.variant_group_id||"";$("contentVariantOrder").value=Math.max(0,Number(p.variant_order)||0);$("saveContentProduct").textContent="Guardar cambios";$("contentProductForm").scrollIntoView({behavior:"smooth",block:"start"})}
function productPayload(){const specLines=$("contentSpecs").value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);const specifications=specLines.map(line=>{const i=line.indexOf(":");return i>0?{label:line.slice(0,i).trim(),value:line.slice(i+1).trim()}:{label:"Dato",value:line}});return{product_id:$("contentId").value.trim(),name:$("contentName").value.trim(),category_id:$("contentCategory").value,subcategory_id:$("contentSubcategory").value||null,description:$("contentDescription").value.trim(),image_path:$("contentImage").value.trim(),images:$("contentImages").value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),specifications,specification_source:$("contentSource").value.trim(),delivery_text:$("contentDelivery").value.trim()||"Consultar",variant_group_id:$("contentVariantGroup").value||null,variant_order:Number($("contentVariantOrder").value||0),...auditPayload()}}
async function verifyAssetPaths(paths){for(const path of [...new Set(paths)]){if(!/^assets\/[A-Za-z0-9._/-]{1,240}$/.test(path)||path.includes(".."))throw Error("Usa rutas locales seguras bajo assets/.");const response=await DWAdminNetwork.request("/"+path,{method:"HEAD",cache:"no-store"});if(!response.ok||!response.headers.get("content-type")?.toLowerCase().startsWith("image/"))throw Error("No se encontró una imagen válida para "+path+" ("+response.status+"). Incorpórala por el flujo controlado del laboratorio y vuelve a intentar.")}}
$("contentCategory").addEventListener("change",()=>subcategoryOptions($("contentCategory").value));
$("newContentProduct").addEventListener("click",clearContentProduct);
$("contentProductForm").addEventListener("submit",async e=>{e.preventDefault();const button=$("saveContentProduct");button.disabled=true;try{const payload=productPayload();await verifyAssetPaths([payload.image_path,...payload.images]);const method=editingProduct?"PUT":"POST";await api(method,payload,"/api/admin/products");$("changeReason").value="";$("status").textContent=editingProduct?"Contenido del producto actualizado.":"Producto creado inactivo y sin precios.";await loadContentManagement();await api("GET",null,"/api/admin/prices").then(d=>{rows=d.products;render()});clearContentProduct()}catch(error){$("status").textContent=error.message}finally{button.disabled=false}});
$("categoryForm").addEventListener("submit",async e=>{e.preventDefault();const body={category_id:$("categoryId").value||undefined,label:$("categoryLabel").value.trim(),parent_id:$("categoryId").value?undefined:($("categoryParent").value||null),sort_order:Number($("categorySort").value||0),active:Number($("categoryActive").checked),...auditPayload()};try{await api($("categoryId").value?"PUT":"POST",body,"/api/admin/categories");$("changeReason").value="";$("status").textContent="Categoría guardada.";await loadContentManagement();$("categoryForm").reset();$("categoryId").value="";$("categoryParent").disabled=false;$("categoryActive").checked=true}catch(error){$("status").textContent=error.message}});
$("resetCategory").addEventListener("click",()=>{$("categoryForm").reset();$("categoryId").value="";$("categoryParent").disabled=false;$("categoryActive").checked=true});
$("search").addEventListener("input",renderContentItems);
$("historyButton").addEventListener("click",()=>activeModule("history"));
$("closeHistory").addEventListener("click",()=>activeModule("content"));
$("exportPrices").addEventListener("click",()=>activeModule("prices"));
const adminThemeQuery=matchMedia("(prefers-color-scheme: dark)");function applyAdminTheme(){const preference=localStorage.getItem("dw-admin-theme");const value=["dark","light","system"].includes(preference)?preference:"dark";$("adminTheme").value=value;document.documentElement.dataset.adminTheme=value==="system"?(adminThemeQuery.matches?"dark":"light"):value}applyAdminTheme();adminThemeQuery.addEventListener?.("change",applyAdminTheme);$("adminTheme").addEventListener("change",()=>{try{localStorage.setItem("dw-admin-theme",$("adminTheme").value)}catch{}applyAdminTheme()});
async function openAdmin(username){document.body.classList.add("admin-authenticated");actor=username;const d=await api("GET",null,"/api/admin/prices");rows=d.products;$("accessViews").hidden=true;$("panel").hidden=false;$("status").textContent="Sesión: "+actor+" · "+displayRows().length+" productos · "+rows.length+" registros";render();activeModule("content");try{await Promise.all([loadSettings(),loadStats(),loadContentManagement()])}catch(error){$("status").textContent="Se abrió la administración, pero un módulo no pudo cargarse: "+error.message;$("publicDownloads").disabled=true;$("publicViews").disabled=true}}
