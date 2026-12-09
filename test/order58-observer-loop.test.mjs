import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const source=await readFile(new URL("../admin/o58-workspace.js",import.meta.url),"utf8");
test("O58 observa el id real del panel y no re-observa sus escrituras",()=>{
 assert.match(source,/const panel=\$\("panel"\);if\(panel\)\{/);
 assert.match(source,/\.observe\(panel,\{attributes:true,attributeFilter:\["hidden"\]\}\);if\(!panel\.hidden\)boot\(\)/);
 assert.doesNotMatch(source,/\$\("#panel"\)/);
 assert.doesNotMatch(source,/\.observe\(document\.body,\{subtree:true,attributes:true,attributeFilter:\["hidden"\]\}\)/);
});
