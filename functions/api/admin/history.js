import { authorized } from "./prices.js";
const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
export async function onRequestGet({request,env}){
 if(!await authorized(request,env))return new Response(JSON.stringify({error:"Acceso no autorizado"}),{status:401,headers});
 try{const {results}=await env.CATALOG_DB.prepare("SELECT id, product_id, changed_at, before_json, after_json, changed_by, change_reason FROM catalog_price_history ORDER BY id DESC LIMIT 200").all();return new Response(JSON.stringify({entries:results}),{status:200,headers})}catch{return new Response(JSON.stringify({error:"Servicio no disponible"}),{status:503,headers})}
}
