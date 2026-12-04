import test from "node:test";
import assert from "node:assert/strict";
import {onRequestGet as readInteractions,onRequestPost as writeInteraction} from "../functions/api/product-interactions.js";
import {onRequestGet as readStats} from "../functions/api/admin/product-stats.js";
import {onRequestGet as readShare} from "../functions/p/[id].js";

class MemoryD1{
 constructor(){this.likes=new Set();this.views=new Set();this.settings=new Map([["public_product_views","0"]]);this.active=new Set(["DW-SON-043"])}
 prepare(sql){const d=this,values=[];return{bind(...args){values.splice(0,values.length,...args);return this},async first(){if(sql.includes("SELECT setting_value"))return{setting_value:d.settings.get(values[0])||null};if(sql.includes("SELECT active FROM catalog_prices"))return d.active.has(values[0])?{active:1}:null;return null},async all(){const grouped=set=>{const out=new Map();for(const row of set){const [id]=row.split("|");out.set(id,(out.get(id)||0)+1)}return{results:[...out].map(([product_id,total])=>({product_id,total}))}};if(sql.includes("catalog_product_likes"))return grouped(d.likes);if(sql.includes("catalog_product_views"))return grouped(d.views);return{results:[]}},async run(){const[id,visitor]=values,key=id+"|"+visitor;if(sql.startsWith("INSERT OR IGNORE INTO catalog_product_likes"))d.likes.add(key);else if(sql.startsWith("DELETE FROM catalog_product_likes"))d.likes.delete(key);else if(sql.startsWith("INSERT OR IGNORE INTO catalog_product_views"))d.views.add(key);return{meta:{changes:1}}}}}
}

const db=new MemoryD1(),env={CATALOG_DB:db};
const event=(body,origin="https://lab.test")=>({request:new Request("https://lab.test/api/product-interactions",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify(body)}),env});
const interaction={product_id:"DW-SON-043",visitor_id:"b08414a1-45c4-4c58-a8e8-8c17a2cc4c71",action:"like"};

test("same-origin controls and idempotent likes/views",async()=>{
 let response=await writeInteraction(event(interaction,"https://outside.test"));assert.equal(response.status,403);
 response=await writeInteraction(event(interaction));assert.equal(response.status,200);
 response=await writeInteraction(event(interaction));assert.equal(response.status,200);assert.equal(db.likes.size,1);
 response=await readInteractions({env});let json=await response.json();assert.equal(json.likes["DW-SON-043"],1);assert.equal(json.publicViews,false);assert.deepEqual(json.views,{});
 for(let i=0;i<2;i++)assert.equal((await writeInteraction(event({...interaction,action:"view"}))).status,200);
 assert.equal(db.views.size,1);
 assert.equal((await writeInteraction(event({...interaction,action:"unlike"}))).status,200);assert.equal(db.likes.size,0);
 assert.equal((await writeInteraction(event({...interaction,visitor_id:"not-a-uuid"}))).status,400);
 assert.equal((await writeInteraction(event({...interaction,product_id:"DW-SON-042"}))).status,404);
 db.likes.clear();db.views.clear();
});

test("statistics reject anonymous requests",async()=>{
 const response=await readStats({request:new Request("https://lab.test/api/admin/product-stats"),env:{...env}});assert.equal(response.status,401);
});

test("variant share page follows canonical availability and preserves exact image/deep link",async()=>{
 const active=await readShare({request:new Request("https://lab.test/p/DW-SON-043"),params:{id:"DW-SON-043"},env});assert.equal(active.status,200);const html=await active.text();assert.match(html,/og:image/);assert.match(html,/S043/);assert.match(html,/variant=DW-SON-043#ficha-DW-SON-043/);
 const inactive=await readShare({request:new Request("https://lab.test/p/DW-SON-042"),params:{id:"DW-SON-042"},env});assert.equal(inactive.status,404);
 const missing=await readShare({request:new Request("https://lab.test/p/no-such-item"),params:{id:"no-such-item"},env});assert.equal(missing.status,404);
 const unavailable=await readShare({request:new Request("https://lab.test/p/DW-SON-043"),params:{id:"DW-SON-043"},env:{CATALOG_DB:{prepare(){throw Error("D1 unavailable")}}}});assert.equal(unavailable.status,503);
});
