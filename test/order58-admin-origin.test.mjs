import test from "node:test";
import assert from "node:assert/strict";
import {onRequestPut as updatePrices} from "../functions/api/admin/prices.js";
import {onRequestPost as createPrice} from "../functions/api/admin/prices.js";
import {onRequestPut as updateSettings} from "../functions/api/admin/settings.js";

function mockEnv(){
 let writes=0;
 const env={CATALOG_DB:{prepare(sql){return{bind(){return this},async first(){return sql.includes("catalog_admin_sessions")?{user_id:1,username:"owner"}:null},async all(){return{results:[]}},async run(){writes++;return{meta:{changes:1}}}}}}};
 return{env,get writes(){return writes}};
}

function request(path,method,origin){
 return new Request("https://lab.example"+path,{method,headers:{...(origin?{Origin:origin}:{}),"Content-Type":"application/json",Cookie:"dw_admin_session="+"a".repeat(64)},body:"{}"});
}

test("precios y disponibilidad rechazan escrituras sin origen same-origin",async()=>{
 for(const [handler,method] of [[updatePrices,"PUT"],[createPrice,"POST"]]){
  for(const origin of [undefined,"https://attacker.example"]){
   const db=mockEnv(),response=await handler({request:request("/api/admin/prices",method,origin),env:db.env});
   assert.equal(response.status,403);
   assert.equal(db.writes,0);
  }
 }
});

test("configuración rechaza escrituras sin origen same-origin",async()=>{
 for(const origin of [undefined,"https://attacker.example"]){
  const db=mockEnv(),response=await updateSettings({request:request("/api/admin/settings","PUT",origin),env:db.env});
  assert.equal(response.status,403);
  assert.equal(db.writes,0);
 }
});
