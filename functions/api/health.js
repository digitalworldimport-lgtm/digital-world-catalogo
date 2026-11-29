const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
export async function onRequestGet({env}){
 if(!env.CATALOG_DB)return new Response(null,{status:503,headers});
 try{
  await env.CATALOG_DB.prepare("SELECT 1").first();
  return new Response(null,{status:204,headers});
 }catch{
  return new Response(null,{status:503,headers});
 }
}
