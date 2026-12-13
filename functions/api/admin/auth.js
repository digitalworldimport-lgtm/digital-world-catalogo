import {clearCookie,clearFailures,getSession,isRateLimited,json,newSession,normalizeUsername,parseJson,rateKey,recordFailure,sameOrigin,validPassword,validUsername,verifyPassword} from "./auth-core.js";
import {o58PreviewRequest} from "./o58-guard.js";
export async function onRequestGet({request,env}){
 try{
  const user=await env.CATALOG_DB.prepare("SELECT username FROM catalog_admin_users WHERE id=1").first();
  if(!user)return json({configured:false,authenticated:false,setup_available:o58PreviewRequest(request,env)&&env.ADMIN_SETUP_ENABLED==="true"&&typeof env.ADMIN_SETUP_SECRET==="string"&&env.ADMIN_SETUP_SECRET.length>=32});
  const session=await getSession(request,env);
  return json({configured:true,authenticated:!!session,username:session?.username||null,setup_available:false});
 }catch{return json({error:"La base aislada requiere la migración de autenticación."},503)}
}
export async function onRequestPost({request,env}){
 if(!sameOrigin(request))return json({error:"Origen no permitido"},403);
 const parsed=await parseJson(request);if(parsed.error)return json({error:parsed.error},parsed.status);
 const p=parsed.value||{};
 if(p.action==="logout"){
  const session=await getSession(request,env);
  if(session)try{await env.CATALOG_DB.prepare("DELETE FROM catalog_admin_sessions WHERE session_hash=?").bind(session.sessionHash).run()}catch{return json({error:"No se pudo cerrar la sesión."},503)}
  return json({ok:true},200,{"Set-Cookie":clearCookie()});
 }
 if(p.action!=="login")return json({error:"Acción inválida."},400);
 const username=normalizeUsername(p.username),password=p.password,key=await rateKey(request,"login");
 if(await isRateLimited(env,key))return json({error:"Demasiados intentos. Espera 15 minutos."},429);
 if(!validUsername(username)||typeof password!=="string"||password.length>128){await recordFailure(env,key);return json({error:"Usuario o contraseña incorrectos."},401)}
 let stage="user_query";
 try{
  const user=await env.CATALOG_DB.prepare("SELECT id,username,password_salt,password_hash,password_iterations FROM catalog_admin_users WHERE id=1 AND username=? COLLATE NOCASE").bind(username).first();
  stage="password_verify";
  const valid=await verifyPassword(password,user);
  if(!valid){stage="failure_record";await recordFailure(env,key);return json({error:"Usuario o contraseña incorrectos."},401)}
  stage="failure_cleanup";
  await clearFailures(env,key);
  stage="session_create";
  const session=await newSession(env,user.id,p.remember===true);
  return json({ok:true,username:user.username},200,{"Set-Cookie":session.cookie});
 }catch(error){
  console.error("admin_auth_login_failure",{stage,name:error?.name||"Error",message:String(error?.message||"unknown").slice(0,240)});
  return json({error:"No se pudo validar el acceso."},503)
 }
}
