(()=>{"use strict";
const $=id=>document.getElementById(id),root=document.createElement("div");root.id="o58Workspace";root.hidden=true;document.body.append(root);
const returnBtn=document.createElement("button");returnBtn.id="o58Return";returnBtn.textContent="Volver a Lista O58";returnBtn.hidden=true;document.body.append(returnBtn);
let all=[],categories=[],prices=new Map(),drafts=[],view="grid",status="all",query="",selectedCategory=undefined,selectedSubcategory=null,categoryPage=false,loading=false,suspended=false,deliveryGlobal=true,visibleRows=0,filteredRows=[],manageMode=false,modal=null,sortOrder="newest",draftPage=false,savedProductQuery="",selectedProductIds=new Set();
const pageSize=40;
const iconsByCategory=[[/muñec/i,"🧸"],[/juguet/i,"🪀"],[/sonido|audio|carro/i,"🔊"],[/amplificador/i,"🎚️"],[/c[aá]mara|seguridad/i,"📷"],[/electr[oó]nic/i,"📱"]];
returnBtn.onclick=()=>{suspended=false;returnBtn.hidden=true;root.hidden=false;void load()};
async function api(path,method="GET",body){const{r,d}=await DWAdminNetwork.json(path,{method,credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});if(!r.ok)throw Error(d.error||"No se pudo completar la operación.");return d}
function saveState(){try{sessionStorage.setItem("o58-list-state",JSON.stringify({status,query,view,draftPage,savedProductQuery,scroll:document.querySelector(".o58Main")?.scrollTop||0,sortOrder}))}catch{}}
function restoreState(){try{const s=JSON.parse(sessionStorage.getItem("o58-list-state")||"{}");status=["all","available","sold"].includes(s.status)?s.status:"all";draftPage=s.draftPage===true;savedProductQuery=typeof s.savedProductQuery==="string"?s.savedProductQuery:"";query=typeof s.query==="string"?s.query:"";view=s.view==="grid"?"grid":"list";sortOrder=s.sortOrder==="name"?"name":"newest"}catch{}}
function button(text,cls,fn){const b=document.createElement("button");b.type="button";b.textContent=text;if(cls)b.className=cls;b.onclick=fn;return b}
function setMessage(text){const el=root.querySelector(".o58Count");if(el)el.textContent=text}
async function load(){if(loading)return;loading=true;try{const [p,c,r,d]=await Promise.all([api("/api/admin/products"),api("/api/admin/categories"),api("/api/admin/prices"),api("/api/admin/o58-load")]);const priceRows=r.products||[];all=(p.products||[]).filter(x=>x.record_type==="product").map(x=>({...x,...(priceRows.find(y=>y.product_id===x.product_id)||{})}));categories=c.categories||[];prices=new Map(priceRows.map(x=>[x.product_id,x]));drafts=d.drafts||[];deliveryGlobal=d.deliveryGlobal;draw()}catch(e){root.replaceChildren();const main=document.createElement("main");main.className="o58Main";const empty=document.createElement("p");empty.className="o58Empty";empty.textContent="No se pudo cargar la administración: "+e.message;main.append(empty);root.append(main)}finally{loading=false}}
function shell(){
 root.replaceChildren();root.classList.toggle("grid",view==="grid"&&!draftPage);root.classList.toggle("drafts",draftPage);root.classList.toggle("managing",manageMode);
 const header=document.createElement("header");header.className="o58Header";
 const logo=document.createElement("img");logo.src="/assets/logo-oficial.png";logo.alt="Digital World Import";
 const label=document.createElement("span");label.textContent="Administración";header.append(logo,label);
 const side=document.createElement("aside");side.className="o58Side";side.append(button("‹ Administración","o58Back",()=>{location.href="/"}));
 const h=document.createElement("h1");h.className="o58Title";h.textContent="Digital World Import";side.append(h,button("＋ Crear producto","o58Create",()=>{categoryPage=true;selectedCategory=undefined;selectedSubcategory=null;draw()}));
 const nav=document.createElement("nav");nav.className="o58Nav";nav.setAttribute("aria-label","Catálogo");
 const products=button("Mis productos","o58NavButton",()=>{draftPage=false;query=savedProductQuery;manageMode=false;selectedProductIds.clear();draw()});products.classList.toggle("selected",!draftPage);products.setAttribute("aria-current",draftPage?"false":"page");
 const productIcon=document.createElement("span");productIcon.className="o58Circle";productIcon.innerHTML='<svg aria-hidden="true" fill="none" height="22" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24" width="22"><path d="M20 13 11 22 2 13V3h10l8 8z" transform="translate(1 -1)"></path><circle cx="7" cy="7" r="1.4"></circle></svg>';products.prepend(productIcon);
 const draftsNav=button("Borradores","o58NavButton",()=>{if(!draftPage){savedProductQuery=query;query=""}draftPage=true;manageMode=false;selectedProductIds.clear();draw()});draftsNav.classList.toggle("selected",draftPage);draftsNav.setAttribute("aria-current",draftPage?"page":"false");
 const draftIcon=document.createElement("span");draftIcon.className="o58Circle";draftIcon.innerHTML='<svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" width="22" height="22"><path d="M12 3H5v18h14v-8M15 4l5 5M11 13l-1 4 4-1 8-8-3-3z"/></svg>';draftsNav.prepend(draftIcon);
 nav.append(products,draftsNav);side.append(nav);
 const manage=button(manageMode?"Salir de administración":"Administrar publicaciones","o58Manage",()=>{manageMode=!manageMode;if(!manageMode)selectedProductIds.clear();draw()});manage.setAttribute("aria-pressed",String(manageMode));manage.hidden=draftPage;side.append(manage);
 const settings=document.createElement("details");settings.className="o58GeneralSettings";const heading=document.createElement("summary");heading.textContent="Configuración general";const labelToggle=document.createElement("label"),toggle=document.createElement("input"),caption=document.createElement("span");labelToggle.className="o58GlobalDelivery";toggle.type="checkbox";toggle.checked=deliveryGlobal;toggle.onchange=async()=>{toggle.disabled=true;try{const d=await api("/api/admin/o58-load","PUT",{deliveryGlobal:toggle.checked});deliveryGlobal=d.deliveryGlobal}catch(e){toggle.checked=deliveryGlobal;alert(e.message)}finally{toggle.disabled=false}};caption.textContent="Delivery general";labelToggle.append(toggle,caption);settings.append(heading,labelToggle);side.append(settings);
 side.append(button("Otros módulos administrativos","o58NavSecondary",()=>{suspended=true;root.hidden=true;returnBtn.hidden=false}),button("Cerrar sesión","o58NavSecondary",()=>document.querySelector("#logout")?.click()));
 const foot=document.createElement("p");foot.className="o58Notice";foot.textContent="Catálogo · Laboratorio aislado";side.append(foot);
 const main=document.createElement("main");main.className="o58Main";root.append(header,side,main);return main
}
function filtered(){
 const list=all.filter(p=>status==="all"||status==="available"&&p.active===1||status==="sold"&&p.active===0);
 const q=query.trim().toLocaleLowerCase();
 const result=q?list.filter(p=>{const specs=Array.isArray(p.specifications)?p.specifications.map(x=>(x.label||"")+" "+(x.value||"")).join(" "):"";return[p.name,p.product_id,p.category,p.description,p.brand,p.model,p.marca,p.modelo,specs].filter(Boolean).join(" ").toLocaleLowerCase().includes(q)}):list;
 return result.sort((a,b)=>sortOrder==="name"?String(a.name||a.product_id||"").localeCompare(String(b.name||b.product_id||""),"es",{sensitivity:"base"}):(Date.parse(b.published_at||"")||0)-(Date.parse(a.published_at||"")||0))
}
function priceText(p){const reg=p.regular_cents,promo=p.promo_active===1?p.promo_cents:null;if(promo!==null&&reg!==null)return{regular:"$"+(reg/100).toFixed(2),promo:"$"+(promo/100).toFixed(2)};return{regular:reg===null||reg===undefined?"A consultar":"$"+(reg/100).toFixed(2),promo:null}}
function categoryIcon(label){return iconsByCategory.find(([pattern])=>pattern.test(label))?.[1]||"📦"}
function renderList(main){
 const side=root.querySelector(".o58Side");
 if(!draftPage){
  const filters=document.createElement("section");filters.className="o58SidebarFilters";
  const filterHead=document.createElement("div");filterHead.className="o58FilterHead";const label=document.createElement("strong");label.textContent="Filtros";filterHead.append(label);
  const clear=button("Borrar","o58Clear",()=>{query="";status="all";sortOrder="newest";draw()});filterHead.append(clear);
  const order=document.createElement("details");order.className="o58FilterGroup";const orderSummary=document.createElement("summary");orderSummary.textContent="Ordenar por";order.append(orderSummary);
  for(const [value,text] of [["newest","Más recientes primero"],["name","Nombre A–Z"]]){const choice=document.createElement("label");choice.className="o58FilterChoice";const radio=document.createElement("input");radio.type="radio";radio.name="o58Sort";radio.value=value;radio.checked=sortOrder===value;radio.onchange=()=>{sortOrder=value;renderRows(true)};choice.append(radio,document.createTextNode(text));order.append(choice)}
  const statusGroup=document.createElement("details");statusGroup.className="o58FilterGroup";const statusSummary=document.createElement("summary");statusSummary.textContent="Estado";statusGroup.append(statusSummary);
  for(const [value,text] of [["all","Todos"],["available","Disponibles"],["sold","Agotados"]]){const choice=document.createElement("label");choice.className="o58FilterChoice";const radio=document.createElement("input");radio.type="radio";radio.name="o58Status";radio.value=value;radio.checked=status===value;radio.onchange=()=>{status=value;renderRows(true)};choice.append(radio,document.createTextNode(text));statusGroup.append(choice)}
  filters.append(filterHead,order,statusGroup);side.append(filters)
 }
 const foot=side.querySelector(".o58Notice");if(foot)side.append(foot);
 const top=document.createElement("div");top.className="o58Top";const heading=document.createElement("h2");heading.className="o58ToolbarTitle";heading.textContent=draftPage?"Borradores":"Mis productos";
 const search=document.createElement("label");search.className="o58Search";search.setAttribute("aria-label",draftPage?"Buscar borradores":"Buscar productos");
 const input=document.createElement("input");input.id="o58Search";input.type="search";input.placeholder=draftPage?"Buscar borradores":"Buscar productos";input.value=query;input.oninput=()=>{query=input.value;if(!draftPage)savedProductQuery=query;renderRows(true)};
 const searchIcon=document.createElement("span");searchIcon.className="o58SearchIcon";searchIcon.innerHTML='<svg aria-hidden="true" fill="none" height="22" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24" width="22"><circle cx="10.5" cy="10.5" r="6.5"></circle><path d="m16 16 5 5"></path></svg>';search.append(searchIcon,input);
 top.append(heading,search);
 if(!draftPage){const controls=document.createElement("div");controls.className="o58Views";const icons={list:'<svg aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24" width="22" height="22"><path d="M9 5h11M9 12h11M9 19h11"></path><circle cx="4" cy="5" r="1"></circle><circle cx="4" cy="12" r="1"></circle><circle cx="4" cy="19" r="1"></circle></svg>',grid:'<svg aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24" width="22" height="22"><rect height="7" width="7" x="3" y="3"></rect><rect height="7" width="7" x="14" y="3"></rect><rect height="7" width="7" x="3" y="14"></rect><rect height="7" width="7" x="14" y="14"></rect></svg>'};for(const mode of ["list","grid"]){const b=button("","",()=>{view=mode;draw()});b.innerHTML=icons[mode];b.setAttribute("aria-label",mode==="list"?"Lista":"Cuadrícula");b.setAttribute("aria-pressed",String(view===mode));controls.append(b)}top.append(controls)}
 main.append(top);
 if(!draftPage){
  const bulk=document.createElement("div");bulk.className="o58Bulk";bulk.hidden=!manageMode;
  const selectAll=button("Seleccionar todas","o58BulkControl",()=>{filteredRows.forEach(p=>selectedProductIds.add(p.product_id));draw()});
  const clearAll=button("Desmarcar todas","o58BulkControl",()=>{selectedProductIds.clear();draw()});
  const countSelected=document.createElement("span");countSelected.className="o58BulkCount";countSelected.setAttribute("aria-live","polite");
  const actions=document.createElement("button");actions.className="o58BulkControl o58BulkActions";actions.type="button";actions.textContent="▾ Acciones";actions.disabled=true;
  actions.onclick=()=>{if(!selectedProductIds.size)return;confirmProducts([...selectedProductIds].map(id=>all.find(p=>p.product_id===id)).filter(Boolean))};
  bulk.append(selectAll,clearAll,countSelected,actions);main.append(bulk)
 }
 const count=document.createElement("p");count.className="o58Count";count.hidden=draftPage;main.append(count);
 const list=document.createElement("section");list.id="o58Rows";list.className=draftPage?"o58DraftList":"o58List "+(view==="grid"?"grid":"");main.append(list);
 main.onscroll=()=>{if(!draftPage&&main.scrollTop+main.clientHeight>=main.scrollHeight-500&&visibleRows<filteredRows.length)appendNext()};
 renderRows(true)
}
function closeManageModal(){if(modal){modal.remove();modal=null}}
function openManageModal(p,trigger){
 closeManageModal();
 const overlay=document.createElement("div");overlay.className="o58Modal";overlay.addEventListener("click",event=>{if(event.target===overlay)closeManageModal()});
 const dialog=document.createElement("section");dialog.className="o58ModalCard";dialog.setAttribute("role","dialog");dialog.setAttribute("aria-modal","true");dialog.setAttribute("aria-labelledby","o58ModalTitle");dialog.tabIndex=-1;
 const head=document.createElement("header");head.className="o58ModalHead";const title=document.createElement("h2");title.id="o58ModalTitle";title.textContent="Tu publicación";const close=button("×","o58ModalClose",()=>{closeManageModal();trigger?.focus()});close.setAttribute("aria-label","Cerrar");head.append(title,close);
 const body=document.createElement("div");body.className="o58ModalProduct";const image=document.createElement("img");image.alt=p.name||"Producto";const photo=p.image_path||p.image;if(photo)image.src="/"+String(photo).replace(/^\/+/, "");const details=document.createElement("div");details.className="o58ModalDetails";const name=document.createElement("strong");name.textContent=p.name||p.product_id;const code=document.createElement("small");code.textContent=p.product_id||"";const price=priceText(p),priceLine=document.createElement("p");priceLine.className="o58Price";priceLine.textContent=price.promo?price.regular+"  "+price.promo:price.regular;const state=document.createElement("small");state.textContent=p.active===1?"Disponible":p.active===0?"Agotado":"Estado no registrado";details.append(name,code,priceLine,state);body.append(image,details);
 const toggle=button(p.active===1?"✓   Marcar como agotado":"✓   Marcar como disponible","o58ModalStatus",async()=>{toggle.disabled=true;try{await api("/api/admin/prices","PUT",{product_id:p.product_id,...(prices.get(p.product_id)||{}),active:p.active===1?0:1,actor:"Administrador"});closeManageModal();await load()}catch(e){alert(e.message);toggle.disabled=false}});
 const actions=document.createElement("div");actions.className="o58ModalActions";const share=button("↗   Compartir enlace","",async()=>{const url=location.origin+"/?variant="+encodeURIComponent(p.product_id)+"#ficha-"+encodeURIComponent(p.product_id);try{await navigator.clipboard.writeText(url);setMessage("Enlace copiado: "+p.name);closeManageModal()}catch{prompt("Copia el enlace individual",url)}});const edit=button("Editar producto","",()=>{saveState();location.href="/admin/carga/?id="+encodeURIComponent(p.draftId||p.product_id)+"&return=1"});const duplicate=button("Duplicar ficha","",()=>{saveState();location.href="/admin/carga/?cloneFrom="+encodeURIComponent(p.product_id)+"&return=1"});const remove=button("Eliminar publicación","",()=>{closeManageModal();confirmProducts([p],trigger)});actions.append(share,edit,duplicate,remove);
 dialog.append(head,body,toggle,actions);overlay.append(dialog);document.body.append(overlay);modal=overlay;close.focus();
 overlay.onkeydown=event=>{if(event.key==="Escape"){event.preventDefault();closeManageModal();trigger?.focus()}}
}
function addCard(p){
 const card=document.createElement("article");card.className="o58Item";const row=document.createElement("div");row.className="o58Row";
 const pick=document.createElement("input");pick.type="checkbox";pick.className="o58Pick";pick.checked=selectedProductIds.has(p.product_id);pick.setAttribute("aria-label","Seleccionar "+(p.name||p.product_id));pick.onclick=e=>e.stopPropagation();pick.onchange=()=>{if(pick.checked)selectedProductIds.add(p.product_id);else selectedProductIds.delete(p.product_id);updateBulkCount()};
 const img=document.createElement("img");img.className="o58Photo";img.loading="lazy";img.alt=p.name||"Producto";const photo=p.image_path||p.image;if(photo)img.src="/"+String(photo).replace(/^\/+/, "");else img.hidden=true;
 const info=document.createElement("div");info.className="o58Info";const name=document.createElement("h3");name.textContent=p.name||p.product_id;const id=document.createElement("div");id.className="o58Meta";id.textContent=p.product_id||"";info.append(name,id);
 const price=priceText(p),priceEl=document.createElement("p");priceEl.className="o58Price";priceEl.textContent=price.promo?price.promo+" · "+price.regular:price.regular;info.append(priceEl);
 const state=document.createElement("div");state.className="o58Meta";state.textContent=p.active===1?"Disponible":p.active===0?"Agotado":"Estado no registrado";info.append(state);
 const date=document.createElement("div");date.className="o58Meta";date.textContent=p.published_at?"Publicado el "+new Date(p.published_at).toLocaleDateString("es-VE"):"Fecha original no registrada";info.append(date);
 row.append(pick,img,info);card.append(row);
 const actions=document.createElement("div");actions.className="o58Actions";
 const toggle=button(p.active===1?"✓   Marcar como agotado":"✓   Marcar como disponible",p.active===1?"":"o58Available",async event=>{event.stopPropagation();toggle.disabled=true;try{await api("/api/admin/prices","PUT",{product_id:p.product_id,...(prices.get(p.product_id)||{}),active:p.active===1?0:1,actor:"Administrador"});await load()}catch(e){alert(e.message);toggle.disabled=false}});
 const share=button("↗   Compartir enlace","",async event=>{event.stopPropagation();const url=location.origin+"/?variant="+encodeURIComponent(p.product_id)+"#ficha-"+encodeURIComponent(p.product_id);try{await navigator.clipboard.writeText(url);setMessage("Enlace copiado: "+p.name)}catch{prompt("Copia el enlace individual",url)}});
 const menu=document.createElement("details");menu.className="o58Menu";const summary=document.createElement("summary");summary.textContent="•••";summary.setAttribute("aria-label","Más opciones");const menuList=document.createElement("div");menuList.className="o58MenuList";
 const edit=button("Editar producto","",event=>{event.stopPropagation();saveState();location.href="/admin/carga/?id="+encodeURIComponent(p.product_id)+"&return=1"});
 const duplicate=button("Duplicar ficha","",event=>{event.stopPropagation();location.href="/admin/carga/?cloneFrom="+encodeURIComponent(p.product_id)+"&return=1"});
 const details=button("Administrar publicación","",event=>{event.stopPropagation();openManageModal(p,card)});
 const remove=button("Eliminar publicación","",event=>{event.stopPropagation();menu.open=false;confirmProducts([p],card)});
 menuList.append(edit,duplicate,details,remove);menu.append(summary,menuList);menu.addEventListener("click",event=>event.stopPropagation());actions.append(toggle,share,menu);card.append(actions);
 if(view==="grid"){img.tabIndex=0;img.setAttribute("role","button");img.setAttribute("aria-label","Administrar "+(p.name||p.product_id));img.onclick=()=>manageMode?pick.click():openManageModal(p,img);img.onkeydown=event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();img.click()}};name.tabIndex=0;name.onclick=()=>manageMode?pick.click():openManageModal(p,name)}
 card.onclick=event=>{if(!manageMode||event.target===pick||event.target===img||event.target===name||event.target.closest("button,summary"))return;pick.click()};
 if(manageMode){card.classList.add("o58ItemManage")}
 root.querySelector("#o58Rows").append(card)
}
function updateBulkCount(){const count=root.querySelector(".o58BulkCount"),actions=root.querySelector(".o58BulkActions");if(count)count.textContent=selectedProductIds.size+" "+(selectedProductIds.size===1?"publicación seleccionada":"publicaciones seleccionadas");if(actions)actions.disabled=!selectedProductIds.size}
function showConfirmation(title,actionLabel,action){
 const dialog=document.createElement("dialog");dialog.className="o58Confirm";const heading=document.createElement("div");heading.className="o58ConfirmHead";const text=document.createElement("strong");text.textContent=title;const close=button("×","o58ConfirmClose",()=>dialog.close());close.setAttribute("aria-label","Cerrar");heading.append(text,close);
 const controls=document.createElement("div");controls.className="o58ConfirmActions";const cancel=button("Cancelar","",()=>dialog.close());const yes=button(actionLabel,"o58ConfirmYes",async()=>{yes.disabled=true;try{await action();dialog.close()}catch(error){alert(error.message||"No se pudo completar la operación.");yes.disabled=false}});controls.append(cancel,yes);dialog.append(heading,controls);dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close()});dialog.addEventListener("close",()=>dialog.remove());document.body.append(dialog);dialog.showModal()
}
function confirmProducts(products,trigger){
 if(!products.length)return;
 const ids=[...new Set(products.map(p=>p.product_id))];
 showConfirmation(ids.length===1?"¿Eliminar esta publicación?":"¿Eliminar "+ids.length+" publicaciones?","Eliminar",async()=>{
  for(const id of ids)await api("/api/admin/products?id="+encodeURIComponent(id),"DELETE");
  ids.forEach(id=>selectedProductIds.delete(id));await load();trigger?.focus?.()
 })
}
function renderDraftRows(){
 const list=root.querySelector("#o58Rows");list.replaceChildren();const q=query.trim().toLocaleLowerCase();
 const rows=drafts.filter(d=>{const text=[d.title,d.code,d.category,d.description].filter(Boolean).join(" ").toLocaleLowerCase();return !q||text.includes(q)});
 if(!rows.length){const empty=document.createElement("p");empty.className="o58DraftEmpty";empty.textContent="No hay borradores para mostrar.";list.append(empty);return}
 for(const draft of rows){
  const row=document.createElement("article");row.className="o58DraftRow";const photo=document.createElement("img");photo.alt=draft.title||"Borrador";const path=draft.photos?.[0]?.path;if(path)photo.src="/"+String(path).replace(/^\/+/, "");
  const info=document.createElement("div");info.className="o58Info";const title=document.createElement("h3");title.textContent=draft.title||"Borrador sin título";const price=document.createElement("p");price.className="o58Price";const regular=Number.isSafeInteger(draft.regular)?draft.regular:null;const promo=Number.isSafeInteger(draft.promo)?draft.promo:null;price.textContent=promo!==null?"$"+(promo/100).toFixed(2)+(regular!==null?" · $"+(regular/100).toFixed(2):""):regular!==null?"$"+(regular/100).toFixed(2):"A consultar";
  const actions=document.createElement("div");actions.className="o58DraftActions";const edit=button("Continuar editando","o58DraftEdit",()=>{saveState();location.href="/admin/carga/?id="+encodeURIComponent(draft.draftId)+"&return=1"});
  const remove=button("Eliminar","",()=>showConfirmation("¿Eliminar este borrador?","Eliminar",async()=>{await api("/api/admin/drafts/delete","POST",{draftId:draft.draftId});await load()}));
  actions.append(edit,remove);info.append(title,price,actions);row.append(photo,info);list.append(row)
 }
}
function appendNext(){const end=Math.min(visibleRows+pageSize,filteredRows.length);for(;visibleRows<end;visibleRows++)addCard(filteredRows[visibleRows]);const count=root.querySelector(".o58Count");if(count)count.textContent=`${filteredRows.length} resultados · ${visibleRows} visibles`;updateBulkCount()}
function renderRows(reset=false){
 if(draftPage){renderDraftRows();return}
 const list=root.querySelector("#o58Rows");
 if(reset){filteredRows=filtered();visibleRows=0;list.replaceChildren()}
 if(!filteredRows.length){list.replaceChildren();const empty=document.createElement("div");empty.className="o58Empty";empty.textContent="No hay productos que coincidan con esta búsqueda.";list.append(empty);const count=root.querySelector(".o58Count");if(count)count.textContent="0 resultados";updateBulkCount();return}
 appendNext()
}
function renderCategories(main){const head=document.createElement("div");head.className="o58PanelHeader";head.append(button("← Productos","",()=>{categoryPage=false;draw()}));const h=document.createElement("h2");h.textContent="Elegir categoría del producto";head.append(h,button("＋ Agregar categoría","",async()=>{const label=prompt("Nombre de la categoría");if(!label?.trim())return;try{const result=await api("/api/admin/categories","POST",{label:label.trim(),parent_id:null,reason:"Alta de categoría O58"});selectedCategory=result.category.category_id;selectedSubcategory=null;await load()}catch(e){alert(e.message)}}));main.append(head);const note=document.createElement("p");note.className="o58Notice";note.textContent="Elige una categoría. La subcategoría es opcional; puedes continuar sin ella.";main.append(note);const grid=document.createElement("div");grid.className="o58CategoryGrid";categories.filter(c=>!c.parent_id&&c.active===1).forEach(c=>{const b=button("","o58Category",()=>{selectedCategory=c.category_id;selectedSubcategory=null;draw()});const ic=document.createElement("span");ic.className="o58CategoryIcon";ic.textContent=categoryIcon(c.label);const title=document.createElement("strong");title.textContent=c.label;const small=document.createElement("small");small.textContent="Seleccionar";b.append(ic,title,small);b.setAttribute("aria-pressed",String(selectedCategory===c.category_id));grid.append(b)});const none=button("","o58Category o58CategoryNone",()=>{selectedCategory="";selectedSubcategory=null;draw()});const ni=document.createElement("span");ni.className="o58CategoryIcon";ni.textContent="＋";const nt=document.createElement("strong");nt.textContent="Sin categoría";const ns=document.createElement("small");ns.textContent="Continuar sin categoría";none.append(ni,nt,ns);none.setAttribute("aria-pressed",String(selectedCategory===""));grid.append(none);main.append(grid);
if(selectedCategory){const subs=categories.filter(c=>c.parent_id===selectedCategory&&c.active===1);if(subs.length){const sh=document.createElement("h3");sh.textContent="Subcategoría · opcional";main.append(sh);const row=document.createElement("div");row.className="o58Subcategories";const noneSub=button("Sin subcategoría","",()=>{selectedSubcategory=null;draw()});noneSub.setAttribute("aria-pressed",String(!selectedSubcategory));row.append(noneSub);for(const c of subs){const b=button(c.label,"",()=>{selectedSubcategory=c.category_id;draw()});b.setAttribute("aria-pressed",String(selectedSubcategory===c.category_id));row.append(b)}main.append(row)}if(selectedCategory!==""){const tools=document.createElement("div");tools.className="o58CategoryTools";tools.append(button("＋ Crear subcategoría","",async()=>{const label=prompt("Nombre de la subcategoría");if(!label?.trim())return;try{const result=await api("/api/admin/categories","POST",{label:label.trim(),parent_id:selectedCategory,reason:"Alta de subcategoría O58"});selectedSubcategory=result.category.category_id;await load()}catch(e){alert(e.message)}}));main.append(tools)}}
const next=button("Continuar","o58Primary",()=>{saveState();const q=new URLSearchParams();if(selectedCategory)q.set("category",selectedCategory);if(selectedSubcategory)q.set("subcategory",selectedSubcategory);q.set("return","1");location.href="/admin/carga/?"+q.toString()});next.disabled=selectedCategory===undefined;next.style.marginTop="22px";main.append(next);
const manage=document.createElement("details");manage.className="o58CategoryVisibility";const sum=document.createElement("summary");sum.textContent="Administrar visibilidad de categorías";manage.append(sum);for(const c of categories.filter(x=>!x.parent_id)){const row=document.createElement("div");row.className="o58CategoryTools";const label=document.createElement("span");label.textContent=c.label+" · "+(c.active===1?"Visible":"Oculta");row.append(label,button(c.active===1?"Ocultar":"Mostrar","",async()=>{try{await api("/api/admin/categories","PUT",{category_id:c.category_id,label:c.label,sort_order:c.sort_order,active:c.active===1?0:1,reason:"Cambio de visibilidad O58"});await load()}catch(e){alert(e.message)}}));manage.append(row)}main.append(manage)}
function draw(){if(root.hidden)return;const main=shell();if(categoryPage)renderCategories(main);else renderList(main);try{const s=JSON.parse(sessionStorage.getItem("o58-list-state")||"{}");if(!categoryPage&&Number.isFinite(s.scroll)){main.scrollTop=s.scroll;setTimeout(()=>main.dispatchEvent(new Event("scroll")),0)}}catch{}}
function boot(){if(!root.hidden)return;restoreState();root.hidden=false;void load()}
const panel=$("panel");if(panel){new MutationObserver(()=>{if(!panel.hidden){if(!suspended&&root.hidden)boot();returnBtn.hidden=!suspended}else{root.hidden=true;returnBtn.hidden=true;suspended=false}}).observe(panel,{attributes:true,attributeFilter:["hidden"]});if(!panel.hidden)boot()}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&$("panel")&&!$("panel").hidden)boot()});
})();
