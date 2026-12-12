import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const html=await readFile(new URL("../admin/index.html",import.meta.url),"utf8");
const js=await readFile(new URL("../admin/panel.js",import.meta.url),"utf8");
const authCore=await readFile(new URL("../functions/api/admin/auth-core.js",import.meta.url),"utf8");

test("el formulario ofrece una opción explícita y desmarcada para permanecer iniciado",()=>{
 assert.match(html,/<input id="rememberSession" type="checkbox">\s*Mantener sesión iniciada en este dispositivo, sin vencimiento/);
 assert.doesNotMatch(html,/<input id="rememberSession" type="checkbox" checked/);
});

test("la opción elegida se envía con el login y se limpia al cerrar sesión",()=>{
 assert.ok(js.includes('remember:$("rememberSession").checked'));
 assert.match(js,/\$\("rememberSession"\)\.checked=false/);
});

test("la sesión recordada queda sin caducidad en el servidor y usa cookie persistente",()=>{
 assert.match(authCore,/remember\?2147483647:SESSION_SECONDS/);
 assert.match(authCore,/'9999-12-31 23:59:59'/);
 assert.match(authCore,/Max-Age="\+maxAge/);
});
