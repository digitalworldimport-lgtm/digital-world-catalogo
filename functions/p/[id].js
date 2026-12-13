import {labEnabled,storedPhoto} from "../api/admin/o58-guard.js";

const escapeHTML=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const notFound=()=>new Response("Producto no encontrado",{status:404,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
export async function onRequestGet({request,params,env}){
 const id=String(params?.id||"");
 if(!/^DW-(SON|JUG|REB|REA)-[0-9]{3,6}$/.test(id))return notFound();
 let price,content,category;
 try{
  content=await env.CATALOG_DB.prepare("SELECT record_type,name,category_id,subcategory_id,description,image_path,variant_group_id FROM catalog_products WHERE product_id=?").bind(id).first();
  if(!content||content.record_type!=="product")return new Response(null,{status:302,headers:{Location:new URL("/",request.url).href,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
  price=await env.CATALOG_DB.prepare("SELECT active FROM catalog_prices WHERE product_id=?").bind(id).first();
  if(!price||price.active!==1)return notFound();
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
 const name=content.name||id,imagePath=content.image_path||"";
 if(!name||!imagePath)return notFound();
 const productCategory=category?.active===1?category.label:"";
 const origin=new URL(request.url).origin;
 const code=id.replace(/^DW-SON-/,"S").replace(/^DW-JUG-/,"J").replace(/^DW-REB-/,"M").replace(/^DW-REA-/,"M1");
 const title=`${name} | DIGITAL WORLD IMPORT`;
 const description=`${name}${productCategory?` · ${productCategory}`:""} · Código ${code}. Consulta disponibilidad en Maracaibo.`;
 const stored=storedPhoto.test(imagePath);
 const image=new URL("/"+String(imagePath).replace(/^\/+/, ""),origin);
 if(stored)image.searchParams.set("og","1");
 const target=`/?variant=${encodeURIComponent(id)}#ficha-${encodeURIComponent(id)}`;
 const mime=stored?"image/jpeg":/\.png$/i.test(imagePath)?"image/png":/\.jpe?g$/i.test(imagePath)?"image/jpeg":"image/webp";
 const html=`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHTML(title)}</title><meta name="description" content="${escapeHTML(description)}"><link rel="canonical" href="${escapeHTML(origin+target)}"><meta property="og:type" content="product"><meta property="og:site_name" content="DIGITAL WORLD IMPORT"><meta property="og:title" content="${escapeHTML(title)}"><meta property="og:description" content="${escapeHTML(description)}"><meta property="og:url" content="${escapeHTML(new URL(request.url).href)}"><meta property="og:image" content="${escapeHTML(image.href)}"><meta property="og:image:secure_url" content="${escapeHTML(image.href)}"><meta property="og:image:alt" content="${escapeHTML(name)}"><meta property="og:image:type" content="${mime}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeHTML(title)}"><meta name="twitter:description" content="${escapeHTML(description)}"><meta name="twitter:image" content="${escapeHTML(image.href)}"><meta http-equiv="refresh" content="0;url=${escapeHTML(target)}"><script>location.replace(${JSON.stringify(target)})</script></head><body><p>Abriendo ${escapeHTML(name)}… <a href="${escapeHTML(target)}">Continuar al catálogo</a></p></body></html>`;
 return new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"public, max-age=300","X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin"}});
}
