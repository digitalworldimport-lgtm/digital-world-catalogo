import {handleCatalogShare} from "../_o59-share.mjs";
import {onRequestGet as content} from "../api/catalog-content.js";
import {onRequestGet as prices} from "../api/catalog-prices.js";
export async function onRequest(context){
 const origin=new URL(context.request.url).origin;
 const env={...context.env,CATALOG_PUBLIC_ORIGIN:origin,CATALOG_API_ORIGIN:"https://internal-o59.invalid"};
 const internal=async url=>{
  const path=new URL(url).pathname;
  if(path==="/api/catalog-content")return content(context);
  if(path==="/api/catalog-prices")return prices(context);
  return new Response(null,{status:404});
 };
 return handleCatalogShare(context.request,env,internal);
}
