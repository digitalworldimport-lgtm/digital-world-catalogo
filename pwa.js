(()=>{
 "use strict";
 const supported="serviceWorker" in navigator;
 const secure=location.protocol==="https:"||location.hostname==="localhost"||location.hostname==="127.0.0.1";
 if(supported&&secure)window.addEventListener("load",()=>navigator.serviceWorker.register("/service-worker.js").catch(()=>{}));
})();