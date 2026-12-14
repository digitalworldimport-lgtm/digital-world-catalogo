import {labEnabled} from "../admin/o58-guard.js";
export async function onRequest({request,env,params}){
 if(!["GET","HEAD"].includes(request.method)||!/^[a-f0-9]{64}$/.test(params.id)||!await labEnabled(env))return new Response(null,{status:404});
 const route="api/o58-media/"+params.id;
 const og=new URL(request.url).searchParams.get("og")==="1";
 const row=await env.CATALOG_DB.prepare(`SELECT ${og?"m.og_bytes":"m.bytes"} AS bytes FROM o58_media m WHERE m.id=? AND EXISTS(
 SELECT 1 FROM o58_published pub
 JOIN catalog_products p ON p.product_id=pub.product_id AND p.record_type='product'
 JOIN catalog_prices c ON c.product_id=p.product_id AND c.active=1
 JOIN catalog_categories root ON root.category_id=p.category_id AND root.parent_id IS NULL AND root.active=1
 LEFT JOIN catalog_categories sub ON sub.category_id=p.subcategory_id AND sub.parent_id=root.category_id AND sub.active=1
 WHERE (p.subcategory_id IS NULL OR sub.category_id IS NOT NULL)
 AND (p.image_path=? OR EXISTS(SELECT 1 FROM json_each(p.gallery_json) WHERE value=?)))`).bind(params.id,route,route).first();
 if(!row?.bytes)return new Response(null,{status:404});
 return new Response(request.method==="HEAD"?null:new Uint8Array(row.bytes),{headers:{"Content-Type":og?"image/jpeg":"image/webp","X-Content-Type-Options":"nosniff","Cache-Control":"public, max-age=300"}});
}
