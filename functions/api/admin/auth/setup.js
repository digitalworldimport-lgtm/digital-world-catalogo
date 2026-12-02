import {clearFailures,equalSecret,hashPassword,isRateLimited,json,newRecoveryCode,newSession,normalizeUsername,parseJson,rateKey,recordFailure,sameOrigin,validPassword,validUsername} from "../auth-core.js";
export async function onRequestPost({request,env}){
 if(!sameOrigin(request))return json({error:"Origen no permitido"},403);
 const key=await rateKey(request,"setup");
 if(await isRateLimited(env,key))return json({error:"Demasiados intentos. Espera 15 minutos."},429);
 const parsed=await parseJson(request);if(parsed.error)return json({error:parsed.error},parsed.status);
 const p=parsed.value||{},username=normalizeUsername(p.username),secret=p.setup_token,password=p.password;
 if(!validUsername(username)||!validPassword(password)||typeof secret!=="string")return json({error:"Usuario inválido o contraseña menor de 14 caracteres."},400);
 if(typeof env.CATALOG_ADMIN_SETUP_TOKEN!=="string"||env.CATALOG_ADMIN_SETUP_TOKEN.length<32)return json({error:"El propietario debe configurar primero CATALOG_ADMIN_SETUP_TOKEN en el laboratorio."},503);
 try{
  if(!await equalSecret(secret,env.CATALOG_ADMIN_SETUP_TOKEN)){await recordFailure(env,key);return json({error:"No se pudo completar la configuración."},403)}
  if(await env.CATALOG_DB.prepare("SELECT id FROM catalog_admin_users WHERE id=1").first())return json({error:"El acceso ya está configurado."},409);
  const cred=await hashPassword(password),recoveryCode=newRecoveryCode(),recovery=await hashPassword(recoveryCode);
  const result=await env.CATALOG_DB.prepare("INSERT INTO catalog_admin_users(id,username,password_salt,password_hash,password_iterations,recovery_salt,recovery_hash,recovery_iterations) VALUES(1,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING").bind(username,cred.salt,cred.hash,cred.iterations,recovery.salt,recovery.hash,recovery.iterations).run();
  if(result.meta.changes!==1)return json({error:"El acceso ya está configurado."},409);
  await clearFailures(env,key);
  const session=await newSession(env,1);
  return json({ok:true,username,recovery_code:recoveryCode},201,{"Set-Cookie":session.cookie});
 }catch{return json({error:"No se pudo completar la configuración."},503)}
}