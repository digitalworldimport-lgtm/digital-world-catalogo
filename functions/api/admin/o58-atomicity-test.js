import {getSession,json,sameOrigin} from "./auth-core.js";
import {labEnabled} from "./o58-guard.js";

const FIXTURE_ID="045c2549-ca0d-4d97-9576-880ba472fc3a";
const TEST_ACK="O58-LAB-ATOMICITY-ONLY";

function reject(message,status=400){return json({error:message},status)}

export async function onRequestPost({request,env}){
 if(!await labEnabled(env))return reject("Solo laboratorio",404);
 if(!await getSession(request,env))return reject("Acceso no autorizado",401);
 if(!sameOrigin(request))return reject("Origen no permitido",403);

 let input;
 try{input=await request.json()}catch{return reject("Solicitud inválida")}
 if(input?.draftId!==FIXTURE_ID||input?.ack!==TEST_ACK)return reject("Fixture de laboratorio no autorizado",403);

 const db=env.CATALOG_DB;
 const before=await db.prepare("SELECT payload,updated_at FROM o58_drafts WHERE id=?").bind(FIXTURE_ID).first();
 if(!before)return reject("No existe el borrador sintético autorizado",404);

 const impossible=(await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='o58_atomicity_forced_failure'").first());
 if(impossible)return reject("La tabla de fallo de prueba existe; se cancela sin escribir",409);

 let failed=false;
 try{
  await db.batch([
   db.prepare("UPDATE o58_drafts SET updated_at=? WHERE id=?").bind("2000-01-01 00:00:00",FIXTURE_ID),
   db.prepare("INSERT INTO o58_atomicity_forced_failure(value) VALUES(?)").bind("intentional-failure")
  ]);
 }catch{failed=true}

 const after=await db.prepare("SELECT payload,updated_at FROM o58_drafts WHERE id=?").bind(FIXTURE_ID).first();
 if(!failed)return json({atomic:false,reason:"El lote inesperadamente terminó sin error"},500);
 if(after&&after.payload===before.payload&&after.updated_at===before.updated_at){
  return json({atomic:true,expectedBatchFailure:true,fixtureUnchanged:true});
 }

 // Recuperación puntual del único campo/payload observado antes; nunca se restaura D1 globalmente.
 await db.prepare("UPDATE o58_drafts SET payload=?,updated_at=? WHERE id=?").bind(before.payload,before.updated_at,FIXTURE_ID).run();
 const restored=await db.prepare("SELECT payload,updated_at FROM o58_drafts WHERE id=?").bind(FIXTURE_ID).first();
 return json({atomic:false,fixtureRestored:!!restored&&restored.payload===before.payload&&restored.updated_at===before.updated_at},500);
}
