import {getSession,json,parseJson,sameOrigin} from "./auth-core.js";
import {labEnabled,storedPhoto} from "./o58-guard.js";
const code=/^DW-(SON|JUG|REB|REA)-[0-9]{3,6}$/;
const staticPhoto=/^assets\/[A-Za-z0-9._/-]{1,240}$/;
const cents=v=>v===null||(Number.isSafeInteger(v)&&v>0&&v<=100000000);
const pattern=/^[0-9a-f-]{36}$/;
const reject=(s,code=400)=>json({error:s},code);
const photoHash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),n=>n.toString(16).padStart(2,"0")).join("");
function validWebp(bytes){
 if(bytes.length<30||bytes.length>460800)return false;
 const ascii=(start,len)=>String.fromCharCode(...bytes.subarray(start,start+len));
 if(ascii(0,4)!=="RIFF"||ascii(8,4)!=="WEBP"||!["VP8 ","VP8L","VP8X"].includes(ascii(12,4)))return false;
 return new DataView(bytes.buffer).getUint32(4,true)+8===bytes.length;
}
function validJpeg(bytes){if(bytes.length<128||bytes.length>220000||bytes[0]!==0xff||bytes[1]!==0xd8)return false;let i=2,frame=false,scan=false;while(i<bytes.length){if(bytes[i++]!==0xff)return false;while(i<bytes.length&&bytes[i]===0xff)i++;const marker=bytes[i++];if(marker===0xd9)return frame&&scan&&i===bytes.length;if(marker===0xda){if(i+2>bytes.length)return false;const length=bytes[i]*256+bytes[i+1];if(length<2||i+length>bytes.length)return false;scan=true;return bytes.at(-2)===0xff&&bytes.at(-1)===0xd9}if(marker===0x01||marker>=0xd0&&marker<=0xd7)continue;if(i+2>bytes.length)return false;const length=bytes[i]*256+bytes[i+1];if(length<2||i+length>bytes.length)return false;if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){if(length<8)return false;const h=bytes[i+3]*256+bytes[i+4],w=bytes[i+5]*256+bytes[i+6];if(!w||!h||w>1200||h>1200)return false;frame=true}i+=length}return false}
export async function onRequestGet({request,env}){
 if(!await labEnabled(env))return reject("Solo laboratorio",404);
 if(!await getSession(request,env))return reject("Acceso no autorizado",401);
 const db=env.CATALOG_DB;
 const search=new URL(request.url).searchParams;
 if(search.has("status"))return json({ok:true});
 if(search.has("mediaAudit")){
  const [mediaRows,products,drafts]=await Promise.all([
   db.prepare("SELECT id FROM o58_media ORDER BY id").all(),
   db.prepare("SELECT image_path,gallery_json FROM catalog_products WHERE record_type='product'").all(),
   db.prepare("SELECT payload FROM o58_drafts").all()
  ]);
  const used=new Set();
  const addPath=value=>{if(typeof value!=="string")return;const match=value.match(/([a-f0-9]{64})$/);if(match)used.add(match[1]);};
  for(const product of products.results){addPath(product.image_path);try{for(const path of JSON.parse(product.gallery_json||"[]"))addPath(path)}catch{}}
  for(const row of drafts.results){try{for(const photo of JSON.parse(row.payload).photos||[])addPath(photo.path)}catch{}}
  const ids=mediaRows.results.map(row=>row.id),orphans=ids.filter(id=>!used.has(id));
  return json({mode:"dry-run",mediaCount:ids.length,referencedCount:ids.length-orphans.length,orphanCount:orphans.length,orphanCandidates:orphans,deleted:false});
 }
 const mediaId=search.get("media");
 if(mediaId!==null){
  if(!/^[a-f0-9]{64}$/.test(mediaId))return reject("Foto no encontrada",404);
  const m=await db.prepare("SELECT bytes FROM o58_media WHERE id=?").bind(mediaId).first();
  return m?new Response(new Uint8Array(m.bytes),{headers:{"Content-Type":"image/webp","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}}):reject("Foto no encontrada",404);
 }
 const [drafts,categories,products]=await Promise.all([
 db.prepare("SELECT payload FROM o58_drafts ORDER BY updated_at DESC").all(),
 db.prepare("SELECT category_id,parent_id,label,active FROM catalog_categories ORDER BY sort_order,label").all(),
 db.prepare("SELECT product_id, name, description, category_id, subcategory_id, image_path, gallery_json FROM catalog_products WHERE record_type='product'").all()]);
 const deliveryGlobal=(await db.prepare("SELECT value FROM o58_settings WHERE key='delivery_enabled'").first())?.value===1;
 return json({deliveryGlobal,drafts:drafts.results.map(r=>JSON.parse(r.payload)),categories:categories.results,products:products.results});
}
export async function onRequestPost({request,env}){
 if(!await labEnabled(env))return reject("Solo laboratorio",404);
 const actor=await getSession(request,env);
 if(!actor)return reject("Acceso no autorizado",401);
 if(!sameOrigin(request))return reject("Origen no permitido",403);
 const length=Number(request.headers.get("Content-Length")||0);
 if(length>10000000)return reject("Carga demasiado grande",413);
 const parsed=await parseJson(request,10000000);
 if(parsed.error)return reject(parsed.error,parsed.status);
 const p=parsed.value,db=env.CATALOG_DB;
 if(p?.action==="mediaCleanup"){
  if(!Array.isArray(p.ids)||p.ids.length<1||p.ids.length>25||p.ids.some(id=>typeof id!=="string"||!/^[a-f0-9]{64}$/.test(id)))return reject("Lista de medios inválida.");
  const ids=[...new Set(p.ids)];
  const statements=ids.map(id=>db.prepare(`DELETE FROM o58_media WHERE id=?
   AND NOT EXISTS(SELECT 1 FROM catalog_products p WHERE p.image_path=('api/o58-media/'||?) OR json_valid(COALESCE(p.gallery_json,'[]'))=0 OR EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(COALESCE(p.gallery_json,'[]'))=1 THEN p.gallery_json ELSE '[]' END) WHERE value=('api/o58-media/'||?)))
   AND NOT EXISTS(SELECT 1 FROM o58_drafts d,json_each(CASE WHEN json_type(d.payload,'$.photos')='array' THEN json_extract(d.payload,'$.photos') ELSE '[]' END) photo WHERE photo.type='object' AND json_extract(photo.value,'$.path')=('api/o58-media/'||?))`).bind(id,id,id,id));
  try{
   const results=await db.batch(statements),deletedIds=ids.filter((_,i)=>Number(results[i]?.meta?.changes||0)>0);
   return json({ok:true,deletedIds,deletedCount:deletedIds.length,skippedCount:ids.length-deletedIds.length});
  }catch{return reject("No se completó la limpieza; no se eliminaron medios en uso.",409);}
 }
 if(!p||!pattern.test(p.draftId||"")||!["draft","publish"].includes(p.action)||typeof p.description!=="string"||!Array.isArray(p.photos)||p.photos.length>10)return reject("Revisa los datos de la ficha.");
 const title=typeof p.title==="string"?p.title.trim():"";
 if(p.action==="publish"&&(!p.category||!await db.prepare("SELECT category_id FROM catalog_categories WHERE category_id=? AND parent_id IS NULL AND active=1").bind(p.category).first()))return reject("Para publicar, selecciona una categoría principal activa.");
 if(p.action==="publish"&&!p.edit&&!p.code){
  const prefix=p.category==="cat-munecas"||p.category==="cat-otros-juguetes"?"DW-JUG-":"DW-SON-";
  for(let attempt=0;attempt<32;attempt++){
   const candidate=prefix+String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,"0");
   const inDb=await db.prepare("SELECT 1 FROM catalog_products WHERE product_id=? UNION SELECT 1 FROM catalog_prices WHERE product_id=? LIMIT 1").bind(candidate,candidate).first();
   if(!inDb){p.code=candidate;break;}
  }
  if(!p.code)return reject("No se pudo reservar un código independiente; vuelve a intentar.",409);
 }
 const existing=code.test(p.code||"")?await db.prepare("SELECT * FROM catalog_products WHERE product_id=? AND record_type='product'").bind(p.code).first():null;
 const priorPrice=code.test(p.code||"")?await db.prepare("SELECT * FROM catalog_prices WHERE product_id=?").bind(p.code).first():null;
 const previousTitle=existing?.name??"";
 if(title.length>100&&(!p.edit||title!==previousTitle))return reject("El título admite hasta 100 caracteres.");
 if(p.action==="publish"&&(!code.test(p.code||"")||!title||!p.photos.length))return reject("Para publicar, indica título y una foto válida.");
 let cloneSource=null,clonePaths=new Set();
 if(p.cloneFrom){
  if(p.edit||!code.test(p.cloneFrom)||p.cloneFrom===p.code)return reject("Ficha de origen para duplicación inválida.");
  cloneSource=await db.prepare("SELECT * FROM catalog_products WHERE product_id=? AND record_type='product'").bind(p.cloneFrom).first();
  if(!cloneSource)return reject("No se encontró la ficha de origen.",404);
  for(const path of [cloneSource.image_path,...JSON.parse(cloneSource.gallery_json||"[]")])if(typeof path==="string")clonePaths.add(path);
 }
 if(!cents(p.regular)||!cents(p.promo)||(p.promo!==null&&(p.regular===null||p.promo>=p.regular)))return reject("Revisa los precios.");
 const deliveryModes={none:"",ask:"A consultar",available:"Disponible"};
 let deliveryText="";
 if(typeof p.deliveryMode==="string"){
  if(p.deliveryMode==="custom"){
   deliveryText=typeof p.deliveryText==="string"?p.deliveryText.trim():"";
   if(!deliveryText||deliveryText.length>120)return reject("El delivery personalizado admite entre 1 y 120 caracteres.");
  }else if(Object.hasOwn(deliveryModes,p.deliveryMode))deliveryText=deliveryModes[p.deliveryMode];
  else return reject("Selecciona una opción de delivery válida.");
 }else deliveryText=p.delivery===true?"A consultar":"";
 if(p.action==="publish"&&!!(existing||priorPrice)!==!!p.edit)return reject("El identificador ya existe o no corresponde a la ficha seleccionada.",409);
 if(p.action==="publish"&&!p.edit&&!p.confirmDuplicate&&await db.prepare("SELECT product_id FROM catalog_products WHERE lower(name)=lower(?) LIMIT 1").bind(title).first())return json({error:"Posible duplicado. Confirma para continuar.",duplicate:true},409);
 if(p.category&&p.action==="draft"&&!await db.prepare("SELECT category_id FROM catalog_categories WHERE category_id=? AND parent_id IS NULL AND active=1").bind(p.category).first()&&p.category!==existing?.category_id)return reject("Categoría inválida.");
 if(p.subcategory&&(!p.category||(!await db.prepare("SELECT category_id FROM catalog_categories WHERE category_id=? AND parent_id=? AND active=1").bind(p.subcategory,p.category).first()&&(p.action==="publish"||p.subcategory!==existing?.subcategory_id))))return reject("Subcategoría inválida.");
 const media=[],gallery=[];
 for(const photo of p.photos){
  if(p.cloneFrom&&typeof photo?.path==="string"&&!clonePaths.has(photo.path))return reject("La copia solo puede reutilizar fotos de la ficha de origen.");
  if(typeof photo?.data==="string"&&photo.data.length<=614400){
   let bytes;
   try{bytes=Uint8Array.from(atob(photo.data),c=>c.charCodeAt(0));}catch{return reject("Foto inválida.");}
   if(!validWebp(bytes))return reject("La foto debe ser un WebP válido de hasta 450 KB.");
   let ogBytes;try{if(typeof photo.og_data!=="string"||photo.og_data.length>300000||!/^[a-f0-9]{64}$/.test(photo.og_sha256||""))return reject("Falta la portada JPEG segura para compartir.");ogBytes=Uint8Array.from(atob(photo.og_data),c=>c.charCodeAt(0));}catch{return reject("Portada JPEG inválida.");}
   if(!validJpeg(ogBytes)||await photoHash(ogBytes)!==photo.og_sha256)return reject("La portada JPEG o su hash no son válidos.");
   const hash=await photoHash(bytes);
   media.push(db.prepare("INSERT INTO o58_media(id,bytes,og_bytes) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET og_bytes=excluded.og_bytes WHERE o58_media.bytes=excluded.bytes AND o58_media.og_bytes IS NULL").bind(hash,bytes.buffer,ogBytes.buffer));
   gallery.push("api/o58-media/"+hash);
  }else if(typeof photo?.path==="string"&&photo.path.length<=247&&(staticPhoto.test(photo.path)&&!photo.path.includes("..")||storedPhoto.test(photo.path))){
   if(storedPhoto.test(photo.path)&&!await db.prepare("SELECT id FROM o58_media WHERE id=?").bind(photo.path.split("/").at(-1)).first())return reject("No existe la imagen guardada.");
   if(staticPhoto.test(photo.path)&&!(p.cloneFrom?clonePaths.has(photo.path):[existing?.image_path,...JSON.parse(existing?.gallery_json||"[]")].includes(photo.path)))return reject("La foto existente no pertenece a esta ficha.");
   gallery.push(photo.path);
  }else return reject("Foto inválida.");
 }
 const unique=[...new Set(gallery)],duplicatePhotoCount=gallery.length-unique.length;
 try{
  if(p.action==="draft"){
   await db.batch([...media,db.prepare("INSERT INTO o58_drafts(id,payload) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=CURRENT_TIMESTAMP").bind(p.draftId,JSON.stringify({...p,photos:unique.map(path=>({path}))}))]);
   return json({ok:true,state:"draft",duplicatePhotos:duplicatePhotoCount>0});
  }
  const before=existing??null;
  const after={product_id:p.code,name:title,category_id:p.category||null,subcategory_id:p.subcategory||null,description:p.description,image_path:unique[0],images:unique,delivery_text:deliveryText,o58_price:{regular_cents:p.regular,promo_cents:p.promo,promo_active:Number(p.promo!==null),active:Number(p.available===true)}};
  const specifications=existing?.specifications_json??"[]";
  const editFields=new Set(Array.isArray(p.changedFields)?p.changedFields:["name","category_id","subcategory_id","description","delivery_text","photos","regular_cents","promo_cents","promo_active","active"]);
  const allowedFields=new Set(["name","category_id","subcategory_id","description","delivery_text","photos","regular_cents","promo_cents","promo_active","active"]);
  if([...editFields].some(field=>!allowedFields.has(field)))return reject("Lista de cambios no válida.");
  if(p.edit&&editFields.size===0)return json({ok:true,product_id:p.code,unchanged:true});
  const statements=[...media];
  if(p.edit&&existing){
   const set=[],values=[];
   const productValues={name:title,category_id:p.category||null,subcategory_id:p.subcategory||null,description:p.description,delivery_text:deliveryText};
   for(const field of ["name","category_id","subcategory_id","description","delivery_text"])if(editFields.has(field)){set.push(field+"=?");values.push(productValues[field]);}
   if(editFields.has("photos")){set.push("image_path=?","gallery_json=?");values.push(unique[0],JSON.stringify(unique));}
   if(set.length){set.push("updated_at=CURRENT_TIMESTAMP","updated_by=?","update_reason=?");values.push(actor.username,"Carga O58");statements.push(db.prepare("UPDATE catalog_products SET "+set.join(",")+" WHERE product_id=?").bind(...values,p.code));}
   const priceSet=[],priceValues=[];
   const priceFields={regular_cents:p.regular,promo_cents:p.promo,promo_active:Number(p.promo!==null),active:Number(p.available===true)};
   for(const field of ["regular_cents","promo_cents","promo_active","active"])if(editFields.has(field)){priceSet.push(field+"=?");priceValues.push(priceFields[field]);}
   if(priceSet.length){
    if(priorPrice){priceSet.push("updated_at=CURRENT_TIMESTAMP","last_changed_by=?","last_change_reason=?");priceValues.push(actor.username,"Carga O58");statements.push(db.prepare("UPDATE catalog_prices SET "+priceSet.join(",")+" WHERE product_id=?").bind(...priceValues,p.code));}
    else statements.push(db.prepare("INSERT INTO catalog_prices(product_id,regular_cents,promo_cents,promo_active,active,last_changed_by,last_change_reason) VALUES(?,?,?,?,?,?,'Carga O58')").bind(p.code,p.regular,p.promo,Number(p.promo!==null),Number(p.available===true),actor.username));
   }
  }else{
   statements.push(db.prepare("INSERT INTO catalog_products(product_id,name,category_id,subcategory_id,description,image_path,gallery_json,specifications_json,specification_source,delivery_text,updated_by,update_reason) VALUES(?,?,?,?,?,?,?,?,?,?,?,'Carga O58')").bind(p.code,title,p.category||null,p.subcategory||null,p.description,unique[0],JSON.stringify(unique),specifications,existing?.specification_source??null,deliveryText,actor.username));
   if(p.edit&&priorPrice){
    const priceSet=[],priceValues=[],priceMap={regular_cents:p.regular,promo_cents:p.promo,promo_active:Number(p.promo!==null),active:Number(p.available===true)};
    for(const field of ["regular_cents","promo_cents","promo_active","active"])if(editFields.has(field)){priceSet.push(field+"=?");priceValues.push(priceMap[field]);}
    if(priceSet.length){priceSet.push("updated_at=CURRENT_TIMESTAMP","last_changed_by=?","last_change_reason=?");priceValues.push(actor.username,"Carga O58");statements.push(db.prepare("UPDATE catalog_prices SET "+priceSet.join(",")+" WHERE product_id=?").bind(...priceValues,p.code));}
   }else statements.push(db.prepare("INSERT INTO catalog_prices(product_id,regular_cents,promo_cents,promo_active,active,last_changed_by,last_change_reason) VALUES(?,?,?,?,?,?,'Carga O58')").bind(p.code,p.regular,p.promo,Number(p.promo!==null),Number(p.available===true),actor.username));
  }
  const beforeSnapshot=before?{...before,o58_price:priorPrice||null}:null;
  const audit=db.prepare("INSERT INTO catalog_content_history(module,entity_type,entity_id,before_json,after_json,changed_by,change_reason) VALUES('Productos','product',?,?,?,?, 'Carga O58')").bind(p.code,beforeSnapshot?JSON.stringify(beforeSnapshot):null,JSON.stringify(after),actor.username);
  statements.push(audit,db.prepare("INSERT OR IGNORE INTO o58_published VALUES(?)").bind(p.code),db.prepare("DELETE FROM o58_drafts WHERE id=?").bind(p.draftId));
  await db.batch(statements);
  return json({ok:true,product_id:p.code,duplicatePhotos:duplicatePhotoCount>0});
 }catch{return reject("No se completó el guardado. Revisa la ficha y vuelve a intentar.",409);}
}

export async function onRequestPut({request,env}){
 if(!await labEnabled(env))return reject("Solo laboratorio",404);
 if(!await getSession(request,env))return reject("Acceso no autorizado",401);
 if(!sameOrigin(request))return reject("Origen no permitido",403);
 const parsed=await parseJson(request,1000);
 if(parsed.error)return reject(parsed.error,parsed.status);
 if(typeof parsed.value?.deliveryGlobal!=="boolean")return reject("Indica el estado de Delivery.");
 await env.CATALOG_DB.prepare("UPDATE o58_settings SET value=? WHERE key='delivery_enabled'").bind(Number(parsed.value.deliveryGlobal)).run();
 return json({ok:true,deliveryGlobal:parsed.value.deliveryGlobal});
}
