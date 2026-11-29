import "../../products.js";

const escapeHTML=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

export async function onRequestGet({request,params}){
 const id=String(params?.id||"");
 const product=globalThis.DW_CATALOG_METADATA?.products?.find(p=>p.id===id&&!p.collection&&p.active!==false);
 if(!product)return new Response("Producto no encontrado",{status:404,headers:{"Content-Type":"text/plain; charset=utf-8","X-Content-Type-Options":"nosniff"}});
 const origin=new URL(request.url).origin,code=id.replace(/^DW-SON-/,"S").replace(/^DW-JUG-/,"J").replace(/^DW-REB-/,"M").replace(/^DW-REA-/,"M1"),title=`${product.name} | DIGITAL WORLD IMPORT`,description=`${product.name} · ${product.category} · Código ${code}. Consulta disponibilidad en Maracaibo.`,image=new URL("/"+String(product.image||"").replace(/^\/+/,""),origin).href,target=`/?variant=${encodeURIComponent(id)}#ficha-${encodeURIComponent(id)}`;
 const mime=/\.webp$/i.test(image)?"image/webp":/\.png$/i.test(image)?"image/png":"image/jpeg";
 const html=`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHTML(title)}</title><meta name="description" content="${escapeHTML(description)}"><link rel="canonical" href="${escapeHTML(origin+target)}"><meta property="og:type" content="product"><meta property="og:site_name" content="DIGITAL WORLD IMPORT"><meta property="og:title" content="${escapeHTML(title)}"><meta property="og:description" content="${escapeHTML(description)}"><meta property="og:url" content="${escapeHTML(new URL(request.url).href)}"><meta property="og:image" content="${escapeHTML(image)}"><meta property="og:image:alt" content="${escapeHTML(product.name)}"><meta property="og:image:type" content="${mime}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeHTML(title)}"><meta name="twitter:description" content="${escapeHTML(description)}"><meta name="twitter:image" content="${escapeHTML(image)}"><meta http-equiv="refresh" content="0;url=${escapeHTML(target)}"><script>location.replace(${JSON.stringify(target)})</script></head><body><p>Abriendo ${escapeHTML(product.name)}… <a href="${escapeHTML(target)}">Continuar al catálogo</a></p></body></html>`;
 return new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"public, max-age=300","X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin"}});
}
