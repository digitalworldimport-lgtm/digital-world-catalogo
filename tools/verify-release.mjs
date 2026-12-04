import {createHash} from "node:crypto";
import {readdir,readFile} from "node:fs/promises";
import path from "node:path";
import {spawnSync} from "node:child_process";
const root=process.cwd(),manifest=JSON.parse(await readFile(path.join(root,"release-integrity-o52.json"),"utf8"));
if(manifest.format!=="dw-release-integrity-v1"||manifest.order!==52||manifest.algorithm!=="SHA-256"||!Array.isArray(manifest.files))throw new Error("Release manifest schema invalid");
const listed=new Map();
for(const row of manifest.files){if(!row.path||row.path.startsWith("/")||row.path.split("/").includes("..")||listed.has(row.path))throw new Error("Unsafe/duplicate manifest path: "+row.path);listed.set(row.path,row)}
const actual=[];
async function walk(dir=""){for(const entry of await readdir(path.join(root,dir),{withFileTypes:true})){if([".git","node_modules",".wrangler","dist"].includes(entry.name))continue;const rel=path.posix.join(dir.replaceAll("\\","/"),entry.name);if(entry.isDirectory())await walk(rel);else if(rel!=="release-integrity-o52.json")actual.push(rel)}}
await walk();
actual.sort();
const missing=actual.filter(x=>!listed.has(x)),extra=[...listed.keys()].filter(x=>!actual.includes(x));
if(missing.length||extra.length)throw new Error("Manifest file-set mismatch "+JSON.stringify({missing,extra}));
for(const [file,row] of listed){const bytes=await readFile(path.join(root,file)),sha256=createHash("sha256").update(bytes).digest("hex");if(bytes.byteLength!==row.bytes||sha256!==row.sha256)throw new Error("Release integrity mismatch: "+file);
 if(/\.(?:js|mjs|cjs)$/i.test(file)){const check=spawnSync(process.execPath,["--check",path.join(root,file)],{encoding:"utf8"});if(check.status!==0)throw new Error("Syntax error "+file+": "+check.stderr)}
}
const app=listed.get("app.js"),sw=await readFile(path.join(root,"service-worker.js"),"utf8");
if(!app||!sw.includes('"/app.js":{bytes:'+app.bytes+',sha256:"'+app.sha256+'"'))throw new Error("Service Worker app.js pin does not match release manifest");
for(const required of ["index.html","app.js","products.js","styles.css","catalog-view.js","compare-core.js","comparison.js","pwa.js","service-worker.js"])if(!listed.has(required))throw new Error("Missing critical release file: "+required);
console.log(JSON.stringify({status:"PASS",files:listed.size,checkedJavaScript:actual.filter(x=>/\.(?:js|mjs|cjs)$/i.test(x)).length,appBytes:app.bytes,appSha256:app.sha256},null,2));
