import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { onRequestGet,onRequestPut } from '../functions/api/admin/categories.js';
import { onRequestDelete,onRequestPost } from '../functions/api/admin/categories.js';

const token='a'.repeat(64);
const hash=createHash('sha256').update(token).digest('hex');
function database({categories=[],linked=false,session=true}={}){
 const state={categories:categories.map(x=>({...x})),history:[],deleted:[],linked,session};
 const db={
  prepare(sql){let args=[];const q={bind(...values){args=values;return q},async first(){if(sql.includes('catalog_admin_sessions'))return state.session&&args[0]===hash?{user_id:'u-test',username:'tester'}:null;if(sql.includes('FROM catalog_products'))return state.linked?{one:1}:null;return null},async all(){if(sql.includes('FROM catalog_categories'))return{results:state.categories.map(x=>({...x}))};return{results:[]}},async run(){if(sql.startsWith('DELETE FROM catalog_categories')){state.deleted.push(args[0]);state.categories=state.categories.filter(x=>x.category_id!==args[0])}if(sql.startsWith('INSERT INTO catalog_categories'))state.categories.push({category_id:args[0],parent_id:args[1],label:args[2],sort_order:args[3],active:args[4]});if(sql.includes('INSERT INTO catalog_content_history'))state.history.push(args);return{success:true}}};return q},
  async batch(statements){for(const q of statements)await q.run()}
 };
 return{state,env:{CATALOG_DB:db}};
}
const req=(body,opts={})=>new Request('https://lab.example/api/admin/categories',{method:opts.method||'DELETE',headers:{'content-type':'application/json',Cookie:opts.cookie??'dw_admin_session='+token,Origin:opts.origin??'https://lab.example','Sec-Fetch-Site':opts.fetchSite??'same-origin'},body:JSON.stringify(body)});
test('DELETE requiere sesión y origen confiable',async()=>{
 const unauth=database({session:false});
 assert.equal((await onRequestDelete({request:req({category_id:'sub-empty-aa',reason:'limpieza de prueba'}),env:unauth.env})).status,401);
 const foreign=database();
 assert.equal((await onRequestDelete({request:req({category_id:'sub-empty-aa',reason:'limpieza de prueba'},{origin:'https://other.example',fetchSite:'cross-site'}),env:foreign.env})).status,403);
});
test('DELETE bloquea categorías con subcategorías y nunca hace cascada',async()=>{
 const f=database({categories:[{category_id:'cat-root-aa',parent_id:null,label:'Raíz QA',sort_order:0,active:1},{category_id:'sub-child-aa',parent_id:'cat-root-aa',label:'Hija QA',sort_order:0,active:1}]});
 const response=await onRequestDelete({request:req({category_id:'cat-root-aa',reason:'prueba de seguridad'}),env:f.env});
 assert.equal(response.status,409);
 assert.deepEqual(f.state.deleted,[]);
 assert.equal(f.state.categories.length,2);
});
test('DELETE bloquea productos asociados y protege el registro comercial',async()=>{
 const f=database({categories:[{category_id:'sub-used-aa',parent_id:'cat-parent-aa',label:'Sub usada QA',sort_order:0,active:1}],linked:true});
 const response=await onRequestDelete({request:req({category_id:'sub-used-aa',reason:'prueba dependencia'}),env:f.env});
 assert.equal(response.status,409);
 assert.deepEqual(f.state.deleted,[]);
 assert.equal(f.state.categories.length,1);
});
test('DELETE registra auditoría y elimina solo una categoría vacía',async()=>{
 const category={category_id:'sub-empty-aa',parent_id:'cat-root-aa',label:'Sub vacía QA 9X',sort_order:0,active:1};
 const f=database({categories:[category]});
 const response=await onRequestDelete({request:req({category_id:category.category_id,reason:'prueba de categoría vacía'}),env:f.env});
 assert.equal(response.status,200);
 assert.deepEqual(f.state.deleted,[category.category_id]);
 assert.equal(f.state.categories.length,0);
 assert.equal(f.state.history.length,1);
 assert.equal(f.state.history[0][0],category.category_id);
});
test('POST persiste categoría activa o pausada sin perder la compatibilidad',async()=>{
 const f=database({categories:[{category_id:'cat-parent-qa',parent_id:null,label:'Raíz QA',sort_order:0,active:1}]});
 const request=req({label:'Subcategoría QA nueva',parent_id:'cat-parent-qa',sort_order:2,active:0,reason:'prueba estado inicial'},{method:'POST'});
 const response=await onRequestPost({request,env:f.env});
 assert.equal(response.status,201);
 assert.equal(f.state.categories.at(-1).active,0);
 assert.equal(f.state.categories.at(-1).parent_id,'cat-parent-qa');
});


