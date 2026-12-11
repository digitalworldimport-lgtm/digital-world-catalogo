import {getSession,json} from "../auth-core.js";
import {labEnabled} from "../o58-guard.js";
import {configured,isLabOrigin,refreshAccess,quotaFor} from "../../../../lib/o58-drive.js";
export async function onRequestGet({request,env}){
 if(!isLabOrigin(request)||!await labEnabled(env))return json({error:"Solo laboratorio"},404);
 if(!await getSession(request,env))return json({error:"Acceso no autorizado"},401);
 const ready=configured(env);
 const row=await env.CATALOG_DB.prepare("SELECT id FROM o58_drive_tokens WHERE id=1").first();
 if(!row)return json({connected:false,canConnect:ready,quota:null});
 try{const access=await refreshAccess(env,env.CATALOG_DB);const quota=await quotaFor(access);return json({connected:true,canConnect:false,quota});}
 catch{return json({connected:false,canConnect:ready,authorizationExpired:true,quota:null});}
}
