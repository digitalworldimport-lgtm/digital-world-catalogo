import { authorized } from "./prices.js";

const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});

export async function onRequestGet({request,env}){
 if(!await authorized(request,env))return reply({error:"Acceso no autorizado"},401);
 const sort=new URL(request.url).searchParams.get("sort")==="views"?"views":"likes";
 try{
  const [likes,views,content]=await Promise.all([
   env.CATALOG_DB.prepare("SELECT product_id,COUNT(*) AS total FROM catalog_product_likes GROUP BY product_id").all(),
   env.CATALOG_DB.prepare("SELECT product_id,COUNT(*) AS total FROM catalog_product_views GROUP BY product_id").all(),
   env.CATALOG_DB.prepare("SELECT cp.product_id,cp.name,COALESCE(sub.label,parent.label,'') AS category FROM catalog_products cp JOIN catalog_prices p ON p.product_id=cp.product_id LEFT JOIN catalog_categories sub ON sub.category_id=cp.subcategory_id LEFT JOIN catalog_categories parent ON parent.category_id=cp.category_id WHERE cp.record_type='product' AND p.active=1").all()
  ]);
  const map=rows=>new Map((rows||[]).map(r=>[r.product_id,Number(r.total)||0]));
  const lm=map(likes.results),vm=map(views.results);
  const products=content.results.map(p=>({product_id:p.product_id,name:p.name||p.product_id,category:p.category,likes:lm.get(p.product_id)||0,views:vm.get(p.product_id)||0}));
  products.sort((a,b)=>b[sort]-a[sort]||a.name.localeCompare(b.name,"es"));
  return reply({sort,products});
 }catch{return reply({error:"Servicio no disponible"},503)}
}
