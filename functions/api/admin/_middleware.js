import {labEnabled,o58PreviewRequest} from "./o58-guard.js";
import {json} from "./auth-core.js";
export async function onRequest(context){
 if(!o58PreviewRequest(context.request,context.env)||!await labEnabled(context.env))return json({error:"Entorno no autorizado"},403);
 try{return await context.next()}
 catch(error){
  console.error("admin_api_unhandled",{name:error?.name||"Error"});
  return json({error:"No se pudo completar la operación administrativa."},503);
 }
}
