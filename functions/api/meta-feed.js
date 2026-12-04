import "../../products.js";

const columns=["id","title","description","availability","condition","price","link","image_link","sale_price","additional_image_link"];
const csv=v=>'"'+String(v??"").replace(/"/g,'""')+'"';
export function buildFeed(products,rows,base){
 const byId=new Map(rows.map(r=>[r.product_id,r]));
 const money=n=>(n/100).toFixed(2)+" USD";
 const valid=n=>Number.isSafeInteger(n)&&n>0;
 const lines=[columns];
 for(const p of products){
  const r=byId.get(p.id);
  if(p.collection||!r||r.active!==1||!valid(r.regular_cents)||!p.image)continue;
  const promo=r.promo_active===1&&valid(r.promo_cents)&&r.promo_cents<r.regular_cents;
  lines.push([p.id,p.name,p.name+" — "+p.category,"in stock","new",money(r.regular_cents),base,new URL(p.image,base).href,promo?money(r.promo_cents):"",(p.images||[]).filter(x=>x!==p.image).slice(0,10).map(x=>new URL(x,base).href).join(",")]);
 }
 return lines.map(line=>line.map(csv).join(",")).join("\r\n")+"\r\n";
}
export async function onRequestGet({request,env}){
 try{
  const [{results:priceRows},{results:contentRows},{results:categories}]=await Promise.all([
   env.CATALOG_DB.prepare("SELECT product_id,regular_cents,promo_cents,promo_active,active FROM catalog_prices").all(),
   env.CATALOG_DB.prepare("SELECT product_id,record_type,name,category_id,subcategory_id,description,image_path,gallery_json FROM catalog_products").all(),
   env.CATALOG_DB.prepare("SELECT category_id,label FROM catalog_categories").all()
  ]);
  const catMap=new Map(categories.map(c=>[c.category_id,c.label])),content=new Map(contentRows.map(p=>[p.product_id,p])),price=new Map(priceRows.map(p=>[p.product_id,p]));
  const products=(globalThis.DW_CATALOG_METADATA?.products||[]).filter(p=>!p.collection).map(p=>{const c=content.get(p.id);return c?{...p,name:c.name||p.name,category:catMap.get(c.subcategory_id)||catMap.get(c.category_id)||p.category,image:c.image_path||p.image,images:c.gallery_json==="[]"?p.images||[]:JSON.parse(c.gallery_json)}:p});
  const ids=new Set(products.map(p=>p.id));
  for(const c of contentRows){if(ids.has(c.product_id)||c.record_type==="collection")continue;const r=price.get(c.product_id);if(!r)continue;products.push({id:c.product_id,name:c.name||c.product_id,category:catMap.get(c.subcategory_id)||catMap.get(c.category_id)||"",image:c.image_path||"",images:JSON.parse(c.gallery_json||"[]")})}
  const base=new URL("/",request.url).href;
  return new Response(buildFeed(products,priceRows,base),{headers:{"Content-Type":"text/csv; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
 }catch{return new Response("Feed unavailable",{status:503})}
}
