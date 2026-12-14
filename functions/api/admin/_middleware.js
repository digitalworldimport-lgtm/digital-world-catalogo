const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
export async function onRequest(context){
 try{return await context.next()}
 catch(error){
  console.error("admin_api_unhandled",{name:error?.name||"Error",message:String(error?.message||"unknown").slice(0,160)});
  return new Response(JSON.stringify({error:"No se pudo completar la operación administrativa. Intenta de nuevo."}),{status:503,headers});
 }
}
