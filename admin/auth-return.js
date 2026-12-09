(function(scope){
 function returnToEditor(raw,origin){
  if(typeof raw!=="string"||!raw||typeof origin!=="string")return null;
  try{
   const target=new URL(raw,origin);
   if(target.origin!==origin||!target.pathname.startsWith("/admin/carga/"))return null;
   const allowed=new Set(["id","category","subcategory","return"]);
   for(const key of [...target.searchParams.keys()])if(!allowed.has(key))target.searchParams.delete(key);
   return target.pathname+target.search+target.hash;
  }catch{return null}
 }
 scope.DWAdminReturnToEditor=returnToEditor;
})(globalThis);
