import "../../../products.js";
import { authorized, getSession, sameOrigin, json, parseJson } from "./auth-core.js";

const slug=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,48);
const auditOk=p=>typeof p.reason==="string"&&p.reason.trim().length>=3&&p.reason.trim().length<=250;
async function list(env){return(await env.CATALOG_DB.prepare("SELECT category_id,parent_id,label,sort_order,active,created_at,updated_at FROM catalog_categories ORDER BY COALESCE(parent_id,''),sort_order,category_id").all()).results}
async function hasActiveProducts(category,env,cats){
 const staticProducts=(globalThis.DW_CATALOG_METADATA?.products||[]).filter(p=>!p.collection);
 const {results:prices}=await env.CATALOG_DB.prepare("SELECT product_id,active FROM catalog_prices").all();
 const active=new Set(prices.filter(r=>r.active===1).map(r=>r.product_id));
 const childLabels=new Set(cats.filter(c=>c.parent_id===category.category_id).map(c=>c.label));
 for(const p of staticProducts){if(!active.has(p.id))continue;const assigned=cats.find(c=>c.label===p.category);if(assigned&&(assigned.category_id===category.category_id||assigned.parent_id===category.category_id))return true;if(childLabels.has(p.category))return true}
 const q=await env.CATALOG_DB.prepare("SELECT 1 FROM catalog_products cp JOIN catalog_prices p ON p.product_id=cp.product_id WHERE p.active=1 AND (cp.category_id=? OR cp.subcategory_id=?) LIMIT 1").bind(category.category_id,category.category_id).first();
 return !!q
}
export async function onRequestGet({request,env}){
 if(!await authorized(request,env))return json({error:"Acceso no autorizado"},401);
 try{return json({categories:await list(env)})}catch{return json({error:"Servicio no disponible"},503)}
}
export async function onRequestPost({request,env}){
 if(!await authorized(request,env))return json({error:"Acceso no autorizado"},401);
 if(!sameOrigin(request))return json({error:"Origen no permitido"},403);
 const parsed=await parseJson(request,8192);if(parsed.error)return json({error:parsed.error},parsed.status);
 const p=parsed.value, label=String(p?.label||"").trim(), parentId=p?.parent_id||null;
 if(!label||label.length>80||p.active!==undefined&&![0,1].includes(p.active)||!auditOk(p))return json({error:"Indica una etiqueta válida, un estado válido y un motivo (3–250 caracteres)."},400);
 const id=String(p.category_id||((parentId?"sub-":"cat-")+slug(label)));
 if(!/^(cat|sub)-[a-z0-9-]{2,48}$/.test(id))return json({error:"Identificador de categoría inválido."},400);
 const actor=(await getSession(request,env))?.username||"Administrador";
 try{
  const cats=await list(env);
  if(cats.some(c=>c.category_id===id||c.parent_id===parentId&&c.label.toLocaleLowerCase()===label.toLocaleLowerCase()))return json({error:"Ya existe una categoría con esa etiqueta."},409);
  if(parentId&&!cats.some(c=>c.category_id===parentId&&!c.parent_id&&c.active===1))return json({error:"La categoría superior no existe o está inactiva."},400);
  const sort=Number.isSafeInteger(p.sort_order)?Math.max(0,Math.min(9999,p.sort_order)):cats.filter(c=>c.parent_id===parentId).length+1;
  const active=p.active===0?0:1;
  const after={category_id:id,parent_id:parentId,label,sort_order:sort,active};
  await env.CATALOG_DB.batch([
   env.CATALOG_DB.prepare("INSERT INTO catalog_categories(category_id,parent_id,label,sort_order,active) VALUES(?,?,?,?,?)").bind(id,parentId,label,sort,active),
   env.CATALOG_DB.prepare("INSERT INTO catalog_content_history(module,entity_type,entity_id,before_json,after_json,changed_by,change_reason) VALUES('Categorías','category',?,NULL,?,?,?)").bind(id,JSON.stringify(after),actor,p.reason.trim())
  ]);
  return json({ok:true,category:after},201)
 }catch{return json({error:"No se pudo crear la categoría."},400)}
}
export async function onRequestPut({request,env}){
 if(!await authorized(request,env))return json({error:"Acceso no autorizado"},401);
 if(!sameOrigin(request))return json({error:"Origen no permitido"},403);
 const parsed=await parseJson(request,8192);if(parsed.error)return json({error:parsed.error},parsed.status);
 const p=parsed.value,label=String(p?.label||"").trim();
 if(!p?.category_id||!label||label.length>80||![0,1].includes(p.active)||!auditOk(p))return json({error:"Revisa etiqueta, estado y motivo."},400);
 const actor=(await getSession(request,env))?.username||"Administrador";
 try{
  const cats=await list(env),before=cats.find(c=>c.category_id===p.category_id);if(!before)return json({error:"Categoría no encontrada."},404);
  if(cats.some(c=>c.category_id!==before.category_id&&c.parent_id===before.parent_id&&c.label.toLocaleLowerCase()===label.toLocaleLowerCase()))return json({error:"Ya existe una categoría con esa etiqueta."},409);
  if(before.active===1&&p.active===0&&await hasActiveProducts(before,env,cats))return json({error:"Primero mueve o desactiva los productos asociados."},409);
  const sort=Number.isSafeInteger(p.sort_order)?Math.max(0,Math.min(9999,p.sort_order)):before.sort_order;
  const after={category_id:before.category_id,parent_id:before.parent_id,label,sort_order:sort,active:p.active};
  await env.CATALOG_DB.batch([
   env.CATALOG_DB.prepare("UPDATE catalog_categories SET label=?,sort_order=?,active=?,updated_at=CURRENT_TIMESTAMP WHERE category_id=?").bind(label,sort,p.active,before.category_id),
   env.CATALOG_DB.prepare("INSERT INTO catalog_content_history(module,entity_type,entity_id,before_json,after_json,changed_by,change_reason) VALUES('Categorías','category',?,?,?,?,?)").bind(before.category_id,JSON.stringify(before),JSON.stringify(after),actor,p.reason.trim())
  ]);
  return json({ok:true,category:after})
 }catch{return json({error:"No se pudo guardar la categoría."},400)}
}

