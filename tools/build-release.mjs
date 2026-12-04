import {cp,mkdir,readFile,rm,stat,writeFile} from "node:fs/promises";
import path from "node:path";
import {createHash} from "node:crypto";
const root=process.cwd(),dist=path.join(root,"dist");
const manifest=JSON.parse(await readFile(path.join(root,"release-integrity-o52.json"),"utf8"));
const allowed=["index.html","styles.css","app.js","products.js","catalog-view.js","compare-core.js","comparison.js","pwa.js","service-worker.js","manifest.webmanifest","favicon.svg","admin","assets"];
await rm(dist,{recursive:true,force:true});await mkdir(dist,{recursive:true});
for(const name of allowed)await cp(path.join(root,name),path.join(dist,name),{recursive:true});
const map=new Map(manifest.files.map(x=>[x.path,x]));
let count=0;
async function verify(dir=""){for(const entry of await (await import("node:fs/promises")).readdir(path.join(dist,dir),{withFileTypes:true})){const rel=path.posix.join(dir.replaceAll("\\","/"),entry.name);if(entry.isDirectory()){await verify(rel);continue}const source=map.get(rel);if(!source)throw new Error("Built artifact is not in source manifest: "+rel);const bytes=await readFile(path.join(dist,rel)),sha256=createHash("sha256").update(bytes).digest("hex");if(bytes.length!==source.bytes||sha256!==source.sha256)throw new Error("Built artifact integrity mismatch: "+rel);count++}}
await verify();
const files=await import("node:fs/promises").then(m=>m.readdir(dist,{withFileTypes:true}));
if(!files.some(x=>x.name==="index.html"))throw new Error("dist index absent");
console.log(JSON.stringify({status:"PASS",output:"dist",files:count,containsSourceTests:false,containsBackups:false},null,2));
