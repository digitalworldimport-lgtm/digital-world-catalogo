import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFile} from "node:fs/promises";
import {getSession} from "../functions/api/admin/auth-core.js";
import {onRequest as adminApiMiddleware} from "../functions/api/admin/_middleware.js";

await import("../admin/auth-return.js");
const returnToEditor=globalThis.DWAdminReturnToEditor;
const origin="https://lab.example";

test("el retorno autenticado conserva ruta y estado del editor en el mismo origen",()=>{
 assert.equal(returnToEditor("/admin/carga/?id=DW-SON-001&category=cat-sonido&return=1#fotos",origin),"/admin/carga/?id=DW-SON-001&category=cat-sonido&return=1#fotos");
});

test("el retorno elimina parámetros ajenos al flujo del editor",()=>{
 assert.equal(returnToEditor("/admin/carga/?id=DW-SON-001&auth_return=https%3A%2F%2Fevil.example&token=secret",origin),"/admin/carga/?id=DW-SON-001");
});

test("el retorno rechaza otro origen y rutas fuera del editor",()=>{
 assert.equal(returnToEditor("https://evil.example/admin/carga/",origin),null);
 assert.equal(returnToEditor("//evil.example/admin/carga/",origin),null);
 assert.equal(returnToEditor("/admin/",origin),null);
 assert.equal(returnToEditor("/admin/carga/../../api/admin/prices",origin),null);
 assert.equal(returnToEditor("",origin),null);
});

test("el editor redirige solo al detectar 401 y el panel reanuda el retorno después del acceso",async()=>{
 const app=await readFile(new URL("../admin/carga/app.js",import.meta.url),"utf8");
 const panel=await readFile(new URL("../admin/panel.js",import.meta.url),"utf8");
 assert.match(app,/e\.status===401[\s\S]*auth_return/);
 assert.match(panel,/function redirectEditorAfterLogin\([\s\S]*DWAdminReturnToEditor/);
 assert.match(panel,/if\(redirectEditorAfterLogin\(\)\)return/);
});

test("el acceso principal no muestra login durante una comprobación ni ante un fallo temporal",async()=>{
 const panel=await readFile(new URL("../admin/panel.js",import.meta.url),"utf8");
 const network=await readFile(new URL("../admin/network.js",import.meta.url),"utf8");
 const refresh=panel.slice(panel.indexOf("async function refreshAdminAuth()"),panel.indexOf('$("retryAuth").onclick'));
 assert.match(panel,/DWAdminNetwork\.json\(path,options,timeoutMs\)/);
 assert.match(network,/Promise\.race\(\[operation,timeout\]\)/);
 assert.match(network,/setTimeout\(\(\)=>\{timedOut=true;controller\.abort\(\)/);
 assert.ok(refresh.indexOf('showAccessMode("sessionChecking")')<refresh.indexOf('adminJson("/api/admin/auth"'));
 assert.match(refresh,/showAccessMode\("sessionUnavailable"\)/);
 assert.doesNotMatch(refresh,/showAccessMode\("login"\)[\s\S]*catch/);
});

test("un error de verificación conserva el estado sin pedir credenciales y reintenta una vez",async()=>{
 const panel=await readFile(new URL("../admin/panel.js",import.meta.url),"utf8");
 const refreshSource=panel.slice(panel.indexOf("async function refreshAdminAuth()"),panel.indexOf('$("retryAuth").onclick')).trim();
 const ids=["accessViews","panel","status","sessionChecking","sessionUnavailable","login","setup","setupDisabled","recovery","setupComplete","recoveryComplete"];
 const elements=Object.fromEntries(ids.map(id=>[id,{hidden:true,textContent:""}]));
 const timers=[];
 const context={
  $:id=>elements[id],
  authAutoRetryCount:0,
  showAccessMode:mode=>{for(const id of ["sessionChecking","sessionUnavailable","login","setup","setupDisabled","recovery","setupComplete","recoveryComplete"])elements[id].hidden=id!==mode},
  adminJson:async()=>({r:{ok:false,status:503},d:{error:"Servicio temporal no disponible"}}),
  redirectEditorAfterLogin:()=>false,
  openAdmin:async()=>{},
  setTimeout:(fn,ms)=>timers.push({fn,ms})
 };
 const refresh=vm.runInNewContext(`(${refreshSource})`,context);
 await refresh();
 assert.equal(elements.login.hidden,true);
 assert.equal(elements.sessionUnavailable.hidden,false);
 assert.match(elements.status.textContent,/No se ha cerrado/);
 assert.equal(timers.length,1);
 assert.equal(timers[0].ms,1800);
});

test("solo una respuesta explícita sin sesión muestra el formulario de acceso",async()=>{
 const panel=await readFile(new URL("../admin/panel.js",import.meta.url),"utf8");
 const refreshSource=panel.slice(panel.indexOf("async function refreshAdminAuth()"),panel.indexOf('$("retryAuth").onclick')).trim();
 const ids=["accessViews","panel","status","sessionChecking","sessionUnavailable","login","setup","setupDisabled","recovery","setupComplete","recoveryComplete"];
 const elements=Object.fromEntries(ids.map(id=>[id,{hidden:true,textContent:""}]));
 const context={
  $:id=>elements[id],
  showAccessMode:mode=>{for(const id of ["sessionChecking","sessionUnavailable","login","setup","setupDisabled","recovery","setupComplete","recoveryComplete"])elements[id].hidden=id!==mode},
  adminJson:async()=>({r:{ok:true},d:{configured:true,authenticated:false}}),
  redirectEditorAfterLogin:()=>false,
  openAdmin:async()=>{},
  setTimeout:()=>{}
 };
 const refresh=vm.runInNewContext(`(${refreshSource})`,context);
 await refresh();
 assert.equal(elements.login.hidden,false);
 assert.equal(elements.sessionUnavailable.hidden,true);
});

test("los errores al consultar D1 no se convierten en una sesión inexistente",async()=>{
 const request=new Request("https://lab.example/api/admin/prices",{headers:{Cookie:"dw_admin_session="+"a".repeat(64)}});
 const env={CATALOG_DB:{prepare(){return{bind(){return{first:async()=>{throw new Error("D1 unavailable")}}}}}}};
 await assert.rejects(getSession(request,env),/D1 unavailable/);
});

test("un fallo no controlado de API administrativa responde 503 JSON, nunca 401",async()=>{
 const response=await adminApiMiddleware({next:async()=>{throw new Error("D1 unavailable")}});
 assert.equal(response.status,503);
 assert.equal(response.headers.get("content-type"),"application/json; charset=utf-8");
 assert.match((await response.json()).error,/Intenta de nuevo/);
});

test("la búsqueda vacía de Mis productos se guarda antes de F5",async()=>{
 const workspace=await readFile(new URL("../admin/o58-workspace.js",import.meta.url),"utf8");
 assert.match(workspace,/input\\.oninput=\\(\\)=>\\{query=input\\.value;if\\(!draftPage\\)savedProductQuery=query;saveState\\(\\);renderRows\\(true\\)\\}/);
 assert.match(workspace,/query="";savedProductQuery="";status="all";sortOrder="newest";saveState\\(\\);draw\\(\\)/);
});
