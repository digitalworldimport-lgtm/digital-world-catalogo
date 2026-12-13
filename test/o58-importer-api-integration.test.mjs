import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { onRequestGet as catalogContent } from "../functions/api/catalog-content.js";
import { onRequestGet as catalogPrices } from "../functions/api/catalog-prices.js";
import { onRequestGet as metaFeed } from "../functions/api/meta-feed.js";
import { onRequestGet as publicPrices } from "../functions/api/public-prices.js";
import { onRequest as o58Media } from "../functions/api/o58-media/[id].js";

const packageDir=path.resolve(new URL("../../relevo_v8/O58-opcion-B-local",import.meta.url).pathname);
const photoZip=path.join(packageDir,"PAQUETE_FOTOGRAFICO_PILOTO_03V1_PARA_02.zip");
const mapping={
 "DW-CAND-VW64":["TEMP-QA-VW64","TEMP-QA VW64"],
 "DW-CAND-BUB-192":["TEMP-QA-BUB-192","TEMP-QA Burbujas 192"],
 "DW-CAND-UNICORNIO-83":["TEMP-QA-UNICORNIO-83","TEMP-QA Unicornio 83"],
 "DW-CAND-HOVER-FH":["TEMP-QA-HOVER-FH","TEMP-QA Hoverboard Fuego y Hielo"],
 "DW-CAND-HOVER-GRAF":["TEMP-QA-HOVER-GRAF","TEMP-QA Hoverboard Grafiti"],
 "DW-CAND-MISDE-V7":["TEMP-QA-MISDE-V7","TEMP-QA MISDE V7"]
};
const python=`import hashlib,json,sys,zipfile
from pathlib import Path
import importer
from prepare_manifest import build
work=Path(sys.argv[1]); archive=Path(sys.argv[2]); media=work/'photos'; media.mkdir()
mapping=json.loads(sys.argv[3])
with zipfile.ZipFile(archive) as z:
 manifest=json.loads(z.read('manifest_preparacion_02.json'))
 selected=manifest['selected_images']
 rows_by_ref={}
 for item in selected:
  ref=item['candidate_ref']; image=item['selected_output']
  assert item['output_format']=='WEBP' and item['gallery_order']>=1
  assert hashlib.sha256(z.read('images/'+image)).hexdigest()==item['output_sha256']
  target=media/image; target.write_bytes(z.read('images/'+image))
  rows_by_ref.setdefault(ref,[]).append((item['gallery_order'],image))
 assert sum(map(len,rows_by_ref.values()))==14
 rows=[]; approvals={}
 for ref,(qa_id,title) in mapping.items():
  assert ref in rows_by_ref,ref
  photos=[name for _,name in sorted(rows_by_ref[ref])]
  rows.append({'Código de producto':qa_id,'Título comercial':title,'Descripción técnica vigente':'Registro TEMP-QA sintético para integración aislada del importador y las APIs; no constituye ficha comercial.','Categoría ID':'','Subcategoría ID':'','Precio regular USD':'','Precio promocional USD':'','Oferta activa':'NO','Disponibilidad':'Por verificar','Delivery':'A consultar'})
  approvals[qa_id]={'review_status':'APPROVED_FOR_PILOT','excluded':False,'price_status':'AUTHORIZED_NO_PRICE','photos':photos,'source_key':ref,'variant_group_id':None,'variant_order':0}
 manifest=build(rows,approvals,'QA-API-14-PHOTOS')
 products=manifest['products']
 assert len(products)==6 and sum(len(x['photos']) for x in products)==14
 assert all(x['category_id'] is None and x['subcategory_id'] is None and x['source_key'] in mapping for x in products)
 assert all(x['product_id'].startswith('TEMP-QA-') and x['variant_group_id'] is None and x['variant_order']==0 for x in products)
 db=importer.init_db(work/'qa.sqlite')
 manifest.update({'scope':'O58-B-LOCAL-ONLY','base_sha':importer.BASE})
 result=importer.import_batch(importer.connect(db),manifest,media)
 print(json.dumps({'db':str(db),'result':result,'photo_ids':{qa_id:[hashlib.sha256((media/name).read_bytes()).hexdigest() for name in sorted([n for _,n in rows_by_ref[ref]])] for ref,(qa_id,_) in mapping.items()},'counts':importer.report(importer.connect(db))},ensure_ascii=False))`;

