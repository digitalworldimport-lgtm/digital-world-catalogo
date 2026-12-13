import {equalSecret,hashPassword,isRateLimited,json,newRecoveryCode,normalizeUsername,parseJson,rateKey,recordFailure,sameOrigin,validPassword,validUsername} from "../auth-core.js";
import {labEnabled,o58PreviewRequest} from "../o58-guard.js";
export async function onRequestPost({request,env}){
 if(!sameOrigin(request))return json({error:"Origen no permitido"},403);
 if(!o58PreviewRequest(request,env)||env.CF_PAGES_BRANCH!==undefined&&!await labEnabled(env))return json({error:"Alta inicial exclusiva de Preview/O58-B"},410);
 if(env.ADMIN_SETUP_ENABLED!=="true"||typeof env.ADMIN_SETUP_SECRET!=="string"||env.ADMIN_SETUP_SECRET.length<32)return json({error:"Alta inicial cerrada"},410);
 try{
  const db=env.CATALOG_DB;
  if(await db.prepare("SELECT 1 AS present FROM catalog_admin_users WHERE id=1").first())return json({error:"Alta inicial cerrada"},410);
  const key=await rateKey(request,"setup");
  if(await isRateLimited(env,key))return json({error:"Demasiados intentos"},429);
  const parsed=await parseJson(request);if(parsed.error)return json({error:parsed.error},parsed.status);
  const p=parsed.value||{};
  if(!await equalSecret(p.setup_token??p.setup_secret,env.ADMIN_SETUP_SECRET)){await recordFailure(env,key);return json({error:"Acceso no autorizado"},403);}
  const username=normalizeUsername(p.username);
  if(!validUsername(username)||!validPassword(p.password))return json({error:"Datos inválidos"},400);
  const cred=await hashPassword(p.password),recoveryCode=newRecoveryCode(),recovery=await hashPassword(recoveryCode);
  const result=await db.prepare("INSERT INTO catalog_admin_users(id,username,password_salt,password_hash,password_iterations,recovery_salt,recovery_hash,recovery_iterations) VALUES(1,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING").bind(username,cred.salt,cred.hash,cred.iterations,recovery.salt,recovery.hash,recovery.iterations).run();
  if(result.meta?.changes!==1)return json({error:"Alta inicial cerrada"},410);
  return json({ok:true,username,recovery_code:recoveryCode},201);
 }catch{return json({error:"No se pudo completar el alta inicial"},503);}
}
