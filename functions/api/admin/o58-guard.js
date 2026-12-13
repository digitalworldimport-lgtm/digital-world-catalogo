export async function labEnabled(env){
 if(env.O58_LAB_ONLY!=="1"||!env.CATALOG_DB)return false;
 try{return !!(await env.CATALOG_DB.prepare("SELECT scope FROM o58_lab_guard WHERE scope='o58-local'").first());}
 catch{return false;}
}
export function o58PreviewRequest(request,env){
 if(env.CF_PAGES_BRANCH===undefined)return true;
 const host=new URL(request.url).hostname;
 return env.CF_PAGES_BRANCH==="o58-b-v8-lab-20261213"&&host!=="digital-world-catalogo-v2-lab.pages.dev"&&host.endsWith(".digital-world-catalogo-v2-lab.pages.dev");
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
