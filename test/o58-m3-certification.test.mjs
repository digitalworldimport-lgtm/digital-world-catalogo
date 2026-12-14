import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {onRequestPost,onRequestGet} from "../functions/api/admin/o58-load.js";

const root=new URL("../",import.meta.url);
const [editor,html,workspace,api,jpegFixture]=await Promise.all([
 readFile(new URL("admin/carga/app.js",root),"utf8"),
 readFile(new URL("admin/carga/index.html",root),"utf8"),
 readFile(new URL("admin/o58-workspace.js",root),"utf8"),
 readFile(new URL("functions/api/admin/o58-load.js",root),"utf8"),
 readFile(new URL("test/fixtures/o58-og-fixture.jpg",root))
]);

test("el alta y publicación no dependen de Drive ni OAuth",()=>{
 assert.doesNotMatch(editor,/archiveOriginal|connectDrive|Conecta Drive y archiva/);
 assert.doesNotMatch(api,/El original aún no está archivado en Drive/);
 assert.match(html,/Google Drive no es necesario/);
});
test("el flujo acepta creación preparada con ChatGPT y conversión WebP",()=>{
 assert.match(html,/contenido preparado con ChatGPT/);
 assert.match(editor,/canvas\.toBlob\(resolve,'image\/webp'/);
 assert.match(api,/validWebp\(bytes\)/);
});
test("la foto repetida se avisa sin bloquear el guardado",()=>{
 assert.match(editor,/foto\(s\) repetida\(s\)\. Puedes guardar o publicar igualmente/);
 assert.match(api,/duplicatePhotos:duplicatePhotoCount>0/);
 assert.match(editor,/known===p.key\|\|known===p\.fingerprint/);
});
test("el clonado recibe identificador independiente y limita fotos al origen",()=>{
 assert.match(workspace,/Duplicar ficha/);
 assert.match(editor,/cloneFrom=sourceId/);
 assert.match(api,/La copia solo puede reutilizar fotos de la ficha de origen/);
 assert.match(api,/No se pudo reservar un código independiente/);
});
test("la edición construye una lista permitida de deltas por campo",()=>{
 assert.match(editor,/changedFields/);
 assert.match(api,/const allowedFields=new Set\(\["name","category_id","subcategory_id","description","delivery_text","photos","regular_cents","promo_cents","promo_active","active"\]\)/);
 assert.ok(api.includes('UPDATE catalog_products SET "+set.join'));
});
test("el historial guarda precio y producto y D1 aplica el lote de forma atómica",()=>{
 assert.match(api,/beforeSnapshot=before\?\{\.\.\.before,o58_price:priorPrice\|\|null\}/);
 assert.match(api,/await db\.batch\(statements\)/);
});
test("la auditoría permanece de solo lectura y la limpieza valida referencias",()=>{
 assert.match(api,/mode:"dry-run"/);
 assert.match(api,/catalog_products WHERE record_type='product'/);
 assert.match(api,/SELECT payload FROM o58_drafts/);
 assert.match(api,/deleted:false/);
 assert.match(api,/action==="mediaCleanup"/);
 assert.match(api,/DELETE FROM o58_media WHERE id=\?/);
 assert.match(api,/NOT EXISTS\(SELECT 1 FROM catalog_products/);
 assert.match(api,/NOT EXISTS\(SELECT 1 FROM o58_drafts/);
 assert.match(api,/sameOrigin\(request\)/);
});
test("el reordenamiento funciona con puntero y conserva alternativa de teclado",()=>{
 assert.match(editor,/addEventListener\('pointerdown'/);
 assert.match(editor,/addEventListener\('pointermove'/);
 assert.match(editor,/elementFromPoint\(e\.clientX,e\.clientY\)/);
 assert.match(editor,/rotate\(drag\.from,to\)/);
 assert.match(editor,/ArrowUp.*ArrowDown/);
});

const token="a".repeat(64),mediaId="b".repeat(64),mediaPath="api/o58-media/"+mediaId;
function labMock({products={},prices={},failBatch=false,mediaIds=[mediaId],activeCategories=["cat-audio"]}={}){
 const batches=[];
 const source={product_id:"DW-SON-123456",record_type:"product",name:"Producto origen",category_id:null,subcategory_id:null,description:"Descripción",image_path:mediaPath,gallery_json:JSON.stringify([mediaPath]),specifications_json:"[]",specification_source:null,delivery_text:"",updated_by:"test",update_reason:"fixture"};
 const db={prepare(sql){let args=[];return{sql,args,bind(...values){args=values;this.args=values;return this;},async first(){
  if(sql.includes("catalog_admin_sessions"))return{user_id:1,username:"owner"};
  if(sql.includes("o58_lab_guard"))return{scope:"o58-local"};
  if(sql.includes("SELECT * FROM catalog_products WHERE product_id=? AND record_type='product'"))return products[args[0]]||((args[0]===source.product_id)?source:null);
  if(sql.includes("SELECT * FROM catalog_prices WHERE product_id=?"))return prices[args[0]]||null;
  if(sql.includes("SELECT product_id FROM catalog_products WHERE product_id=?"))return products[args[0]]?{product_id:args[0]}:null;
  if(sql.includes("lower(name)=lower(?)"))return null;
  if(sql.includes("catalog_categories"))return activeCategories.includes(args[0])?{category_id:args[0]}:null;
  if(sql.includes("SELECT id FROM o58_media WHERE id=?"))return mediaIds.includes(args[0])?{id:args[0]}:null;
  return null;
 },async all(){
  if(sql.includes("SELECT id FROM o58_media ORDER BY id"))return{results:mediaIds.map(id=>({id}))};
  if(sql.includes("SELECT image_path,gallery_json FROM catalog_products"))return{results:Object.values(products).map(p=>({image_path:p.image_path,gallery_json:p.gallery_json}))};
  if(sql.includes("SELECT payload FROM o58_drafts"))return{results:[{payload:JSON.stringify({photos:[{path:mediaPath}]})}]};
  return{results:[]};
 },async run(){return{meta:{changes:1}};}};},async batch(statements){batches.push(statements);if(failBatch)throw Error("synthetic D1 failure");return statements.map(()=>({success:true,meta:{changes:1}}));}};
 return{env:{O58_LAB_ONLY:"1",CATALOG_DB:db},batches,source};
}
function postPayload(body,host="https://lab.example"){
 return new Request(host+"/api/admin/o58-load",{method:"POST",headers:{Origin:host,"Content-Type":"application/json",Cookie:"dw_admin_session="+token},body:JSON.stringify(body)});
}
function fakeWebp(){
 const bytes=new Uint8Array(30);bytes.set([82,73,70,70]);new DataView(bytes.buffer).setUint32(4,22,true);bytes.set([87,69,66,80,86,80,56,32],8);return Buffer.from(bytes).toString("base64");
}
function fakePhoto(){return{data:fakeWebp(),og_data:jpegFixture.toString("base64"),og_sha256:createHash("sha256").update(jpegFixture).digest("hex")};}
function payload(overrides={}){
 return{draftId:"00000000-0000-4000-8000-000000000001",action:"publish",edit:false,code:"",cloneFrom:null,changedFields:[],title:"Prueba O58",description:"",category:"cat-audio",subcategory:"",regular:12000,promo:null,available:true,deliveryMode:"none",deliveryText:"",photos:[fakePhoto()],...overrides};
}

test("API bloquea publicación sin categoría activa antes de escribir",async()=>{
 for(const category of ["","inactive-category"]){
  const mock=labMock(),response=await onRequestPost({request:postPayload(payload({category})),env:mock.env}),data=await response.json();
  assert.equal(response.status,400);assert.match(data.error,/categoría principal activa/i);assert.equal(mock.batches.length,0);
 }
});
test("interfaz exige categoría principal activa antes de publicar",()=>{
 assert.match(editor,/action==='publish'&&!p\.category/);
});

test("handler publica WebP, avisa duplicados y no consulta Drive",async()=>{
 const mock=labMock(),request=postPayload(payload({photos:[fakePhoto(),fakePhoto()]}));
 const response=await onRequestPost({request,env:mock.env}),data=await response.json();
 assert.equal(response.status,200);assert.match(data.product_id,/^DW-SON-[0-9]{6}$/);assert.equal(data.duplicatePhotos,true);
 const sql=mock.batches[0].map(x=>x.sql).join("\n");assert.match(sql,/INSERT INTO o58_media.*ON CONFLICT\(id\) DO UPDATE/s);assert.doesNotMatch(sql,/o58_drive|oauth/i);
});
test("handler edita solamente precio modificado y conserva la ficha",async()=>{
 const row={...labMock().source,product_id:"DW-SON-987654",name:"Ficha conservada"};
 const mock=labMock({products:{[row.product_id]:row},prices:{[row.product_id]:{product_id:row.product_id,regular_cents:10000,promo_cents:null,promo_active:0,active:1}}});
 const response=await onRequestPost({request:postPayload(payload({code:row.product_id,edit:true,title:row.name,regular:15000,changedFields:["regular_cents"],photos:[{path:mediaPath}]})),env:mock.env});
 assert.equal(response.status,200);const sql=mock.batches[0].map(x=>x.sql).join("\n");assert.match(sql,/UPDATE catalog_prices SET regular_cents/);assert.doesNotMatch(sql,/UPDATE catalog_products SET/);
});
test("handler clona con código nuevo y rechaza fotos fuera del origen",async()=>{
 const mock=labMock();const clone=await onRequestPost({request:postPayload(payload({cloneFrom:mock.source.product_id,title:"Copia del producto",photos:[{path:mediaPath}]})),env:mock.env});
 assert.equal(clone.status,200);const data=await clone.json();assert.notEqual(data.product_id,mock.source.product_id);assert.equal(mock.batches.length,1);
 const denied=await onRequestPost({request:postPayload(payload({cloneFrom:mock.source.product_id,title:"Copia inválida",photos:[{path:"api/o58-media/"+"c".repeat(64)}]})),env:mock.env});
 assert.equal(denied.status,400);assert.equal(mock.batches.length,1);
});
test("handler detects media references without deleting",async()=>{
 const mock=labMock(),request=new Request("https://lab.example/api/admin/o58-load?mediaAudit=1",{headers:{Cookie:"dw_admin_session="+token}});
 const response=await onRequestGet({request,env:mock.env}),data=await response.json();
 assert.equal(response.status,200);assert.equal(data.mode,"dry-run");assert.equal(data.deleted,false);assert.equal(data.referencedCount,1);
});
test("media cleanup deletes only candidate IDs still unreferenced at D1 write time",async()=>{
 const mock=labMock(),response=await onRequestPost({request:postPayload({action:"mediaCleanup",ids:[mediaId]}),env:mock.env}),data=await response.json();
 assert.equal(response.status,200);assert.deepEqual(data.deletedIds,[mediaId]);assert.equal(data.deletedCount,1);assert.equal(data.skippedCount,0);
 const sql=mock.batches[0].map(statement=>statement.sql).join("\n");assert.match(sql,/NOT EXISTS.*catalog_products/s);assert.match(sql,/NOT EXISTS.*o58_drafts/s);assert.match(sql,/json_each/);
 const invalid=await onRequestPost({request:postPayload({action:"mediaCleanup",ids:["not-a-sha"]}),env:mock.env});assert.equal(invalid.status,400);assert.equal(mock.batches.length,1);
});
test("failed D1 batch returns a recoverable error without issuing partial writes",async()=>{
 const mock=labMock({failBatch:true}),response=await onRequestPost({request:postPayload(payload()),env:mock.env});
 assert.equal(response.status,409);assert.equal(mock.batches.length,1);assert.ok(Array.isArray(mock.batches[0]));
});

test("continuar un borrador conserva su identificador de D1",()=>{
 assert.match(workspace,/drafts\.map\(d=>\(\{draft:true,draftId:d\.draftId,/);
 assert.match(workspace,/encodeURIComponent\(p\.draftId\|\|p\.product_id\)/);
 assert.match(workspace,/if\(p\.draft\).*Continuar borrador.*encodeURIComponent\(p\.draftId\|\|p\.product_id\)/);
});
