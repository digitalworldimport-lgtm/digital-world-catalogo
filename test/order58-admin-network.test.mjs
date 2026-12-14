import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFile} from "node:fs/promises";

const networkSource=await readFile(new URL("../admin/network.js",import.meta.url),"utf8");
const panelSource=await readFile(new URL("../admin/panel.js",import.meta.url),"utf8");
const workspaceSource=await readFile(new URL("../admin/o58-workspace.js",import.meta.url),"utf8");
const editorSource=await readFile(new URL("../admin/carga/app.js",import.meta.url),"utf8");
const adminHtml=await readFile(new URL("../admin/index.html",import.meta.url),"utf8");
const editorHtml=await readFile(new URL("../admin/carga/index.html",import.meta.url),"utf8");

function loadNetwork(fetch){
 const context={fetch,AbortController,setTimeout,clearTimeout};
 vm.runInNewContext(networkSource,context);
 return context.DWAdminNetwork;
}

test("las solicitudes administrativas se rechazan aunque fetch ignore AbortSignal",async()=>{
 let aborted=false;
 const network=loadNetwork((_path,options)=>{options.signal.addEventListener?.("abort",()=>{aborted=true});return new Promise(()=>{})});
 await assert.rejects(network.json("/api/admin/o58-load",{},10),/Tiempo de espera agotado/);
 assert.equal(aborted,true);
});

test("el límite de espera también cubre la lectura JSON",async()=>{
 let aborted=false;
 const network=loadNetwork((_path,options)=>{
  options.signal.addEventListener("abort",()=>{aborted=true});
  return{ok:true,json:()=>new Promise(()=>{})};
 });
 await assert.rejects(network.json("/api/admin/auth",{},10),/Tiempo de espera agotado/);
 assert.equal(aborted,true);
});

test("el helper conserva respuesta, JSON, cookies y aborta su solicitud al vencer",async()=>{
 const calls=[];
 const network=loadNetwork(async(path,options)=>{calls.push({path,options});return{ok:true,json:async()=>({configured:true})}});
 const result=await network.json("/api/admin/auth",{credentials:"same-origin",cache:"no-store"},100);
 assert.deepEqual(JSON.parse(JSON.stringify(result.d)),{configured:true});
 assert.equal(result.r.ok,true);
 assert.equal(calls[0].options.credentials,"same-origin");
 assert.equal(calls[0].options.cache,"no-store");
 assert.ok(calls[0].options.signal);
});

test("los tres componentes usan el helper común y lo cargan antes de iniciar",()=>{
 assert.doesNotMatch(panelSource,/\bfetch\s*\(/);
 assert.doesNotMatch(workspaceSource,/\bfetch\s*\(/);
 assert.doesNotMatch(editorSource,/\bfetch\s*\(/);
 assert.match(adminHtml,/network\.js\?v=o58-network-1[\s\S]*?panel\.js/);
 assert.match(adminHtml,/network\.js\?v=o58-network-1[\s\S]*?o58-workspace\.js/);
 assert.match(editorHtml,/network\.js\?v=o58-network-1/);
 assert.match(panelSource,/DWAdminNetwork\.json\("\/api\/admin\/o58-load\?status=1"/);
 assert.match(panelSource,/DWAdminNetwork\.request\("\/"\+path/);
});

test("una respuesta no JSON conserva el estado HTTP y evita tratar HTML como cierre de sesión",async()=>{
 const network=loadNetwork(async()=>({ok:false,status:503,json:async()=>{throw new SyntaxError("Unexpected token <")}}));
 const result=await network.json("/api/admin/auth",{},100);
 assert.equal(result.r.status,503);
 assert.match(result.d.error,/HTTP 503/);
});
