import {getSession,json,parseJson,sameOrigin} from "../auth-core.js";
import {labEnabled} from "../o58-guard.js";

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const reject=(message,status=400)=>json({error:message},status);

export async function onRequestPost({request,env}){
 if(!await labEnabled(env))return reject("Solo laboratorio",404);
 if(!await getSession(request,env))return reject("Acceso no autorizado",401);
 if(!sameOrigin(request))return reject("Origen no permitido",403);
 const parsed=await parseJson(request,2048);
 if(parsed.error)return reject(parsed.error,parsed.status);
 const draftId=parsed.value?.draftId;
 if(typeof draftId!=="string"||!uuid.test(draftId))return reject("Borrador no válido.");
 try{
  const result=await env.CATALOG_DB.prepare("DELETE FROM o58_drafts WHERE id=?").bind(draftId).run();
  if(!Number(result.meta?.changes||0))return reject("No se encontró el borrador.",404);
  return json({ok:true,draftId,deleted:true});
 }catch{return reject("No se pudo eliminar el borrador.",409);}
}
