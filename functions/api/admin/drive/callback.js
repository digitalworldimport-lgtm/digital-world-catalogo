import {json} from "../auth-core.js";
import {labEnabled} from "../o58-guard.js";
import {CALLBACK,DRIVE_SCOPE,configured,isLabOrigin,randomHex,saveRefreshToken} from "../../../../lib/o58-drive.js";
export async function onRequestGet({request,env}){
 if(!isLabOrigin(request)||!await labEnabled(env))return json({error:"Solo laboratorio"},404);
 const u=new URL(request.url),state=u.searchParams.get("state"),code=u.searchParams.get("code");
 if(u.searchParams.has("error")||!state||!code||!configured(env))return json({error:"No se completó la autorización de Drive."},400);
 const stateHash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(state));
 const hash=Array.from(new Uint8Array(stateHash),b=>b.toString(16).padStart(2,"0")).join("");
 const stateRow=await env.CATALOG_DB.prepare("UPDATE o58_drive_oauth_state SET consumed=1 WHERE state_hash=? AND consumed=0 AND expires_at>CURRENT_TIMESTAMP RETURNING session_hash,user_id,return_path").bind(hash).first();
 if(!stateRow)return json({error:"La solicitud de autorización caducó o ya fue usada."},400);
 const session=await env.CATALOG_DB.prepare("SELECT 1 AS active FROM catalog_admin_sessions WHERE session_hash=? AND user_id=? AND expires_at>CURRENT_TIMESTAMP").bind(stateRow.session_hash,stateRow.user_id).first();
 if(!session)return json({error:"La sesión administrativa ya no está activa."},401);
 const form=new URLSearchParams({code,client_id:env.O58_DRIVE_CLIENT_ID,client_secret:env.O58_DRIVE_CLIENT_SECRET,redirect_uri:CALLBACK,grant_type:"authorization_code"});
 const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:form});
 if(!response.ok)return json({error:"Google no completó la autorización."},400);
 const token=await response.json(),scopes=String(token.scope||DRIVE_SCOPE).split(/\s+/).filter(Boolean);
 if(!token.access_token||!token.refresh_token||scopes.length!==1||scopes[0]!==DRIVE_SCOPE)return json({error:"Google no devolvió el permiso mínimo esperado o falta autorización persistente."},400);
 const identity=await fetch("https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)",{headers:{Authorization:"Bearer "+token.access_token}});
 if(!identity.ok)return json({error:"No se pudo verificar la cuenta de Google autorizada."},400);
 const account=(await identity.json()).user?.emailAddress;
 if(String(account||"").toLowerCase()!=="digitalworldimport@gmail.com")return json({error:"Autoriza el Drive de digitalworldimport@gmail.com."},403);
 await saveRefreshToken(env,env.CATALOG_DB,token.refresh_token);
 const back=new URL(stateRow.return_path,CALLBACK);back.searchParams.set("drive","connected");
 return Response.redirect(back.toString(),303);
}
