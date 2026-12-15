import seed from "../_o59-seed.json";
import schema from "../_o59-schema.json";
import {o58PreviewRequest} from "./admin/o58-guard.js";
import {equalSecret,json,parseJson,sameOrigin} from "./admin/auth-core.js";

const scope="o59-cert-20261215";
const tokenHash="c881bbd5e881d2f82cc93b11fc37a069bc35c1371ca9e2470308e54a660e390a";
const upstream="https://e53b26d4.digital-world-catalogo-v2-lab.pages.dev";
const media=new Set(),covers=new Set();
for(const p of seed.products){
 for(const path of [p.image,...(p.images||[])])if(path)media.add(path.split("/").at(-1));
 if(p.image)covers.add(p.image.split("/").at(-1));
}
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
const stmt=(db,sql,...args)=>db.prepare(sql).bind(...args);
async function state(db){
 return db.prepare("SELECT scope,seed_cursor,sealed FROM o59_cert_guard WHERE scope=?").bind(scope).first();
}
async function counts(db){
 const row=await db.prepare("SELECT (SELECT count(*) FROM catalog_products) products,(SELECT count(*) FROM catalog_prices) prices,(SELECT count(*) FROM o58_media) media,(SELECT count(og_bytes) FROM o58_media) covers").first();
 return row;
}
export async function onRequestPost({request,env}){
 if(!o58PreviewRequest(request,env)||!env.CATALOG_DB||!sameOrigin(request))return json({error:"Entorno no autorizado"},403);
 const token=(request.headers.get("Authorization")||"").match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 if(!token||!await equalSecret(await digest(new TextEncoder().encode(token)),tokenHash))return json({error:"Acceso denegado"},401);
 if(request.headers.get("Content-Type")==="application/octet-stream"){
  const db=env.CATALOG_DB,id=request.headers.get("X-O59-Media-Id")||"",length=Number(request.headers.get("X-O59-WebP-Length"));
  if(!media.has(id)||!Number.isSafeInteger(length)||length<30||length>460800||Number(request.headers.get("Content-Length")||0)>921600)return json({error:"Medio inválido"},400);
  let stage="guard";
  try{
   const guard=await state(db);if(!guard||guard.sealed)return json({error:"Inicialización cerrada"},403);
   if(await stmt(db,"SELECT id FROM o58_media WHERE id=?",id).first())return json({ok:true,id,existing:true});
   stage="bytes";const body=await request.arrayBuffer();
   if(body.byteLength>921600||body.byteLength<length||(!covers.has(id)&&body.byteLength!==length))return json({error:"Tamaño inválido"},400);
   const webp=body.slice(0,length),w=new Uint8Array(webp);
   if(String.fromCharCode(...w.subarray(0,4))!=="RIFF"||String.fromCharCode(...w.subarray(8,12))!=="WEBP"||await digest(webp)!==id)return json({error:"Hash WebP inválido"},400);
   let jpeg=null;
   if(covers.has(id)){
    jpeg=body.slice(length);const j=new Uint8Array(jpeg);
    if(j.length<128||j.length>460800||j[0]!==255||j[1]!==216||j.at(-2)!==255||j.at(-1)!==217)return json({error:"JPEG inválido"},400);
   }
   stage="insert";await stmt(db,"INSERT INTO o58_media(id,bytes,og_bytes) VALUES(?,?,?)",id,webp,jpeg).run();
   return json({ok:true,id});
  }catch{return json({error:"No se pudo guardar el medio",stage},503)}
 }
 const parsed=await parseJson(request,1300000);if(parsed.error)return json({error:parsed.error},parsed.status);
 const p=parsed.value||{},db=env.CATALOG_DB;
 let stage="guard";
 try{
  if(p.action==="init"){
   const tables=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name<>'_cf_KV'").all();
   if(tables.results.length)return json({error:"La base no está vacía"},409);
   const u=p.user;
   if(!u||u.username!=="o59-cert"||![u.password_salt,u.recovery_salt].every(x=>/^[a-f0-9]{32}$/.test(x))||
     ![u.password_hash,u.recovery_hash].every(x=>/^[a-f0-9]{64}$/.test(x)))return json({error:"Credencial de prueba inválida"},400);
   await db.batch([
    db.prepare("CREATE TABLE o59_cert_guard(scope TEXT PRIMARY KEY CHECK(scope='o59-cert-20261215'),seed_cursor INTEGER NOT NULL DEFAULT 0,sealed INTEGER NOT NULL DEFAULT 0 CHECK(sealed IN(0,1)))"),
    ...schema.map(sql=>db.prepare(sql)),
    stmt(db,"INSERT INTO o59_cert_guard(scope) VALUES(?)",scope),
    db.prepare("INSERT INTO o58_lab_guard(scope) VALUES('o58-local')"),
    db.prepare("INSERT INTO o58_settings(key,value) VALUES('delivery_enabled',1)"),
    stmt(db,"INSERT INTO catalog_admin_users(id,username,password_salt,password_hash,password_iterations,recovery_salt,recovery_hash,recovery_iterations) VALUES(1,?,?,?,?,?,?,?)",u.username,u.password_salt,u.password_hash,100000,u.recovery_salt,u.recovery_hash,100000),
    ...[...seed.categories].sort((a,b)=>Number(!!a.parent_id)-Number(!!b.parent_id)).map(c=>
     stmt(db,"INSERT INTO catalog_categories(category_id,parent_id,label,sort_order,active) VALUES(?,?,?,?,?)",c.category_id,c.parent_id,c.label,c.sort_order,c.active))
   ]);
   return json({ok:true,phase:"initialized"});
  }
  const guard=await state(db);
  if(!guard||guard.sealed)return json({error:"Inicialización cerrada"},403);
  if(p.action==="status")return json({ok:true,guard,counts:await counts(db)});
  if(p.action==="seed"){
   const start=guard.seed_cursor,end=Math.min(start+15,seed.products.length);
   if(start===end)return json({ok:true,cursor:end});
   const statements=[];
   for(const x of seed.products.slice(start,end)){
    const price=seed.prices.find(v=>v.product_id===x.id);
    if(!price)throw Error("Precio ausente");
    statements.push(stmt(db,"INSERT INTO catalog_products(product_id,record_type,name,category_id,subcategory_id,description,image_path,gallery_json,specifications_json,specification_source,delivery_text,variant_group_id,variant_order) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
     x.id,x.record_type,x.name,x.category_id,x.subcategory_id,x.description,x.image,JSON.stringify(x.images||[]),JSON.stringify(x.specifications||[]),x.specificationSource,x.delivery,x.variant_group_id,x.variant_order));
    statements.push(stmt(db,"INSERT INTO catalog_prices(product_id,regular_cents,promo_cents,promo_active,active) VALUES(?,?,?,?,?)",price.product_id,price.regular_cents,price.promo_cents,price.promo_active,price.active));
    statements.push(stmt(db,"INSERT INTO o58_published(product_id) VALUES(?)",x.id));
   }
   statements.push(stmt(db,"UPDATE o59_cert_guard SET seed_cursor=? WHERE scope=? AND seed_cursor=?",end,scope,start));
   await db.batch(statements);return json({ok:true,cursor:end});
  }
  if(p.action==="media"){
   const id=p.id;if(!media.has(id))return json({error:"Medio fuera del inventario"},400);
   const prior=await stmt(db,"SELECT id,og_bytes IS NOT NULL AS cover FROM o58_media WHERE id=?",id).first();
   if(prior)return json({ok:true,id,existing:true});
   const decode=value=>{
    if(typeof value!=="string"||value.length>614400)throw Error("Formato inválido");
    return Uint8Array.from(atob(value),c=>c.charCodeAt(0));
   };
   stage="webp";const bytes=decode(p.webp);
   if(bytes.length<30||bytes.length>460800||String.fromCharCode(...bytes.subarray(0,4))!=="RIFF"||
      String.fromCharCode(...bytes.subarray(8,12))!=="WEBP"||await digest(bytes)!==id)throw Error("WebP inválido");
   stage="jpeg";let og=null;
   if(covers.has(id)){
    og=decode(p.jpeg);
    if(og.length<128||og.length>460800||og[0]!==255||og[1]!==216||og.at(-2)!==255||og.at(-1)!==217)throw Error("JPEG inválido");
   }
   stage="insert";
   await stmt(db,"INSERT INTO o58_media(id,bytes,og_bytes) VALUES(?,?,?)",id,bytes.buffer,og?.buffer??null).run();
   return json({ok:true,id});
  }
  if(p.action==="seal"){
   const c=await counts(db);
   if(guard.seed_cursor!==seed.products.length||c.products!==seed.products.length||c.prices!==seed.prices.length||c.media!==media.size||c.covers!==covers.size)return json({error:"Inventario incompleto",counts:c},409);
   await stmt(db,"UPDATE o59_cert_guard SET sealed=1 WHERE scope=?",scope).run();
   return json({ok:true,sealed:true,counts:c});
  }
  return json({error:"Acción inválida"},400);
 }catch{return json({error:"No se pudo completar la inicialización",stage},503)}
}
