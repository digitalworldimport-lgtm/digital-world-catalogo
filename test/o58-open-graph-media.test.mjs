import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {onRequest as mediaGet} from "../functions/api/o58-media/[id].js";

const id="a".repeat(64),jpeg=Uint8Array.from([0xff,0xd8,0x00,0x00,0xff,0xd9]);
const routeSource=await readFile(new URL("../functions/api/o58-media/[id].js",import.meta.url),"utf8");
function db(active=true){return{prepare(sql){return{bind(){return this},async first(){
 if(sql.includes("o58_lab_guard"))return{scope:"o58-local"};
 if(sql.includes("SELECT m.og_bytes"))return active?{bytes:jpeg}:null;
 if(sql.includes("SELECT m.bytes"))return active?{bytes:new Uint8Array([1,2,3])}:null;
 return null;
}}}}}
test("media Open Graph sirve JPEG solo para una ficha activa y conserva WebP para el catálogo",async()=>{
 assert.match(routeSource,/o58_published/);assert.match(routeSource,/JOIN catalog_categories root ON root\.category_id=p\.category_id AND root\.parent_id IS NULL AND root\.active=1/);assert.match(routeSource,/sub\.category_id IS NOT NULL/);
 const env={CATALOG_DB:db(),O58_LAB_ONLY:"1"},url=`https://lab.test/api/o58-media/${id}`;
 const og=await mediaGet({request:new Request(url+"?og=1"),params:{id},env});assert.equal(og.status,200);assert.equal(og.headers.get("Content-Type"),"image/jpeg");assert.deepEqual(new Uint8Array(await og.arrayBuffer()),jpeg);
 const webp=await mediaGet({request:new Request(url),params:{id},env});assert.equal(webp.status,200);assert.equal(webp.headers.get("Content-Type"),"image/webp");
 const hidden=await mediaGet({request:new Request(url+"?og=1"),params:{id},env:{...env,CATALOG_DB:db(false)}});assert.equal(hidden.status,404);
});