test("O58 importer integrates six isolated TEMP-QA candidates and 14 photos with catalog APIs",async()=>{
 const checksums=JSON.parse(await readFile(path.join(packageDir,"SHA256.json"),"utf8"));
 for(const file of ["schema.sql","importer.py","prepare_manifest.py","PAQUETE_FOTOGRAFICO_PILOTO_03V1_PARA_02.zip"]){const digest=createHash("sha256").update(await readFile(path.join(packageDir,file))).digest("hex");assert.equal(digest,checksums[file],`${file} differs from its recovered package checksum`)}
 const temp=await mkdtemp(path.join(packageDir,".api-integration-"));let db;
 try{
  const run=spawnSync("python3",["-c",python,temp,photoZip,JSON.stringify(mapping)],{cwd:packageDir,encoding:"utf8",timeout:30000});
  assert.equal(run.status,0,run.stderr||"local importer failed");
  const imported=JSON.parse(run.stdout);
  assert.deepEqual(imported.result,{batch_id:"QA-API-14-PHOTOS",inserted:6,skipped:0,replayed:false});
  assert.equal(imported.counts.counts.catalog_products,6);assert.equal(imported.counts.counts.o58_media,14);
  assert.equal(imported.counts.counts.o58_import_log,6);assert.equal(imported.counts.integrity,"ok");assert.deepEqual(imported.counts.fk_violations,[]);
  db=new DatabaseSync(imported.db);
  const records=db.prepare("SELECT p.product_id,p.record_type,p.category_id,p.subcategory_id,p.variant_group_id,p.variant_order,c.active,c.regular_cents,c.promo_cents FROM catalog_products p JOIN catalog_prices c USING(product_id) ORDER BY p.product_id").all();
  assert.deepEqual(records.map(r=>r.product_id),Object.values(mapping).map(x=>x[0]).sort());
  for(const row of records){assert.equal(row.record_type,"product");assert.equal(row.category_id,null);assert.equal(row.subcategory_id,null);assert.equal(row.variant_group_id,null);assert.equal(row.variant_order,0);assert.equal(row.active,0);assert.equal(row.regular_cents,null);assert.equal(row.promo_cents,null)}
  assert.equal(db.prepare("SELECT count(*) AS n FROM catalog_products WHERE record_type='collection'").get().n,0,"no parent collection is created");

  const d1={prepare(sql){let args=[];const statement={bind(...v){args=v;return statement},async all(){return{results:db.prepare(sql).all(...args)}},async first(){return db.prepare(sql).get(...args)||null},async run(){return{success:true,...db.prepare(sql).run(...args)}}};return statement}};
  const labEnv={CATALOG_DB:d1,O58_LAB_ONLY:"1"},request=new Request("https://catalog.example/api/catalog-content");
  let response=await catalogContent({env:labEnv});assert.equal(response.status,200);assert.deepEqual((await response.json()).products,[],"inactive and uncategorized rows remain hidden in lab guard");
  response=await catalogPrices({env:labEnv});assert.deepEqual((await response.json()).products,[]);
  response=await publicPrices({request,env:labEnv});assert.equal(response.status,404,"public price downloads remain disabled");
  for(const [qaId,hashes] of Object.entries(imported.photo_ids))for(const hash of hashes){
   response=await o58Media({request:new Request(`https://catalog.example/api/o58-media/${hash}`),params:{id:hash},env:labEnv});assert.equal(response.status,404,`${qaId} inactive media remains hidden`);
  }

  db.prepare("UPDATE catalog_prices SET active=1 WHERE product_id LIKE 'TEMP-QA-%'").run();
  const localEnv={CATALOG_DB:d1},contentResponse=await catalogContent({env:localEnv});assert.equal(contentResponse.status,200);
  const content=await contentResponse.json();assert.deepEqual(content.products.map(p=>p.id).sort(),Object.values(mapping).map(x=>x[0]).sort());
  assert.equal(content.products.length,6);assert.deepEqual(content.products.map(p=>p.variant_group_id),Array(6).fill(null));assert.deepEqual(content.variants,[]);
  for(const p of content.products){assert.equal(p.category_id,null);assert.equal(p.subcategory_id,null);assert.equal(p.record_type,"product")}
  response=await catalogPrices({env:localEnv});const pricePayload=await response.json();assert.equal(pricePayload.products.length,6);assert.ok(pricePayload.products.every(p=>p.regular_cents===null&&p.promo_cents===null));
  response=await publicPrices({request,env:labEnv});assert.equal(response.status,404);
  response=await metaFeed({request,env:localEnv});assert.equal(response.status,200);const csv=await response.text();assert.equal(csv.trim().split("\r\n").length,1,"items without approved prices are excluded from commerce feed");
  for(const [qaId,hashes] of Object.entries(imported.photo_ids))for(const hash of hashes){
   response=await o58Media({request:new Request(`https://catalog.example/api/o58-media/${hash}`),params:{id:hash},env:labEnv});
   assert.equal(response.status,200,`${qaId} active lab media resolves`);assert.equal(response.headers.get("Content-Type"),"image/webp");
   assert.equal((await response.arrayBuffer()).byteLength,db.prepare("SELECT length(bytes) AS n FROM o58_media WHERE id=?").get(hash).n);
  }
  assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check,"ok");assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
 }finally{try{db?.close()}catch{}await rm(temp,{recursive:true,force:true})}
});
