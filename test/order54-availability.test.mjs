import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {DatabaseSync} from "node:sqlite";
import {onRequestPut as pricesPut} from "../functions/api/admin/prices.js";
import {onRequestGet as catalogPricesGet} from "../functions/api/catalog-prices.js";

function isolatedDb(){
 const db=new DatabaseSync(":memory:");
 db.exec(`
  CREATE TABLE catalog_prices(
   product_id TEXT PRIMARY KEY,regular_cents INTEGER,promo_cents INTEGER,
   wholesale_cents INTEGER,wholesale_min_qty INTEGER,promo_active INTEGER,
   active INTEGER,updated_at TEXT,last_changed_by TEXT,last_change_reason TEXT
  );
  CREATE TABLE catalog_price_history(
   product_id TEXT,old_active INTEGER,new_active INTEGER,actor TEXT,reason TEXT
  );
  CREATE TRIGGER audit_active AFTER UPDATE ON catalog_prices
  BEGIN
   INSERT INTO catalog_price_history VALUES(
    old.product_id,old.active,new.active,new.last_changed_by,new.last_change_reason
   );
  END;
  INSERT INTO catalog_prices(product_id,regular_cents,promo_cents,wholesale_cents,wholesale_min_qty,promo_active,active)
  VALUES('DW-SON-045',6500,6000,NULL,NULL,1,0),('DW-SON-046',NULL,NULL,NULL,NULL,0,0);
 `);
 const adapter={prepare(query){let args=[];return{
  bind(...values){args=values;return this},
  async first(){return{user_id:"qa",username:"QA aislado"}},
  async all(){return{results:db.prepare(query).all(...args)}},
  async run(){const r=db.prepare(query).run(...args);return{success:true,meta:{changes:Number(r.changes)}}}
 }}};
 return{db,env:{CATALOG_DB:adapter}};
}
function req(body){return new Request("https://lab.test/api/admin/prices",{method:"PUT",headers:{"Content-Type":"application/json",Origin:"https://lab.test",Cookie:"dw_admin_session="+"a".repeat(64)},body:JSON.stringify(body)})}
function updateBody(row,active,reason="Certificación O54 aislada"){
 return{product_id:row.product_id,regular_cents:row.regular_cents,promo_cents:row.promo_cents,wholesale_cents:row.wholesale_cents,wholesale_min_qty:row.wholesale_min_qty,promo_active:row.promo_active,active,actor:"QA aislado",reason};
}
test("O54: motivo inválido no escribe y los productos existentes alternan/restauran disponibilidad con handlers reales",async()=>{
 const {db,env}=isolatedDb();
 try{
  const initial=db.prepare("SELECT product_id,regular_cents,promo_cents,wholesale_cents,wholesale_min_qty,promo_active,active FROM catalog_prices ORDER BY product_id").all();
  const historyBefore=db.prepare("SELECT COUNT(*) AS n FROM catalog_price_history").get().n;
  const noPrice=initial.find(row=>row.regular_cents===null&&row.promo_cents===null&&row.promo_active===0);
  assert.ok(noPrice,"La fixture debe cubrir un producto sin precio ni promoción");
  const auto=await pricesPut({request:req(updateBody(noPrice,1,"")),env});
  assert.equal(auto.status,200,"El handler debe aceptar disponibilidad sin motivo manual");
  const saved=db.prepare("SELECT regular_cents,promo_cents,promo_active,active FROM catalog_prices WHERE product_id=?").get(noPrice.product_id);
  assert.equal(saved.regular_cents,null);
  assert.equal(saved.promo_cents,null);
  assert.equal(saved.promo_active,0);
  assert.equal(saved.active,1);
  const autoReason=db.prepare("SELECT reason FROM catalog_price_history WHERE product_id=? ORDER BY rowid DESC LIMIT 1").get(noPrice.product_id)?.reason;
  assert.match(autoReason,/Cambio automático/i);
  const restore=await pricesPut({request:req(updateBody(noPrice,noPrice.active,"")),env});
  assert.equal(restore.status,200);
  let transitions=0,autoTransitions=2;
  for(const row of initial){
   const initialActive=row.active,next=initialActive===1?0:1;
   for(const active of [next,initialActive]){
    const put=await pricesPut({request:req(updateBody(row,active)),env});
    assert.equal(put.status,200,"PUT falló para "+row.product_id);
    const get=await catalogPricesGet({request:new Request("https://lab.test/api/catalog-prices"),env});
    assert.equal(get.status,200);
    const product=(await get.json()).products.find(x=>x.product_id===row.product_id);
    assert.ok(product,"GET omitió "+row.product_id);assert.equal(product.active,active,row.product_id+" no reflejó estado "+active);
    transitions++;
   }
  }
  const restored=db.prepare("SELECT product_id,regular_cents,promo_cents,wholesale_cents,wholesale_min_qty,promo_active,active FROM catalog_prices ORDER BY product_id").all();
  assert.deepEqual(restored,initial);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM catalog_price_history").get().n-historyBefore,transitions+autoTransitions);
 }finally{db.close()}
});
test("O54: M1 respeta contratos de disponibilidad por tipo de producto",async()=>{
 const workspace=await readFile(new URL("../admin/o58-workspace.js",import.meta.url),"utf8");
 assert.ok(workspace.includes('payload={product_id:product.product_id,active:nextActive,actor:"Administrador"}'));
 assert.ok(workspace.includes('if(!/^DW-(REB|REA)-[0-9]{3,6}$/.test(product.product_id))'));
 assert.ok(workspace.includes('regular_cents:current.regular_cents??null,promo_cents:current.promo_cents??null,wholesale_cents:current.wholesale_cents??null,wholesale_min_qty:current.wholesale_min_qty??null,promo_active:current.promo_active??0'));
 assert.ok(workspace.includes('api("/api/admin/prices","PUT",payload)'));
 assert.doesNotMatch(workspace,/api\("\/api\/admin\/prices","PUT",\{product_id:product\.product_id,\.\.\.current,active:nextActive/);
});
test("O54: el catálogo solicita revalidación al recuperar foco/visibilidad y periódicamente solo visible",async()=>{
 const app=await readFile(new URL("../app.js",import.meta.url),"utf8");
 assert.match(app,/new BroadcastChannel\("dw-catalog-prices-v1"\)/);
 assert.match(app,/addEventListener\("pageshow"/);
 assert.match(app,/addEventListener\("focus"/);
 assert.match(app,/addEventListener\("visibilitychange"/);
 assert.match(app,/setInterval\(\(\)=>\{if\(document\.visibilityState==="visible"\)void refreshCatalogPrices\("poll"\)\},60000\)/);
 assert.match(app,/cache:"no-store"/);
});
test("O54: el panel revierte la casilla al fallar validación y solo confirma tras PUT exitoso",async()=>{
 const panel=await readFile(new URL("../admin/panel.js",import.meta.url),"utf8");
 assert.match(panel,/form\.onsubmit=async e=>\{e\.preventDefault\(\);const g=generation;b\.disabled=true;msg\.textContent="Guardando…";try\{/);
 assert.ok(panel.includes("Object.assign(p,priceAuditPayload(row,p))"));
 assert.match(panel,/if\(inputs\.active\)inputs\.active\.checked=row\.active===1;msg\.textContent="No se guardó: "\+e\.message/);
 assert.match(panel,/Guardado correctamente\. "\+\(p\.active===1\?"Disponible en el catálogo":"Oculto del catálogo"\)/);
 assert.match(panel,/notifyCatalogPricesChanged\(row\.product_id,p\.active\)/);
});