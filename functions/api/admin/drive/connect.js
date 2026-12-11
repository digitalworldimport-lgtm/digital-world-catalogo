import {getSession,json,parseJson,sameOrigin} from "../auth-core.js";
import {labEnabled} from "../o58-guard.js";
import {CALLBACK,DRIVE_SCOPE,configured,isLabOrigin,randomHex,sha256} from "../../../../lib/o58-drive.js";
export async function onRequestPost({request,env}){
 if(!isLabOrigin(request)||!await labEnabled(env))return json({error:"Solo laboratorio"},404);
 const actor=await getSession(request,env);
 if(!actor)return json({error:"Acceso no autorizado"},401);
 if(!sameOrigin(request))return json({error:"Origen no permitido"},403);
 if(!configured(env))return json({error:"OAuth Drive aún no está configurado en el laboratorio."},503);
 const parsed=await parseJson(request,2048);if(parsed.error)return json({error:parsed.error},parsed.status);
 const returnTo=typeof parsed.value?.returnTo==="string"?parsed.value.returnTo:"/admin/carga/";
 if(!returnTo.startsWith("/admin/carga/")||returnTo.startsWith("//"))return json({error:"Destino de retorno inválido."},400);
 const state=randomHex(32),stateHash=await sha256(new TextEncoder().encode(state));
 await env.CATALOG_DB.prepare("INSERT INTO o58_drive_oauth_state(state_hash,session_hash,user_id,return_path,expires_at,consumed) VALUES(?,?,?,?,datetime('now','+10 minutes'),0)").bind(stateHash,actor.sessionHash,actor.userId,returnTo).run();
 const url=new URL("https://accounts.google.com/o/oauth2/v2/auth");
 for(const [k,v] of Object.entries({client_id:env.O58_DRIVE_CLIENT_ID,redirect_uri:CALLBACK,response_type:"code",scope:DRIVE_SCOPE,access_type:"offline",prompt:"select_account consent",login_hint:"digitalworldimport@gmail.com",state}))url.searchParams.set(k,v);
 return json({authorizationUrl:url.toString()});
}
