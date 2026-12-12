import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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
