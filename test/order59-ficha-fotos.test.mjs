import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFile} from "node:fs/promises";
const source=await readFile(new URL("../catalog-images.js",import.meta.url),"utf8");
function setup(){
 const events={},timers=[];
 class Image{
  constructor(src){this.src=src;this.dataset={};this.isConnected=true}
  matches(){return true}
  getAttribute(){return this.src}
  setAttribute(_,value){this.src=value}
 }
 const document={baseURI:"https://catalog.test/",addEventListener:(type,fn)=>events[type]=fn};
 vm.runInNewContext(source,{document,HTMLImageElement:Image,URL,location:{origin:"https://catalog.test"},setTimeout:(fn,delay)=>timers.push({fn,delay})});
 return {Image,events,timers}
}
test("recupera una foto tras un fallo transitorio sin recargar la página",()=>{
 const {Image,events,timers}=setup(),image=new Image("/api/o58-media/abc?og=1");
 events.error({target:image});assert.equal(timers[0].delay,400);timers.shift().fn();
 assert.equal(new URL(image.src).searchParams.get("og"),"1");
 assert.equal(new URL(image.src).searchParams.get("_dw_retry"),"1");
 events.load({target:image});assert.equal(image.dataset.imageFailed,undefined);
});
test("limita reintentos y muestra el estado de fallo",()=>{
 const {Image,events,timers}=setup(),image=new Image("/api/o58-media/abc");
 events.error({target:image});timers.shift().fn();
 events.error({target:image});assert.equal(timers[0].delay,1200);timers.shift().fn();
 events.error({target:image});assert.equal(image.dataset.imageFailed,"true");assert.equal(timers.length,0);
 events.load({target:image});assert.equal(image.dataset.imageFailed,undefined);
});
test("no sustituye una foto si el usuario ya cambió de imagen",()=>{
 const {Image,events,timers}=setup(),image=new Image("/old.webp");
 events.error({target:image});image.src="/new.webp";timers.shift().fn();
 assert.equal(image.src,"/new.webp");
});
test("no modifica URLs externas al reintentar",()=>{
 const {Image,events,timers}=setup(),image=new Image("https://images.example/item.webp");
 events.error({target:image});timers.shift().fn();assert.equal(image.src,"https://images.example/item.webp");
});
