const $ = id => document.getElementById(id);
const fields=['title','code','category','subcategory','regular','promo','available','delivery','deliveryCustom','description'];
const urls=new Map();
let photos=[],index=0,id=null,saved=[],currentDescription='',busy=false,editing=false,cloneFrom=null,categories=[],dirty=false,deliveryGlobal=true,previewDevice=matchMedia('(max-width:700px)').matches?'phone':'computer';
let localSaveTimer=null,localDbPromise=null;
function localDb(){if(!localDbPromise)localDbPromise=new Promise((resolve,reject)=>{const request=indexedDB.open('dw-o58-local-drafts-v1',1);request.onupgradeneeded=()=>request.result.createObjectStore('drafts',{keyPath:'key'});request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});return localDbPromise;}
async function localDraftPut(key,value){const db=await localDb();return new Promise((resolve,reject)=>{const tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put({key,...value});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});}
async function localDraftGet(key){const db=await localDb();return new Promise((resolve,reject)=>{const req=db.transaction('drafts').objectStore('drafts').get(key);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error)});}
async function localDraftDelete(key){const db=await localDb();return new Promise((resolve,reject)=>{const tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').delete(key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});}
function localDraftKey(){return editing?'edit:'+id:cloneFrom?'clone:'+cloneFrom:id?'draft:'+id:'new';}
function scheduleLocalDraft(){if(!dirty)return;clearTimeout(localSaveTimer);localSaveTimer=setTimeout(()=>{const values=Object.fromEntries(fields.map(k=>[k,$(k).type==='checkbox'?$(k).checked:$(k).value]));void localDraftPut(localDraftKey(),{values,photos:photos.map(p=>({path:p.path||null,key:p.key,fingerprint:p.fingerprint||'',name:p.name||'',blob:p.blob||null,originalName:p.originalName||'',originalBlob:p.originalBlob||null,driveFileId:p.driveFileId||'',originalSha256:p.originalSha256||''})),savedAt:new Date().toISOString()}).then(()=>message('Borrador local guardado.')).catch(()=>message('No se pudo guardar el borrador local.',true));},350);}
async function restoreLocalDraft(key){try{const local=await localDraftGet(key);if(!local)return false;for(const k of fields){if($(k).type==='checkbox')$(k).checked=!!local.values?.[k];else if(local.values?.[k]!==undefined){const value=k==='delivery'&&!['none','ask','available','custom'].includes(local.values[k])?'none':local.values[k];$(k).value=value}}subcategories();photos=(local.photos||[]).map(p=>({...p}));index=0;dirty=true;render();message('Borrador local recuperado. Revisa la ficha y guarda o continúa.');return true}catch{return false}}
function photoUrl(photo){
 if(photo.path)return photo.path.startsWith('api/o58-media/')?'/api/admin/o58-load?media='+photo.path.split('/').at(-1):'/'+photo.path;
 if(!urls.has(photo.key))urls.set(photo.key,URL.createObjectURL(photo.blob));
 return urls.get(photo.key);
}
function clearUrls(){for(const url of urls.values())URL.revokeObjectURL(url);urls.clear();}
function option(value,label){return new Option(label,value);}
function subcategories(){
 const selected=$('subcategory').value;
 $('subcategory').replaceChildren(option('','Sin subcategoría'),...categories.filter(c=>c.parent_id===$('category').value).map(c=>option(c.category_id,c.label)));
 if([...$('subcategory').options].some(o=>o.value===selected))$('subcategory').value=selected;
}
$('category').onchange=subcategories;
async function request(path,options){
 const{r,d:data}=await DWAdminNetwork.json(path,{cache:'no-store',...options});
 if(!r.ok)throw Object.assign(new Error(data.error||'Servicio no disponible'),{duplicate:data.duplicate,status:r.status});
 return data;
}
function message(text,error=false){$('message').textContent=text;$('message').className=error?'error':'';}
$('cleanupMedia').onclick=async()=>{
 const button=$('cleanupMedia'),status=$('mediaCleanupStatus');if(busy)return;
 busy=true;button.disabled=true;status.textContent='Revisando referencias…';
 try{
  const audit=await request('/api/admin/o58-load?mediaAudit=1'),ids=Array.isArray(audit.orphanCandidates)?audit.orphanCandidates.filter(id=>/^[a-f0-9]{64}$/.test(id)):[];
  if(!ids.length){status.textContent='No se encontraron medios huérfanos.';return;}
  if(!window.confirm('Se detectaron '+ids.length+' medios sin referencias. Se volverá a comprobar cada referencia en D1 antes de eliminar. ¿Continuar?')){status.textContent='Limpieza cancelada; no se eliminó ningún medio.';return;}
  let deleted=0;
  for(let i=0;i<ids.length;i+=25){const result=await request('/api/admin/o58-load',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'mediaCleanup',ids:ids.slice(i,i+25)})});deleted+=Number(result.deletedCount||0);}
  const after=await request('/api/admin/o58-load?mediaAudit=1');
  status.textContent='Limpieza terminada: '+deleted+' eliminados; '+after.orphanCount+' candidatos restantes.';
 }catch(error){status.textContent='No se completó la limpieza; los medios en uso están protegidos.';message(error.message||'No se pudo revisar la biblioteca.',true);}
 finally{busy=false;button.disabled=false;}
};
function loadDriveStatus(){$('driveStatus').textContent='Las fotografías se guardan como WebP en el catálogo. Google Drive no es necesario; los originales existentes no se modifican.';}
function button(text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;return b;}
function rotate(from,to){
  if(from===to||!photos[from]||to<0||to>=photos.length)return;
  photos.splice(to,0,photos.splice(from,1)[0]);index=0;dirty=true;render();scheduleLocalDraft();
}
let reorderDrag=null;
document.addEventListener('pointerdown',e=>{
 const image=e.target.closest?.('#photos img');if(!image||busy||!e.isPrimary||e.button!==0)return;
 const item=image.closest('#photos li'),from=Array.from($('photos').children).indexOf(item);if(from<0)return;
  reorderDrag={id:e.pointerId,from,x:e.clientX,y:e.clientY,moved:false};
},true);
document.addEventListener('pointermove',e=>{if(!reorderDrag||reorderDrag.id!==e.pointerId)return;if(Math.hypot(e.clientX-reorderDrag.x,e.clientY-reorderDrag.y)>=8)reorderDrag.moved=true;},true);
document.addEventListener('pointerup',e=>{
 if(!reorderDrag||reorderDrag.id!==e.pointerId)return;const drag=reorderDrag;reorderDrag=null;if(!drag.moved||busy)return;
 const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('#photos li'),to=Array.from($('photos').children).indexOf(target);if(to>=0&&to!==drag.from)rotate(drag.from,to);
},true);
document.addEventListener('pointercancel',e=>{if(reorderDrag?.id===e.pointerId)reorderDrag=null;},true);

