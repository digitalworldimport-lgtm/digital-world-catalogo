import "../../../products.js";
import { authorized } from "./prices.js";

const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});

export async function onRequestGet({request,env}){
 if(!await authorized(request,env))return reply({error:"Acceso no autorizado"},401);
 const sort=new URL(request.url).searchParams.get("sort")==="views"?"views":"likes";
 try{
  const [likes,views]=await Promise.all([
   env.CATALOG_DB.prepare("SELECT product_id,COUNT(*) AS total FROM catalog_product_likes GROUP BY product_id").all(),
   env.CATALOG_DB.prepare("SELECT product_id,COUNT(*) AS total FROM catalog_product_views GROUP BY product_id").all()
  ]);
  const map=rows=>new Map((rows||[]).map(r=>[r.product_id,Number(r.total)||0]));
  const lm=map(likes.results),vm=map(views.results);
  const products=(globalThis.DW_CATALOG_METADATA?.products||[]).filter(p=>!p.collection&&p.active!==false).map(p=>({product_id:p.id,name:p.name,category:p.category,likes:lm.get(p.id)||0,views:vm.get(p.id)||0}));
  products.sort((a,b)=>b[sort]-a[sort]||a.name.localeCompare(b.name,"es"));
  return reply({sort,products});
 }catch{return reply({error:"Servicio no disponible"},503)}
}
