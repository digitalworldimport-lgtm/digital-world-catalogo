import test from "node:test";
import assert from "node:assert/strict";
import {onRequestPost as authPost,onRequestGet as authGet} from "../functions/api/admin/auth.js";
import {onRequestPost as setupPost} from "../functions/api/admin/auth/setup.js";
import {onRequestPost as passwordPost} from "../functions/api/admin/auth/password.js";
import {authorized,hashPassword,isRateLimited,normalizeUsername,validPassword,validUsername,verifyPassword} from "../functions/api/admin/auth-core.js";

function mockEnv(){
 const state={user:null,sessions:new Map(),attempts:new Map()};
 const db={
  prepare(sql){let values=[];return{
   bind(...args){values=args;return this},
   async first(){
    if(sql.includes("SELECT 1 AS limited")){const x=state.attempts.get(values[0]);return x?.lockedUntil>Date.now()?{limited:1}:null}
    if(sql.includes("SELECT username FROM catalog_admin_users"))return state.user?{username:state.user.username}:null;
    if(sql.includes("SELECT id FROM catalog_admin_users"))return state.user?{id:state.user.id}:null;
    if(sql.includes("SELECT id,username,password_salt,password_hash,password_iterations FROM catalog_admin_users"))return state.user&&state.user.username.toLowerCase()===String(values[0]).toLowerCase()?{...state.user}:null;
    if(sql.includes("SELECT id,username,recovery_salt,recovery_hash,recovery_iterations FROM catalog_admin_users"))return state.user&&state.user.username.toLowerCase()===String(values[0]).toLowerCase()?{...state.user}:null;
    if(sql.includes("SELECT id,password_salt,password_hash,password_iterations FROM catalog_admin_users"))return state.user?{...state.user}:null;
    if(sql.includes("SELECT s.user_id,u.username FROM catalog_admin_sessions")){const s=state.sessions.get(values[0]);return s?{user_id:s.user_id,username:state.user?.username}:null}
    return null;
   },
   async run(){
    if(sql.includes("INSERT INTO catalog_admin_users")){if(state.user)return{meta:{changes:0}};state.user={id:1,username:values[0],password_salt:values[1],password_hash:values[2],password_iterations:values[3],recovery_salt:values[4],recovery_hash:values[5],recovery_iterations:values[6]};return{meta:{changes:1}}}
    if(sql.includes("INSERT INTO catalog_admin_sessions")){state.sessions.set(values[0],{user_id:values[1],sql});return{meta:{changes:1}}}
    if(sql.includes("DELETE FROM catalog_admin_sessions WHERE session_hash")){state.sessions.delete(values[0]);return{meta:{changes:1}}}
    if(sql.includes("DELETE FROM catalog_admin_sessions WHERE user_id")){const n=state.sessions.size;state.sessions.clear();return{meta:{changes:n}}}
    if(sql.includes("DELETE FROM catalog_admin_login_attempts WHERE attempt_key")){state.attempts.delete(values[0]);return{meta:{changes:1}}}
    if(sql.includes("DELETE FROM catalog_admin_login_attempts WHERE window_started_at"))return{meta:{changes:0}}
    if(sql.includes("INSERT INTO catalog_admin_login_attempts")){const old=state.attempts.get(values[0]),n=old&&old.window>Date.now()-900000?old.failures+1:1;state.attempts.set(values[0],{failures:n,window:old?.window>Date.now()-900000?old.window:Date.now(),lockedUntil:n>=5?Date.now()+900000:0});return{meta:{changes:1}}}
    if(sql.includes("UPDATE catalog_admin_users SET password_salt")&&sql.includes("recovery_salt")){Object.assign(state.user,{password_salt:values[0],password_hash:values[1],password_iterations:values[2],recovery_salt:values[3],recovery_hash:values[4],recovery_iterations:values[5]});return{meta:{changes:1}}}
    if(sql.includes("UPDATE catalog_admin_users SET password_salt")){Object.assign(state.user,{password_salt:values[0],password_hash:values[1],password_iterations:values[2]});return{meta:{changes:1}}}
    return{meta:{changes:1}}
   }
  }},
  async batch(statements){for(const s of statements)await s.run();return{success:true}}
 };
 return{CATALOG_DB:db,CATALOG_ADMIN_SETUP_TOKEN:"lab-only-test-secret-value-at-least-32-chars",__state:state};
}
const request=(path,body,extra={})=>new Request("https://lab.example"+path,{method:"POST",headers:{Origin:"https://lab.example","Content-Type":"application/json","CF-Connecting-IP":"192.0.2.4",...extra},body:JSON.stringify(body)});
const readCookie=response=>(response.headers.get("Set-Cookie")||"").split(";")[0];
async function seedOwner(env,username="OwnerDW",password="Una frase muy segura 2026!",recoveryCode="0123456789abcdef0123456789abcdef0123456789abcdef"){
 const cred=await hashPassword(password),recovery=await hashPassword(recoveryCode);
 env.__state.user={id:1,username,password_salt:cred.salt,password_hash:cred.hash,password_iterations:cred.iterations,recovery_salt:recovery.salt,recovery_hash:recovery.hash,recovery_iterations:recovery.iterations};
 return{password,recoveryCode};
}

test("credenciales y contraseña: validación y hash compatible con Workers",async()=>{
 assert.equal(validUsername("owner.1"),true);assert.equal(validUsername("a"),false);assert.equal(normalizeUsername(" OWNER "),"owner");
 assert.equal(validPassword("Frase segura 2026!"),true);assert.equal(validPassword("corta"),false);
 const hash=await hashPassword("Frase segura 2026!");assert.equal(hash.iterations,100000);
 assert.equal(await verifyPassword("Frase segura 2026!",{password_salt:hash.salt,password_hash:hash.hash,password_iterations:hash.iterations}),true);
 assert.equal(await verifyPassword("otra frase",{password_salt:hash.salt,password_hash:hash.hash,password_iterations:hash.iterations}),false);
});

