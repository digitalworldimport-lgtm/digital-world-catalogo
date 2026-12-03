import { authorized } from "./prices.js";
import { json } from "./auth-core.js";

export async function onRequestGet({request,env}){
 if(!await authorized(request,env))return json({error:"Acceso no autorizado"},401);
 try{
  const {results}=await env.CATALOG_DB.prepare("SELECT module,entity_type,entity_id,changed_at,before_json,after_json,changed_by,change_reason FROM (SELECT 'Precios' AS module,'product' AS entity_type,product_id AS entity_id,changed_at,before_json,after_json,changed_by,change_reason FROM catalog_price_history UNION ALL SELECT module,entity_type,entity_id,changed_at,before_json,after_json,changed_by,change_reason FROM catalog_content_history) ORDER BY changed_at DESC LIMIT 300").all();
  return json({entries:results})
 }catch{return json({error:"Servicio no disponible"},503)}
}
