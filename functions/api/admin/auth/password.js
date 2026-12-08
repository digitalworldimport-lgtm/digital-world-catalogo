import {clearCookie,clearFailures,getSession,hashPassword,isRateLimited,json,newRecoveryCode,parseJson,rateKey,recordFailure,sameOrigin,validPassword,verifyPassword} from "../auth-core.js";
export async function onRequestPost({request,env}){
 if(!sameOrigin(request))return json({error:"Origen no permitido"},403);
 const parsed=await parseJson(request);if(parsed.error)return json({error:parsed.error},parsed.status);
 const p=parsed.value||{};
 if(p.action==="recover"){
  const key=await rateKey(request,"recovery");
  if(await isRateLimited(env,key))return json({error:"Demasiados intentos. Espera 15 minutos."},429);
  if(typeof p.username!=="string"||typeof p.recovery_code!=="string"||!validPassword(p.new_password))return json({error:"Usuario, código o nueva contraseña inválidos."},400);
  try{
   const user=await env.CATALOG_DB.prepare("SELECT id,username,recovery_salt,recovery_hash,recovery_iterations FROM catalog_admin_users WHERE id=1 AND username=? COLLATE NOCASE").bind(p.username.trim()).first();
   const recoveryUser=user?{password_salt:user.recovery_salt,password_hash:user.recovery_hash,password_iterations:user.recovery_iterations}:null;
   if(!await verifyPassword(p.recovery_code.trim().toLowerCase(),recoveryUser)){await recordFailure(env,key);return json({error:"No se pudo validar el código de recuperación."},401)}
   const cred=await hashPassword(p.new_password),recoveryCode=newRecoveryCode(),recovery=await hashPassword(recoveryCode);
   await env.CATALOG_DB.batch([
    env.CATALOG_DB.prepare("UPDATE catalog_admin_users SET password_salt=?,password_hash=?,password_iterations=?,recovery_salt=?,recovery_hash=?,recovery_iterations=?,password_changed_at=CURRENT_TIMESTAMP WHERE id=1").bind(cred.salt,cred.hash,cred.iterations,recovery.salt,recovery.hash,recovery.iterations),
    env.CATALOG_DB.prepare("DELETE FROM catalog_admin_sessions WHERE user_id=1")
   ]);
   await clearFailures(env,key);
   return json({ok:true,username:user.username,recovery_code:recoveryCode},200,{"Set-Cookie":clearCookie()});
  }catch{return json({error:"No se pudo recuperar el acceso."},503)}
 }
 if(p.action==="rotate_recovery"){
  const session=await getSession(request,env);if(!session)return json({error:"Sesión vencida. Inicia sesión nuevamente."},401);
  const key=await rateKey(request,"recovery-rotate");
  if(await isRateLimited(env,key))return json({error:"Demasiados intentos. Espera 15 minutos."},429);
  if(typeof p.current_password!=="string")return json({error:"Indica la contraseña actual."},400);
  try{
   const user=await env.CATALOG_DB.prepare("SELECT id,username,password_salt,password_hash,password_iterations,recovery_hash FROM catalog_admin_users WHERE id=?").bind(session.userId).first();
   if(!await verifyPassword(p.current_password,user)){await recordFailure(env,key);return json({error:"La contraseña actual no coincide."},401)}
   const code=newRecoveryCode(),recovery=await hashPassword(code);
   const result=await env.CATALOG_DB.prepare("UPDATE catalog_admin_users SET recovery_salt=?,recovery_hash=?,recovery_iterations=? WHERE id=? AND recovery_hash=?").bind(recovery.salt,recovery.hash,recovery.iterations,session.userId,user.recovery_hash).run();
   if(result.meta?.changes!==1)return json({error:"El código de recuperación cambió en otra solicitud. Vuelve a intentarlo."},409);
   await clearFailures(env,key);
   return json({ok:true,username:user.username,recovery_code:code});
  }catch{return json({error:"No se pudo sustituir el código de recuperación."},503)}
 }
 if(p.action!=="change")return json({error:"Acción inválida."},400);
 const session=await getSession(request,env);if(!session)return json({error:"Sesión vencida. Inicia sesión nuevamente."},401);
 if(typeof p.current_password!=="string"||!validPassword(p.new_password))return json({error:"La nueva contraseña debe tener entre 14 y 128 caracteres."},400);
 try{
  const user=await env.CATALOG_DB.prepare("SELECT id,password_salt,password_hash,password_iterations FROM catalog_admin_users WHERE id=?").bind(session.userId).first();
  if(!await verifyPassword(p.current_password,user))return json({error:"La contraseña actual no coincide."},401);
  const cred=await hashPassword(p.new_password);
  await env.CATALOG_DB.batch([
   env.CATALOG_DB.prepare("UPDATE catalog_admin_users SET password_salt=?,password_hash=?,password_iterations=?,password_changed_at=CURRENT_TIMESTAMP WHERE id=?").bind(cred.salt,cred.hash,cred.iterations,session.userId),
   env.CATALOG_DB.prepare("DELETE FROM catalog_admin_sessions WHERE user_id=?").bind(session.userId)
  ]);
  return json({ok:true,reauthenticate:true},200,{"Set-Cookie":clearCookie()});
 }catch{return json({error:"No se pudo cambiar la contraseña."},503)}
}