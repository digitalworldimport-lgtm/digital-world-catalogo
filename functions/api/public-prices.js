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
  let wanted=null;
  if(scope==="filtered"){
   const raw=url.searchParams.get("ids")||"",ids=raw.split(",").filter(Boolean);
   if(!ids.length||ids.length>100||ids.some(id=>!/^[A-Za-z0-9_-]{1,40}$/.test(id)))return new Response("Lista filtrada inválida",{status:400});
   wanted=new Set(ids);
  }
  const {results}=await env.CATALOG_DB.prepare("SELECT cp.product_id,cp.name,cp.specifications_json,cp.specification_source,COALESCE(sub.label,parent.label,'') AS category,p.regular_cents,p.promo_cents,p.promo_active,p.active FROM catalog_products cp JOIN catalog_prices p ON p.product_id=cp.product_id LEFT JOIN catalog_categories sub ON sub.category_id=cp.subcategory_id LEFT JOIN catalog_categories parent ON parent.category_id=cp.category_id WHERE cp.record_type='product' AND p.active=1 ORDER BY cp.product_id").all();
  const rows=[];
  for(const p of results){
   if(wanted&&!wanted.has(p.product_id))continue;
   const regular=Number.isSafeInteger(p.regular_cents)?p.regular_cents:null;
   const promo=p.promo_active===1&&Number.isSafeInteger(p.promo_cents)&&regular!==null&&p.promo_cents<regular?p.promo_cents:null;
   const saving=promo===null?null:regular-promo;
   let specs=[];try{specs=JSON.parse(p.specifications_json||"[]")}catch{}
   const specifications=Array.isArray(specs)&&specs.length?specs.map(s=>s.label+": "+s.value).join("; "):"No especificado";
   rows.push([p.product_id.replace(/^DW-SON-/,"S").replace(/^DW-JUG-/,"J").replace(/^DW-REB-/,"M").replace(/^DW-REA-/,"M1"),p.name||p.product_id,p.category,money(regular),money(promo===null?regular:promo),money(promo),money(saving),saving===null||!regular?"":Math.round(saving/regular*100)+"%","Disponible",specifications,p.specification_source||""]);
  }
  const csv=[headersRow,...rows].map(row=>row.map(quote).join(",")).join("\r\n")+"\r\n";
  const filename=scope==="all"?"lista-precios-completa-digital-world-import.csv":"lista-precios-filtrada-digital-world-import.csv";
  return new Response("\ufeff"+csv,{headers:{...headers,"Content-Disposition":"attachment; filename=\""+filename+"\""}});
 }catch{return new Response("No se pudo generar la lista",{status:503,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}})}
}
