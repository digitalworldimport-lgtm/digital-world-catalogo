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
 assert.match(app,/pixelFingerprint/);
 assert.doesNotMatch(app,/\bfetch\s*\(/);
 assert.ok(app.includes("addEventListener('pointerdown'"));
 assert.ok(app.includes("addEventListener('pointerup'"));
 assert.match(css,/\.upload-zone\.drag-over/);
});

test("los WebP válidos dentro de límites conservan bytes y evitan recompresión",()=>{
 assert.ok(app.includes("file.type==='image/webp'&&file.size<=460800&&bmp.width<=1600&&bmp.height<=1600"));
 assert.ok(app.includes("String.fromCharCode(...header.slice(0,4))==='RIFF'"));
 assert.ok(app.includes("String.fromCharCode(...header.slice(8,12))==='WEBP'"));
 assert.ok(app.includes("Object.assign({key:hash,blob:file,name:file.name,originalBlob:file,originalName:file.name},{fingerprint}"));
});

test("los borradores locales conservan la foto original y la recuperan",()=>{
 assert.ok(app.includes("originalName:p.originalName||'',originalBlob:p.originalBlob||null"));
 assert.ok(app.includes("photos=(local.photos||[]).map(p=>({...p}))"));
});
