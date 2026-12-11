const $ = id => document.getElementById(id);
const fields=['title','code','category','subcategory','regular','promo','available','delivery','deliveryCustom','description'];
const urls=new Map();
let photos=[],index=0,id=null,saved=[],currentDescription='',busy=false,editing=false,categories=[],dirty=false,deliveryGlobal=true,previewDevice=matchMedia('(max-width:700px)').matches?'phone':'computer';
let localSaveTimer=null,localDbPromise=null;
function localDb(){if(!localDbPromise)localDbPromise=new Promise((resolve,reject)=>{const request=indexedDB.open('dw-o58-local-drafts-v1',1);request.onupgradeneeded=()=>request.result.createObjectStore('drafts',{keyPath:'key'});request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});return localDbPromise;}
async function localDraftPut(key,value){const db=await localDb();return new Promise((resolve,reject)=>{const tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put({key,...value});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});}
async function localDraftGet(key){const db=await localDb();return new Promise((resolve,reject)=>{const req=db.transaction('drafts').objectStore('drafts').get(key);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error)});}
async function localDraftDelete(key){const db=await localDb();return new Promise((resolve,reject)=>{const tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').delete(key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});}
function localDraftKey(){return editing?'edit:'+id:id?'draft:'+id:'new';}
function scheduleLocalDraft(){if(!dirty)return;clearTimeout(localSaveTimer);localSaveTimer=setTimeout(()=>{const values=Object.fromEntries(fields.map(k=>[k,$(k).type==='checkbox'?$(k).checked:$(k).value]));void localDraftPut(localDraftKey(),{values,photos:photos.map(p=>({path:p.path||null,key:p.key,name:p.name||'',blob:p.blob||null,originalName:p.originalName||'',originalBlob:p.originalBlob||null,driveFileId:p.driveFileId||'',originalSha256:p.originalSha256||''})),savedAt:new Date().toISOString()}).then(()=>message('Borrador local guardado.')).catch(()=>message('No se pudo guardar el borrador local.',true));},350);}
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
let driveConnected=false,driveCanConnect=false;
function formatBytes(n){if(!Number.isFinite(n))return 'sin dato';const units=['B','KB','MB','GB'];let v=n,i=0;while(v>=1024&&i<units.length-1){v/=1024;i++}return v.toFixed(i?1:0)+' '+units[i]}
async function loadDriveStatus(){
 try{
  const s=await request('/api/admin/drive/status');
  driveConnected=!!s.connected;driveCanConnect=!!s.canConnect;
  $('driveConnect').hidden=!driveCanConnect;
  $('driveStatus').textContent=driveConnected?(s.quota?.availableBytes===null?'Drive privado conectado · cuota libre no informada':'Drive privado conectado · '+formatBytes(s.quota?.availableBytes)+' libres'):'Originales pendientes de archivado permanente en Drive.';
 }catch{
  driveConnected=false;driveCanConnect=false;$('driveConnect').hidden=true;
  $('driveStatus').textContent='Drive se conecta desde el hostname fijo del laboratorio; el original queda en este dispositivo mientras tanto.';
 }
}
async function archiveOriginal(photo){
 if(!photo.originalBlob||photo.originalSha256)return;
 const form=new FormData();form.set('file',photo.originalBlob,photo.originalName||photo.name||'original');
 const r=await fetch('/api/admin/drive/originals',{method:'POST',body:form,cache:'no-store',credentials:'same-origin'});
 let data={};try{data=await r.json()}catch{}
 if(!r.ok)throw new Error(data.error||'No se pudo archivar el original.');
 photo.driveFileId=data.fileId;photo.originalSha256=data.sha256;
}
async function syncPendingOriginals(){
 if(!driveConnected)return;
 let changed=false,failed=false;
 for(const photo of photos){
  if(photo.originalBlob&&!photo.originalSha256){
   try{await archiveOriginal(photo);changed=true}catch{failed=true}
  }
 }
 if(changed){dirty=true;scheduleLocalDraft()}
 $('driveStatus').textContent=failed?'Hay originales pendientes; se conservan en este dispositivo.':'Originales archivados en Drive privado.';
}
async function connectDrive(){
 if(busy)return;
 const values=Object.fromEntries(fields.map(k=>[k,$(k).type==='checkbox'?$(k).checked:$(k).value]));
 await localDraftPut(localDraftKey(),{values,photos:photos.map(p=>({path:p.path||null,key:p.key,name:p.name||'',blob:p.blob||null,originalName:p.originalName||'',originalBlob:p.originalBlob||null,driveFileId:p.driveFileId||'',originalSha256:p.originalSha256||''})),savedAt:new Date().toISOString()});
 const response=await request('/api/admin/drive/connect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({returnTo:location.pathname+location.search})});
 location.assign(response.authorizationUrl);
}
$('driveConnect').onclick=()=>void connectDrive().catch(e=>message(e.message,true));
function button(text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;return b;}
function rotate(from,to){
  if(from===to||!photos[from]||to<0||to>=photos.length)return;
  photos.splice(to,0,photos.splice(from,1)[0]);index=0;dirty=true;render();scheduleLocalDraft();
}
async function convert(file){
  const bmp = await createImageBitmap(file);
  try{
    const isWebp=file.type==='image/webp'&&file.size<=460800&&bmp.width<=1600&&bmp.height<=1600;
    if(isWebp){
      const header=new Uint8Array(await file.slice(0,12).arrayBuffer());
      const validHeader=header.length===12&&String.fromCharCode(...header.slice(0,4))==='RIFF'&&String.fromCharCode(...header.slice(8,12))==='WEBP';
      if(validHeader){
        const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
        return {key:hash,blob:file,name:file.name,originalBlob:file,originalName:file.name};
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
    return {key:hash,blob,name:file.name,originalBlob:file,originalName:file.name};
  }finally{bmp.close();}
}
async function upload(files,position){
  if(!files.length||busy)return;
  const before=photos.map(p=>p.key||p.path).join('|');busy=true;render();
  const failures=[],pendingArchive=[];
  try{
    for(const file of files){
      try{
        if(position===undefined&&photos.length>=10)throw Error('Ya alcanzaste el máximo de 10 fotos.');
        const p=await convert(file);
        if(driveConnected)try{await archiveOriginal(p)}catch{pendingArchive.push(file.name)}
        const duplicate=photos.findIndex(x=>x.key===p.key);
        if(position===undefined){if(duplicate<0)photos.push(p);}
        else if(duplicate<0||duplicate===position)photos[position]=p;
        else throw Error('La foto ya está en otra posición.');
      }catch{failures.push(file.name);}
    }
    index=0;
    message(failures.length?'Fotos conservadas. No se pudo incorporar: '+failures.join(', '):pendingArchive.length?'Fotos incorporadas; originales pendientes: '+pendingArchive.join(', '):'Fotos verificadas. Guarda para conservar los cambios.',!!failures.length);if(before!==photos.map(p=>p.key||p.path).join('|'))dirty=true;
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
  $('count').textContent=desc.length+' caracteres';$('titleCount').textContent=$('title').value.length+' / 100 caracteres';$('titleCount').className=$('title').value.length>100?'error':'';
  $('draft').disabled=$('publish').disabled=$('upload').disabled=busy;
  $('editorTitle').textContent=editing?'Editar producto':'Crear producto';
  $('publish').textContent=editing?'Actualizar':'Publicar';
  $('pvTitle').textContent=$('title').value||'Título del producto';
  $('pvCode').textContent=$('code').value?'Código: '+$('code').value:'Código permanente';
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
  $('photoCount').textContent=photos.length+' / 10';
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
    const li=document.createElement('li'),img=document.createElement('img');img.src=photoUrl(p);img.alt='';li.draggable=!busy;li.tabIndex=0;li.setAttribute('aria-label',(i===0?'Portada':'Foto '+(i+1))+'; usa Alt y flechas para cambiar el orden');
    li.onkeydown=e=>{if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const to=i+(e.key==='ArrowUp'?-1:1);if(!busy&&to>=0&&to<photos.length)rotate(i,to);};
    li.ondragstart=e=>e.dataTransfer.setData('text/plain',String(i));
    li.ondragover=e=>e.preventDefault();
    li.ondrop=e=>{e.preventDefault();if(!busy)rotate(Number(e.dataTransfer.getData('text/plain')),i);};
    const name=document.createElement('span');name.textContent=i===0?'Portada':String(i+1);
    const replace=button('Reemplazar',()=>{const f=document.createElement('input');f.type='file';f.accept=$('upload').accept;f.onchange=()=>void upload([...f.files],i);f.click();});
    const up=button('↑',()=>rotate(i,i-1)),down=button('↓',()=>rotate(i,i+1));
    up.setAttribute('aria-label','Subir foto '+(i+1));down.setAttribute('aria-label','Bajar foto '+(i+1));
    up.disabled=busy||i===0;down.disabled=busy||i===photos.length-1;replace.disabled=busy;
    const remove=button('×',()=>{photos.splice(i,1);index=0;dirty=true;render();scheduleLocalDraft();});remove.setAttribute('aria-label','Retirar foto '+(i+1));remove.disabled=busy;
    if(p.originalSha256){const original=button('Descargar original',()=>{location.href='/api/admin/drive/originals?sha='+encodeURIComponent(p.originalSha256)});li.append(img,name,up,down,replace,original,remove)}else li.append(img,name,up,down,replace,remove);$('photos').append(li);
  });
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
 saved=data.drafts.map(p=>({...p,id:p.draftId,state:'Borrador',regular:cents(p.regular),promo:cents(p.promo),available:String(p.available),deliveryMode:p.deliveryMode||(p.delivery?'ask':'none'),deliveryCustom:p.deliveryText||''}));
 for(const p of legacy.products.filter(p=>p.record_type==='product')){
  const price=priceById.get(p.product_id);
  const paths=[...new Set([p.image_path,...(p.images||[])].filter(Boolean))];
  const deliveryText=p.delivery_text||p.delivery||'';
  saved.push({id:p.product_id,edit:true,state:'Existente',code:p.product_id,title:p.name,description:p.description||'',category:p.category_id||'',subcategory:p.subcategory_id||'',photos:paths.map(path=>({path})),regular:cents(price?.regular_cents),promo:price?.promo_active===1?cents(price.promo_cents):'',available:String(price ? price.active===1 : p.active!==false),deliveryMode:deliveryText==='A consultar'?'ask':deliveryText==='Disponible'?'available':deliveryText?'custom':'none',deliveryCustom:deliveryText&&!['A consultar','Disponible'].includes(deliveryText)?deliveryText:''});
 }
}
async function showProductOriginals(productId){
 const box=$('driveOriginals');box.replaceChildren();
 if(!productId||!driveConnected)return;
 try{
  const data=await request('/api/admin/drive/originals?product='+encodeURIComponent(productId));
  for(const item of data.originals||[]){
   const link=document.createElement('a');link.href='/api/admin/drive/originals?sha='+encodeURIComponent(item.sha256);link.textContent='Descargar original · '+item.fileName;link.setAttribute('download','');box.append(link);
  }
 }catch{}
}
function open(recordId){
 if(busy)return;
 const p=saved.find(r=>r.id===recordId);
 id=p?.id??null;editing=!!p?.edit;clearUrls();photos=p?.photos?.map(x=>({...x,key:x.path??x.key}))??[];index=0;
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
 currentDescription=p?.description??'';dirty=false;message('');render();void showProductOriginals(id);
}
async function toPhoto(photo){
 if(photo.path)return {path:photo.path,...(photo.originalSha256?{originalSha256:photo.originalSha256}:{})};
 const bytes=new Uint8Array(await photo.blob.arrayBuffer());
 let raw='';
 for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return {data:btoa(raw),...(photo.originalSha256?{originalSha256:photo.originalSha256}:{})};
}
async function save(action){
 if(busy)return;
 const p=Object.fromEntries(fields.map(k=>[k,$(k).type==='checkbox'?$(k).checked:$(k).value]));
 p.title=p.title.trim();
 if(p.title.length>100&&(!editing||p.title!==saved.find(r=>r.id===id)?.title))return message('El título admite hasta 100 caracteres.',true);
 if(p.delivery==='custom'&&!p.deliveryCustom.trim())return message('Indica las condiciones de delivery personalizado.',true);
 if(p.promo&&(!p.regular||Number(p.promo)>=Number(p.regular)))return message('El precio promocional debe ser menor que el regular.',true);
 if(action==='publish'&&(!p.title||!photos.length))return message('Para publicar necesitas título y foto.',true);
 if(action==='publish'&&photos.some(photo=>photo.originalBlob&&!photo.originalSha256))return message('Conecta Drive y archiva todos los originales antes de publicar.',true);
 if(!$('regular').checkValidity()||!$('promo').checkValidity())return message('Revisa los precios.',true);
 const previous=saved.find(r=>r.id===id),wasEditing=editing,localKeyBefore=localDraftKey();
 const draftId=previous?.draftId??(id&&!editing?id:crypto.randomUUID());
 busy=true;render();
 try{
  const payload={...p,action,draftId,edit:editing,available:p.available==='true',deliveryMode:p.delivery,deliveryText:p.delivery==='custom'?p.deliveryCustom.trim():'',regular:p.regular?Math.round(Number(p.regular)*100):null,promo:p.promo?Math.round(Number(p.promo)*100):null,photos:await Promise.all(photos.map(toPhoto))};
  const send=()=>request('/api/admin/o58-load',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  let result;
  try{result=await send();}catch(e){if(!e.duplicate||!confirm(e.message))throw e;payload.confirmDuplicate=true;result=await send();}
  id=action==='draft'?draftId:result.product_id;
  await refresh();
  dirty=false;busy=false;clearTimeout(localSaveTimer);await localDraftDelete(localKeyBefore).catch(()=>{});
  if(action==='publish'&&!wasEditing)open(null);else open(id);
  message(action==='draft'?'Borrador guardado.':wasEditing?'Ficha actualizada en laboratorio.':'Ficha publicada en laboratorio.');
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
$('draft').onclick=()=>void save('draft');$('publish').onclick=()=>void save('publish');
try{await refresh();render();await loadDriveStatus();const params=new URLSearchParams(location.search),target=params.get('id');if(target){open(target);await restoreLocalDraft(localDraftKey())}else{const cat=params.get('category'),sub=params.get('subcategory');if(cat){$('category').value=cat;subcategories();if(sub)$('subcategory').value=sub;render();}await restoreLocalDraft('new')}if(driveConnected)await syncPendingOriginals()}catch(e){if(e.status===401){const login=new URL('/admin/',location.origin);login.searchParams.set('auth_return',location.pathname+location.search+location.hash);location.replace(login.href);}else{message(e.message,true);$('form').querySelectorAll('input,textarea,select,button').forEach(el=>el.disabled=true);}}const exitDialog=$('exitDialog');const returnToCatalog=()=>{if(!dirty){location.href='/admin/';return}exitDialog.showModal()};$('closeEditor').onclick=returnToCatalog;$('backToCatalog').onclick=returnToCatalog;$('exitContinue').onclick=()=>exitDialog.close();$('exitDiscard').onclick=()=>{dirty=false;void localDraftDelete(localDraftKey());location.href='/admin/'};$('exitSave').onclick=()=>{exitDialog.close();$('draft').click()};
