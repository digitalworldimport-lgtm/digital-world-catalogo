import test from "node:test";
import assert from "node:assert/strict";
import {onRequestGet as catalogContent} from "../functions/api/catalog-content.js";
import {onRequestGet as productsGet,onRequestPost as productsPost,onRequestPut as productsPut} from "../functions/api/admin/products.js";
import {onRequestGet as categoriesGet,onRequestPost as categoriesPost} from "../functions/api/admin/categories.js";
import {onRequestGet as historyGet} from "../functions/api/admin/history.js";

const category={category_id:"cat-audio",parent_id:null,label:"Sonido para carros",sort_order:1,active:1};
const product={product_id:"DW-SON-043",record_type:"product",name:null,category_id:null,subcategory_id:null,description:null,image_path:null,gallery_json:"[]",specifications_json:"[]",specification_source:null,delivery_text:null,variant_group_id:"PORT-INT",variant_order:2,wholesale_cents:98765};
function mockDb(){let writes=0;return{get writes(){return writes},prepare(sql){return{bind(){return this},async all(){if(sql.includes("FROM catalog_categories"))return{results:[category]};if(sql.includes("FROM catalog_products"))return{results:[product]};throw Error("unexpected query")},async first(){return null},async run(){writes++;return{success:true}}}}}}
const req=(path,method="GET",body)=>new Request("https://lab.test"+path,{method,headers:{"Content-Type":"application/json",Origin:"https://lab.test"},...(body?{body:JSON.stringify(body)}:{})});

test("public content API returns only public fields and preserves NULL overrides",async()=>{
 const db=mockDb(),response=await catalogContent({request:req("/api/catalog-content"),env:{CATALOG_DB:db}});
 assert.equal(response.status,200);const json=await response.json();
 assert.equal(json.products[0].name,null);assert.equal(json.products[0].image,null);
 assert.equal(json.products[0].variant_group_id,"PORT-INT");
 assert.doesNotMatch(JSON.stringify(json),/wholesale|98765/i);
 assert.equal(db.writes,0);
});

test("product and category CRUD plus history reject anonymous access without writes",async()=>{
 const db=mockDb(),env={CATALOG_DB:db};
 const checks=[
  productsGet({request:req("/api/admin/products"),env}),
  productsPost({request:req("/api/admin/products","POST",{}),env}),
  categoriesGet({request:req("/api/admin/categories"),env}),
  categoriesPost({request:req("/api/admin/categories","POST",{}),env}),
  historyGet({request:req("/api/admin/history"),env})
 ];
 const responses=await Promise.all(checks);assert.deepEqual(responses.map(r=>r.status),[401,401,401,401,401]);assert.equal(db.writes,0);
});


test("O44 usa navegación lateral aprobada en computadora y fija la navegación inferior en teléfono",async()=>{
 const {readFile}=await import("node:fs/promises");
 const html=await readFile(new URL("../admin/index.html",import.meta.url),"utf8");
 const css=await readFile(new URL("../admin/panel.css",import.meta.url),"utf8");
 const panel=await readFile(new URL("../admin/panel.js",import.meta.url),"utf8");
 assert.match(html,/class="adminSidebar"/);
 assert.equal((html.match(/data-admin-tab=/g)||[]).length,5);
 assert.match(css,/\.adminSidebar\{position:fixed/);
 assert.match(css,/\.adminNav\{position:fixed;inset:auto 0 0/);
 assert.match(panel,/admin-authenticated/);
 assert.match(panel,/if\(name==="history"\)/);
 assert.match(panel,/renderCategoryItems\(\);render\(\)\}/);
 assert.match(html,/panel\.js\?v=order44-admin-3/);
});


function authorizedMockDb(){
 const statements=[];
 const db={
  statements,
  prepare(sql){
   let args=[];
   const statement={sql,get args(){return args},bind(...values){args=values;return this},
    async all(){
     if(sql.includes("FROM catalog_categories"))return{results:[category]};
     if(sql.includes("FROM catalog_products"))return{results:[]};
     return{results:[]};
    },
    async first(){
     if(sql.includes("catalog_admin_sessions"))return{user_id:"owner-1",username:"Administrador"};
     return null;
    },
    async run(){statements.push(this);return{success:true,meta:{changes:1}}}
   };
   return statement;
  },
  async batch(batch){statements.push(...batch);return batch.map(()=>({success:true,meta:{changes:1}}))}
 };
 return db;
}
function adminReq(path,method,body){
 return new Request("https://lab.test"+path,{method,headers:{"Content-Type":"application/json",Origin:"https://lab.test",Cookie:"dw_admin_session="+"a".repeat(64)},body:JSON.stringify(body)});
}

test("authenticated product and category writes validate, retain NULL prices and use audit history in an isolated mock",async()=>{
 const db=authorizedMockDb(),env={CATALOG_DB:db};
 const payload={product_id:"DW-SON-999",name:"Producto de prueba aislado",category_id:"cat-audio",subcategory_id:null,description:"Prueba",image_path:"assets/prueba.webp",images:["assets/prueba.webp"],specifications:[],specification_source:"",delivery_text:"Consultar",variant_group_id:null,variant_order:0,reason:"Prueba automatizada"};
 const created=await productsPost({request:adminReq("/api/admin/products","POST",payload),env});
 assert.equal(created.status,201);assert.equal((await created.json()).active,0);
 assert.ok(db.statements.some(s=>s.sql.includes("INSERT INTO catalog_prices")&&s.sql.includes("NULL,NULL,NULL,NULL,0,0")));
 const baseProduct=globalThis.DW_CATALOG_METADATA.products.find(x=>x.id==="DW-SON-043");
 assert.ok(baseProduct,"Debe existir el producto estático de laboratorio usado como fixture");
 const updated=await productsPut({request:adminReq("/api/admin/products","PUT",{...payload,product_id:baseProduct.id,reason:"Edición automatizada"}),env});
 assert.equal(updated.status,200);
 const categoryAdded=await categoriesPost({request:adminReq("/api/admin/categories","POST",{label:"Prueba aislada",parent_id:null,sort_order:99,reason:"Alta automatizada"}),env});
 assert.equal(categoryAdded.status,201);
 assert.ok(db.statements.filter(s=>s.sql.includes("catalog_content_history")).length>=3);
});
