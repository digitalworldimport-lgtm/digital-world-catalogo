import "../../../products.js";
import { authorized, getSession, sameOrigin, json, parseJson } from "./auth-core.js";

const idPattern=/^DW-(SON|JUG|REB|REA)-[0-9]{3,6}$/;
const text=(v,max)=>typeof v==="string"&&v.length<=max;
const auditReason=p=>typeof p.reason==="string"&&p.reason.trim().length>=3&&p.reason.trim().length<=250;
const quotePath=v=>typeof v==="string"&&/^assets\/[A-Za-z0-9._/-]{1,240}$/.test(v)&&!v.includes("..");
const cleanSpecs=value=>Array.isArray(value)?value.slice(0,30).map(x=>({label:String(x?.label||"").trim().slice(0,80),value:String(x?.value||"").trim().slice(0,240)})).filter(x=>x.label&&x.value):null;
const jsonFields=row=>({images:Array.isArray(JSON.parse(row.gallery_json||"[]"))?JSON.parse(row.gallery_json||"[]"):[],specifications:Array.isArray(JSON.parse(row.specifications_json||"[]"))?JSON.parse(row.specifications_json||"[]"):[]});
async function categories(env){return (await env.CATALOG_DB.prepare("SELECT category_id,parent_id,label,sort_order,active FROM catalog_categories ORDER BY COALESCE(parent_id,''),sort_order,category_id").all()).results}
function idsFor(label,items){const child=items.find(x=>x.label===label&&x.parent_id);return child?{category_id:child.parent_id,subcategory_id:child.category_id}:{category_id:items.find(x=>x.label===label&&!x.parent_id)?.category_id||null,subcategory_id:null}}
function shapeStatic(p,items){const ids=idsFor(p.category,items);return{product_id:p.id,record_type:p.collection?"collection":"product",name:p.name,category_id:ids.category_id,subcategory_id:ids.subcategory_id,category:p.category,description:p.description||"",image_path:p.image||"",images:Array.isArray(p.images)?p.images:[p.image].filter(Boolean),specifications:Array.isArray(p.specifications)?p.specifications:[],specification_source:p.specificationSource||"",delivery_text:p.delivery||"",variant_group_id:null,variant_order:0,active:p.active!==false}}
function applyRow(base,row,items){let p={...base};if(row.name!==null)p.name=row.name;if(row.category_id){p.category_id=row.category_id;const c=items.find(x=>x.category_id===row.subcategory_id)||items.find(x=>x.category_id===row.category_id);if(c)p.category=c.label}if(row.subcategory_id!==null){const c=items.find(x=>x.category_id===row.subcategory_id);if(c)p.category=c.label}if(row.description!==null)p.description=row.description;if(row.image_path!==null)p.image_path=row.image_path;if(row.image_path!==null)p.image=row.image_path;const f=jsonFields(row);if(row.gallery_json!=="[]")p.images=f.images;if(row.specifications_json!=="[]")p.specifications=f.specifications;if(row.specification_source!==null)p.specification_source=row.specification_source,p.specificationSource=row.specification_source;if(row.delivery_text!==null)p.delivery_text=row.delivery_text,p.delivery=row.delivery_text;if(row.variant_group_id!==null)p.variant_group_id=row.variant_group_id;p.variant_order=row.variant_order||0;return p}
function validate(p,cats){if(!p||!idPattern.test(p.product_id||""))return"El código debe tener formato DW-XXX-001.";if(!text(p.name,180)||p.name.trim().length<2)return"El nombre debe tener entre 2 y 180 caracteres.";if(!text(p.description||"",4000))return"La descripción supera 4000 caracteres.";if(!text(p.image_path,240)||!quotePath(p.image_path))return"La portada debe ser una ruta local assets/ existente.";if(!Array.isArray(p.images)||p.images.length<1||p.images.length>20||p.images.some(x=>!quotePath(x)))return"La galería admite entre 1 y 20 rutas locales bajo assets/.";if(!Array.isArray(p.specifications)||p.specifications.length>30||p.specifications.some(x=>!text(x?.label,80)||!x.label.trim()||!text(x?.value,240)||!x.value.trim()))return"Revisa las especificaciones.";if(!text(p.specification_source||"",500)||p.specification_source&&!/^https:\/\//i.test(p.specification_source))return"La fuente de especificaciones debe ser HTTPS.";if(!text(p.delivery_text||"",240))return"El texto de delivery supera 240 caracteres.";if(!auditReason(p))return"Indica el motivo del cambio (3–250 caracteres).";if(p.variant_order!==undefined&&(!Number.isSafeInteger(p.variant_order)||p.variant_order<0))return"El orden de variante debe ser un entero igual o mayor que cero.";const root=cats.find(x=>x.category_id===p.category_id&&!x.parent_id&&x.active===1);if(!root)return"Selecciona una categoría activa.";if(p.subcategory_id){const sub=cats.find(x=>x.category_id===p.subcategory_id&&x.parent_id===p.category_id&&x.active===1);if(!sub)return"La subcategoría no pertenece a la categoría seleccionada."}return""}
function sqlValues(p,actor,reason){return[p.product_id,"product",p.name.trim(),p.category_id,p.subcategory_id||null,p.description||"",p.image_path,JSON.stringify(p.images),JSON.stringify(cleanSpecs(p.specifications)),p.specification_source||"",p.delivery_text||"",p.variant_group_id||null,Number.isSafeInteger(p.variant_order)?p.variant_order:0,actor,reason]}
const upsertSql="INSERT INTO catalog_products(product_id,record_type,name,category_id,subcategory_id,description,image_path,gallery_json,specifications_json,specification_source,delivery_text,variant_group_id,variant_order,updated_at,updated_by,update_reason) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,?,?) ON CONFLICT(product_id) DO UPDATE SET record_type='product',name=excluded.name,category_id=excluded.category_id,subcategory_id=excluded.subcategory_id,description=excluded.description,image_path=excluded.image_path,gallery_json=excluded.gallery_json,specifications_json=excluded.specifications_json,specification_source=excluded.specification_source,delivery_text=excluded.delivery_text,variant_group_id=excluded.variant_group_id,variant_order=excluded.variant_order,updated_at=CURRENT_TIMESTAMP,updated_by=excluded.updated_by,update_reason=excluded.update_reason";
export async function onRequestGet({request,env}){
 if(!await authorized(request,env))return json({error:"Acceso no autorizado"},401);
 try{
  const cats=await categories(env),{results}=await env.CATALOG_DB.prepare("SELECT product_id,record_type,name,category_id,subcategory_id,description,image_path,gallery_json,specifications_json,specification_source,delivery_text,variant_group_id,variant_order FROM catalog_products").all();
  const [history,deleted]=await Promise.all([env.CATALOG_DB.prepare("SELECT entity_id,MIN(changed_at) AS published_at FROM catalog_content_history WHERE module='Productos' AND entity_type='product' AND after_json NOT LIKE '%\"deleted\":true%' GROUP BY entity_id").all(),env.CATALOG_DB.prepare("SELECT DISTINCT entity_id FROM catalog_content_history WHERE module='Productos' AND entity_type='product' AND after_json LIKE '%\"deleted\":true%'").all()]);
  const dates=new Map(history.results.map(x=>[x.entity_id,x.published_at])),deletedIds=new Set(deleted.results.map(x=>x.entity_id));
  const byId=new Map(results.map(r=>[r.product_id,r]));
  const out=(globalThis.DW_CATALOG_METADATA?.products||[]).filter(p=>!deletedIds.has(p.id)).map(p=>{const base=shapeStatic(p,cats),r=byId.get(p.id);return {...(r?applyRow(base,r,cats):base),published_at:dates.get(p.id)||null}});
  const ids=new Set(out.map(p=>p.product_id));
  for(const r of results){if(ids.has(r.product_id)||deletedIds.has(r.product_id))continue;const f=jsonFields(r);const cat=cats.find(c=>c.category_id===r.subcategory_id)||cats.find(c=>c.category_id===r.category_id);out.push({product_id:r.product_id,record_type:r.record_type,name:r.name||r.product_id,category_id:r.category_id,subcategory_id:r.subcategory_id,category:cat?.label||"",description:r.description||"",image_path:r.image_path||"",images:f.images,specifications:f.specifications,specification_source:r.specification_source||"",delivery_text:r.delivery_text||"",variant_group_id:r.variant_group_id,variant_order:r.variant_order||0,active:null,published_at:dates.get(r.product_id)||null})}
  return json({products:out,categories:cats})
 }catch{return json({error:"Servicio no disponible"},503)}
}
export async function onRequestPost({request,env}){
 if(!await authorized(request,env))return json({error:"Acceso no autorizado"},401);
 if(!sameOrigin(request))return json({error:"Origen no permitido"},403);
 const parsed=await parseJson(request,65536);if(parsed.error)return json({error:parsed.error},parsed.status);
 const p=parsed.value,problem=validate(p,await categories(env));if(problem)return json({error:problem},400);
 const actor=(await getSession(request,env))?.username||"Administrador";
 try{
  if((globalThis.DW_CATALOG_METADATA?.products||[]).some(x=>x.id===p.product_id))return json({error:"Ese código ya existe."},409);
  if(await env.CATALOG_DB.prepare("SELECT 1 FROM catalog_prices WHERE product_id=?").bind(p.product_id).first())return json({error:"Ese código ya existe."},409);
  if(p.variant_group_id){const group=(globalThis.DW_CATALOG_METADATA?.products||[]).find(x=>x.id===p.variant_group_id&&x.collection);if(!group)return json({error:"Selecciona un grupo de variantes existente."},400)}
  const after={...p,record_type:"product",active:false};
  const results=await env.CATALOG_DB.batch([
   env.CATALOG_DB.prepare(upsertSql).bind(...sqlValues(p,actor,p.reason.trim())),
   env.CATALOG_DB.prepare("INSERT INTO catalog_prices(product_id,regular_cents,promo_cents,wholesale_cents,wholesale_min_qty,promo_active,active,last_changed_by,last_change_reason) VALUES(?,NULL,NULL,NULL,NULL,0,0,?,?)").bind(p.product_id,actor,"Alta de producto; pendiente de revisión comercial"),
   env.CATALOG_DB.prepare("INSERT INTO catalog_content_history(module,entity_type,entity_id,before_json,after_json,changed_by,change_reason) VALUES('Productos','product',?,NULL,?,?,?)").bind(p.product_id,JSON.stringify(after),actor,p.reason.trim())
  ]);
  if(results.some(x=>x.success===false))throw Error("No se pudo completar el alta");
  return json({ok:true,product_id:p.product_id,active:0},201)
 }catch{return json({error:"No se pudo crear el producto; no se alteró el catálogo público."},400)}
}
export async function onRequestPut({request,env}){
 if(!await authorized(request,env))return json({error:"Acceso no autorizado"},401);
 if(!sameOrigin(request))return json({error:"Origen no permitido"},403);
 const parsed=await parseJson(request,65536);if(parsed.error)return json({error:parsed.error},parsed.status);
 const p=parsed.value,cats=await categories(env),problem=validate(p,cats);if(problem)return json({error:problem},400);
 const actor=(await getSession(request,env))?.username||"Administrador";
 try{
  const staticProduct=(globalThis.DW_CATALOG_METADATA?.products||[]).find(x=>x.id===p.product_id&&!x.collection);
  const current=await env.CATALOG_DB.prepare("SELECT * FROM catalog_products WHERE product_id=? AND record_type='product'").bind(p.product_id).first();
  if(!staticProduct&&!current)return json({error:"Producto no encontrado."},404);
  if(p.variant_group_id&&!((globalThis.DW_CATALOG_METADATA?.products||[]).some(x=>x.id===p.variant_group_id&&x.collection)||await env.CATALOG_DB.prepare("SELECT 1 FROM catalog_products WHERE product_id=? AND record_type='collection'").bind(p.variant_group_id).first()))return json({error:"Selecciona un grupo de variantes existente."},400);
  const before=current?current:shapeStatic(staticProduct,cats),after={...p,record_type:"product"};
  const results=await env.CATALOG_DB.batch([
   env.CATALOG_DB.prepare(upsertSql).bind(...sqlValues(p,actor,p.reason.trim())),
   env.CATALOG_DB.prepare("INSERT INTO catalog_content_history(module,entity_type,entity_id,before_json,after_json,changed_by,change_reason) VALUES('Productos','product',?,?,?,?,?)").bind(p.product_id,JSON.stringify(before),JSON.stringify(after),actor,p.reason.trim())
  ]);
  if(results.some(x=>x.success===false))throw Error("No se pudo guardar");
  return json({ok:true,product_id:p.product_id})
 }catch{return json({error:"No se pudieron guardar los cambios."},400)}
}

export async function onRequestDelete({request,env}){
 if(!await authorized(request,env))return json({error:"Acceso no autorizado"},401);
 if(!sameOrigin(request))return json({error:"Origen no permitido"},403);
 const id=new URL(request.url).searchParams.get("id");
 if(!idPattern.test(id||""))return json({error:"Código de producto inválido."},400);
 const actor=(await getSession(request,env))?.username||"Administrador";
 try{
  const [row,deleted]=await Promise.all([
   env.CATALOG_DB.prepare("SELECT * FROM catalog_products WHERE product_id=? AND record_type='product'").bind(id).first(),
   env.CATALOG_DB.prepare("SELECT 1 FROM catalog_content_history WHERE module='Productos' AND entity_type='product' AND after_json LIKE '%\"deleted\":true%' AND entity_id=? LIMIT 1").bind(id).first()
  ]);
  const base=(globalThis.DW_CATALOG_METADATA?.products||[]).find(x=>x.id===id&&!x.collection);
  if(deleted)return json({error:"La ficha ya fue eliminada."},410);
  if(!row&&!base)return json({error:"Producto no encontrado."},404);
  const before=row?{product_id:id,name:row.name,category_id:row.category_id,subcategory_id:row.subcategory_id,description:row.description,image_path:row.image_path,gallery_json:row.gallery_json}:shapeStatic(base,await categories(env));
  await env.CATALOG_DB.batch([
   env.CATALOG_DB.prepare("INSERT INTO catalog_prices(product_id,active,promo_active,last_changed_by,last_change_reason) VALUES(?,0,0,?,'Eliminación confirmada desde O58') ON CONFLICT(product_id) DO UPDATE SET active=0,promo_active=0,last_changed_by=excluded.last_changed_by,last_change_reason=excluded.last_change_reason,updated_at=CURRENT_TIMESTAMP").bind(id,actor),
   env.CATALOG_DB.prepare("INSERT INTO catalog_content_history(module,entity_type,entity_id,before_json,after_json,changed_by,change_reason) VALUES('Productos','product',?,?,?,?,'Eliminación confirmada desde O58')").bind(id,JSON.stringify(before),JSON.stringify({deleted:true}),actor)
  ]);
  return json({ok:true,product_id:id,deleted:true});
 }catch{return json({error:"No se pudo retirar la ficha del catálogo."},400)}
}
