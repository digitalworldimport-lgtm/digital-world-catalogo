import {json} from "../auth-core.js";
export async function onRequestPost(){
 return json({error:"El alta inicial está cerrada."},410);
}
