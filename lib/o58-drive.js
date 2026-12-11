export const DRIVE_SCOPE="https://www.googleapis.com/auth/drive.file";
export const LAB_ORIGIN="https://digital-world-catalogo-v2-lab.pages.dev";
export const CALLBACK=LAB_ORIGIN+"/api/admin/drive/callback";
const encoder=new TextEncoder();
const toHex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
const fromB64=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
export const randomHex=n=>{const b=new Uint8Array(n);crypto.getRandomValues(b);return toHex(b)};
export const sha256=async b=>toHex(await crypto.subtle.digest("SHA-256",b));
export const isLabOrigin=request=>new URL(request.url).origin===LAB_ORIGIN;
export const configured=env=>!!(env.O58_DRIVE_CLIENT_ID&&env.O58_DRIVE_CLIENT_SECRET&&env.O58_DRIVE_TOKEN_KEY);
export function detectOriginalMime(name,bytes){
 const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
 if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return "image/jpeg";
 if(b.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v))return "image/png";
 if(b.length>=12&&String.fromCharCode(...b.slice(0,4))==="RIFF"&&String.fromCharCode(...b.slice(8,12))==="WEBP")return "image/webp";
 return null;
}
export function safeOriginalName(name,mime){
 const ext=mime==="image/jpeg"?".jpg":mime==="image/png"?".png":".webp";
 let base=String(name||"original").normalize("NFKC").replace(/\.\./g,"_").replace(/[\\/\\0-\\x1f\\x7f]/g,"_").replace(/[^a-zA-Z0-9._ -]/g,"_").trim().slice(0,100);
 base=base.replace(/\.[^.]*$/,"").replace(/[. ]+$/,"")||"original";
 return base+ext;
}
function keyBytes(env){try{const b=fromB64(env.O58_DRIVE_TOKEN_KEY);return b.length===32?b:null}catch{return null}}
async function encryptToken(env,value){
 const raw=keyBytes(env);if(!raw)throw new Error("Clave de cifrado inválida.");
 const key=await crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["encrypt"]);
 const iv=crypto.getRandomValues(new Uint8Array(12)),ct=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,encoder.encode(value));
 return{iv:toHex(iv),ciphertext:toHex(ct)};
}
async function decryptToken(env,row){
 const raw=keyBytes(env);if(!raw)throw new Error("Clave de cifrado inválida.");
 const key=await crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["decrypt"]);
 const bytes=s=>Uint8Array.from(s.match(/.{2}/g)||[],x=>parseInt(x,16));
 const pt=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes(row.iv)},key,bytes(row.ciphertext));
 return new TextDecoder().decode(pt);
}
export async function saveRefreshToken(env,db,token){
 const enc=await encryptToken(env,token);
 await db.prepare("INSERT INTO o58_drive_tokens(id,iv,ciphertext,updated_at) VALUES(1,?,?,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET iv=excluded.iv,ciphertext=excluded.ciphertext,updated_at=CURRENT_TIMESTAMP").bind(enc.iv,enc.ciphertext).run();
}
export async function refreshAccess(env,db){
 if(!configured(env))throw new Error("OAuth Drive no está configurado.");
 const row=await db.prepare("SELECT iv,ciphertext FROM o58_drive_tokens WHERE id=1").first();
 if(!row)throw new Error("Drive aún no está conectado.");
 const refreshToken=await decryptToken(env,row);
 const form=new URLSearchParams({client_id:env.O58_DRIVE_CLIENT_ID,client_secret:env.O58_DRIVE_CLIENT_SECRET,refresh_token:refreshToken,grant_type:"refresh_token"});
 const r=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:form});
 if(!r.ok)throw new Error("No se pudo renovar la autorización Drive.");
 const data=await r.json();if(!data.access_token)throw new Error("Google no devolvió acceso temporal.");
 return data.access_token;
}
export async function quotaFor(accessToken){
 const r=await fetch("https://www.googleapis.com/drive/v3/about?fields=storageQuota(limit,usage,usageInDrive,usageInDriveTrash)",{headers:{Authorization:"Bearer "+accessToken}});
 if(!r.ok)throw new Error("No se pudo consultar la cuota de Drive.");
 const q=(await r.json()).storageQuota||{};
 const n=v=>v==null?null:Number(v);
 return{limitBytes:n(q.limit),usageBytes:n(q.usage),usageInDriveBytes:n(q.usageInDrive),trashBytes:n(q.usageInDriveTrash),availableBytes:q.limit==null||q.usage==null?null:Math.max(0,Number(q.limit)-Number(q.usage))};
}
export async function folderFor(accessToken,db){
 const row=await db.prepare("SELECT folder_id FROM o58_drive_tokens WHERE id=1").first();
 if(row?.folder_id)return row.folder_id;
 const r=await fetch("https://www.googleapis.com/drive/v3/files?fields=files(id,name,mimeType)",{method:"POST",headers:{Authorization:"Bearer "+accessToken,"Content-Type":"application/json"},body:JSON.stringify({name:"Digital World Import — Originales de laboratorio",mimeType:"application/vnd.google-apps.folder"})});
 if(!r.ok)throw new Error("No se pudo crear la carpeta privada de originales.");
 const folder=await r.json();if(!folder.id)throw new Error("Google no confirmó la carpeta.");
 await db.prepare("UPDATE o58_drive_tokens SET folder_id=? WHERE id=1").bind(folder.id).run();
 return folder.id;
}
async function findByHash(accessToken,sha){
 const q="appProperties has { key='sha256' and value='"+sha+"' } and trashed=false";
 const r=await fetch("https://www.googleapis.com/drive/v3/files?q="+encodeURIComponent(q)+"&pageSize=2&fields=files(id,name,mimeType,size,appProperties)",{headers:{Authorization:"Bearer "+accessToken}});
 if(!r.ok)throw new Error("No se pudo comprobar duplicados en Drive.");
 const rows=(await r.json()).files||[];
 if(rows.length>1)throw new Error("Drive devolvió varias copias para el mismo original.");
 return rows[0]||null;
}
async function verifiedDriveBytes(accessToken,fileId,sha,expectedLength){
 const r=await fetch("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(fileId)+"?alt=media",{headers:{Authorization:"Bearer "+accessToken}});
 if(!r.ok)throw new Error("No se pudo verificar el original existente.");
 const bytes=new Uint8Array(await r.arrayBuffer());
 if((expectedLength!==undefined&&bytes.length!==expectedLength)||await sha256(bytes)!==sha)throw new Error("El original existente no coincide con su huella.");
 return bytes.length;
}
export async function uploadOriginal(accessToken,db,fileInfo){
 const {sha,name,mime,bytes}=fileInfo;
 const existing=await db.prepare("SELECT drive_file_id,status,byte_size,created_at FROM o58_drive_originals WHERE sha256=?").bind(sha).first();
 if(existing?.status==="ready"){
  await verifiedDriveBytes(accessToken,existing.drive_file_id,sha,existing.byte_size);
  return{fileId:existing.drive_file_id,sha256:sha,byteSize:existing.byte_size,duplicate:true};
 }
 if(existing?.status==="pending"){
  await db.prepare("DELETE FROM o58_drive_originals WHERE sha256=? AND status='pending' AND created_at<datetime('now','-10 minutes')").bind(sha).run();
  const pending=await db.prepare("SELECT sha256 FROM o58_drive_originals WHERE sha256=? AND status='pending'").bind(sha).first();
  if(pending)throw new Error("La carga de este original ya está en curso.");
 }
 const found=await findByHash(accessToken,sha);
 if(found){
  await verifiedDriveBytes(accessToken,found.id,sha,bytes.length);
  await db.prepare("INSERT INTO o58_drive_originals(sha256,drive_file_id,file_name,mime_type,byte_size,status,created_at) VALUES(?,?,?,?,?,'ready',CURRENT_TIMESTAMP) ON CONFLICT(sha256) DO UPDATE SET drive_file_id=excluded.drive_file_id,status='ready',created_at=CURRENT_TIMESTAMP").bind(sha,found.id,name,mime,bytes.length).run();
  return{fileId:found.id,sha256:sha,byteSize:bytes.length,duplicate:true};
 }
 const quota=await quotaFor(accessToken);
 if(quota.availableBytes===null)throw new Error("No se pudo verificar la cuota disponible de Drive.");
 if(bytes.length>quota.availableBytes)throw new Error("La cuota de Drive no alcanza para este original.");
 const reservation=await db.prepare("INSERT OR IGNORE INTO o58_drive_originals(sha256,file_name,mime_type,byte_size,status,created_at) VALUES(?,?,?,?, 'pending',CURRENT_TIMESTAMP)").bind(sha,name,mime,bytes.length).run();
 if(!reservation.meta?.changes)throw new Error("La carga de este original ya está en curso.");
 try{
  const folder=await folderFor(accessToken,db),boundary="dw_o58_"+randomHex(12);
  const metadata=JSON.stringify({name,mimeType:mime,parents:[folder],appProperties:{sha256:sha}});
  const body=new Blob(["--"+boundary+"\\r\\nContent-Type: application/json; charset=UTF-8\\r\\n\\r\\n"+metadata+"\\r\\n--"+boundary+"\\r\\nContent-Type: "+mime+"\\r\\n\\r\\n",bytes,"\\r\\n--"+boundary+"--"]);
  const r=await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,appProperties",{method:"POST",headers:{Authorization:"Bearer "+accessToken,"Content-Type":"multipart/related; boundary="+boundary},body});
  if(!r.ok)throw new Error("Google Drive no confirmó el archivo original.");
  const uploaded=await r.json();
  if(!uploaded?.id)throw new Error("Drive no devolvió un identificador de archivo.");
  await db.prepare("UPDATE o58_drive_originals SET drive_file_id=?,status='ready',created_at=CURRENT_TIMESTAMP WHERE sha256=? AND status='pending'").bind(uploaded.id,sha).run();
  return{fileId:uploaded.id,sha256:sha,byteSize:bytes.length,duplicate:false};
 }catch(e){
  await db.prepare("DELETE FROM o58_drive_originals WHERE sha256=? AND status='pending'").bind(sha).run().catch(()=>{});
  throw e;
 }
}
export async function readOriginal(accessToken,db,sha){
 const row=await db.prepare("SELECT drive_file_id,file_name,mime_type,byte_size FROM o58_drive_originals WHERE sha256=? AND status='ready'").bind(sha).first();
 if(!row)throw new Error("Original no encontrado.");
 const r=await fetch("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(row.drive_file_id)+"?alt=media",{headers:{Authorization:"Bearer "+accessToken}});
 if(!r.ok)throw new Error("No se pudo recuperar el original.");
 const bytes=new Uint8Array(await r.arrayBuffer());
 if(bytes.length!==row.byte_size||await sha256(bytes)!==sha)throw new Error("La integridad del original no coincide.");
 return{bytes,name:row.file_name,mime:row.mime_type};
}
export function downloadName(name){return encodeURIComponent(name).replace(/[!'()*]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase())}
