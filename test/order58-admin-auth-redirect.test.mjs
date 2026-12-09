import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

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

test("el acceso principal muestra login antes de consultar estado y limita la espera del servidor",async()=>{
 const panel=await readFile(new URL("../admin/panel.js",import.meta.url),"utf8");
 const refresh=panel.slice(panel.indexOf("async function refreshAdminAuth()"),panel.indexOf('$("login").onsubmit'));
 assert.match(panel,/async function adminJson\([\s\S]*?setTimeout\(\(\)=>controller\.abort\(\),timeoutMs\)/);
 const loginShown=refresh.indexOf('showAccessMode("login")'),requestStarted=refresh.indexOf('adminJson("/api/admin/auth"');
 assert.ok(loginShown>=0&&requestStarted>loginShown);
 assert.match(refresh,/catch\(e\)\{[\s\S]*?showAccessMode\("login"\)[\s\S]*?El formulario sigue disponible/);
});