async function pixelFingerprint(bmp){const ratio=Math.min(1,1600/Math.max(bmp.width,bmp.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bmp.width*ratio));canvas.height=Math.max(1,Math.round(bmp.height*ratio));const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(bmp,0,0,canvas.width,canvas.height);return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',context.getImageData(0,0,canvas.width,canvas.height).data)),b=>b.toString(16).padStart(2,'0')).join('');}
async function ogJpeg(blob){const bmp=await createImageBitmap(blob);try{const ratio=Math.min(1,1200/Math.max(bmp.width,bmp.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bmp.width*ratio));canvas.height=Math.max(1,Math.round(bmp.height*ratio));canvas.getContext('2d').drawImage(bmp,0,0,canvas.width,canvas.height);let jpeg;for(const quality of [.82,.72,.62,.52]){jpeg=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));if(jpeg?.type==='image/jpeg'&&jpeg.size<=220000)break}if(!jpeg||jpeg.type!=='image/jpeg'||jpeg.size>220000)throw Error('No se pudo generar la portada JPEG para compartir.');const bytes=await jpeg.arrayBuffer(),sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');return{blob:jpeg,sha256}}finally{bmp.close()}}
async function convert(file){
  const bmp = await createImageBitmap(file);
  try{
    const fingerprint=await pixelFingerprint(bmp);
    const isWebp=file.type==='image/webp'&&file.size<=460800&&bmp.width<=1600&&bmp.height<=1600;
    if(isWebp){
      const header=new Uint8Array(await file.slice(0,12).arrayBuffer());
      const validHeader=header.length===12&&String.fromCharCode(...header.slice(0,4))==='RIFF'&&String.fromCharCode(...header.slice(8,12))==='WEBP';
      if(validHeader){
        const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
        const og=await ogJpeg(file);
        return Object.assign({key:hash,blob:file,ogBlob:og.blob,ogSha256:og.sha256,name:file.name,originalBlob:file,originalName:file.name},{fingerprint});
      }
    }
    const ratio = Math.min(1,1600/Math.max(bmp.width,bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1,Math.round(bmp.width*ratio));
    canvas.height = Math.max(1,Math.round(bmp.height*ratio));
    canvas.getContext('2d').drawImage(bmp,0,0,canvas.width,canvas.height);
    let blob;
    for(const quality of [0.91,0.83,0.72,0.60]){
      blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));
      if(blob&&blob.size<=460800)break;
    }
    if(!blob||blob.size>460800)throw Error("La foto supera 450 KB.");
    if(blob?.type!=='image/webp')throw Error('No se pudo convertir a WebP.');
    const verify = await createImageBitmap(blob);verify.close();
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
    const og=await ogJpeg(blob);
    return {key:hash,blob,ogBlob:og.blob,ogSha256:og.sha256,name:file.name,originalBlob:file,originalName:file.name,fingerprint};
  }finally{bmp.close();}
}
async function fingerprint(photo){if(!photo)return null;if(photo.path){const storedId=photo.path.split('/').at(-1);if(/^[a-f0-9]{64}$/.test(storedId))return storedId;}if(photo.fingerprint)return photo.fingerprint;let bmp;try{if(photo.blob)bmp=await createImageBitmap(photo.blob);else{const image=new Image();image.decoding='async';image.src=photoUrl(photo);await image.decode();bmp=await createImageBitmap(image)}photo.fingerprint=await pixelFingerprint(bmp);return photo.fingerprint}catch{return null}finally{bmp?.close()}}
async function upload(files,position){
  if(!files.length||busy)return;
  const before=photos.map(p=>p.key||p.path).join('|');busy=true;render();
  const failures=[],duplicates=[];let incorporated=0;
  try{
    for(const file of files){
      try{
        if(position===undefined&&photos.length>=10)throw Error('Ya alcanzaste el máximo de 10 fotos.');
        const p=await convert(file);
        let duplicate=-1;for(let i=0;i<photos.length;i++){if(i===position)continue;const known=await fingerprint(photos[i]);if(known===p.key||known===p.fingerprint){duplicate=i;break;}}
        if(duplicate>=0){duplicates.push(file.name);continue;}
        if(position===undefined){photos.push(p);index=photos.length-1;}else{photos[position]=p;index=position;}
        incorporated++;
        dirty=true;
        render();
      }catch{failures.push(file.name);}
    }
    message(failures.length?'Fotos conservadas. No se pudo incorporar: '+failures.join(', '):duplicates.length?'Se omitieron '+duplicates.length+' foto(s) repetida(s). Puedes guardar o publicar igualmente.':incorporated>1?incorporated+' fotos incorporadas. La vista previa está actualizada.':'Foto incorporada. La vista previa está actualizada.',!!failures.length);if(before!==photos.map(p=>p.key||p.path).join('|'))dirty=true;
  }finally{busy=false;render();scheduleLocalDraft();}
}
$('upload').onchange=()=>{const files=[...$('upload').files];$('upload').value='';void upload(files);};
const uploadZone=$('upload').labels[0];
function hasDraggedFiles(event){return Array.from(event.dataTransfer?.types||[]).includes('Files');}
uploadZone.ondragenter=event=>{if(hasDraggedFiles(event)){event.preventDefault();uploadZone.classList.add('drag-over');}};
uploadZone.ondragover=event=>{if(hasDraggedFiles(event)){event.preventDefault();event.dataTransfer.dropEffect='copy';uploadZone.classList.add('drag-over');}};
uploadZone.ondragleave=event=>{if(!uploadZone.contains(event.relatedTarget))uploadZone.classList.remove('drag-over');};
uploadZone.ondrop=event=>{event.preventDefault();uploadZone.classList.remove('drag-over');if(hasDraggedFiles(event))void upload(Array.from(event.dataTransfer.files||[]));};
function render(){
  const desc=$('description').value;
  $('previewPanel').classList.toggle('preview-phone-mode',previewDevice==='phone');$('previewComputer').setAttribute('aria-pressed',String(previewDevice==='computer'));$('previewPhone').setAttribute('aria-pressed',String(previewDevice==='phone'));
  $('titleCount').textContent=$('title').value.length+'/100';$('titleCount').className=$('title').value.length>100?'error':'';
  $('draft').disabled=$('publish').disabled=$('upload').disabled=busy;
  $('editorTitle').textContent=editing?'Editar producto':'Crear producto';
  $('publish').textContent=editing?'Actualizar':'Publicar';
  $('pvTitle').textContent=$('title').value||'Título del producto';
  $('pvCode').textContent='Código permanente';
  $('pvCategory').textContent=$('category').selectedOptions[0]?.textContent||'Categoría';
  const catalogProducts=saved.filter(item=>item.state==='Existente');
  const position=catalogProducts.findIndex(item=>item.id===id);
  $('previewPosition').textContent=position>=0?'Producto '+(position+1)+' de '+catalogProducts.length:'Nuevo producto';
  const regular=$('regular').value,promo=$('promo').value;
  const price=$('pvPrice');
  price.replaceChildren();
  if(!regular)price.textContent='A consultar';
  else if(promo){
    const caption=document.createElement('span');caption.className='promo-caption';caption.textContent='¡PRECIO PROMOCIONAL!';
    const old=document.createElement('del');old.textContent='$'+regular;
    const current=document.createElement('strong');current.textContent='$'+promo;
    const regularValue=Number(regular),promoValue=Number(promo);
    const savings=document.createElement('small');savings.className='savings';
    savings.textContent=regularValue>promoValue?'Ahorras $'+(regularValue-promoValue).toFixed(2)+' · '+Math.round((regularValue-promoValue)/regularValue*100)+'%':'';
    price.append(caption,old,current,savings);
  }else price.textContent='$'+regular;
  const delivery=$('pvDelivery'),deliveryMode=$('delivery').value,custom=$('deliveryCustom').value.trim();
  delivery.hidden=!deliveryGlobal||deliveryMode==='none';
  delivery.textContent=deliveryMode==='available'?'🚚 Delivery · Disponible':deliveryMode==='custom'?'🚚 Delivery · '+(custom||'Personalizado'):'🚚 Delivery · A consultar';
  $('deliveryCustomWrap').hidden=deliveryMode!=='custom';
  $('pvDesc').textContent=desc||'La descripción aparecerá aquí.';
  $('pvDesc').classList.toggle('description-placeholder',!desc);
  $('photoCount').textContent=photos.length+'/10';
  $('form').querySelector('.photo-fieldset').classList.toggle('has-photos',photos.length>0);
  $('previewPanel').querySelector('.preview-gallery').classList.toggle('has-gallery',photos.length>1);
  $('photos').replaceChildren();$('viewer').replaceChildren();
  if(photos.length){
    const photo=photos[index]??photos[0],img=document.createElement('img');img.src=photoUrl(photo);img.alt=photo.name||'Foto del producto';
    const previous=button('‹',()=>{index=(index+photos.length-1)%photos.length;render();});
    previous.setAttribute('aria-label','Fotografía anterior');
    const next=button('›',()=>{index=(index+1)%photos.length;render();});
    next.setAttribute('aria-label','Fotografía siguiente');
    const count=document.createElement('span');count.className='photo-count';count.textContent='Foto '+(index+1)+' de '+photos.length;
    $('viewer').append(img,previous,next,count);
    $('previewThumbnails').replaceChildren(...(photos.length>1?photos:[]).map((item,i)=>{
      const li=document.createElement('li'),select=button('',()=>{index=i;render();}),thumb=document.createElement('img');
      select.className='preview-thumb';select.setAttribute('aria-label',(i===0?'Portada':'Fotografía '+(i+1))+(i===index?', seleccionada':', mostrar'));
      select.setAttribute('aria-pressed',String(i===index));thumb.src=photoUrl(item);thumb.alt='';select.append(thumb);li.append(select);return li;
    }));
  }else{
    const empty=document.createElement('div');empty.className='empty-photo';
    const icon=document.createElement('span');icon.setAttribute('aria-hidden','true');icon.textContent='▧';
    const title=document.createElement('strong');title.textContent='Vista previa de fotografías';
    const hint=document.createElement('small');hint.textContent='Agrega una imagen para ver cómo se verá la portada.';
    empty.append(icon,title,hint);$('viewer').append(empty);$('previewThumbnails').replaceChildren();
  }
  photos.forEach((p,i)=>{
    const li=document.createElement('li'),img=document.createElement('img');img.src=photoUrl(p);img.alt='';li.tabIndex=0;li.style.cursor='grab';li.setAttribute('aria-label',(i===0?'Portada':'Foto '+(i+1))+'; arrastra para ordenar o activa para mostrar en el visor');
    li.onkeydown=e=>{if(e.altKey&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const to=i+(e.key==='ArrowUp'?-1:1);if(!busy&&to>=0&&to<photos.length)rotate(i,to);return}if(e.key==='Enter'||e.key===' '){e.preventDefault();index=i;render();}};
    li.onclick=e=>{if(e.target.closest('button'))return;index=i;render();};
    img.draggable=false;img.style.touchAction='none';img.style.userSelect='none';
    const remove=button('×',()=>{photos.splice(i,1);index=Math.max(0,Math.min(index,photos.length-1));dirty=true;render();scheduleLocalDraft();});remove.className='photo-remove';remove.setAttribute('aria-label','Retirar foto '+(i+1));remove.disabled=busy;
    li.append(img,remove);$('photos').append(li);
  });
  if(photos.length>0&&photos.length<10){
    const li=document.createElement('li');li.className='add-photo-item';
    const add=button('',()=>{if(!busy)$('upload').click();});
    const icon=document.createElement('span');icon.className='add-photo-icon';icon.setAttribute('aria-hidden','true');
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    const frame=document.createElementNS('http://www.w3.org/2000/svg','rect');frame.setAttribute('x','3.5');frame.setAttribute('y','6');frame.setAttribute('width','14');frame.setAttribute('height','14');frame.setAttribute('rx','2');
    const extra=document.createElementNS('http://www.w3.org/2000/svg','path');extra.setAttribute('d','M7 6V4.5A1.5 1.5 0 0 1 8.5 3h11A1.5 1.5 0 0 1 21 4.5v11a1.5 1.5 0 0 1-1.5 1.5H18M10.5 13h6m-3-3v6');svg.append(frame,extra);icon.append(svg);
    const label=document.createElement('span');label.textContent='Agregar foto';add.append(icon,label);
    add.className='add-photo-button';add.setAttribute('aria-label','Agregar foto');add.disabled=busy;
    li.append(add);$('photos').append(li);
  }
}
async function refresh(){
 const [data,prices,legacy]=await Promise.all([request('/api/admin/o58-load'),request('/api/admin/prices'),request('/api/admin/products')]);
 categories=data.categories;
 deliveryGlobal=data.deliveryGlobal;
 const currentCategory=$('category').value;
 $('category').replaceChildren(option('','Sin categoría'),...categories.filter(c=>!c.parent_id).map(c=>option(c.category_id,c.label)));
 $('category').value=currentCategory;subcategories();
 const priceById=new Map(prices.products.map(p=>[p.product_id,p]));
 const cents=v=>v===null||v===undefined?'':String(v/100);
 saved=data.drafts.map(p=>({...p,cloneFrom:p.cloneFrom||null,id:p.draftId,state:'Borrador',regular:cents(p.regular),promo:cents(p.promo),available:String(p.available),deliveryMode:p.deliveryMode||(p.delivery?'ask':'none'),deliveryCustom:p.deliveryText||''}));
 for(const p of legacy.products.filter(p=>p.record_type==='product')){
  const price=priceById.get(p.product_id);
  const paths=[...new Set([p.image_path,...(p.images||[])].filter(Boolean))];
  const deliveryText=p.delivery_text||p.delivery||'';
  saved.push({id:p.product_id,edit:true,state:'Existente',code:p.product_id,title:p.name,description:p.description||'',category:p.category_id||'',subcategory:p.subcategory_id||'',photos:paths.map(path=>({path})),regular:cents(price?.regular_cents),promo:price?.promo_active===1?cents(price.promo_cents):'',available:String(price ? price.active===1 : p.active!==false),deliveryMode:deliveryText==='A consultar'?'ask':deliveryText==='Disponible'?'available':deliveryText?'custom':'none',deliveryCustom:deliveryText&&!['A consultar','Disponible'].includes(deliveryText)?deliveryText:''});
 }
}
function open(recordId){
 if(busy)return;
 const p=saved.find(r=>r.id===recordId);
 id=p?.id??null;editing=!!p?.edit;cloneFrom=p?.cloneFrom??null;clearUrls();photos=p?.photos?.map(x=>({...x,key:x.path??x.key}))??[];index=0;
 $('form').reset();$('available').value='true';$('delivery').value='none';$('code').readOnly=editing;
 if(p){
  const delivery=p.deliveryMode??p.delivery??'none';
  const values={...p,delivery:['none','ask','available','custom'].includes(delivery)?delivery:'none',deliveryCustom:p.deliveryCustom??p.deliveryText??''};
  for(const k of fields){
  if($(k).type==='checkbox')$(k).checked=!!values[k];
  else $(k).value=values[k]??'';
  if(k==='category')subcategories();
  }
 }
 if(!p)subcategories();
 currentDescription=p?.description??'';dirty=false;message('');render();
}
async function toPhoto(photo){
 if(photo.path)return {path:photo.path};
 const encode=async blob=>{const bytes=new Uint8Array(await blob.arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(raw)};
 const og=photo.ogBlob?{og_data:await encode(photo.ogBlob),og_sha256:photo.ogSha256}:{};
 return {data:await encode(photo.blob),...og};
}
async function save(action){
 if(busy)return;
 const p=Object.fromEntries(fields.map(k=>[k,$(k).type==='checkbox'?$(k).checked:$(k).value]));
 p.title=p.title.trim();
 if(p.title.length>100&&(!editing||p.title!==saved.find(r=>r.id===id)?.title))return message('El título admite hasta 100 caracteres.',true);
 if(p.delivery==='custom'&&!p.deliveryCustom.trim())return message('Indica las condiciones de delivery personalizado.',true);
 if(p.promo&&(!p.regular||Number(p.promo)>=Number(p.regular)))return message('El precio promocional debe ser menor que el regular.',true);
 if(action==='publish'&&!p.category)return message('Para publicar debes seleccionar una categoría principal activa.',true);
 if(action==='publish'&&(!p.title||!photos.length))return message('Para publicar necesitas título y foto.',true);
 if(!$('regular').checkValidity()||!$('promo').checkValidity())return message('Revisa los precios.',true);
 const previous=saved.find(r=>r.id===id),wasEditing=editing,localKeyBefore=localDraftKey();
 const draftId=previous?.draftId??(id&&!editing?id:crypto.randomUUID());
 busy=true;render();
 try{
  const changedFields=[];if(wasEditing&&previous){const deliveryText=p.delivery==='custom'?p.deliveryCustom.trim():p.delivery==='ask'?'A consultar':p.delivery==='available'?'Disponible':'';const oldDelivery=previous.deliveryCustom||(['ask','available'].includes(previous.deliveryMode)?previous.deliveryMode==='ask'?'A consultar':'Disponible':'');if(p.title!==previous.title)changedFields.push('name');if(p.category!==(previous.category||''))changedFields.push('category_id');if(p.subcategory!==(previous.subcategory||''))changedFields.push('subcategory_id');if(p.description!==(previous.description||''))changedFields.push('description');if(deliveryText!==oldDelivery)changedFields.push('delivery_text');if(Math.round(Number(p.regular||0)*100)!==Math.round(Number(previous.regular||0)*100))changedFields.push('regular_cents');if(Math.round(Number(p.promo||0)*100)!==Math.round(Number(previous.promo||0)*100))changedFields.push('promo_cents','promo_active');if((p.available==='true')!==(String(previous.available)==='true'))changedFields.push('active');const oldPhotos=(previous.photos||[]).map(x=>x.path||x.key).join('|'),newPhotos=photos.map(x=>x.path||x.key).join('|');if(oldPhotos!==newPhotos)changedFields.push('photos');}
   const payload={...p,action,draftId,edit:editing,cloneFrom,changedFields,available:p.available==='true',deliveryMode:p.delivery,deliveryText:p.delivery==='custom'?p.deliveryCustom.trim():'',regular:p.regular?Math.round(Number(p.regular)*100):null,promo:p.promo?Math.round(Number(p.promo)*100):null,photos:await Promise.all(photos.map(toPhoto))};
  const send=()=>request('/api/admin/o58-load',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  let result;
  try{result=await send();}catch(e){if(!e.duplicate||!confirm(e.message))throw e;payload.confirmDuplicate=true;result=await send();}
  id=action==='draft'?draftId:result.product_id;
  await refresh();
  dirty=false;busy=false;clearTimeout(localSaveTimer);await localDraftDelete(localKeyBefore).catch(()=>{});
  if(action==='draft'||(action==='publish'&&!wasEditing))open(null);else open(id);
  message(result.duplicatePhotos?'Ficha guardada. Se omitieron fotos repetidas; la publicación no se bloqueó.':action==='draft'?'Borrador guardado.':wasEditing?'Ficha actualizada en laboratorio.':'Ficha publicada en laboratorio.');
  if(new URLSearchParams(location.search).has('return'))location.href='/admin/';
 }catch(e){message(e.message,true);}
 finally{busy=false;render();}
}
$('form').oninput=()=>{dirty=true;render();scheduleLocalDraft()};$('form').onchange=()=>{dirty=true;render();scheduleLocalDraft()};$('form').onsubmit=e=>e.preventDefault();
$('delivery').onchange=()=>{dirty=true;render();scheduleLocalDraft()};$('deliveryCustom').oninput=()=>{dirty=true;render();scheduleLocalDraft()};
$('previewToggle').onclick=()=>{
 const openPreview=!$('workspace').classList.contains('preview-open');
 $('workspace').classList.toggle('preview-open',openPreview);
 $('previewToggle').setAttribute('aria-expanded',String(openPreview));
 $('previewToggle').textContent=openPreview?'Vista previa abierta':'Ver vista previa';
};
$('previewComputer').onclick=()=>{previewDevice='computer';render()};$('previewPhone').onclick=()=>{previewDevice='phone';render()};
$('backToEditor').onclick=()=>{
 $('workspace').classList.remove('preview-open');
 $('previewToggle').setAttribute('aria-expanded','false');
 $('previewToggle').textContent='Ver vista previa';
};
function startClone(sourceId){const source=saved.find(item=>item.id===sourceId&&item.edit);if(!source)return message('No se encontró la ficha que deseas duplicar.',true);open(sourceId);const title=$('title').value;id=null;editing=false;cloneFrom=sourceId;$('code').value='';$('code').readOnly=false;$('title').value=(title.slice(0,94)+' (copia)').slice(0,100);dirty=true;render();scheduleLocalDraft();message('Copia lista. Se asignará un código y enlace independientes al publicar.');}
$('draft').onclick=()=>void save('draft');$('publish').onclick=()=>void save('publish');
try{await refresh();render();loadDriveStatus();const params=new URLSearchParams(location.search),target=params.get('id'),cloneTarget=params.get('cloneFrom');if(cloneTarget){startClone(cloneTarget)}else if(target){open(target);await restoreLocalDraft(localDraftKey())}else{const cat=params.get('category'),sub=params.get('subcategory');if(cat){$('category').value=cat;subcategories();if(sub)$('subcategory').value=sub;render();}await restoreLocalDraft('new')}}catch(e){if(e.status===401){const login=new URL('/admin/',location.origin);login.searchParams.set('auth_return',location.pathname+location.search+location.hash);location.replace(login.href);}else{message(e.message,true);$('form').querySelectorAll('input,textarea,select,button').forEach(el=>el.disabled=true);}}const exitDialog=$('exitDialog'),returnToM2=new URLSearchParams(location.search).get('m2')==='1',exitTarget=returnToM2?'/admin/m2/':'/admin/';const returnToCatalog=()=>{if(!dirty){location.href=exitTarget;return}exitDialog.showModal()};$('closeEditor').onclick=returnToCatalog;$('backToCatalog').onclick=returnToCatalog;$('exitContinue').onclick=()=>exitDialog.close();$('exitDiscard').onclick=()=>{dirty=false;void localDraftDelete(localDraftKey());location.href=exitTarget};$('exitSave').onclick=()=>{exitDialog.close();$('draft').click()};
