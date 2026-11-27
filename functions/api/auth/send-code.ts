interface Env { ACCOUNT_KV: KVNamespace; RESEND_API_KEY: string; RESEND_EMAIL_FROM: string }
interface KVNamespace { get(key:string, type?:'text'):Promise<string|null>; put(key:string,value:string,options?:{expirationTtl?:number}):Promise<void>; delete?(key:string):Promise<void> }
const json=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json;charset=utf-8','cache-control':'no-store'}})
const normalize=(email:string)=>email.trim().toLowerCase()
async function hashPassword(password:string){const salt=crypto.getRandomValues(new Uint8Array(16));const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:150000,hash:'SHA-256'},key,256);return {salt:Array.from(salt).map(x=>x.toString(16).padStart(2,'0')).join(''),hash:Array.from(new Uint8Array(bits)).map(x=>x.toString(16).padStart(2,'0')).join('')}}
export const onRequestPost=async({request,env}:{request:Request,env:Env})=>{
 try{
  if(!env.ACCOUNT_KV||!env.RESEND_API_KEY||!env.RESEND_EMAIL_FROM)return json(503,{error:'Falta configurar ACCOUNT_KV, RESEND_API_KEY y RESEND_EMAIL_FROM en Cloudflare.'})
  const {name,email,phone,password}=await request.json() as {name:string,email:string,phone:string,password:string}
  const n=String(name||'').trim(),e=normalize(String(email||''),),p=String(phone||'').trim(),pw=String(password||'')
  if(n.length<3||!/^\S+@\S+\.\S+$/.test(e)||p.length<5||pw.length<8)return json(400,{error:'Completa todos los datos y usa una contraseña de al menos 8 caracteres.'})
  if(!e.endsWith('@gmail.com'))return json(400,{error:'Por ahora, el registro requiere una dirección Gmail.'})
  if(await env.ACCOUNT_KV.get('account:'+e))return json(409,{error:'Ya existe una cuenta con ese correo.'})
  const last=await env.ACCOUNT_KV.get('send:'+e);if(last)return json(429,{error:'Espera un minuto antes de solicitar otro código.'})
  const otpBytes=crypto.getRandomValues(new Uint32Array(1));const code=String(100000+(otpBytes[0]%900000));const passwordData=await hashPassword(pw)
  await env.ACCOUNT_KV.put('pending:'+e,JSON.stringify({name:n,email:e,phone:p,passwordData,code,attempts:0}),{expirationTtl:600})
  await env.ACCOUNT_KV.put('send:'+e,'1',{expirationTtl:60})
  const mail=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({from:env.RESEND_EMAIL_FROM,to:[e],subject:'Código de verificación de FootFisio',html:`<div style="font-family:Arial,sans-serif;max-width:480px"><h2>Verifica tu correo</h2><p>Tu código de registro de FootFisio es:</p><p style="font-size:32px;font-weight:bold;letter-spacing:6px">${code}</p><p>El código vence en 10 minutos. Si no solicitaste este registro, ignora este mensaje.</p></div>`})})
  if(!mail.ok){await env.ACCOUNT_KV.delete?.('pending:'+e);return json(502,{error:'El proveedor de correo no pudo enviar el mensaje. Revisa la configuración de Resend.'})}
  return json(200,{ok:true,message:'Código enviado.'})
 }catch{return json(500,{error:'Error interno al enviar el código.'})}
}
