import test from "node:test";
import assert from "node:assert/strict";
import {createHash,randomBytes} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import path from "node:path";
import {DatabaseSync} from "node:sqlite";
import {onRequestPost} from "../functions/api/admin/o58-import.js";
const repo=path.resolve(new URL("../",import.meta.url).pathname);
const packageDir=path.resolve(repo,"../relevo_v8/O58-opcion-B-local/.o58-lab-97-cert");
const digest=b=>createHash("sha256").update(b).digest("hex");
const ogFixture=await readFile(path.join(repo,"test/fixtures/o58-og-fixture.jpg"));
function d1(db){const stmt=(sql,args=[])=>({bind(...v){return stmt(sql,v)},async first(){return db.prepare(sql).get(...args)||null},async all(){return{results:db.prepare(sql).all(...args)}},async run(){const r=db.prepare(sql).run(...args);return{success:true,meta:{changes:Number(r.changes)}}}});return{prepare:sql=>stmt(sql),async batch(items){db.exec("BEGIN");try{const r=items.map(s=>s.run());db.exec("COMMIT");return r}catch(e){db.exec("ROLLBACK");throw e}}}}
const imageMemo=new Map();
async function imageRecord(name){if(imageMemo.has(name))return imageMemo.get(name);const bytes=await readFile(path.join(packageDir,"media",name)),record={filename:name,sha256:digest(bytes),data:bytes.toString("base64"),og_data:ogFixture.toString("base64"),og_sha256:digest(ogFixture)};imageMemo.set(name,record);return record}
test("O58-B real 97-product manifests and their photographs import through the isolated API in local D1",async()=>{
 const db=new DatabaseSync(":memory:");db.exec(await readFile(path.join(repo,"migrations-o58-b-clean/0001_option_b_clean_schema.sql"),"utf8"));db.exec(await readFile(path.join(repo,"migrations-o58-b-clean/0002_o58_media_og_jpeg.sql"),"utf8"));
 db.exec("INSERT INTO catalog_admin_users(id,username,password_salt,password_hash,password_iterations,recovery_salt,recovery_hash,recovery_iterations) VALUES(1,'owner','s','h',1,'s','h',1)");
 const token=randomBytes(32).toString("hex");db.prepare("INSERT INTO catalog_admin_sessions(session_hash,user_id,expires_at) VALUES(?,1,datetime('now','+1 day'))").run(digest(token));
 const env={CATALOG_DB:d1(db),O58_LAB_ONLY:"1",CF_PAGES_BRANCH:"o58-b-v8-lab-20261213"},host="https://341216d4.digital-world-catalogo-v2-lab.pages.dev";
 async function call(body){const url=host+"/api/admin/o58-import";return onRequestPost({request:new Request(url,{method:"POST",headers:{Origin:host,"Content-Type":"application/json",Cookie:"dw_admin_session="+token},body:JSON.stringify(body)}),env})}
 let products=0,refs=0;
 try{
  const names=(await readdir(path.join(packageDir,"manifests"))).filter(n=>/^O58-0[1-4]\.json$/.test(n)).sort();
  assert.equal(names.length,4);
  for(const name of names){
   const manifest=JSON.parse(await readFile(path.join(packageDir,"manifests",name),"utf8")),receipts=[];
   for(const product of manifest.products){
    const photos=await Promise.all(product.photos.map(imageRecord));
    const response=await call({...manifest,action:"product",product,photos});
    if(response.status!==200)throw Error(name+" "+product.product_id+" "+await response.text());
    const receipt=await response.json();receipts.push({source_key:product.source_key,product_id:product.product_id,digest:receipt.digest});
    products++;refs+=photos.length;
   }
   const response=await call({...manifest,action:"finalize",products:receipts});if(response.status!==200)throw Error(name+" finalize "+await response.text());
   assert.equal((await response.json()).product_count,manifest.products.length);
   const first=manifest.products[0],photos=await Promise.all(first.photos.map(imageRecord));
   const replay=await call({...manifest,action:"product",product:first,photos});assert.equal(replay.status,200);assert.equal((await replay.json()).replayed,true);
  }
  assert.equal(products,97);assert.equal(refs,310);
  assert.equal(db.prepare("SELECT count(*) n FROM catalog_products WHERE record_type='product'").get().n,97);
  assert.equal(db.prepare("SELECT count(*) n FROM catalog_products WHERE record_type='collection'").get().n,0);
  assert.equal(db.prepare("SELECT count(*) n FROM catalog_prices WHERE active<>0").get().n,0);
  assert.equal(db.prepare("SELECT count(*) n FROM o58_import_log").get().n,97);
  assert.equal(db.prepare("SELECT count(*) n FROM o58_import_batches").get().n,4);
  assert.equal(db.prepare("SELECT count(*) n FROM o58_media").get().n,306);
  assert.equal(db.prepare("SELECT count(*) n FROM o58_media WHERE og_bytes IS NULL").get().n,0);
  assert.equal(db.prepare("SELECT count(*) n FROM o58_import_log WHERE price_status='AUTHORIZED_NO_PRICE'").get().n,3);
  assert.equal(db.prepare("SELECT count(*) n FROM o58_import_log WHERE price_status='CONFIRMED'").get().n,94);
  assert.equal(db.prepare("SELECT count(*) n FROM catalog_products p JOIN catalog_prices c USING(product_id) WHERE json_array_length(p.gallery_json)=0 OR p.image_path<>json_extract(p.gallery_json,'$[0]')").get().n,0);
  assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check,"ok");assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
 }finally{db.close();imageMemo.clear()}
});
