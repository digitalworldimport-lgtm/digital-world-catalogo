import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
const [commit,pages]=process.argv.slice(2);
if(!/^[a-f0-9]{40}$/i.test(commit)||!pages)throw new Error("Usage: node tools/verify-remote-release.mjs <40-char-commit-sha> <pages-url>");
const base=pages.replace(/\/$/,""),manifest=JSON.parse(await readFile("release-integrity-o52.json","utf8"));
const published=new Set(["index.html","styles.css","app.js","products.js","catalog-view.js","compare-core.js","comparison.js","pwa.js","service-worker.js","manifest.webmanifest","favicon.svg"]);
for(const row of manifest.files)if(row.path.startsWith("assets/")||row.path.startsWith("admin/"))published.add(row.path);
const jobs=[...manifest.files.map(row=>({row,url:"https://raw.githubusercontent.com/digitalworldimport-lgtm/digital-world-catalogo/"+commit+"/"+row.path,where:"GitHub"})),...([...published].map(p=>({row:manifest.files.find(x=>x.path===p),url:base+"/"+p,where:"Pages"})))];
let cursor=0,failures=[];
async function worker(){while(cursor<jobs.length){const job=jobs[cursor++];try{const response=await fetch(job.url,{cache:"no-store"});if(!response.ok)throw new Error("HTTP "+response.status);const bytes=Buffer.from(await response.arrayBuffer()),sha=createHash("sha256").update(bytes).digest("hex");if(bytes.length!==job.row.bytes||sha!==job.row.sha256)throw new Error("size/hash mismatch");}catch(error){failures.push({where:job.where,path:job.row?.path,error:String(error)})}}}
await Promise.all(Array.from({length:5},worker));
if(failures.length)throw new Error("Remote artifact mismatch: "+JSON.stringify(failures.slice(0,25)));
console.log(JSON.stringify({status:"PASS",githubFiles:manifest.files.length,pagesStaticFiles:published.size,commit,pages:base},null,2));
