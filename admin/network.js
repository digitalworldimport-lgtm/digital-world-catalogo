"use strict";
(()=>{
 const timeoutMessage="Tiempo de espera agotado al consultar el servidor.";
 async function run(path,options={},timeoutMs=15000,parseJson=false){
  const controller=new AbortController();let timer,timedOut=false;
  const operation=Promise.resolve().then(()=>fetch(path,{...options,signal:controller.signal})).then(async response=>{if(!parseJson)return{r:response,d:undefined};try{return{r:response,d:await response.json()}}catch{return{r:response,d:{error:response.ok?"El servidor devolvió una respuesta inválida.":"Respuesta temporal no disponible (HTTP "+response.status+")."}}}});
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{timedOut=true;controller.abort();reject(new Error(timeoutMessage))},timeoutMs)});
  try{return await Promise.race([operation,timeout])}catch(error){if(timedOut||error?.name==="AbortError")throw new Error(timeoutMessage);throw error}finally{clearTimeout(timer)}
 }
 globalThis.DWAdminNetwork=Object.freeze({
  request:(path,options={},timeoutMs=15000)=>run(path,options,timeoutMs,false).then(({r})=>r),
  json:(path,options={},timeoutMs=15000)=>run(path,options,timeoutMs,true)
 });
})();
