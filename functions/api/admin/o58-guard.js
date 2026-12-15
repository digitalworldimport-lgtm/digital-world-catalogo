const project="digital-world-catalogo-o59-cert-20261215";
export function o58PreviewRequest(request,env){
 const host=new URL(request.url).hostname;
 return env.O59_CERT_LAB==="1"&&(host===project+".pages.dev"||host.endsWith("."+project+".pages.dev"));
}
export async function labEnabled(env){
 if(env.O59_CERT_LAB!=="1"||!env.CATALOG_DB)return false;
 try{return !!(await env.CATALOG_DB.prepare("SELECT scope FROM o59_cert_guard WHERE scope='o59-cert-20261215' AND sealed=1").first())}
 catch{return false}
}
export const storedPhoto=/^api\/o58-media\/[a-f0-9]{64}$/;
export async function o58CatalogVisibility(env){
 if(!await labEnabled(env))return null;
 const {results=[]}=await env.CATALOG_DB.prepare(`SELECT pub.product_id,
  CASE WHEN p.product_id IS NOT NULL AND price.active=1 AND root.category_id IS NOT NULL
   AND (p.subcategory_id IS NULL OR sub.category_id IS NOT NULL) THEN 1 ELSE 0 END AS visible
  FROM o58_published pub
  LEFT JOIN catalog_products p ON p.product_id=pub.product_id AND p.record_type='product'
  LEFT JOIN catalog_prices price ON price.product_id=pub.product_id
  LEFT JOIN catalog_categories root ON root.category_id=p.category_id AND root.parent_id IS NULL AND root.active=1
  LEFT JOIN catalog_categories sub ON sub.category_id=p.subcategory_id AND sub.parent_id=root.category_id AND sub.active=1`).all();
 return new Map(results.map(row=>[row.product_id,!!row.visible]));
}
