// Alias de administrador. Vercel lee ADMIN_EMAIL en el servidor;
// el correo no se incluye en el JavaScript público ni se expone si falla el acceso.
// No usa una clave de servicio, y no registra contraseñas.
const base='https://vomdvvsmlzyfkkttfdjn.supabase.co';
const key='sb_publishable_8-DNDX9VPVbRre16EA7lcQ_4oYibSFo';
const send=(res,status,value)=>res.status(status).json(value);
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store, private');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='POST'){
    res.setHeader('Allow','POST');
    return send(res,405,{message:'Método no permitido.'});
  }
  if(!String(req.headers['content-type']||'').startsWith('application/json'))
    return send(res,415,{message:'Tipo de solicitud no válido.'});
  let body;
  try{body=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{return send(res,400,{message:'Solicitud inválida.'});}
  if(!body||body.username!=='admin'||typeof body.password!=='string'||!body.password||body.password.length>1024)
    return send(res,400,{message:'Usuario o contraseña incorrectos.'});
  const email=String(process.env.ADMIN_EMAIL||'').trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return send(res,503,{message:'Falta configurar ADMIN_EMAIL en Vercel.'});
  try{
    const response=await fetch(base+'/auth/v1/token?grant_type=password',{
      method:'POST',headers:{apikey:key,'Content-Type':'application/json'},
      body:JSON.stringify({email,password:body.password}),signal:AbortSignal.timeout(12000)
    });
    if(response.status===429)return send(res,429,{message:'Demasiados intentos. Esperá unos minutos.'});
    if(!response.ok)return send(res,response.status>=500?503:401,{message:response.status>=500?'Supabase no está disponible. Intentá nuevamente.':'Usuario o contraseña incorrectos. Verificá tu contraseña de Supabase.'});
    const session=await response.json();
    return send(res,200,session);
  }catch{return send(res,503,{message:'No se pudo conectar con Supabase. Intentá nuevamente.'});}
}
