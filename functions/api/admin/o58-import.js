import {getSession,json,parseJson,sameOrigin} from "./auth-core.js";
import {labEnabled,o58PreviewRequest} from "./o58-guard.js";
const MAX=10000000, PHOTO=460800, BASE="f0041844084dc39ff58708041199a931a93c98e6";
const CODE=/^DW-(SON|JUG|REB|REA)-[0-9]{3,6}$/, HEX=/^[a-f0-9]{64}$/;
const fail=(error,status=400)=>json({error},status);
const canonical=v=>Array.isArray(v)?"["+v.map(canonical).join(",")+"]":v&&typeof v==="object"?"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}":JSON.stringify(v);
const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("");
function webp(b){return b.length>=30&&b.length<=PHOTO&&String.fromCharCode(...b.subarray(0,4))==="RIFF"&&String.fromCharCode(...b.subarray(8,12))==="WEBP"&&["VP8 ","VP8L","VP8X"].includes(String.fromCharCode(...b.subarray(12,16)))&&new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(4,true)+8===b.length}
function jpeg(b){if(b.length<128||b.length>220000||b[0]!==0xff||b[1]!==0xd8)return false;let i=2,frame=false;while(i<b.length){if(b[i++]!==0xff)return false;while(i<b.length&&b[i]===0xff)i++;const marker=b[i++];if(marker===0xd9)return frame&&i===b.length;if(marker===0xda){if(i+2>b.length)return false;const n=b[i]*256+b[i+1];return n>=2&&i+n<=b.length&&b.at(-2)===0xff&&b.at(-1)===0xd9}if(marker===0x01||marker>=0xd0&&marker<=0xd7)continue;if(i+2>b.length)return false;const n=b[i]*256+b[i+1];if(n<2||i+n>b.length)return false;if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){if(n<8||!b[i+5]&&!b[i+6]||!b[i+3]&&!b[i+4]||b[i+5]*256+b[i+6]>1200||b[i+3]*256+b[i+4]>1200)return false;frame=true}i+=n}return false}
function productError(p){
 if(!p||typeof p!=="object"||!CODE.test(p.product_id||"")||typeof p.source_key!=="string"||!p.source_key||p.source_key.length>180)return "Identidad de ficha inválida.";
 if(p.review_status!=="APPROVED_FOR_PILOT"||p.excluded!==false)return "La ficha no está aprobada para importación.";
 if(typeof p.title!=="string"||!p.title.trim()||p.title.length>180||typeof p.description!=="string"||p.description.length>4000||typeof p.delivery!=="string"||p.delivery.length>240||typeof p.availability!=="string"||p.availability.length>120)return "Datos comerciales inválidos.";
 if(!["CONFIRMED","AUTHORIZED_NO_PRICE"].includes(p.price_status)||typeof p.promo_active!=="boolean")return "Estado de precio inválido.";
 const money=n=>n===null||(Number.isSafeInteger(n)&&n>0&&n<=100000000);
 if(!money(p.regular_cents)||!money(p.promo_cents)||(p.price_status==="CONFIRMED"&&p.regular_cents===null)||(p.price_status==="AUTHORIZED_NO_PRICE"&&(p.regular_cents!==null||p.promo_cents!==null||p.promo_active)))return "Precio incompatible con su autorización.";
 if(p.promo_active&&(p.promo_cents===null||p.regular_cents===null||p.promo_cents>=p.regular_cents))return "Promoción inválida.";
 if(p.category_id!==null&&typeof p.category_id!=="string"||p.subcategory_id!==null&&typeof p.subcategory_id!=="string"||p.variant_group_id!==null&&(typeof p.variant_group_id!=="string"||p.variant_group_id.length>80)||!Number.isSafeInteger(p.variant_order)||p.variant_order<0)return "Clasificación o variante inválida.";
 if(!Array.isArray(p.photos)||p.photos.length<1||p.photos.length>10||new Set(p.photos).size!==p.photos.length)return "Galería inválida.";
 return "";
}
export async function onRequestPost({request,env}){
 if(!o58PreviewRequest(request,env)||!await labEnabled(env))return fail("Solo Preview/O58-B aislado.",404);
 if(!await getSession(request,env))return fail("Acceso no autorizado.",401);
 if(!sameOrigin(request))return fail("Origen no permitido.",403);
 if(Number(request.headers.get("Content-Length")||0)>MAX)return fail("Carga demasiado grande.",413);
 const parsed=await parseJson(request,MAX);if(parsed.error)return fail(parsed.error,parsed.status);
 const x=parsed.value,db=env.CATALOG_DB;
 if(!x||x.scope!=="O58-B-LOCAL-ONLY"||x.base_sha!==BASE||!/^O58-0[1-4]$/.test(x.batch_id||""))return fail("Manifiesto O58-B inválido.");
 if(x.action==="product"){
  const p=x.product,e=productError(p);if(e)return fail(e);
  if(!Array.isArray(x.photos)||x.photos.length!==p.photos.length)return fail("Medios incompletos.");
  if(p.category_id&&!await db.prepare("SELECT 1 FROM catalog_categories WHERE category_id=? AND parent_id IS NULL").bind(p.category_id).first())return fail("Categoría no aprobada.");
  if(p.subcategory_id&&(!p.category_id||!await db.prepare("SELECT 1 FROM catalog_categories WHERE category_id=? AND parent_id=?").bind(p.subcategory_id,p.category_id).first()))return fail("Subcategoría no aprobada.");
  const gallery=[],photoDigests=[],media=[];
  for(const f of x.photos){
   if(!f||typeof f.filename!=="string"||!p.photos.includes(f.filename)||typeof f.data!=="string"||f.data.length>614400||!HEX.test(f.sha256||"")||typeof f.og_data!=="string"||f.og_data.length>300000||!HEX.test(f.og_sha256||""))return fail("Referencia fotográfica inválida.");
   let bytes,ogBytes;try{bytes=Uint8Array.from(atob(f.data),c=>c.charCodeAt(0));ogBytes=Uint8Array.from(atob(f.og_data),c=>c.charCodeAt(0))}catch{return fail("Fotografía inválida.")}
   if(!webp(bytes)||await sha(bytes)!==f.sha256||!jpeg(ogBytes)||await sha(ogBytes)!==f.og_sha256)return fail("WebP/JPEG o hash inválido.");
   gallery.push("api/o58-media/"+f.sha256);photoDigests.push(f.sha256+":"+f.og_sha256);
   media.push(db.prepare("INSERT INTO o58_media(id,bytes,og_bytes) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET og_bytes=excluded.og_bytes WHERE o58_media.bytes=excluded.bytes AND o58_media.og_bytes IS NULL").bind(f.sha256,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),ogBytes.buffer.slice(ogBytes.byteOffset,ogBytes.byteOffset+ogBytes.byteLength)));
  }
  if(new Set(x.photos.map(f=>f.filename)).size!==p.photos.length)return fail("Hay fotografías duplicadas o faltantes.");
  const digest=await sha(new TextEncoder().encode(canonical({product:p,photo_digests:photoDigests})));
  const old=await db.prepare("SELECT product_id,digest,batch_id FROM o58_import_log WHERE source_key=? OR product_id=?").bind(p.source_key,p.product_id).first();
  if(old)return old.product_id===p.product_id&&old.digest===digest&&old.batch_id===x.batch_id?json({ok:true,product_id:p.product_id,digest,replayed:true}):fail("El código o fuente ya existe con otro contenido.",409);
  if(await db.prepare("SELECT 1 FROM o58_import_batches WHERE batch_id=?").bind(x.batch_id).first())return fail("El lote ya fue finalizado.",409);
  if(await db.prepare("SELECT 1 FROM catalog_products WHERE product_id=?").bind(p.product_id).first()||await db.prepare("SELECT 1 FROM catalog_prices WHERE product_id=?").bind(p.product_id).first())return fail("El código ya existe fuera del lote.",409);
  const galleryJson=JSON.stringify(gallery),statements=[...media,
   db.prepare("INSERT INTO catalog_products(product_id,name,category_id,subcategory_id,description,image_path,gallery_json,delivery_text,variant_group_id,variant_order,updated_by,update_reason) VALUES(?,?,?,?,?,?,?,?,?,?,?,'Importación aislada O58-B')").bind(p.product_id,p.title.trim(),p.category_id,p.subcategory_id,p.description.trim(),gallery[0],galleryJson,p.delivery,p.variant_group_id,p.variant_order,"Importador O58-B"),
   db.prepare("INSERT INTO catalog_prices(product_id,regular_cents,promo_cents,promo_active,active,last_changed_by,last_change_reason) VALUES(?,?,?,?,0,?,'Importación aislada inactiva')").bind(p.product_id,p.regular_cents,p.promo_cents,Number(p.promo_active),"Importador O58-B"),
   db.prepare("INSERT INTO o58_published(product_id) VALUES(?)").bind(p.product_id),
   db.prepare("INSERT INTO catalog_content_history(module,entity_type,entity_id,before_json,after_json,changed_by,change_reason) VALUES('Productos','product',?,NULL,?,?,'Importación aislada O58-B inactiva')").bind(p.product_id,canonical(p),"Importador O58-B"),
   db.prepare("INSERT INTO o58_import_log(source_key,product_id,digest,batch_id,source_availability,price_status) VALUES(?,?,?,?,?,?)").bind(p.source_key,p.product_id,digest,x.batch_id,p.availability,p.price_status)
  ];
  try{await db.batch(statements);return json({ok:true,product_id:p.product_id,digest,replayed:false})}catch{return fail("No se guardó la ficha; la operación se revirtió.",409)}
 }
 if(x.action==="finalize"){
  if(!Array.isArray(x.products)||x.products.length<1||x.products.length>30)return fail("Índice de lote inválido.");
  const keys=new Set(),ids=new Set();for(const r of x.products){if(!r||typeof r.source_key!=="string"||!CODE.test(r.product_id||"")||!HEX.test(r.digest||"")||keys.has(r.source_key)||ids.has(r.product_id))return fail("Índice de lote inválido.");keys.add(r.source_key);ids.add(r.product_id)}
  const ordered=[...x.products].sort((a,b)=>a.source_key.localeCompare(b.source_key)),digest=await sha(new TextEncoder().encode(ordered.map(r=>r.source_key+"\t"+r.product_id+"\t"+r.digest).join("\n")));
  const rows=(await db.prepare("SELECT source_key,product_id,digest FROM o58_import_log WHERE batch_id=? ORDER BY source_key").bind(x.batch_id).all()).results||[];
  if(rows.length!==ordered.length||rows.some((r,i)=>r.source_key!==ordered[i].source_key||r.product_id!==ordered[i].product_id||r.digest!==ordered[i].digest))return fail("El lote está incompleto o no coincide.",409);
  const prior=await db.prepare("SELECT digest,product_count FROM o58_import_batches WHERE batch_id=?").bind(x.batch_id).first();
  if(prior)return prior.digest===digest&&prior.product_count===rows.length?json({ok:true,batch_id:x.batch_id,product_count:rows.length,digest,replayed:true}):fail("El lote finalizado no coincide.",409);
  try{await db.prepare("INSERT INTO o58_import_batches(batch_id,digest,product_count) VALUES(?,?,?)").bind(x.batch_id,digest,rows.length).run();return json({ok:true,batch_id:x.batch_id,product_count:rows.length,digest,replayed:false})}catch{return fail("No se pudo cerrar el lote.",409)}
 }
 return fail("Acción inválida.");
}
