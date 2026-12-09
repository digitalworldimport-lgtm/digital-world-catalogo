const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
const auditOk=p=>typeof p?.actor==="string"&&p.actor.trim().length>=2&&p.actor.trim().length<=80&&(p.reason===undefined||p.reason===null||(typeof p.reason==="string"&&p.reason.trim().length<=250));const autoAuditReason=p=>{const changes=[];if(Object.hasOwn(p,"active"))changes.push("disponibilidad "+(p.active===1?"Disponible":"No disponible"));if(Object.hasOwn(p,"promo_active"))changes.push("promoci\u00f3n "+(p.promo_active===1?"activada":"desactivada"));if(["regular_cents","promo_cents","wholesale_cents","wholesale_min_qty"].some(k=>Object.hasOwn(p,k)))changes.push("precios/condiciones comerciales");return("Cambio autom\u00e1tico desde administraci\u00f3n: "+(changes.join("; ")||"actualizaci\u00f3n comercial")+".").slice(0,250)};
import { authorized, sameOrigin } from "./auth-core.js";
export { authorized };
export async function onRequestGet({request,env}){
 if(!await authorized(request,env))return reply({error:"Acceso no autorizado"},401);
 try{const {results}=await env.CATALOG_DB.prepare("SELECT product_id, regular_cents, promo_cents, wholesale_cents, wholesale_min_qty, promo_active, active, updated_at FROM catalog_prices ORDER BY product_id").all();return reply({products:results})}catch{return reply({error:"Servicio no disponible"},503)}
}
const groups={"PORT-INT":"DW-REB-","PORT-REA":"DW-REA-"};
export async function onRequestPut({request,env}){
 if(!await authorized(request,env))return reply({error:"Acceso no autorizado"},401);
 if(!sameOrigin(request))return reply({error:"Origen no permitido"},403);
 if(!request.headers.get("Content-Type")?.startsWith("application/json"))return reply({error:"Formato inválido"},415);
 try{
 const raw=await request.text();if(raw.length>4096)return reply({error:"Solicitud demasiado grande"},413);
 const p=JSON.parse(raw);
 if(!auditOk(p))return reply({error:"Indica un responsable v\u00e1lido."},400);
 const actor=p.actor.trim(),reason=typeof p.reason==="string"&&p.reason.trim().length>=3?p.reason.trim():autoAuditReason(p);
 if(p&&groups[p.product_id]){
 const prefix=groups[p.product_id], cents=v=>v===null||(Number.isSafeInteger(v)&&v>=0&&v<=100000000);
 if(![p.regular_cents,p.promo_cents,p.wholesale_cents].every(cents)||!(p.wholesale_min_qty===null||(Number.isSafeInteger(p.wholesale_min_qty)&&p.wholesale_min_qty>=1&&p.wholesale_min_qty<=100000))||![0,1].includes(p.promo_active)||(p.promo_active===1&&(p.regular_cents===null||p.promo_cents===null||p.promo_cents>=p.regular_cents)))return reply({error:"Datos inválidos"},400);
 const r=await env.CATALOG_DB.prepare("UPDATE catalog_prices SET regular_cents=?,promo_cents=?,wholesale_cents=?,wholesale_min_qty=?,promo_active=?,last_changed_by=?,last_change_reason=?,updated_at=CURRENT_TIMESTAMP WHERE product_id LIKE ?").bind(p.regular_cents,p.promo_cents,p.wholesale_cents,p.wholesale_min_qty,p.promo_active,actor,reason,prefix+"%").run();
 return r.meta.changes>0?reply({ok:true}):reply({error:"Grupo no encontrado"},404);
 }
 if(p&&/^DW-(REB|REA)-[0-9]{3,6}$/.test(p.product_id)){
 if(![0,1].includes(p.active)||Object.keys(p).some(k=>!["product_id","active","actor","reason"].includes(k)))return reply({error:"Modifica los precios desde el grupo"},400);
 const r=await env.CATALOG_DB.prepare("UPDATE catalog_prices SET active=?,last_changed_by=?,last_change_reason=?,updated_at=CURRENT_TIMESTAMP WHERE product_id=?").bind(p.active,actor,reason,p.product_id).run();
 return r.meta.changes>0?reply({ok:true}):reply({error:"Variante no encontrada"},404);
 }
 const cents=v=>v===null||(Number.isSafeInteger(v)&&v>=0&&v<=100000000);
 if(!p||typeof p.product_id!=="string"||!/^DW-(SON|JUG|REB|REA)-[0-9]{3,6}$/.test(p.product_id)||![p.regular_cents,p.promo_cents,p.wholesale_cents].every(cents)||!(p.wholesale_min_qty===null||(Number.isSafeInteger(p.wholesale_min_qty)&&p.wholesale_min_qty>=1&&p.wholesale_min_qty<=100000))||![0,1].includes(p.active)||![0,1].includes(p.promo_active)|| (p.promo_active===1&&(p.regular_cents===null||p.promo_cents===null||p.promo_cents>=p.regular_cents)))return reply({error:"Datos inválidos"},400);
 const r=await env.CATALOG_DB.prepare("UPDATE catalog_prices SET regular_cents=?,promo_cents=?,wholesale_cents=?,wholesale_min_qty=?,promo_active=?,active=?,last_changed_by=?,last_change_reason=?,updated_at=CURRENT_TIMESTAMP WHERE product_id=?").bind(p.regular_cents,p.promo_cents,p.wholesale_cents,p.wholesale_min_qty,p.promo_active,p.active,actor,reason,p.product_id).run();
 return r.meta.changes>0?reply({ok:true}):reply({error:"Producto no encontrado"},404);
 }catch{return reply({error:"No se pudo guardar"},400)}
}

export async function onRequestPost({request,env}){
 if(!await authorized(request,env))return reply({error:"Acceso no autorizado"},401);
 if(!sameOrigin(request))return reply({error:"Origen no permitido"},403);
 if(!request.headers.get("Content-Type")?.startsWith("application/json"))return reply({error:"Formato inválido"},415);
 try{
 const raw=await request.text();if(raw.length>4096)return reply({error:"Solicitud demasiado grande"},413);
 const p=JSON.parse(raw);
 if(!p||typeof p.product_id!=="string"||!/^DW-(SON|JUG|REB|REA)-[0-9]{3,6}$/.test(p.product_id)||!(p.regular_cents===null||(Number.isSafeInteger(p.regular_cents)&&p.regular_cents>=0&&p.regular_cents<=100000000)))return reply({error:"Datos inválidos"},400);
 const r=await env.CATALOG_DB.prepare("INSERT INTO catalog_prices(product_id,regular_cents,active,promo_active) VALUES(?,?,0,0) ON CONFLICT(product_id) DO NOTHING").bind(p.product_id,p.regular_cents).run();
 return r.meta.changes===1?reply({ok:true,active:0},201):reply({error:"Código existente; no se modificó"},409);
 }catch{return reply({error:"No se pudo crear el registro"},400)}
}
