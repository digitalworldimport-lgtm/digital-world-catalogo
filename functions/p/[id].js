import "../../products.js";
import {labEnabled,storedPhoto} from "../api/admin/o58-guard.js";

const escapeHTML=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const notFound=()=>new Response("Producto no encontrado",{status:404,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
export async function onRequestGet({request,params,env}){
 const id=String(params?.id||"");
 if(!/^DW-(SON|JUG|REB|REA)-[0-9]{3,6}$/.test(id))return notFound();
 let price,content,category;
 try{
  price=await env.CATALOG_DB.prepare("SELECT active FROM catalog_prices WHERE product_id=?").bind(id).first();
  if(!price||price.active!==1)return notFound();
  content=await env.CATALOG_DB.prepare("SELECT record_type,name,category_id,subcategory_id,description,image_path,variant_group_id FROM catalog_products WHERE product_id=?").bind(id).first();
  if(content?.record_type==="collection")return notFound();
  if(content&&await labEnabled(env)&&await env.CATALOG_DB.prepare("SELECT product_id FROM o58_published WHERE product_id=?").bind(id).first()){
   for(const key of [content.category_id,content.subcategory_id].filter(Boolean)){
    if((await env.CATALOG_DB.prepare("SELECT active FROM catalog_categories WHERE category_id=?").bind(key).first())?.active===0)return notFound();
   }
  }
  const categoryId=content?.subcategory_id||content?.category_id;
  if(categoryId)category=await env.CATALOG_DB.prepare("SELECT label,active FROM catalog_categories WHERE category_id=?").bind(categoryId).first();
 }catch{
  return new Response("Catálogo temporalmente no disponible",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
 }
 const base=globalThis.DW_CATALOG_METADATA?.products?.find(p=>p.id===id&&!p.collection);
 if(!base&&!content)return notFound();
 const name=content?.name||base?.name||id,imagePath=content?.image_path||base?.image||"";
 if(!name||!imagePath)return notFound();
 const productCategory=category?.active===1?category.label:(base?.category||"");
 const origin=new URL(request.url).origin;
 const code=id.replace(/^DW-SON-/,"S").replace(/^DW-JUG-/,"J").replace(/^DW-REB-/,"M").replace(/^DW-REA-/,"M1");
 const title=`${name} | DIGITAL WORLD IMPORT`;
 const description=`${name}${productCategory?` · ${productCategory}`:""} · Código ${code}. Consulta disponibilidad en Maracaibo.`;
 const image=new URL("/"+String(imagePath).replace(/^\/+/, ""),origin).href;
 const target=`/?variant=${encodeURIComponent(id)}#ficha-${encodeURIComponent(id)}`;
 const mime=(storedPhoto.test(imagePath)||/\.webp$/i.test(image))?"image/webp":/\.png$/i.test(image)?"image/png":"image/jpeg";
 const html=`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHTML(title)}</title><meta name="description" content="${escapeHTML(description)}"><link rel="canonical" href="${escapeHTML(origin+target)}"><meta property="og:type" content="product"><meta property="og:site_name" content="DIGITAL WORLD IMPORT"><meta property="og:title" content="${escapeHTML(title)}"><meta property="og:description" content="${escapeHTML(description)}"><meta property="og:url" content="${escapeHTML(new URL(request.url).href)}"><meta property="og:image" content="${escapeHTML(image)}"><meta property="og:image:alt" content="${escapeHTML(name)}"><meta property="og:image:type" content="${mime}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeHTML(title)}"><meta name="twitter:description" content="${escapeHTML(description)}"><meta name="twitter:image" content="${escapeHTML(image)}"><meta http-equiv="refresh" content="0;url=${escapeHTML(target)}"><script>location.replace(${JSON.stringify(target)})</script></head><body><p>Abriendo ${escapeHTML(name)}… <a href="${escapeHTML(target)}">Continuar al catálogo</a></p></body></html>`;
 return new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"public, max-age=300","X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin"}});
}
