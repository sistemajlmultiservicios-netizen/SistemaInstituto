const base='https://vomdvvsmlzyfkkttfdjn.supabase.co';
const pub='sb_publishable_8-DNDX9VPVbRre16EA7lcQ_4oYibSFo';
const roles=['admin','secretaria','caja','consulta'];
const send=(res,status,body)=>res.status(status).json(body);
async function call(path,headers,method='GET',body){
 const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...headers},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});
 let data;try{data=await r.json()}catch{data=null}return {ok:r.ok,status:r.status,data};
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store, private');
 if(req.method!=='POST')return send(res,405,{message:'Método no permitido'});
 const auth=String(req.headers.authorization||'');
 if(!auth.startsWith('Bearer '))return send(res,401,{message:'Iniciá sesión'});
 try{
 const a=await call('/auth/v1/user',{apikey:pub,Authorization:auth});
 if(!a.ok||!a.data?.id)return send(res,401,{message:'Sesión vencida'});
 const p=await call('/rest/v1/jl_users?select=role,active&id=eq.'+encodeURIComponent(a.data.id),{apikey:pub,Authorization:auth});
 if(!p.ok||p.data?.[0]?.role!=='admin'||!p.data[0].active)return send(res,403,{message:'Solo administración puede crear usuarios'});
 const secret=process.env.SUPABASE_SECRET_KEY;
 if(!secret||!secret.startsWith('sb_secret_'))return send(res,503,{message:'Falta configurar SUPABASE_SECRET_KEY en Vercel.'});
 const h={apikey:secret};
 let b=typeof req.body==='string'?JSON.parse(req.body):req.body;
 if(!b||typeof b.password!=='string'||b.password.length<8||b.password.length>72)return send(res,400,{message:'Contraseña de 8 a 72 caracteres'});
 if(b.action==='password'){
  if(!/^[0-9a-f-]{36}$/i.test(b.id||''))return send(res,400,{message:'Usuario inválido'});
  const target=await call('/rest/v1/jl_users?select=id&id=eq.'+encodeURIComponent(b.id),h);
  if(!target.ok||!target.data?.length)return send(res,404,{message:'Usuario inexistente'});
  const r=await call('/auth/v1/admin/users/'+encodeURIComponent(b.id),h,'PUT',{password:b.password});
  return r.ok?send(res,200,{ok:true}):send(res,400,{message:'No se pudo cambiar la contraseña. Revisá los requisitos de Supabase.'});
 }
 if(b.action!=='create')return send(res,400,{message:'Acción inválida'});
 const username=String(b.username||'').trim().toLowerCase(),name=String(b.name||'').trim();
 if(!/^[a-z0-9][a-z0-9._-]{0,39}$/.test(username)||username==='admin'||!name||name.length>150||!roles.includes(b.role))return send(res,400,{message:'Nombre, usuario o rol inválido; admin está reservado'});
 const email=username+'@instituto-jlopez.example';
 const existing=await call('/rest/v1/jl_users?select=id&username=eq.'+encodeURIComponent(username),h);
 if(!existing.ok)return send(res,503,{message:'Ejecutá la actualización SQL 03 o revisá la clave de Supabase'});
 if(existing.data?.length)return send(res,409,{message:'El usuario ya existe'});
 const u=await call('/auth/v1/admin/users',h,'POST',{email,password:b.password,email_confirm:true,user_metadata:{full_name:name}});
 if(!u.ok||!u.data?.id)return send(res,400,{message:'No se pudo crear el usuario en Auth. Verificá que no exista y que la contraseña cumpla las reglas.'});
 const profile=await call('/rest/v1/jl_users?id=eq.'+encodeURIComponent(u.data.id),{...h,Prefer:'return=representation'},'PATCH',{username,name,role:b.role,active:true});
 if(!profile.ok||!profile.data?.length)return send(res,500,{message:'Cuenta creada pero inactiva: no se pudo asignar perfil. Revisá la migración y los permisos.'});
 return send(res,201,{ok:true,id:u.data.id});
 }catch{return send(res,503,{message:'No se pudo completar la operación. Revisá la conexión.'});}
}
