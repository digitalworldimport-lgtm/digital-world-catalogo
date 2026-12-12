import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { onRequestPut } from "../functions/api/admin/prices.js";

function d1(db){
 return {prepare(sql){return {bind(...values){return {
  first(){return db.prepare(sql).get(...values)},
  all(){return {results:db.prepare(sql).all(...values)}},
  run(){const result=db.prepare(sql).run(...values);return {meta:{changes:Number(result.changes)}}}
 }},all(){return {results:db.prepare(sql).all()}},run(){const result=db.prepare(sql).run();return {meta:{changes:Number(result.changes)}}}}}}
}

test("cambio de disponibilidad persiste al cerrar y reabrir SQLite aislada",async()=>{
 const folder=await mkdtemp(join(tmpdir(),"o58-m1-availability-")),database=join(folder,"lab.sqlite");
 let db=new DatabaseSync(database);
 try{
  db.exec("CREATE TABLE catalog_admin_users(id INTEGER PRIMARY KEY,username TEXT NOT NULL);CREATE TABLE catalog_admin_sessions(session_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL,expires_at TEXT NOT NULL);CREATE TABLE catalog_prices(product_id TEXT PRIMARY KEY,regular_cents INTEGER,promo_cents INTEGER,wholesale_cents INTEGER,wholesale_min_qty INTEGER,promo_active INTEGER NOT NULL DEFAULT 0,active INTEGER NOT NULL DEFAULT 1,last_changed_by TEXT,last_change_reason TEXT,updated_at TEXT DEFAULT CURRENT_TIMESTAMP)");
  db.prepare("INSERT INTO catalog_admin_users(id,username) VALUES(1,'qa-o58')").run();
  db.prepare("INSERT INTO catalog_prices(product_id,regular_cents,promo_cents,wholesale_cents,wholesale_min_qty,promo_active,active) VALUES('DW-SON-999',12000,NULL,NULL,NULL,0,1)").run();
  const token="a".repeat(64),hash=createHash("sha256").update(token).digest("hex");
  db.prepare("INSERT INTO catalog_admin_sessions(session_hash,user_id,expires_at) VALUES(?,1,datetime('now','+30 minutes'))").run(hash);
  for(const active of [0,1,0]){
   const request=new Request("https://catalog-lab.example/api/admin/prices",{method:"PUT",headers:{"Content-Type":"application/json","Origin":"https://catalog-lab.example","Cookie":"dw_admin_session="+token},body:JSON.stringify({product_id:"DW-SON-999",regular_cents:12000,promo_cents:null,wholesale_cents:null,wholesale_min_qty:null,promo_active:0,active,actor:"QA O58"})});
   const response=await onRequestPut({request,env:{CATALOG_DB:d1(db)}});
   assert.equal(response.status,200,await response.text());
   db.close();db=new DatabaseSync(database);
   assert.equal(db.prepare("SELECT active FROM catalog_prices WHERE product_id='DW-SON-999'").get().active,active);
  }
 }finally{db.close();await rm(folder,{recursive:true,force:true})}
});
