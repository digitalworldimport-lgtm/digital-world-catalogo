import {o58CatalogVisibility} from "./admin/o58-guard.js";

export async function onRequestGet({env}) {
 const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
 try {
  const {results}=await env.CATALOG_DB.prepare("SELECT product_id, regular_cents, promo_cents, promo_active, active FROM catalog_prices ORDER BY product_id").all();
  const visibility=await o58CatalogVisibility(env);
  const products=visibility?results.filter(row=>visibility.get(row.product_id)!==false):results;
  return new Response(JSON.stringify({products}),{headers});
 } catch {
  return new Response(JSON.stringify({error:"Catálogo temporalmente no disponible"}),{status:503,headers});
 }
}
