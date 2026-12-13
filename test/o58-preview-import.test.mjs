import test from "node:test";
import assert from "node:assert/strict";
import {createHash,randomBytes} from "node:crypto";
import {readFile} from "node:fs/promises";
import {DatabaseSync} from "node:sqlite";
import {onRequestPost as importPost} from "../functions/api/admin/o58-import.js";
import {onRequestPost as setupPost} from "../functions/api/admin/auth/setup.js";

const root=new URL("../",import.meta.url);
const digest=b=>createHash("sha256").update(b).digest("hex");
function makeD1(db){
 const wrap=(sql,args=[])=>({bind(...values){return wrap(sql,values)},async first(){return db.prepare(sql).get(...args)||null},async all(){return{results:db.prepare(sql).all(...args)}},async run(){const r=db.prepare(sql).run(...args);return{success:true,meta:{changes:Number(r.changes)}}}});
 return{prepare:sql=>wrap(sql),async batch(items){db.exec("BEGIN");try{const out=items.map(x=>x.run());db.exec("COMMIT");return out}catch(e){db.exec("ROLLBACK");throw e}}};
}
function webp(){const b=Buffer.alloc(34);b.write("RIFF",0);b.writeUInt32LE(b.length-8,4);b.write("WEBP",8);b.write("VP8X",12);b.writeUInt32LE(14,16);return b}
const jpegBytes=await readFile(new URL("./fixtures/o58-og-fixture.jpg",import.meta.url));
async function fixture(){
 const db=new DatabaseSync(":memory:");
 db.exec(await readFile(new URL("migrations-o58-b-clean/0001_option_b_clean_schema.sql",root),"utf8"));
 db.exec(await readFile(new URL("migrations-o58-b-clean/0002_o58_media_og_jpeg.sql",root),"utf8"));
 db.exec("INSERT INTO catalog_admin_users(id,username,password_salt,password_hash,password_iterations,recovery_salt,recovery_hash,recovery_iterations) VALUES(1,'owner','s','h',1,'s','h',1)");
 const token=randomBytes(32).toString("hex"),sessionHash=digest(token);
 db.prepare("INSERT INTO catalog_admin_sessions(session_hash,user_id,expires_at) VALUES(?,1,datetime('now','+1 day'))").run(sessionHash);
 const d1=makeD1(db),env={CATALOG_DB:d1,O58_LAB_ONLY:"1",CF_PAGES_BRANCH:"o58-b-v8-lab-20261213"};
 const url="https://341216d4.digital-world-catalogo-v2-lab.pages.dev/api/admin/o58-import";
 const call=body=>importPost({request:new Request(url,{method:"POST",headers:{Origin:new URL(url).origin,"Content-Type":"application/json",Cookie:"dw_admin_session="+token},body:JSON.stringify(body)}),env});
 return{db,d1,env,url,call};
}
const manifest={scope:"O58-B-LOCAL-ONLY",base_sha:"f0041844084dc39ff58708041199a931a93c98e6",batch_id:"O58-01"};
function sample(){
 const image=webp(),photo={filename:"uno.webp",sha256:digest(image),data:image.toString("base64"),og_data:jpegBytes.toString("base64"),og_sha256:digest(jpegBytes)};
 const product={source_key:"source:DW-SON-001",product_id:"DW-SON-001",title:"Producto aislado",description:"Ficha de laboratorio",category_id:"cat-sonido-para-carros",subcategory_id:null,delivery:"Consultar",regular_cents:10000,promo_cents:null,promo_active:false,availability:"Disponible",price_status:"CONFIRMED",review_status:"APPROVED_FOR_PILOT",excluded:false,photos:["uno.webp"],variant_group_id:null,variant_order:0};
 return{product,photo};
}
test("O58-B Preview import requires exact isolated host, branch, lab marker and admin session",async()=>{
 const {db,env,url,call}=await fixture();
 try{
  assert.equal((await call({...manifest,action:"unknown"})).status,400);
  const prodEnv={...env,CF_PAGES_BRANCH:"main"},req=new Request("https://digital-world-catalogo.pages.dev/api/admin/o58-import",{method:"POST",headers:{Origin:"https://digital-world-catalogo.pages.dev","Content-Type":"application/json"},body:"{}"});
  assert.equal((await importPost({request:req,env:prodEnv})).status,404);
  const noHost=new Request("https://digital-world-catalogo-v2-lab.pages.dev/api/admin/o58-import",{method:"POST",headers:{Origin:"https://digital-world-catalogo-v2-lab.pages.dev","Content-Type":"application/json"},body:"{}"});
  assert.equal((await importPost({request:noHost,env})).status,404);
  const noSession=new Request(url,{method:"POST",headers:{Origin:new URL(url).origin,"Content-Type":"application/json"},body:"{}"});
  assert.equal((await importPost({request:noSession,env})).status,401);
  assert.equal((await setupPost({request:new Request("https://catalogo.pages.dev/api/admin/auth/setup",{method:"POST",headers:{Origin:"https://catalogo.pages.dev","Content-Type":"application/json"},body:"{}"}),env:{...env,CF_PAGES_BRANCH:"main"}})).status,410);
 }finally{db.close()}
});
test("O58-B import validates WebP, persists inactive, resumes idempotently and finalizes exact batch",async()=>{
 const {db,call}=await fixture(),{product,photo}=sample();
 try{
  let response=await call({...manifest,action:"product",product,photos:[photo]});assert.equal(response.status,200);const receipt=await response.json();assert.equal(receipt.replayed,false);
  response=await call({...manifest,action:"product",product,photos:[photo]});assert.equal(response.status,200);assert.equal((await response.json()).replayed,true);
  assert.equal(db.prepare("SELECT active FROM catalog_prices WHERE product_id=?").get(product.product_id).active,0);
  assert.equal(db.prepare("SELECT count(*) n FROM o58_media").get().n,1);
  assert.deepEqual(Buffer.from(db.prepare("SELECT og_bytes FROM o58_media").get().og_bytes),jpegBytes);
  const bad={...product,product_id:"DW-SON-002",source_key:"source:DW-SON-002"};
  response=await call({...manifest,action:"product",product:bad,photos:[{...photo,sha256:"0".repeat(64)}]});assert.equal(response.status,400);
  const index=[{source_key:product.source_key,product_id:product.product_id,digest:receipt.digest}];
  response=await call({...manifest,action:"finalize",products:index});assert.equal(response.status,200);assert.equal((await response.json()).product_count,1);
  response=await call({...manifest,action:"finalize",products:index});assert.equal(response.status,200);assert.equal((await response.json()).replayed,true);
  assert.equal(db.prepare("SELECT count(*) n FROM catalog_products").get().n,1);
  assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check,"ok");
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
 }finally{db.close()}
});
