import "../../products.js";

const headers={"Content-Type":"text/csv; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const quote=v=>'"'+String(v??"").replace(/"/g,'""')+'"';
const money=n=>Number.isSafeInteger(n)&&n>=0?(n/100).toFixed(2):"";
const headersRow=["Código","Marca y modelo (según catálogo)","Categoría","Precio regular USD","Precio vigente USD","Promoción USD","Ahorro USD","Ahorro %","Disponibilidad","Características verificadas","Fuente oficial"];

export async function onRequestGet({request,env}){
 try{
  const enabled=await env.CATALOG_DB.prepare("SELECT setting_value FROM catalog_settings WHERE setting_key='public_price_downloads'").first();
  if(enabled?.setting_value!=="1")return new Response("Descargas públicas desactivadas",{status:404,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
  const url=new URL(request.url),scope=url.searchParams.get("scope")||"all";
  if(!["all","filtered"].includes(scope))return new Response("Filtro inválido",{status:400});
  const metadata=globalThis.DW_CATALOG_METADATA?.products||[];
  let selected=metadata.filter(p=>!p.collection&&p.active!==false);
  if(scope==="filtered"){
   const raw=url.searchParams.get("ids")||"",ids=raw.split(",").filter(Boolean);
   if(!ids.length||ids.length>100||ids.some(id=>!/^[A-Za-z0-9_-]{1,40}$/.test(id)))return new Response("Lista filtrada inválida",{status:400});
   const wanted=new Set(ids);selected=selected.filter(p=>wanted.has(p.id));
  }
  const {results}=await env.CATALOG_DB.prepare("SELECT product_id,regular_cents,promo_cents,promo_active,active FROM catalog_prices").all();
  const byId=new Map(results.map(r=>[r.product_id,r]));
  const rows=[];
  for(const p of selected){
   const r=byId.get(p.id);if(!r||r.active!==1)continue;
   const regular=Number.isSafeInteger(r.regular_cents)?r.regular_cents:null;
   const promo=r.promo_active===1&&Number.isSafeInteger(r.promo_cents)&&regular!==null&&r.promo_cents<regular?r.promo_cents:null;
   const saving=promo===null?null:regular-promo;
   const specifications=Array.isArray(p.specifications)&&p.specifications.length?p.specifications.map(s=>s.label+": "+s.value).join("; "):"No especificado";
   rows.push([p.id.replace(/^DW-SON-/,"S").replace(/^DW-JUG-/,"J").replace(/^DW-REB-/,"M").replace(/^DW-REA-/,"M1"),p.name,p.category,money(regular),money(promo===null?regular:promo),money(promo),money(saving),saving===null||!regular?"":Math.round(saving/regular*100)+"%","Disponible",specifications,p.specificationSource||""]);
  }
  const csv=[headersRow,...rows].map(row=>row.map(quote).join(",")).join("\r\n")+"\r\n";
  const filename=scope==="all"?"lista-precios-completa-digital-world-import.csv":"lista-precios-filtrada-digital-world-import.csv";
  return new Response("\ufeff"+csv,{headers:{...headers,"Content-Disposition":"attachment; filename=\""+filename+"\""}});
 }catch{return new Response("No se pudo generar la lista",{status:503,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}})}
}
