const $=id=>document.getElementById(id), gate=$("gate"), panel=$("importer"), manifestInput=$("manifest"), photosInput=$("photos"), start=$("start"), log=$("log"), progress=$("progress");
const BASE="f0041844084dc39ff58708041199a931a93c98e6";
function say(s){log.textContent+=s+"\n";log.scrollTop=log.scrollHeight}
async function json(url,options={}){const r=await fetch(url,{credentials:"same-origin",cache:"no-store",...options,headers:{"Content-Type":"application/json",...(options.headers||{})}});let d={};try{d=await r.json()}catch{}if(!r.ok)throw Error(d.error||("HTTP "+r.status));return d}
function fileMap(){const m=new Map(),byName=new Map();for(const f of photosInput.files){const rel=f.webkitRelativePath||f.name,parts=rel.split("/");m.set(rel,f);m.set(parts.length>1?parts.slice(1).join("/"):f.name,f);if(byName.has(f.name))byName.set(f.name,null);else byName.set(f.name,f)}for(const[name,file]of byName)if(file)m.set(name,file);return m}
async function photoRecord(file){const bytes=new Uint8Array(await file.arrayBuffer()),digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join(""),binary=Array.from(bytes,b=>String.fromCharCode(b)).join("");const source=await createImageBitmap(file),ratio=Math.min(1,1200/Math.max(source.width,source.height)),canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(source.width*ratio));canvas.height=Math.max(1,Math.round(source.height*ratio));canvas.getContext("2d").drawImage(source,0,0,canvas.width,canvas.height);source.close();let jpeg;for(const quality of [.82,.72,.62,.52]){jpeg=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",quality));if(jpeg?.type==="image/jpeg"&&jpeg.size<=220000)break}if(!jpeg||jpeg.type!=="image/jpeg"||jpeg.size>220000)throw Error("No se pudo generar una portada JPEG compatible para "+file.name);const ogBytes=new Uint8Array(await jpeg.arrayBuffer()),ogSha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",ogBytes)),b=>b.toString(16).padStart(2,"0")).join(""),ogBinary=Array.from(ogBytes,b=>String.fromCharCode(b)).join("");return{filename:file.name,sha256:digest,data:btoa(binary),og_data:btoa(ogBinary),og_sha256:ogSha}}
async function run(){
 start.disabled=true;log.textContent="";progress.value=0;
 try{
  const file=manifestInput.files[0];if(!file)throw Error("Selecciona un manifiesto.");
  const manifest=JSON.parse(await file.text()),files=fileMap();
  if(manifest.scope!=="O58-B-LOCAL-ONLY"||manifest.base_sha!==BASE||!/^O58-0[1-4]$/.test(manifest.batch_id)||!Array.isArray(manifest.products))throw Error("Manifiesto fuera del contrato O58-B.");
  const receipts=[];
  for(let i=0;i<manifest.products.length;i++){
   const p=manifest.products[i],photos=[];
   for(const name of p.photos){const f=files.get(name);if(!f)throw Error("No se encontró la fotografía: "+name);photos.push(await photoRecord(f))}
   const r=await json("/api/admin/o58-import",{method:"POST",body:JSON.stringify({...manifest,action:"product",product:p,photos})});
   receipts.push({source_key:p.source_key,product_id:p.product_id,digest:r.digest});
   say((r.replayed?"Reanudada: ":"Guardada: ")+p.product_id+" · "+p.photos.length+" foto(s)");
   progress.value=Math.round((i+1)/manifest.products.length*95);
  }
  const done=await json("/api/admin/o58-import",{method:"POST",body:JSON.stringify({...manifest,action:"finalize",products:receipts})});
  progress.value=100;say("Lote verificado y cerrado: "+done.batch_id+" · "+done.product_count+" fichas · SHA-256 "+done.digest);
  say("Estado comercial: inactivo hasta revisión. No se activaron precios ni productos.");
 }catch(e){say("DETENIDO: "+e.message);say("Puedes volver a ejecutar el lote; las fichas ya guardadas se comprobarán para reanudar sin duplicarlas.");}
 finally{start.disabled=false}
}
manifestInput.addEventListener("change",()=>start.disabled=!manifestInput.files.length||!photosInput.files.length);
photosInput.addEventListener("change",()=>start.disabled=!manifestInput.files.length||!photosInput.files.length);
start.addEventListener("click",run);
(async()=>{try{const env=await json("/api/admin/auth");if(env.authenticated){gate.textContent="Sesión administrativa activa. La API vuelve a comprobar Preview/O58-B antes de aceptar cada operación.";panel.hidden=false}else gate.textContent="Acceso privado requerido. Inicia sesión en Administración y vuelve a esta página."}catch(e){gate.textContent="Entorno no disponible: "+e.message}})();
