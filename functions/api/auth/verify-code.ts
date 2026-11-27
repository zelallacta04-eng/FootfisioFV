interface Env { ACCOUNT_KV: KVNamespace }
interface KVNamespace { get(key:string,type?:'text'):Promise<string|null>; put(key:string,value:string,options?:{expirationTtl?:number}):Promise<void>; delete?(key:string):Promise<void> }
const json=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json;charset=utf-8','cache-control':'no-store'}})
export const onRequestPost=async({request,env}:{request:Request,env:Env})=>{
 try{
  if(!env.ACCOUNT_KV)return json(503,{error:'Falta configurar el almacenamiento ACCOUNT_KV.'})
  const {email,code}=await request.json() as {email:string,code:string};const e=String(email||'').trim().toLowerCase(),c=String(code||'').trim()
  if(!/^\S+@\S+\.\S+$/.test(e)||!/^[0-9]{6}$/.test(c))return json(400,{error:'Correo o código inválido.'})
  const raw=await env.ACCOUNT_KV.get('pending:'+e);if(!raw)return json(404,{error:'El código venció o no existe. Solicita uno nuevo.'})
  const pending=JSON.parse(raw);if(pending.attempts>=5){await env.ACCOUNT_KV.delete?.('pending:'+e);return json(429,{error:'Se agotaron los intentos. Solicita un nuevo código.'})}
  if(pending.code!==c){pending.attempts++;await env.ACCOUNT_KV.put('pending:'+e,JSON.stringify(pending),{expirationTtl:600});return json(400,{error:'Código incorrecto.'})}
  const account={name:pending.name,email:pending.email,phone:pending.phone,passwordData:pending.passwordData,verifiedAt:new Date().toISOString()}
  await env.ACCOUNT_KV.put('account:'+e,JSON.stringify(account));await env.ACCOUNT_KV.delete?.('pending:'+e)
  return json(200,{ok:true,message:'Correo verificado y cuenta creada.'})
 }catch{return json(500,{error:'Error interno al verificar el código.'})}
}
