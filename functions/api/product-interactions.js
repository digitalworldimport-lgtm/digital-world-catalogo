const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
const validId=value=>typeof value==="string"&&/^DW-(SON|JUG|REB|REA)-[0-9]{3,6}$/.test(value);
const validVisitor=value=>typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const activeProduct=async(id,env)=>!!(await env.CATALOG_DB.prepare("SELECT 1 FROM catalog_products cp JOIN catalog_prices p ON p.product_id=cp.product_id WHERE cp.product_id=? AND cp.record_type='product' AND p.active=1").bind(id).first());

async function publicViews(env){
 const row=await env.CATALOG_DB.prepare("SELECT setting_value FROM catalog_settings WHERE setting_key='public_product_views'").first();
 return row?.setting_value==="1";
}

export async function onRequestGet({env}){
 try{
  const {results:products}=await env.CATALOG_DB.prepare("SELECT cp.product_id FROM catalog_products cp JOIN catalog_prices p ON p.product_id=cp.product_id WHERE cp.record_type='product' AND p.active=1").all();
  const enabled=await publicViews(env);
  const [likes,views]=await Promise.all([
   env.CATALOG_DB.prepare("SELECT product_id, COUNT(*) AS total FROM catalog_product_likes GROUP BY product_id").all(),
   enabled?env.CATALOG_DB.prepare("SELECT product_id, COUNT(*) AS total FROM catalog_product_views GROUP BY product_id").all():Promise.resolve({results:[]})
  ]);
  const allowed=new Set(products.map(x=>x.product_id)),toMap=rows=>Object.fromEntries((rows||[]).filter(x=>allowed.has(x.product_id)).map(x=>[x.product_id,Number(x.total)||0]));
  return reply({likes:toMap(likes.results),views:toMap(views.results),publicViews:enabled});
 }catch{return reply({error:"Servicio no disponible"},503)}
}

export async function onRequestPost({request,env}){
 const origin=request.headers.get("Origin");
 if(!origin||origin!==new URL(request.url).origin||request.headers.get("Sec-Fetch-Site")==="cross-site")return reply({error:"Origen no permitido"},403);
 if(!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json"))return reply({error:"Formato inválido"},415);
 try{
  const declared=Number(request.headers.get("Content-Length")||0);if(declared>512)return reply({error:"Solicitud demasiado grande"},413);
  const raw=await request.text();if(raw.length>512)return reply({error:"Solicitud demasiado grande"},413);
  const body=JSON.parse(raw),{product_id,visitor_id,action}=body||{};
  if(!body||Object.keys(body).some(key=>!['product_id','visitor_id','action'].includes(key))||!validId(product_id)||!validVisitor(visitor_id)||!['like','unlike','view'].includes(action))return reply({error:"Datos inválidos"},400);
  if(!await activeProduct(product_id,env))return reply({error:"Producto no disponible"},404);
  const available=await env.CATALOG_DB.prepare("SELECT active FROM catalog_prices WHERE product_id=?").bind(product_id).first();
  if(!available||available.active!==1)return reply({error:"Producto no disponible"},404);
  if(action==="like")await env.CATALOG_DB.prepare("INSERT OR IGNORE INTO catalog_product_likes(product_id,visitor_id) VALUES(?,?)").bind(product_id,visitor_id).run();
  else if(action==="unlike")await env.CATALOG_DB.prepare("DELETE FROM catalog_product_likes WHERE product_id=? AND visitor_id=?").bind(product_id,visitor_id).run();
  else await env.CATALOG_DB.prepare("INSERT OR IGNORE INTO catalog_product_views(product_id,visitor_id) VALUES(?,?)").bind(product_id,visitor_id).run();
  return reply({ok:true});
 }catch{return reply({error:"No se pudo registrar la interacción"},400)}
}
