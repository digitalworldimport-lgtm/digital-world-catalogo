import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
const read=path=>readFile(new URL("../"+path,import.meta.url));
test("la compilación incluye el recuperador y el worker verifica sus bytes",async()=>{
 const [build,worker,index,manifest,images]=await Promise.all(
  ["tools/build-release.mjs","service-worker.js","index.html","release-integrity-o53.json","catalog-images.js"].map(read)
 );
 const hash=createHash("sha256").update(images).digest("hex");
 assert.ok(build.toString().includes('"catalog-images.js"'));
 assert.ok(index.toString().includes('src="catalog-images.js?'));
 assert.ok(worker.toString().includes('"/catalog-images.js":{bytes:'+images.length+',sha256:"'+hash+'"'));
 const data=JSON.parse(manifest);assert.equal(data.order,59);
 const entry=data.files.find(x=>x.path==="catalog-images.js");assert.equal(entry.sha256,hash);assert.equal(entry.bytes,images.length);
});