test("alta inicial cerrada y no crea usuario",async()=>{
 const env=mockEnv();
 const response=await setupPost({request:request("/api/admin/auth/setup",{username:"OwnerDW",password:"Una frase muy segura 2026!",setup_token:env.CATALOG_ADMIN_SETUP_TOKEN}),env});
 assert.equal(response.status,410);assert.deepEqual(await response.json(),{error:"Alta inicial cerrada"});assert.equal(env.__state.user,null);
});

test("login con cookie segura, estado autenticado y rechazo de Bearer",async()=>{
 const env=mockEnv(),{password}=await seedOwner(env);
 const login=await authPost({request:request("/api/admin/auth",{action:"login",username:"ownerDW",password}),env});
 assert.equal(login.status,200);const cookie=readCookie(login);
 assert.match(cookie,/^dw_admin_session=[a-f0-9]{64}$/);assert.match(login.headers.get("Set-Cookie"),/Max-Age=28800/);assert.match(login.headers.get("Set-Cookie"),/HttpOnly; Secure; SameSite=Strict/);assert.match([...env.__state.sessions.values()][0].sql,/datetime\('now','\+8 hours'\)/);
 const status=await authGet({request:new Request("https://lab.example/api/admin/auth",{headers:{Cookie:cookie}}),env});
 assert.equal((await status.json()).authenticated,true);
 assert.equal(await authorized(new Request("https://lab.example/api/admin/prices",{headers:{Authorization:"Bearer any-old-token"}}),env),false);
});

test("permanecer iniciado extiende solo la sesión seleccionada a 30 días",async()=>{
 const env=mockEnv(),{password}=await seedOwner(env);
 const response=await authPost({request:request("/api/admin/auth",{action:"login",username:"ownerDW",password,remember:true}),env});
 assert.equal(response.status,200);
 assert.match(response.headers.get("Set-Cookie"),/Max-Age=2592000/);
 assert.match(response.headers.get("Set-Cookie"),/HttpOnly; Secure; SameSite=Strict/);
 const session=[...env.__state.sessions.values()][0];
 assert.match(session.sql,/datetime\('now','\+30 days'\)/);
});

test("bloquea intentos repetidos y recuperación de un solo uso",async()=>{
 const env=mockEnv(),{password}=await seedOwner(env);
 for(let i=0;i<5;i++){const response=await authPost({request:request("/api/admin/auth",{action:"login",username:"OwnerDW",password:"incorrecta"}),env});assert.equal(response.status,401)}
 assert.equal((await authPost({request:request("/api/admin/auth",{action:"login",username:"OwnerDW",password}),env})).status,429);
 const env2=mockEnv(),{recoveryCode}=await seedOwner(env2);
 const recovered=await passwordPost({request:request("/api/admin/auth/password",{action:"recover",username:"OwnerDW",recovery_code:recoveryCode,new_password:"Otra frase segura 2026!!"}),env:env2});
 assert.equal(recovered.status,200,await recovered.clone().text());const body=await recovered.json();assert.match(body.recovery_code,/^[a-f0-9]{48}$/);
 assert.equal((await passwordPost({request:request("/api/admin/auth/password",{action:"recover",username:"OwnerDW",recovery_code:recoveryCode,new_password:"Una frase segura 2026! nueva"}),env:env2})).status,401);
 assert.equal((await authPost({request:request("/api/admin/auth",{action:"login",username:"OwnerDW",password:"Otra frase segura 2026!!"}),env:env2})).status,200);
});

test("rechaza solicitudes cross-origin y limita la tasa si la base no responde",async()=>{
 const env=mockEnv();
 const cross=request("/api/admin/auth",{action:"login",username:"OwnerDW",password:"x"},{Origin:"https://evil.example","Sec-Fetch-Site":"cross-site"});
 assert.equal((await authPost({request:cross,env})).status,403);
 assert.equal(await isRateLimited({CATALOG_DB:{prepare(){throw Error("db down")}}},"x"),true);
});

test("cambio de contraseña revoca sesiones y cerrar sesión invalida la cookie",async()=>{
 const env=mockEnv(),{password}=await seedOwner(env);
 const initial=await authPost({request:request("/api/admin/auth",{action:"login",username:"OwnerDW",password}),env});
 const cookie=readCookie(initial);
 const changed=await passwordPost({request:request("/api/admin/auth/password",{action:"change",current_password:password,new_password:"Contraseña distinta 2026!!"},{Cookie:cookie}),env});
 assert.equal(changed.status,200);assert.match(changed.headers.get("Set-Cookie"),/Max-Age=0/);
 assert.equal((await authPost({request:request("/api/admin/auth",{action:"login",username:"OwnerDW",password}),env})).status,401);
 const newLogin=await authPost({request:request("/api/admin/auth",{action:"login",username:"OwnerDW",password:"Contraseña distinta 2026!!"}),env});
 assert.equal(newLogin.status,200);
 const logout=await authPost({request:request("/api/admin/auth",{action:"logout"},{Cookie:readCookie(newLogin)}),env});
 assert.equal(logout.status,200);assert.match(logout.headers.get("Set-Cookie"),/Max-Age=0/);
 assert.equal(await authorized(new Request("https://lab.example/api/admin/prices",{headers:{Cookie:readCookie(newLogin)}}),env),false);
});
