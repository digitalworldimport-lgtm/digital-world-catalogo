import {readdir,readFile,writeFile} from "node:fs/promises";
import path from "node:path";
import {createHash} from "node:crypto";
const root=process.cwd(),manifestPath="release-integrity-o52.json",excluded=new Set([".git","node_modules",".wrangler","dist"]);
const files=[];
async function walk(dir=""){
 for(const entry of await readdir(path.join(root,dir),{withFileTypes:true})){
  const relative=path.posix.join(dir.replaceAll("\\","/"),entry.name);
  if(entry.isDirectory()){if(!excluded.has(entry.name))await walk(relative);continue;}
  if(relative===manifestPath||relative.includes("/test/o47-isolated-copy.sqlite")||relative.startsWith("certificacion-"))continue;
  files.push(relative);
 }
}
await walk();
files.sort();
const entries=[];
for(const file of files){const bytes=await readFile(path.join(root,file));entries.push({path:file,bytes:bytes.byteLength,sha256:createHash("sha256").update(bytes).digest("hex")})}
const out={format:"dw-release-integrity-v1",order:52,algorithm:"SHA-256",files:entries};
await writeFile(path.join(root,manifestPath),JSON.stringify(out,null,2)+"\n","utf8");
console.log(JSON.stringify({files:entries.length,manifest:manifestPath,app:entries.find(x=>x.path==="app.js")},null,2));
