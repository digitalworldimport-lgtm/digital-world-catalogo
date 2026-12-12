(()=>{
 "use strict";
 const KEY="dw_catalog_view_v1";
 const valid=value=>value==="classic"||value==="modern";
 function renderCatalogView(value,save=false){
  const view=valid(value)?value:"modern";
  document.documentElement.dataset.catalogView=view;
  document.body.dataset.catalogView=view;
  document.querySelectorAll("[data-catalog-view-choice]").forEach(button=>{
   const active=button.dataset.catalogViewChoice===view;
   button.setAttribute("aria-pressed",String(active));
   button.classList.toggle("active",active);
  });
  if(save){try{localStorage.setItem(KEY,view)}catch{}}
  return view;
 }
 let saved="modern";
 try{const stored=localStorage.getItem(KEY);if(valid(stored))saved=stored}catch{}
 renderCatalogView(saved);
 document.addEventListener("click",event=>{
  const button=event.target?.closest?.("[data-catalog-view-choice]");
  if(button)renderCatalogView(button.dataset.catalogViewChoice,true);
 });
 window.addEventListener("storage",event=>{
  if(event.key===KEY)renderCatalogView(event.newValue||"modern");
 });
 const returnLink=document.getElementById("adminReturn");
 if(returnLink&&(new URLSearchParams(location.search).get("fromAdmin")==="1"||location.hostname.endsWith(".digital-world-catalogo-v2-lab.pages.dev")))returnLink.hidden=false;
})();
