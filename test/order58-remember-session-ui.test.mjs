import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const html=await readFile(new URL("../admin/index.html",import.meta.url),"utf8");
const js=await readFile(new URL("../admin/panel.js",import.meta.url),"utf8");

test("el formulario ofrece una opción explícita y desmarcada para permanecer iniciado",()=>{
 assert.match(html,/<input id="rememberSession" type="checkbox">\\s*Permanecer iniciado en este dispositivo durante 30 días/);
 assert.doesNotMatch(html,/<input id="rememberSession" type="checkbox" checked/);
});

test("la opción elegida se envía con el login y se limpia al cerrar sesión",()=>{
 assert.match(js,/action:"login",username,password,remember:\\$\\("rememberSession"\\)\\.checked/);
 assert.match(js,/\\$\\("rememberSession"\\)\\.checked=false/);
});
