export async function labEnabled(env){
 if(env.O58_LAB_ONLY!=="1"||!env.CATALOG_DB)return false;
 try{return !!(await env.CATALOG_DB.prepare("SELECT scope FROM o58_lab_guard WHERE scope='o58-local'").first());}
 catch{return false;}
}
export const storedPhoto=/^api\/o58-media\/[a-f0-9]{64}$/;
