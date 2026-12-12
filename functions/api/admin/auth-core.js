import {labEnabled} from "./o58-guard.js";
const ITERATIONS=100000; // Cloudflare Workers WebCrypto rejects PBKDF2 counts above 100000.
const SESSION_SECONDS=28800;
const REMEMBERED_SESSION_SECONDS=2592000;
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
const randomHex=size=>{const bytes=new Uint8Array(size);crypto.getRandomValues(bytes);return hex(bytes)};
const sha256=async value=>hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)));
export function validUsername(value){return typeof value==="string"&&/^[a-zA-Z0-9._-]{3,40}$/.test(value)}
export function validPassword(value){return typeof value==="string"&&value.length>=14&&value.length<=128}
export async function hashPassword(password,salt=randomHex(16),iterations=ITERATIONS){
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);
 const bits=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:Uint8Array.from(salt.match(/.{2}/g),v=>parseInt(v,16)),iterations},key,256);
 return{salt,hash:hex(bits),iterations};
}
export async function verifyPassword(password,user){
 const salt=user?.password_salt||"00000000000000000000000000000000",expected=user?.password_hash||"0".repeat(64),iterations=Number(user?.password_iterations)||ITERATIONS;
 const actual=(await hashPassword(password,salt,iterations)).hash;
 let mismatch=actual.length^expected.length;for(let i=0;i<Math.min(actual.length,expected.length);i++)mismatch|=actual.charCodeAt(i)^expected.charCodeAt(i);
 return mismatch===0&&!!user;
}
export async function equalSecret(value,expected){
 if(typeof value!=="string"||typeof expected!=="string"||expected.length<32)return false;
 const a=await sha256(value),b=await sha256(expected);let mismatch=0;for(let i=0;i<a.length;i++)mismatch|=a.charCodeAt(i)^b.charCodeAt(i);return mismatch===0;
}
export function newRecoveryCode(){return randomHex(24)}
function cookieValue(request){
 const raw=request.headers.get("Cookie")||"",match=raw.match(/(?:^|;\s*)dw_admin_session=([a-f0-9]{64})(?:;|$)/i);
 return match?.[1]?.toLowerCase()||"";
}
const temporaryLabPaths=new Map([
 ["/api/admin/auth",new Set(["GET","POST"])],
 ["/api/admin/o58-load",new Set(["GET","POST","PUT"])],
 ["/api/admin/products",new Set(["GET"])],
 ["/api/admin/prices",new Set(["GET"])],
 ["/api/admin/o58-atomicity-test",new Set(["POST"])]
]);
async function temporaryLabSession(request,env){
 if(env.O58_TEMP_AUTH_BYPASS!=="1")return null;
 const url=new URL(request.url),methods=temporaryLabPaths.get(url.pathname);
 if(url.hostname!=="digital-world-catalogo-v2-lab.pages.dev"||!methods?.has(request.method)||!await labEnabled(env))return null;
 return{userId:1,username:"o58-lab-temporary",sessionHash:null,token:null,temporary:true};
}
export async function getSession(request,env){
 const temporary=await temporaryLabSession(request,env);if(temporary)return temporary;
 const token=cookieValue(request);if(!token)return null;
 try{
  const sessionHash=await sha256(token);
  const row=await env.CATALOG_DB.prepare("SELECT s.user_id,u.username FROM catalog_admin_sessions s JOIN catalog_admin_users u ON u.id=s.user_id WHERE s.session_hash=? AND s.expires_at>CURRENT_TIMESTAMP").bind(sessionHash).first();
  return row?{userId:row.user_id,username:row.username,sessionHash,token}:null;
 }catch{return null}
}
export async function authorized(request,env){return !!(await getSession(request,env))}
export function sameOrigin(request){
 const origin=request.headers.get("Origin");
 return !!origin&&origin===new URL(request.url).origin&&request.headers.get("Sec-Fetch-Site")!=="cross-site";
}
export async function newSession(env,userId,remember=false){
 const maxAge=remember?REMEMBERED_SESSION_SECONDS:SESSION_SECONDS;
 const expiry=remember?"+30 days":"+8 hours";
 const token=randomHex(32),sessionHash=await sha256(token);
 await env.CATALOG_DB.prepare("INSERT INTO catalog_admin_sessions(session_hash,user_id,expires_at) VALUES(?,?,datetime('now','"+expiry+"'))").bind(sessionHash,userId).run();
 return{token,cookie:"dw_admin_session="+token+"; Path=/api/admin; Max-Age="+maxAge+"; HttpOnly; Secure; SameSite=Strict"};
}
export function clearCookie(){return"dw_admin_session=; Path=/api/admin; Max-Age=0; HttpOnly; Secure; SameSite=Strict"}
export async function rateKey(request,purpose="login"){
 const ip=request.headers.get("CF-Connecting-IP")||"unknown";
 return sha256("catalog-admin-"+purpose+":"+ip);
}
export async function isRateLimited(env,key){
 try{return !!(await env.CATALOG_DB.prepare("SELECT 1 AS limited FROM catalog_admin_login_attempts WHERE attempt_key=? AND locked_until>CURRENT_TIMESTAMP").bind(key).first())}catch{return true}
}
export async function recordFailure(env,key){
 await env.CATALOG_DB.prepare("DELETE FROM catalog_admin_login_attempts WHERE window_started_at<datetime('now','-1 day')").run();
 await env.CATALOG_DB.prepare("INSERT INTO catalog_admin_login_attempts(attempt_key,failure_count,window_started_at,locked_until) VALUES(?,1,CURRENT_TIMESTAMP,NULL) ON CONFLICT(attempt_key) DO UPDATE SET failure_count=CASE WHEN window_started_at<=datetime('now','-15 minutes') THEN 1 ELSE failure_count+1 END,window_started_at=CASE WHEN window_started_at<=datetime('now','-15 minutes') THEN CURRENT_TIMESTAMP ELSE window_started_at END,locked_until=CASE WHEN (CASE WHEN window_started_at<=datetime('now','-15 minutes') THEN 1 ELSE failure_count+1 END)>=5 THEN datetime('now','+15 minutes') ELSE NULL END").bind(key).run();
}
export async function clearFailures(env,key){await env.CATALOG_DB.prepare("DELETE FROM catalog_admin_login_attempts WHERE attempt_key=?").bind(key).run()}
export function json(data,status=200,extraHeaders={}){
 return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff",...extraHeaders}});
}
export async function parseJson(request,maxBytes=4096){
 if(!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json"))return{error:"Formato inválido",status:415};
 const raw=await request.text();if(raw.length>maxBytes)return{error:"Solicitud demasiado grande",status:413};
 try{return{value:JSON.parse(raw)}}catch{return{error:"Datos inválidos",status:400}}
}
export const normalizeUsername=value=>String(value||"").trim().toLowerCase();