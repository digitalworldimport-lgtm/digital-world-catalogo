const PHONE="584146501818";let selected="Todos",subcategory=null,collectionView=null,cart=[],favorites=loadSavedSet("dw-favorites-v1"),compareIds=loadSavedIds("dw-compare-v1");const $=s=>document.querySelector(s),products=$("#products"),cats=$("#categories");
function loadSavedSet(key){try{const ids=JSON.parse(localStorage.getItem(key)||"[]");return new Set(Array.isArray(ids)?ids.filter(id=>CATALOG.products.some(p=>!p.collection&&p.id===id)):[])}catch{return new Set()}}
function loadSavedIds(key){try{const ids=JSON.parse(localStorage.getItem(key)||"[]");return Array.isArray(ids)?ids.filter(id=>CATALOG.products.some(p=>!p.collection&&p.id===id)).slice(0,4):[]}catch{return []}}
function saveSavedSet(key,set){try{localStorage.setItem(key,JSON.stringify([...set]))}catch{}}
function hasPrice(p){return typeof p.price==="number"&&Number.isFinite(p.price)&&p.price>=0}
function hasPromo(p){return hasPrice(p)&&p.promoActive===true&&typeof p.promoPrice==="number"&&Number.isFinite(p.promoPrice)&&p.promoPrice>=0&&p.promoPrice<p.price}
function currentPrice(p){return hasPromo(p)?p.promoPrice:p.price}
function priceHTML(p){return hasPromo(p)?'<span class="promoLabel">¡PRECIO PROMOCIONAL!</span><span class="promoValues"><del>'+money(p.price)+'</del><strong>'+money(currentPrice(p))+'</strong></span>':hasPrice(p)?money(p.price):"Precio por consultar"}
function shortCode(p){return p.id.replace(/^DW-SON-/,"S").replace(/^DW-JUG-/,"J").replace(/^DW-REB-/,"M").replace(/^DW-REA-/,"M1")}
function models(p){return CATALOG.products.filter(x=>!x.collection&&x.category===p.category&&x.active!==false)}
function gallery(p){return p.collection?[p.image,...models(p).map(x=>x.image).filter(x=>x!==p.image)]:p.images||[p.image]}
function collectionDelivery(p){const items=models(p);const delivery=items[0]?.delivery;return delivery&&items.every(x=>x.delivery===delivery)?`<div class="delivery">🚚 ${esc(delivery)}</div>`:""}
function collectionPrice(p){const items=models(p).filter(hasPrice);if(!items.length)return "Precio por consultar";const first=items[0];if(items.every(x=>x.price===first.price&&hasPromo(x)===hasPromo(first)&&currentPrice(x)===currentPrice(first)))return priceHTML(first);return "Desde "+money(Math.min(...items.map(currentPrice)))}
function consult(p){return "https://wa.me/"+PHONE+"?text="+encodeURIComponent("Hola, quisiera consultar por "+p.name+" ("+shortCode(p)+")."+(hasPrice(p)?" Precio: "+money(currentPrice(p)):""))}
const cartIcon='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 3h3l3 13h12l2-9H6"/><circle cx="9" cy="21" r="1"/><circle cx="19" cy="21" r="1"/></svg>';
function money(n){return "$"+Number(n).toFixed(2)}
function esc(v){return String(v??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]))}
function categoryIcon(c){const paths={"Todos":"<rect x='3' y='3' width='7' height='7'/><rect x='14' y='3' width='7' height='7'/><rect x='3' y='14' width='7' height='7'/><rect x='14' y='14' width='7' height='7'/>","Muñecas":"<circle cx='12' cy='11' r='8'/><path d='M8 11h.1M16 11h.1M9 15q3 3 6 0M12 3q-4-4-5 1'/>","Otros juguetes":"<rect x='3' y='8' width='18' height='13' rx='2'/><path d='M7 8V4h4v4m2 0V4h4v4M3 14h18'/>","Sonido para carros":"<path d='M3 16V9l3-5h12l3 5v7zM3 10h18M6 16v3m12-3v3M6 13h2m8 0h2'/>","Amplificadores de casa":"<rect x='2' y='6' width='20' height='12' rx='2'/><circle cx='16' cy='12' r='3'/><path d='M5 10h5m-5 4h5'/>"};return '<span class="categoryIcon" aria-hidden="true"><svg viewBox="0 0 24 24">'+(paths[c]||"<rect x='5' y='2' width='14' height='20' rx='2'/><circle cx='12' cy='15' r='4'/><circle cx='12' cy='6' r='1'/>")+'</svg></span>'}
function renderCats(){cats.innerHTML=`<div class="categoryRail">`+CATALOG.categories.map(c=>`<button class="chip visualChip ${c===selected&&!collectionView?"active":""}" aria-pressed="${c===selected&&!collectionView}" data-c="${esc(c)}">${categoryIcon(c)}<span>${esc(c)}</span></button>`).join("")+"</div>"+(selected!=="Todos"?`<strong class="navTitle">${esc(selected)}</strong>`:"")+(CATALOG.subcategories?.[selected]?`<div class="subcategories" aria-label="Subcategorías">${CATALOG.subcategories[selected].map(c=>`<button class="chip ${subcategory===c?"active":""}" data-sub="${esc(c)}">${esc(c==="Muñecas Reborn interactivas"?"Interactivas":c==="Muñecas realistas no interactivas"?"No interactivas":c)}</button>`).join("")}</div>`:"");cats.querySelectorAll("[data-c]").forEach(b=>b.onclick=()=>{selected=b.dataset.c;subcategory=null;collectionView=null;renderCats();resetRender()});cats.querySelectorAll("[data-sub]").forEach(b=>b.onclick=()=>{subcategory=b.dataset.sub;collectionView=null;renderCats();resetRender()})}
function normalize(s){return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim()}
const SEARCH_SYNONYMS=[
 ["corneta","cornetas","parlante","parlantes","bocina","bocinas","altavoz","altavoces","speaker","speakers"],
 ["medio","medios","driver","drivers","bala","balas","midrange"],
 ["bajo","bajos","subwoofer","subwoofers","woofer","woofers"],
 ["amplificador","amplificadores","ampli","amplis","planta","plantas","amplifier","amplifiers"],
 ["reproductor","reproductores","radio","radios","estereo","estereos","stereo","autoradio","autoradios","head unit"],
 ["pantalla","pantallas","multimedia","monitor","monitores"],
 ["combo","combos","kit","kits","paquete","paquetes"],
 ["procesador","procesadores","processor","processors","dsp"],
 ["tweeter","tweeters"]
];
const SEARCH_PRODUCT_ALIASES={"DW-SON-024":"tweeter tweeters bala balas"};
const SEARCH_STOPWORDS=new Set(["de","del","la","el","los","las","para","con","por","en","un","una","y"]);
function matches(p,q){
 const query=normalize(q);if(!query)return true;
 const haystack=normalize([p.name,p.category,shortCode(p),p.id,SEARCH_PRODUCT_ALIASES[p.id]||""].join(" "));
 const compactHaystack=haystack.replace(/ /g,""),compactQuery=query.replace(/ /g,"");
 if(haystack.includes(query)||compactHaystack.includes(compactQuery))return true;
 const words=query.split(" ").filter(w=>!SEARCH_STOPWORDS.has(w));
 if(!words.length)return true;
 return words.every(word=>{
  const group=SEARCH_SYNONYMS.find(items=>items.includes(word))||[word];
  return group.some(term=>haystack.includes(term)||compactHaystack.includes(term.replace(/ /g,"")));
 })
}
function restoreCart(){try{let rows=JSON.parse(localStorage.getItem("dw-cart-v1")||"[]");if(!Array.isArray(rows))return [];return rows.flatMap(r=>{let p=CATALOG.products.find(x=>x.id===r.id&&x.active!==false&&!x.collection);return p&&Number.isSafeInteger(r.qty)&&r.qty>0?[{...p,qty:r.qty}]:[]})}catch{return []}}
function saveCart(){try{localStorage.setItem("dw-cart-v1",JSON.stringify(cart.map(({id,qty})=>({id,qty}))))}catch{}}
function totalText(){let known=cart.filter(hasPrice),unknown=cart.some(x=>!hasPrice(x));return !known.length&&unknown?"Por consultar":money(known.reduce((s,x)=>s+currentPrice(x)*x.qty,0))+(unknown?" + por consultar":"")}
let toastTimer;
function notify(){let t=$("#toast");t.textContent="Producto agregado al carrito";t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,1800)}
function visible(){let q=$("#search").value.toLowerCase();return CATALOG.products.filter(p=>{if(p.active===false||!matches(p,q)||($("#promoOnly").checked&&!hasPromo(p))||($("#favoritesOnly").checked&&(p.collection||!favorites.has(p.id))))return false;if(q||$("#promoOnly").checked){if(p.collection)return false;return collectionView?p.category===collectionView:subcategory?p.category===subcategory:selected==="Todos"||p.category===selected||CATALOG.subcategories?.[selected]?.includes(p.category)}if(collectionView)return p.category===collectionView&&!p.collection;if(subcategory)return p.category===subcategory&&(p.collection||!CATALOG.products.some(x=>x.collection&&x.category===p.category));if(selected==="Todos")return p.collection||(!CATALOG.products.some(x=>x.collection&&x.category===p.category));return (p.category===selected||CATALOG.subcategories?.[selected]?.includes(p.category))&&(p.collection||!CATALOG.products.some(x=>x.collection&&x.category===p.category))})}
let pageIndex=0;const pageSize=24;let pageCount=1;const pager=document.createElement('nav');pager.className='catalogPager';pager.setAttribute('aria-label','Páginas del catálogo');products.after(pager);function goPage(n){if(n<0||n>=pageCount||n===pageIndex)return;pageIndex=n;render();products.scrollIntoView({block:'start',behavior:'instant'})}function resetRender(){pageIndex=0;render()}function renderPager(){pager.hidden=pageCount<=1;pager.innerHTML=pageCount<=1?'':`<button class="pageArrow" aria-label="Página anterior" ${pageIndex===0?'disabled':''} data-page="${pageIndex-1}">‹</button><span class="pageNumbers">${Array.from({length:pageCount},(_,i)=>`<button data-page="${i}" ${i===pageIndex?'aria-current="page"':''}>${i+1}</button>`).join('')}</span><span class="pageStatus" aria-live="polite">Página ${pageIndex+1} de ${pageCount}</span><button class="pageArrow" aria-label="Página siguiente" ${pageIndex===pageCount-1?'disabled':''} data-page="${pageIndex+1}">›</button>`;pager.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>goPage(Number(b.dataset.page)))}let pageTouch=null;products.addEventListener('touchstart',e=>{pageTouch=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null},{passive:true});products.addEventListener('touchmove',e=>{if(e.touches.length!==1)pageTouch=null},{passive:true});products.addEventListener('touchcancel',()=>pageTouch=null,{passive:true});products.addEventListener('touchend',e=>{const s=pageTouch;pageTouch=null;if(!s||e.touches.length||!e.changedTouches.length)return;const t=e.changedTouches[0],dx=t.clientX-s.x,dy=t.clientY-s.y;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.7){e.preventDefault();goPage(pageIndex+(dx<0?1:-1))}},{passive:false});function render(){let list=visible();pageCount=Math.max(1,Math.ceil(list.length/pageSize));pageIndex=Math.min(pageIndex,pageCount-1);list=list.slice(pageIndex*pageSize,(pageIndex+1)*pageSize);renderPager();products.innerHTML=(collectionView?`<div class="collectionHead"><button id="backCollections">← Volver</button><div><strong>${esc(collectionView)}</strong><small>Selecciona el modelo que prefieras</small></div></div>`:"")+(list.length?list.map(p=>`<article class="card"><div class="photo">${p.image?`<button class="zoomPhoto" data-product="${esc(p.id)}" aria-label="Ampliar fotografía"><img loading="lazy" decoding="async" src="${esc(p.image)}" alt="${esc(p.name)}"></button>`:"Foto del producto"}</div>${gallery(p).length>1?`<div class="galleryControls"><button type="button" data-gallery="${esc(p.id)}" data-step="-1" aria-label="Imagen anterior">‹</button><span>1 / ${gallery(p).length}</span><button type="button" data-gallery="${esc(p.id)}" data-step="1" aria-label="Imagen siguiente">›</button></div>`:`<div class="galleryControls galleryPlaceholder" aria-hidden="true"></div>`}<div class="cardBody"><span class="category">${esc(p.category)}</span><h3>${p.collection?`<button class="viewModels" style="background:none;border:0;padding:0;color:inherit;font:inherit;text-align:left;cursor:pointer;text-decoration:underline" data-cat="${esc(p.category)}" aria-label="Seleccionar modelos de ${esc(p.name)}">${esc(p.name)}</button>`:esc(p.name)}</h3>${p.collection?`<div class="price">${collectionPrice(p)}</div>${collectionDelivery(p)}<p class="collectionText">Toca el nombre para seleccionar una muñeca.</p><div class="cardActions"><a class="add directConsult" href="${esc(consult(p))}" target="_blank" rel="noopener">Consultar por WhatsApp</a><button class="add viewModels" data-cat="${esc(p.category)}" aria-label="Seleccionar modelo para agregar al carrito">Agregar ${cartIcon}</button></div>`:`<div class="price ${hasPrice(p)?"":"consultPrice"}">${priceHTML(p)}</div>${p.delivery?`<div class="delivery">🚚 ${esc(p.delivery)}</div>`:""}<small class="code">Código: ${esc(shortCode(p))}</small>${Array.isArray(p.specifications)&&p.specifications.length?`<details class="productSpecs"><summary>Especificaciones verificadas</summary><ul>${p.specifications.map(s=>`<li><strong>${esc(s.label)}:</strong> ${esc(s.value)}</li>`).join("")}</ul><a href="${esc(p.specificationSource)}" target="_blank" rel="noopener">Fuente oficial</a></details>`:""}<div class="cardActions"><a class="add directConsult" href="${esc(consult(p))}" target="_blank" rel="noopener">Consultar por WhatsApp</a><button class="add" data-id="${esc(p.id)}" aria-label="Agregar al carrito">Agregar ${cartIcon}</button></div><div class="utilityActions"><button type="button" class="favoriteToggle" data-favorite="${esc(p.id)}" aria-pressed="${favorites.has(p.id)}" aria-label="${favorites.has(p.id)?"Quitar de favoritos":"Agregar a favoritos"}">${favorites.has(p.id)?"★ Favorito":"☆ Favorito"}</button><button type="button" class="compareToggle" data-compare="${esc(p.id)}" aria-pressed="${compareIds.includes(p.id)}">${compareIds.includes(p.id)?"✓ Comparando":"Comparar"}</button></div>`}</div></article>`).join(""):`<p>Aún no hay productos disponibles en esta categoría.</p>`);
products.querySelectorAll("[data-gallery]").forEach(b=>b.onclick=()=>{const p=CATALOG.products.find(x=>x.id===b.dataset.gallery),photo=b.closest(".card"),img=photo.querySelector("img"),counter=photo.querySelector(".galleryControls span");const imgs=gallery(p);const i=(Number(photo.dataset.index||0)+Number(b.dataset.step)+imgs.length)%imgs.length;photo.dataset.index=i;img.src=imgs[i];counter.textContent=(i+1)+" / "+imgs.length});products.querySelectorAll(".zoomPhoto").forEach(b=>b.onclick=()=>{const p=CATALOG.products.find(x=>x.id===b.dataset.product);if(!p)return;zoomPhotos=gallery(p);zoomIndex=Number(b.closest(".card").dataset.index||0);$("#zoomImage").alt=p.name;updateZoom();$("#zoomDialog").showModal()});products.querySelectorAll("button.add").forEach(b=>b.onclick=()=>add(b.dataset.id));products.querySelectorAll("[data-favorite]").forEach(b=>b.onclick=()=>toggleFavorite(b.dataset.favorite));products.querySelectorAll("[data-compare]").forEach(b=>b.onclick=()=>toggleCompare(b.dataset.compare));products.querySelectorAll(".viewModels").forEach(b=>b.onclick=()=>{collectionView=b.dataset.cat;renderCats();resetRender();$("#catalogo").scrollIntoView({behavior:"smooth"})});let back=$("#backCollections");if(back)back.onclick=()=>{collectionView=null;renderCats();resetRender()};renderCompare()}
function toggleFavorite(id){favorites.has(id)?favorites.delete(id):favorites.add(id);saveSavedSet("dw-favorites-v1",favorites);resetRender()}
function toggleCompare(id){if(compareIds.includes(id))compareIds=compareIds.filter(x=>x!==id);else if(compareIds.length<4)compareIds.push(id);else{notify("Puedes comparar hasta 4 productos");return}saveSavedSet("dw-compare-v1",new Set(compareIds));resetRender()}
function renderCompare(){
 const panel=$("#comparePanel"),count=$("#compareCount"),open=$("#compareOpen");if(!panel||!count||!open)return;
 const items=compareIds.map(id=>CATALOG.products.find(p=>p.id===id&&!p.collection&&p.active!==false)).filter(Boolean);
 count.textContent=String(items.length);open.disabled=items.length<2;panel.replaceChildren();
 if(!items.length){panel.hidden=true;return}panel.hidden=false;
 const title=document.createElement("h2");title.textContent="Comparar productos";panel.append(title);
 const clear=document.createElement("button");clear.type="button";clear.className="compareClear";clear.textContent="Vaciar comparación";clear.onclick=()=>{compareIds=[];saveSavedSet("dw-compare-v1",new Set());resetRender()};panel.append(clear);
 if(items.length<2){const hint=document.createElement("p");hint.textContent="Selecciona al menos dos productos para compararlos.";panel.append(hint);return}
 const table=document.createElement("table"),head=document.createElement("thead"),headRow=document.createElement("tr"),body=document.createElement("tbody"),label=document.createElement("th");label.textContent="Característica";headRow.append(label);
 for(const p of items){const th=document.createElement("th"),name=document.createElement("span"),remove=document.createElement("button");name.textContent=p.name;remove.type="button";remove.className="compareRemove";remove.textContent="Quitar";remove.setAttribute("aria-label","Quitar "+p.name+" de la comparación");remove.onclick=()=>toggleCompare(p.id);th.append(name,document.createElement("br"),remove);headRow.append(th)}
 head.append(headRow);table.append(head,body);
 const specLabels=[...new Set(items.flatMap(p=>Array.isArray(p.specifications)?p.specifications.map(s=>s.label):[]))];const rows=[["Código",p=>shortCode(p)],["Categoría",p=>p.category],["Precio regular",p=>hasPrice(p)?money(p.price):"Por consultar"],["Promoción",p=>hasPromo(p)?money(p.promoPrice):"Sin promoción"],["Disponibilidad",p=>p.active!==false?"Disponible":"No disponible"],...specLabels.map(label=>[label,p=>p.specifications?.find(s=>s.label===label)?.value||"—"])];
 const imageRow=document.createElement("tr"),imageHeader=document.createElement("th");imageHeader.textContent="Producto";imageRow.append(imageHeader);
 for(const p of items){const td=document.createElement("td"),img=document.createElement("img");img.src="/"+p.image;img.alt=p.name;img.loading="lazy";td.append(img);imageRow.append(td)}body.append(imageRow);
 for(const [rowLabel,value] of rows){const tr=document.createElement("tr"),th=document.createElement("th");th.textContent=rowLabel;tr.append(th);for(const p of items){const td=document.createElement("td");td.textContent=value(p);tr.append(td)}body.append(tr)}
 panel.append(table);
}
function downloadPrices(){
 const items=CATALOG.products.filter(p=>!p.collection&&p.active!==false);
 if(!items.length)return;
 const quote=v=>'"'+String(v??"").replace(/"/g,'""')+'"';
 const headers=["Código","Producto","Categoría","Precio regular USD","Precio promocional USD","Disponibilidad","Especificaciones técnicas verificadas","Fuente oficial"];
 const rows=items.map(p=>[shortCode(p),p.name,p.category,hasPrice(p)?p.price.toFixed(2):"",hasPromo(p)?p.promoPrice.toFixed(2):"",p.active!==false?"Disponible":"No disponible",Array.isArray(p.specifications)?p.specifications.map(s=>s.label+": "+s.value).join("; "):"",p.specificationSource||""]);
 const csv=[headers,...rows].map(row=>row.map(quote).join(",")).join("\r\n");
 const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),link=document.createElement("a");
 link.href=url;link.download="lista-precios-digital-world-import.csv";link.hidden=true;link.setAttribute("aria-hidden","true");
 document.body.append(link);link.click();link.remove();
 window.setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function add(id){let p=CATALOG.products.find(x=>x.id===id);if(!p||p.collection||p.active===false)return;let x=cart.find(x=>x.id===id);x?x.qty++:cart.push({...p,qty:1});renderCart();notify()}
function change(id,d){let x=cart.find(x=>x.id===id);if(!x)return;x.qty+=d;if(x.qty<=0)cart=cart.filter(i=>i.id!==id);renderCart()}
function renderCart(){saveCart();$("#count").textContent=cart.reduce((a,x)=>a+x.qty,0);$("#cartItems").innerHTML=cart.length?cart.map(x=>`<div class="cartItem"><img class="cartThumb" loading="lazy" src="${esc(x.image)}" alt=""><div class="cartName"><span>${x.qty} × ${esc(x.name)}</span><small class="code">${esc(shortCode(x))}</small></div><div><strong>${hasPrice(x)?money(currentPrice(x)*x.qty):"Por consultar"}</strong><div class="qty"><button data-id="${esc(x.id)}" data-d="-1">−</button><button data-id="${esc(x.id)}" data-d="1">+</button></div></div></div>`).join(""):"<p>No has seleccionado productos.</p>";$("#cartItems").querySelectorAll(".qty button").forEach(b=>b.onclick=()=>change(b.dataset.id,Number(b.dataset.d)));$("#total").textContent=totalText();$("#whatsapp").disabled=!cart.length}
function toggle(v){$("#drawer").classList.toggle("open",v);$("#shade").classList.toggle("open",v)}
$("#cartBtn").onclick=()=>toggle(true);$("#close").onclick=()=>toggle(false);$("#shade").onclick=()=>toggle(false);$("#search").oninput=resetRender;
$("#whatsapp").onclick=()=>{if(!cart.length)return;let total=cart.reduce((a,x)=>a+(hasPrice(x)?currentPrice(x)*x.qty:0),0);let lines=cart.map(x=>`• ${x.qty} x ${x.name} [${shortCode(x)}] — ${hasPrice(x)?money(currentPrice(x)*x.qty):"Por consultar"}${x.delivery?" — "+x.delivery:""}`).join("\n");let msg=`Hola Digital World Import. Quiero consultar disponibilidad de:\n\n${lines}\n\nTotal: ${totalText()}`;location.href=`https://wa.me/${PHONE}?text=${encodeURIComponent(msg)}`};
let zoomPhotos=[],zoomIndex=0;
const zoomNav=document.createElement("div");zoomNav.className="galleryControls";zoomNav.innerHTML='<button type="button" aria-label="Imagen anterior">‹</button><span aria-live="polite"></span><button type="button" aria-label="Imagen siguiente">›</button>';$("#zoomImage").after(zoomNav);
function updateZoom(){ $("#zoomImage").src=zoomPhotos[zoomIndex];zoomNav.style.display=zoomPhotos.length>1?"flex":"none";zoomNav.querySelector("span").textContent=(zoomIndex+1)+" / "+zoomPhotos.length; }
function stepZoom(step){if(zoomPhotos.length<2)return;zoomIndex=(zoomIndex+step+zoomPhotos.length)%zoomPhotos.length;updateZoom()}
zoomNav.firstElementChild.onclick=()=>stepZoom(-1);zoomNav.lastElementChild.onclick=()=>stepZoom(1);
let zoomTouch=null;
const zoomImg=$("#zoomImage");zoomImg.style.touchAction="pan-y pinch-zoom";
zoomImg.addEventListener("touchstart",e=>{zoomTouch=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null},{passive:true});
zoomImg.addEventListener("touchmove",e=>{if(e.touches.length!==1)zoomTouch=null},{passive:true});
zoomImg.addEventListener("touchcancel",()=>{zoomTouch=null},{passive:true});
zoomImg.addEventListener("touchend",e=>{const start=zoomTouch;zoomTouch=null;if(!start||e.touches.length||!e.changedTouches.length)return;const t=e.changedTouches[0],dx=t.clientX-start.x,dy=t.clientY-start.y;if(Math.abs(dx)>=45&&Math.abs(dx)>Math.abs(dy)*1.5)stepZoom(dx<0?1:-1)},{passive:true});

$("#zoomDialog").addEventListener("keydown",e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();stepZoom(e.key==="ArrowLeft"?-1:1)}});
$("#promoOnly").onchange=resetRender;$("#favoritesOnly").onchange=resetRender;$("#downloadPrices").onclick=downloadPrices;$("#compareOpen").onclick=()=>{if(compareIds.length>=2){$("#comparePanel").scrollIntoView({behavior:"smooth",block:"start"});$("#comparePanel").focus()}};$("#zoomClose").onclick=()=>$("#zoomDialog").close();$("#zoomDialog").onclick=e=>{if(e.target===$("#zoomDialog"))$("#zoomDialog").close()};const ASSISTANT_FILLER=new Set(["busco","buscar","tienes","tiene","tienen","quiero","quisiera","necesito","necesitas","precio","precios","cuanto","cuesta","cuestan","disponible","disponibles","hay","me","puedes","puede","dime","favor","producto","productos","informacion","sobre","del","de","la","el","los","las","para","con","un","una","por","y","que","cual","es","son"]);
function answerCatalogQuestion(raw){
 const query=normalize(raw).split(" ").filter(word=>!ASSISTANT_FILLER.has(word)).join(" ");
 const answer=$("#assistantAnswer"),results=$("#assistantResults");results.replaceChildren();
 if(!query){answer.textContent="Escribe un modelo, código o tipo de producto para buscar.";return}
 const found=CATALOG.products.filter(p=>!p.collection&&p.active!==false&&matches(p,query));
 if(!found.length){answer.textContent="No encuentro coincidencias con esos datos. Solo puedo responder con la información publicada; prueba con el modelo, código o categoría. Las especificaciones técnicas no están estructuradas en el catálogo.";return}
 answer.textContent=found.length===1?"Encontré 1 producto.":"Encontré "+found.length+" productos; muestro hasta 3.";
 for(const p of found.slice(0,3)){
  const card=document.createElement("article");card.className="assistantResult";
  const title=document.createElement("strong");title.textContent=p.name;card.append(title);
  const meta=document.createElement("p");meta.textContent=shortCode(p)+" · "+p.category;card.append(meta);
  const price=document.createElement("p");price.textContent=hasPromo(p)?"Oferta: "+money(currentPrice(p))+" · Regular: "+money(p.price):hasPrice(p)?"Precio: "+money(p.price):"Precio por consultar";card.append(price);
  const state=document.createElement("p");state.textContent="Figura disponible en el catálogo; no se publica cantidad de inventario.";card.append(state);
  if(Array.isArray(p.specifications)&&p.specifications.length){
   const list=document.createElement("ul");
   for(const item of p.specifications){const li=document.createElement("li");li.textContent=item.label+": "+item.value;list.append(li)}
   card.append(list);
   if(p.specificationSource){const source=document.createElement("a");source.href=p.specificationSource;source.target="_blank";source.rel="noopener";source.textContent="Fuente oficial";card.append(source)}
  }
  const actions=document.createElement("div");actions.className="assistantResultActions";
  const view=document.createElement("button");view.type="button";view.textContent="Ver producto";view.onclick=()=>{selected="Todos";subcategory=null;collectionView=null;$("#search").value=p.id;$("#promoOnly").checked=false;$("#favoritesOnly").checked=false;renderCats();resetRender();$("#products").scrollIntoView({behavior:"smooth",block:"start"})};actions.append(view);
  const wa=document.createElement("a");wa.href=consult(p);wa.target="_blank";wa.rel="noopener";wa.textContent="Consultar por WhatsApp";actions.append(wa);
  card.append(actions);results.append(card)
 }
}
$("#assistantForm").addEventListener("submit",e=>{e.preventDefault();answerCatalogQuestion($("#assistantQuestion").value)});
async function initialize(){
 try{
 const response=await fetch("/api/catalog-prices",{cache:"no-store",signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error("price service");
 const data=await response.json();
 if(!Array.isArray(data.products))throw Error("invalid data");
 $("#assistantQuestion").disabled=false;$("#assistantForm button").disabled=false;
 const rows=new Map(data.products.map(r=>[r.product_id,r]));
 for(const p of CATALOG.products){if(p.collection)continue;const r=rows.get(p.id);if(!r){p.active=false;continue}p.price=r.regular_cents===null?null:r.regular_cents/100;p.promoPrice=r.promo_cents===null?null:r.promo_cents/100;p.promoActive=r.promo_active===1;p.active=r.active===1}
 for(const p of CATALOG.products.filter(p=>p.collection))p.active=models(p).length>0;
 }catch{products.textContent="No se pudo consultar el catálogo actualizado. Recarga la página para intentar nuevamente.";return}
 cart=restoreCart();renderCats();resetRender();renderCart();
}
initialize();
(function(){const el=document.getElementById("themeMode");if(!el)return;let mode="auto";try{const saved=localStorage.getItem("dw-theme");if(["auto","light","dark"].includes(saved))mode=saved}catch{}el.value=mode;document.documentElement.dataset.theme=mode;el.addEventListener("change",()=>{document.documentElement.dataset.theme=el.value;try{localStorage.setItem("dw-theme",el.value)}catch{}})})();
