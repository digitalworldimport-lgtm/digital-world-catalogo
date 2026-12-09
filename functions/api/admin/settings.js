import { authorized } from "./prices.js";
import { sameOrigin } from "./auth-core.js";

const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
const clean=(value,min,max)=>typeof value==="string"&&value.trim().length>=min&&value.trim().length<=max;

async function current(env,key="public_price_downloads"){
 const row=await env.CATALOG_DB.prepare("SELECT setting_value FROM catalog_settings WHERE setting_key=?").bind(key).first();
 return row?.setting_value==="1"?1:0;
}

export async function onRequestGet({request,env}){
 if(!await authorized(request,env))return reply({error:"Acceso no autorizado"},401);
 try{return reply({public_price_downloads:await current(env,"public_price_downloads"),public_product_views:await current(env,"public_product_views")})}catch{return reply({error:"Servicio no disponible"},503)}
}

export async function onRequestPut({request,env}){
 if(!await authorized(request,env))return reply({error:"Acceso no autorizado"},401);
 if(!sameOrigin(request))return reply({error:"Origen no permitido"},403);
 if(!request.headers.get("Content-Type")?.startsWith("application/json"))return reply({error:"Formato inválido"},415);
 try{
  const raw=await request.text();if(raw.length>2048)return reply({error:"Solicitud demasiado grande"},413);
  const p=JSON.parse(raw);
  const key=p.setting_key||"public_price_downloads",value=p.setting_value??p.public_price_downloads;
  if(!["public_price_downloads","public_product_views"].includes(key)||![0,1].includes(value)||!clean(p.actor,2,80)||!clean(p.reason,3,250))return reply({error:"Indica un estado válido, responsable y motivo"},400);
  const before=String(await current(env,key)),after=String(value);
  await env.CATALOG_DB.batch([
   env.CATALOG_DB.prepare("INSERT INTO catalog_settings(setting_key,setting_value) VALUES(?,?) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value,updated_at=CURRENT_TIMESTAMP").bind(key,after),
   env.CATALOG_DB.prepare("INSERT INTO catalog_settings_history(setting_key,before_value,after_value,changed_by,change_reason) VALUES(?,?,?,?,?)").bind(key,before,after,p.actor.trim(),p.reason.trim())
  ]);
  return reply({ok:true,setting_key:key,setting_value:value});
 }catch{return reply({error:"No se pudo guardar la configuración"},400)}
}

