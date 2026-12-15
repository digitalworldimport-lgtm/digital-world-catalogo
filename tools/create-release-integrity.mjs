import {readdir,readFile,writeFile} from "node:fs/promises";
import path from "node:path";
import {createHash} from "node:crypto";
const root=process.cwd(),manifestPath="release-integrity-o53.json",excluded=new Set([".git","node_modules",".wrangler","dist"]);
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const swPath=path.join(root,"service-worker.js");
let sw=await readFile(swPath,"utf8");
for(const name of ["app.js","products.js","styles.css","catalog-view.js","catalog-images.js"]){
 const bytes=await readFile(path.join(root,name)),marker='"'+"/"+name+'":{bytes:',start=sw.indexOf(marker);
 if(start<0||sw.indexOf(marker,start+marker.length)>=0)throw new Error("Missing/duplicate Service Worker pin: "+name);
 const end=sw.indexOf("}",start),old=sw.slice(start,end+1),replacement=marker+bytes.byteLength+',sha256:"'+digest(bytes)+'"}';
 if(end<0||!old.includes(',sha256:"'))throw new Error("Malformed Service Worker pin: "+name);
 sw=sw.slice(0,start)+replacement+sw.slice(end+1);
}
await writeFile(swPath,sw,"utf8");
const files=[];
async function walk(dir=""){
 for(const entry of await readdir(path.join(root,dir),{withFileTypes:true})){
  if(excluded.has(entry.name))continue;
  const relative=path.posix.join(dir.replaceAll("\\","/"),entry.name);
  if(entry.isDirectory()){await walk(relative);continue}
  if(relative===manifestPath||relative.includes("/test/o47-isolated-copy.sqlite")||relative.startsWith("certificacion-"))continue;
  files.push(relative);
 }
}
await walk();files.sort((a,b)=>a.localeCompare(b,"es"));
const entries=[];
for(const file of files){const bytes=await readFile(path.join(root,file));entries.push({path:file,bytes:bytes.byteLength,sha256:digest(bytes)})}
const out={format:"dw-release-integrity-v1",order:59,algorithm:"SHA-256",files:entries};
await writeFile(path.join(root,manifestPath),JSON.stringify(out,null,2)+"\n","utf8");
console.log(JSON.stringify({files:entries.length,manifest:manifestPath,pins:entries.filter(x=>["app.js","products.js","styles.css","catalog-view.js","catalog-images.js"].includes(x.path)).map(x=>({path:x.path,bytes:x.bytes,sha256:x.sha256}))},null,2));