test('CRUD de categorías y subcategorías contra SQLite aislado con el esquema real',async t=>{
 const raw=new DatabaseSync(':memory:');raw.exec('PRAGMA foreign_keys=ON');
 t.after(()=>raw.close());
 for(const name of ['0006_admin_auth.sql','0007_catalog_content.sql','0008_o58_lab.sql'])raw.exec(await readFile(new URL('../migrations/'+name,import.meta.url),'utf8'));
 raw.exec('CREATE TABLE catalog_prices(product_id TEXT PRIMARY KEY,active INTEGER NOT NULL)');
 class Statement{
  constructor(sql){this.sql=sql;this.args=[]}
  bind(...args){this.args=args;return this}
  async first(){return raw.prepare(this.sql).get(...this.args)??null}
  async all(){return{results:raw.prepare(this.sql).all(...this.args)}}
  async run(){return raw.prepare(this.sql).run(...this.args)}
 }
 const db={prepare:sql=>new Statement(sql),async batch(items){raw.exec('BEGIN');try{for(const item of items)await item.run();raw.exec('COMMIT')}catch(error){raw.exec('ROLLBACK');throw error}}};
 raw.prepare("INSERT INTO catalog_admin_users(id,username,password_salt,password_hash,password_iterations,recovery_salt,recovery_hash,recovery_iterations) VALUES(1,'qa-o58','0','0',100000,'0','0',100000)").run();
 raw.prepare("INSERT INTO catalog_admin_sessions(session_hash,user_id,expires_at) VALUES(?,1,datetime('now','+1 hour'))").run(hash);
 const env={CATALOG_DB:db},url='https://lab.example/api/admin/categories';
 const actualReq=(method,body,{auth=true,origin='https://lab.example'}={})=>new Request(url,{method,headers:{'content-type':'application/json',Origin:origin,'Sec-Fetch-Site':origin==='https://lab.example'?'same-origin':'cross-site',...(auth?{Cookie:'dw_admin_session='+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const call=async(handler,method,body,opts)=>handler({request:actualReq(method,body,opts),env});
 const body=(label,parent_id=null,extra={})=>({label,parent_id,reason:'Auditoría sintética aislada',...extra});
 await t.test('GET requiere sesión y lee datos persistidos',async()=>{
  const denied=await call(onRequestGet,'GET',undefined,{auth:false});assert.equal(denied.status,401);
  const response=await call(onRequestGet,'GET');assert.equal(response.status,200);assert.ok((await response.json()).categories.length>0);
 });
 await t.test('POST crea raíz/subcategoría y bloquea nombres duplicados',async()=>{
  const root=await call(onRequestPost,'POST',body('QA O58 raíz aislada',null,{category_id:'cat-qa-o58-integral',sort_order:900,active:1}));assert.equal(root.status,201);
  const child=await call(onRequestPost,'POST',body('QA O58 subcategoría aislada','cat-qa-o58-integral',{category_id:'sub-qa-o58-integral',sort_order:1,active:1}));assert.equal(child.status,201);
  const duplicate=await call(onRequestPost,'POST',body('QA O58 subcategoría aislada','cat-qa-o58-integral',{category_id:'sub-qa-o58-duplicate',active:1}));assert.equal(duplicate.status,409);
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM catalog_categories WHERE parent_id='cat-qa-o58-integral'").get().n,1);
 });
 await t.test('PUT cambia estado sin modificar en cascada a la subcategoría',async()=>{
  const pause=await call(onRequestPut,'PUT',{category_id:'cat-qa-o58-integral',label:'QA O58 raíz renombrada',sort_order:900,active:0,reason:'Prueba de pausa sin cascada'});assert.equal(pause.status,200);
  assert.equal(raw.prepare("SELECT parent_id,active FROM catalog_categories WHERE category_id='sub-qa-o58-integral'").get().active,1);
  const resume=await call(onRequestPut,'PUT',{category_id:'cat-qa-o58-integral',label:'QA O58 raíz renombrada',sort_order:900,active:1,reason:'Prueba de reactivación aislada'});assert.equal(resume.status,200);
  assert.equal(raw.prepare("SELECT active FROM catalog_categories WHERE category_id='cat-qa-o58-integral'").get().active,1);
 });
 await t.test('DELETE bloquea dependencias de hijo y producto, sin cascada',async()=>{
  raw.prepare("INSERT INTO catalog_products(product_id,name,category_id,subcategory_id) VALUES('QA-O58-PRODUCT','Producto sintético O58','cat-qa-o58-integral','sub-qa-o58-integral')").run();
  const root=await call(onRequestDelete,'DELETE',{category_id:'cat-qa-o58-integral',reason:'Prueba de bloqueo por subcategoría'});assert.equal(root.status,409);
  const child=await call(onRequestDelete,'DELETE',{category_id:'sub-qa-o58-integral',reason:'Prueba de bloqueo por producto'});assert.equal(child.status,409);
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM catalog_categories WHERE category_id IN ('cat-qa-o58-integral','sub-qa-o58-integral')").get().n,2);
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM catalog_products WHERE product_id='QA-O58-PRODUCT'").get().n,1);
 });
 await t.test('DELETE persiste auditoría y solo elimina tras resolver dependencias',async()=>{
  raw.prepare("DELETE FROM catalog_products WHERE product_id='QA-O58-PRODUCT'").run();
  const child=await call(onRequestDelete,'DELETE',{category_id:'sub-qa-o58-integral',reason:'Limpieza del escenario aislado'});assert.equal(child.status,200);
  const root=await call(onRequestDelete,'DELETE',{category_id:'cat-qa-o58-integral',reason:'Limpieza del escenario aislado'});assert.equal(root.status,200);
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM catalog_categories WHERE category_id LIKE '%qa-o58-integral%'").get().n,0);
  const entries=raw.prepare("SELECT before_json,after_json FROM catalog_content_history WHERE entity_id LIKE '%qa-o58-integral%' AND after_json LIKE '%deleted%' ORDER BY id").all();
  assert.equal(entries.length,2);assert.ok(entries.every(entry=>JSON.parse(entry.after_json).deleted===true));
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM catalog_products WHERE product_id LIKE 'QA-O58-%'").get().n,0);
 });
});
