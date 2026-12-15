// Candidato local. Requiere autorización de rutas comerciales antes de desplegar.
const productPattern = /^\/p\/(DW-(?:SON|JUG|REB|REA)-[0-9]{3,6})$/;
const mediaPattern = /^\/api\/o58-media\/([a-f0-9]{64})$/;
const photoPattern = /^api\/o58-media\/([a-f0-9]{64})$/;
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
}[c]));
const reply = (text, status=200, headers={}) => new Response(text, {
  status, headers: {"Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...headers}
});
function config(env, request) {
  const publicURL=new URL(env.CATALOG_PUBLIC_ORIGIN), upstream=new URL(env.CATALOG_API_ORIGIN);
  if(publicURL.protocol!=="https:" || upstream.protocol!=="https:" ||
     publicURL.origin!==new URL(request.url).origin || upstream.origin===publicURL.origin ||
     publicURL.href!==publicURL.origin+"/" || upstream.href!==upstream.origin+"/") throw Error("Configuración inválida");
  return {publicOrigin:publicURL.origin, upstream:upstream.origin};
}
export async function handleCatalogShare(request, env, fetchUpstream=fetch) {
  if(!["GET","HEAD"].includes(request.method))return reply("Método no permitido",405);
  const path=new URL(request.url).pathname, product=path.match(productPattern), media=path.match(mediaPattern);
  if(!product&&!media)return reply("No encontrado",404);
  try {
    const {publicOrigin,upstream}=config(env,request);
    const options={redirect:"error",headers:{Accept:"application/json"}};
    const [contentResponse,priceResponse]=await Promise.all([
      fetchUpstream(upstream+"/api/catalog-content",options),
      fetchUpstream(upstream+"/api/catalog-prices",options)
    ]);
    if(!contentResponse.ok||!priceResponse.ok)return reply("Catálogo no disponible",503);
    const content=await contentResponse.json(), prices=await priceResponse.json();
    const active=new Set(prices.products.filter(p=>p.active===1).map(p=>p.product_id));
    const products=content.products.filter(p=>p.record_type==="product"&&active.has(p.id));
    if(media) {
      const pathKey="api/o58-media/"+media[1];
      if(!products.some(p=>p.image===pathKey||(p.images||[]).includes(pathKey)))return reply("No encontrado",404);
      const image=await fetchUpstream(upstream+"/"+pathKey+"?og=1",{redirect:"error"});
      if(!image.ok||!image.headers.get("Content-Type")?.toLowerCase().startsWith("image/jpeg"))
        return reply("Imagen no disponible",503);
      return new Response(request.method==="HEAD"?null:image.body,{status:200,headers:{
        "Content-Type":"image/jpeg","Cache-Control":"public, max-age=300","X-Content-Type-Options":"nosniff"
      }});
    }
    const item=products.find(p=>p.id===product[1]);
    if(!item||!item.name||!photoPattern.test(item.image||""))return reply("Producto no encontrado",404);
    const id=encodeURIComponent(item.id), target=publicOrigin+"/?variant="+id+"#ficha-"+id;
    const image=publicOrigin+"/"+item.image+"?og=1", url=publicOrigin+"/p/"+id;
    const category=content.categories.find(c=>c.category_id===(item.subcategory_id||item.category_id));
    const title=item.name+" | DIGITAL WORLD IMPORT";
    const description=item.name+(category?.label?" · "+category.label:"")+" · Consulta disponibilidad en Maracaibo.";
    const html='<!doctype html><html lang="es"><head><meta charset="utf-8">'+
      '<meta property="og:type" content="product"><meta property="og:site_name" content="DIGITAL WORLD IMPORT">'+
      '<title>'+esc(title)+'</title><meta property="og:title" content="'+esc(title)+'">'+
      '<meta property="og:description" content="'+esc(description)+'"><meta property="og:url" content="'+esc(url)+'">'+
      '<meta property="og:image" content="'+esc(image)+'"><meta property="og:image:secure_url" content="'+esc(image)+'">'+
      '<meta property="og:image:type" content="image/jpeg"><meta property="og:image:alt" content="'+esc(item.name)+'">'+
      '<link rel="canonical" href="'+esc(url)+'"><meta http-equiv="refresh" content="0;url='+esc(target)+'">'+
      '</head><body><a href="'+esc(target)+'">Abrir ficha</a></body></html>';
    return reply(request.method==="HEAD"?null:html,200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"public, max-age=60"});
  } catch {return reply("Catálogo no disponible",503);}
}
export default {fetch(request,env){return handleCatalogShare(request,env)}};
