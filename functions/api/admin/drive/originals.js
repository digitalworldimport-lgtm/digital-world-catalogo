import {getSession,json,sameOrigin} from "../auth-core.js";
import {labEnabled} from "../o58-guard.js";
import {configured,detectOriginalMime,downloadName,isLabOrigin,readOriginal,refreshAccess,safeOriginalName,sha256,uploadOriginal} from "../../../../lib/o58-drive.js";
const fail=(s,status=400)=>json({error:s},status);
export async function onRequestPost({request,env}){
 if(!isLabOrigin(request)||!await labEnabled(env))return fail("Solo laboratorio",404);
 if(!await getSession(request,env))return fail("Acceso no autorizado",401);
 if(!sameOrigin(request))return fail("Origen no permitido",403);
 const contentLength=Number(request.headers.get("Content-Length")||0);
 if(contentLength>21000000)return fail("El original supera 20 MB.",413);
 if(!configured(env))return fail("Drive aún no está conectado.",503);
 let form;try{form=await request.formData()}catch{return fail("Carga inválida.");}
 const file=form.get("file");
 if(!(file instanceof File)||file.size<1||file.size>20000000)return fail("Archivo original inválido o mayor de 20 MB.",413);
 const bytes=new Uint8Array(await file.arrayBuffer()),mime=detectOriginalMime(file.name,bytes);
 if(!mime)return fail("Formato original no admitido."); 
 const sha=await sha256(bytes),name=safeOriginalName(file.name,mime);
 const access=await refreshAccess(env,env.CATALOG_DB);
 try{return json(await uploadOriginal(access,env.CATALOG_DB,{sha,name,mime,bytes}));}
 catch(e){return fail(e.message==="La carga de este original ya está en curso."?e.message:"No se pudo guardar el original en Drive.",e.message==="La carga de este original ya está en curso."?409:502);}
}
export async function onRequestGet({request,env}){
 if(!isLabOrigin(request)||!await labEnabled(env))return fail("Solo laboratorio",404);
 if(!await getSession(request,env))return fail("Acceso no autorizado",401);
 const search=new URL(request.url).searchParams,product=search.get("product");
 if(product){
  if(!/^DW-(SON|JUG|REB|REA)-[0-9]{3,6}$/.test(product))return fail("Producto inválido.");
  const rows=await env.CATALOG_DB.prepare("SELECT o.sha256,o.file_name,o.mime_type,o.byte_size FROM o58_drive_original_links l JOIN o58_drive_originals o ON o.sha256=l.sha256 WHERE l.product_id=? AND o.status='ready' ORDER BY l.linked_at").bind(product).all();
  return json({originals:(rows.results||[]).map(x=>({sha256:x.sha256,fileName:x.file_name,mimeType:x.mime_type,byteSize:x.byte_size}))});
 }
 const sha=search.get("sha")||"";
 if(!/^[a-f0-9]{64}$/.test(sha))return fail("Identificador inválido.");
 try{
  const access=await refreshAccess(env,env.CATALOG_DB),original=await readOriginal(access,env.CATALOG_DB,sha);
  return new Response(original.bytes,{headers:{"Content-Type":original.mime,"Content-Disposition":"attachment; filename*=UTF-8''"+downloadName(original.name),"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
 }catch{return fail("No se pudo recuperar/verificar el original.",404);}
}
