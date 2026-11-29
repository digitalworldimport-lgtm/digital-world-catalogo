const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
export async function onRequestGet({env}){
 try{
  const row=await env.CATALOG_DB.prepare("SELECT setting_value FROM catalog_settings WHERE setting_key='public_price_downloads'").first();
  return new Response(JSON.stringify({enabled:row?.setting_value==="1"}),{headers});
 }catch{return new Response(JSON.stringify({enabled:false}),{status:503,headers})}
}
