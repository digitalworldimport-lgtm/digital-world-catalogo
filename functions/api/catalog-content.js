import { json } from "./admin/auth-core.js";
import {labEnabled,o58CatalogVisibility} from "./admin/o58-guard.js";

export async function onRequestGet({env}){
 try{
  const [cats,products]=await Promise.all([
   env.CATALOG_DB.prepare("SELECT category_id,parent_id,label,sort_order,active FROM catalog_categories ORDER BY COALESCE(parent_id,''),sort_order,category_id").all(),
   env.CATALOG_DB.prepare("SELECT product_id,record_type,name,category_id,subcategory_id,description,image_path,gallery_json,specifications_json,specification_source,delivery_text,variant_group_id,variant_order FROM catalog_products").all()
  ]);
  const enabled=await labEnabled(env);
  const deliveryGlobal=enabled?(await env.CATALOG_DB.prepare("SELECT value FROM o58_settings WHERE key='delivery_enabled'").first())?.value===1:true;
  const visibility=await o58CatalogVisibility(env);
  const visibleRows=products.results.filter(r=>visibility?.has(r.product_id)!==true||visibility.get(r.product_id)===true);
  const collectionIds=new Set(visibleRows.filter(r=>r.record_type==="collection").map(r=>r.product_id));
  const items=visibleRows.map(r=>({
   ...(visibility?.has(r.product_id)?{managed_o58:true}:{}),id:r.product_id,record_type:r.record_type,name:r.name,category_id:r.category_id,subcategory_id:r.subcategory_id,
   description:r.description,image:r.image_path,images:JSON.parse(r.gallery_json||"[]"),
   specifications:JSON.parse(r.specifications_json||"[]"),specificationSource:r.specification_source,
   delivery:visibility?.has(r.product_id)&&!deliveryGlobal?"":r.delivery_text,
   variant_group_id:collectionIds.has(r.variant_group_id)?r.variant_group_id:null,variant_order:r.variant_order
  }));
  return json({categories:cats.results,products:items,variants:items.filter(p=>p.variant_group_id).map(p=>({product_id:p.id,group_id:p.variant_group_id,sort_order:p.variant_order}))});
 }catch{return json({error:"Contenido temporalmente no disponible"},503)}
}
