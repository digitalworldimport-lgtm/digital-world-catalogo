import test from "node:test";
import assert from "node:assert/strict";
import {detectOriginalMime,safeOriginalName,LAB_ORIGIN,CALLBACK,DRIVE_SCOPE} from "../lib/o58-drive.js";
test("Drive usa solo el scope mínimo y callback fijo HTTPS de laboratorio",()=>{
 assert.equal(DRIVE_SCOPE,"https://www.googleapis.com/auth/drive.file");
 assert.equal(new URL(CALLBACK).origin,LAB_ORIGIN);
 assert.equal(new URL(CALLBACK).protocol,"https:");
});
test("detecta JPEG, PNG y WebP por firma del archivo",()=>{
 assert.equal(detectOriginalMime("a.png",Uint8Array.from([255,216,255,0])),"image/jpeg");
 assert.equal(detectOriginalMime("a.jpg",Uint8Array.from([137,80,78,71,13,10,26,10])),"image/png");
 assert.equal(detectOriginalMime("a.jpg",new TextEncoder().encode("RIFF0000WEBP")),"image/webp");
 assert.equal(detectOriginalMime("a.jpg",new TextEncoder().encode("<svg/>")),null);
});
test("normaliza nombre y extensión sin rutas",()=>{
 assert.equal(safeOriginalName("../../ Foto final.png","image/jpeg").includes("/"),false);assert.equal(safeOriginalName("../../ Foto final.png","image/jpeg").endsWith(".jpg"),true);
 assert.equal(safeOriginalName("   ","image/webp"),"original.webp");
});

test("la API solo reconoce el hostname fijo del laboratorio",async()=>{
 const {isLabOrigin}=await import("../lib/o58-drive.js");
 assert.equal(isLabOrigin(new Request("https://digital-world-catalogo-v2-lab.pages.dev/api/admin/drive/status")),true);
 assert.equal(isLabOrigin(new Request("https://3a8458ce.digital-world-catalogo-v2-lab.pages.dev/api/admin/drive/status")),false);
 assert.equal(isLabOrigin(new Request("https://digital-world-catalogo.pages.dev/api/admin/drive/status")),false);
});
test("la carga de originales conserva solo nombres seguros",()=>{
 for(const name of ["../foto.png","/etc/passwd","..\\\\secreto.webp","foto\u0000.png"]){
  const safe=safeOriginalName(name,"image/png");
  assert.equal(safe.includes("/"),false);
  assert.equal(safe.includes("\\\\"),false);
  assert.match(safe,/\.png$/);
 }
});
