import "../../products.js";
import { json } from "./admin/auth-core.js";

export async function onRequestGet({env}){
 try{
  const [cats,products]=await Promise.all([
   env.CATALOG_DB.prepare("SELECT category_id,parent_id,label,sort_order,active FROM catalog_categories ORDER BY COALESCE(parent_id,''),sort_order,category_id").all(),
   env.CATALOG_DB.prepare("SELECT product_id,record_type,name,category_id,subcategory_id,description,image_path,gallery_json,specifications_json,specification_source,delivery_text,variant_group_id,variant_order FROM catalog_products").all()
  ]);
  const items=products.results.map(r=>({
   id:r.product_id,record_type:r.record_type,name:r.name,category_id:r.category_id,subcategory_id:r.subcategory_id,
   description:r.description,image:r.image_path,images:JSON.parse(r.gallery_json||"[]"),
   specifications:JSON.parse(r.specifications_json||"[]"),specificationSource:r.specification_source,
   delivery:r.delivery_text,variant_group_id:r.variant_group_id,variant_order:r.variant_order
  }));
  return json({categories:cats.results,products:items,variants:items.filter(p=>p.variant_group_id).map(p=>({product_id:p.id,group_id:p.variant_group_id,sort_order:p.variant_order}))});
 }catch{return json({error:"Contenido temporalmente no disponible"},503)}
}
