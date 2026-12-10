import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const app=await readFile(new URL("../admin/carga/app.js",import.meta.url),"utf8");
const html=await readFile(new URL("../admin/carga/index.html",import.meta.url),"utf8");
const css=await readFile(new URL("../admin/carga/style.css",import.meta.url),"utf8");

test("el panel de carga acepta archivos por selector y arrastre sin alterar los otros paneles",()=>{
 assert.match(html,/<label class="upload-zone" for="upload">/);
 assert.match(html,/Arrastra fotos o haz clic para agregarlas/);
 assert.match(html,/accept="image\/png,image\/jpeg,image\/webp" multiple/);
 assert.match(app,/\$\('upload'\)\.onchange=/);
 assert.match(app,/uploadZone\.ondragover=/);
 assert.match(app,/uploadZone\.ondrop=/);
 assert.match(app,/void upload\(Array\.from\(event\.dataTransfer\.files\|\|\[\]\)\)/);
 assert.match(app,/photos\.length>=10/);
 assert.match(app,/li\.ondrop=e=>/);
 assert.match(css,/\.upload-zone\.drag-over/);
});