export async function onRequestDelete({request,env}){
 if(!await authorized(request,env))return json({error:"Acceso no autorizado"},401);
 if(!sameOrigin(request))return json({error:"Origen no permitido"},403);
 const parsed=await parseJson(request,8192);if(parsed.error)return json({error:parsed.error},parsed.status);
 const p=parsed.value,id=String(p?.category_id||"");
 if(!/^(cat|sub)-[a-z0-9-]{2,48}$/.test(id)||!auditOk(p))return json({error:"Identificador y motivo de eliminación inválidos."},400);
 const actor=(await getSession(request,env))?.username||"Administrador";
 try{
  const cats=await list(env),before=cats.find(c=>c.category_id===id);
  if(!before)return json({error:"Categoría no encontrada."},404);
  if(cats.some(c=>c.parent_id===id))return json({error:"No se puede eliminar: primero mueve o elimina las subcategorías dependientes."},409);
  const linked=await env.CATALOG_DB.prepare("SELECT 1 FROM catalog_products WHERE category_id=? OR subcategory_id=? LIMIT 1").bind(id,id).first();
  if(linked)return json({error:"No se puede eliminar: hay productos asociados a esta categoría."},409);
  const staticProducts=(globalThis.DW_CATALOG_METADATA?.products||[]).filter(x=>!x.collection);
  const parent=cats.find(c=>c.category_id===before.parent_id);
  if(staticProducts.some(x=>x.category===before.label||x.category===parent?.label))return json({error:"No se puede eliminar: hay productos asociados a esta categoría."},409);
  await env.CATALOG_DB.batch([
   env.CATALOG_DB.prepare("DELETE FROM catalog_categories WHERE category_id=?").bind(id),
   env.CATALOG_DB.prepare("INSERT INTO catalog_content_history(module,entity_type,entity_id,before_json,after_json,changed_by,change_reason) VALUES('Categorías','category',?,?,?,?,?)").bind(id,JSON.stringify(before),JSON.stringify({deleted:true,category_id:before.category_id,parent_id:before.parent_id,label:before.label,sort_order:before.sort_order,active:before.active}),actor,p.reason.trim())
  ]);
  return json({ok:true,deleted:id})
 }catch{return json({error:"No se pudo eliminar la categoría."},503)}
}
