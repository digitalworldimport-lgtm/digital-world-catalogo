import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const root=new URL("../",import.meta.url);
const [editor,html,workspace,api]=await Promise.all([
 readFile(new URL("admin/carga/app.js",root),"utf8"),
 readFile(new URL("admin/carga/index.html",root),"utf8"),
 readFile(new URL("admin/o58-workspace.js",root),"utf8"),
 readFile(new URL("functions/api/admin/o58-load.js",root),"utf8")
]);

test("el alta y publicación no dependen de Drive ni OAuth",()=>{
 assert.doesNotMatch(editor,/archiveOriginal|connectDrive|Conecta Drive y archiva/);
 assert.doesNotMatch(api,/El original aún no está archivado en Drive/);
 assert.match(html,/Google Drive no es necesario/);
});
test("el flujo acepta creación preparada con ChatGPT y conversión WebP",()=>{
 assert.match(html,/contenido preparado con ChatGPT/);
 assert.match(editor,/canvas\.toBlob\(resolve,'image\/webp'/);
 assert.match(api,/validWebp\(bytes\)/);
});
test("la foto repetida se avisa sin bloquear el guardado",()=>{
 assert.match(editor,/foto\(s\) repetida\(s\)\. Puedes guardar o publicar igualmente/);
 assert.match(api,/duplicatePhotos:duplicatePhotoCount>0/);
 assert.match(editor,/known===p.key\|\|known===p\.fingerprint/);
});
test("el clonado recibe identificador independiente y limita fotos al origen",()=>{
 assert.match(workspace,/Duplicar ficha/);
 assert.match(editor,/cloneFrom=sourceId/);
 assert.match(api,/La copia solo puede reutilizar fotos de la ficha de origen/);
 assert.match(api,/No se pudo reservar un código independiente/);
});
test("la edición construye una lista permitida de deltas por campo",()=>{
 assert.match(editor,/changedFields/);
 assert.match(api,/const allowedFields=new Set\(\["name","category_id","subcategory_id","description","delivery_text","photos","regular_cents","promo_cents","promo_active","active"\]\)/);
 assert.ok(api.includes('UPDATE catalog_products SET "+set.join'));
});
test("el historial guarda precio y producto y D1 aplica el lote de forma atómica",()=>{
 assert.match(api,/beforeSnapshot=before\?\{\.\.\.before,o58_price:priorPrice\|\|null\}/);
 assert.match(api,/await db\.batch\(statements\)/);
});
test("el inventario de huérfanos es de solo lectura y protege medios usados",()=>{
 assert.match(api,/mode:"dry-run"/);
 assert.match(api,/catalog_products WHERE record_type='product'/);
 assert.match(api,/SELECT payload FROM o58_drafts/);
 assert.match(api,/deleted:false/);
});
