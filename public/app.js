'use strict';
const $=s=>document.querySelector(s), app=$('#app'), dialog=$('#dialog');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>Number(v||0).toLocaleString('es-AR',{style:'currency',currency:'ARS'});
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const date=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'—';
const methods=['Efectivo','Transferencia','Débito','Crédito','Mercado Pago','Otro'];
const get=(storage,k)=>{try{return JSON.parse(storage.getItem(k)||'null')}catch{return null}};
const defaultConfig={url:'https://vomdvvsmlzyfkkttfdjn.supabase.co',key:'sb_publishable_8-DNDX9VPVbRre16EA7lcQ_4oYibSFo'};
const config=Object.freeze(defaultConfig);
let session=get(sessionStorage,'jl_session'), user=null, data={}, page='inicio', search='', period=today().slice(0,7), busy=false;
const canAcademic=()=>['admin','secretaria','caja'].includes(user?.role), canEdit=()=>['admin','secretaria'].includes(user?.role), canFinance=()=>['admin','caja'].includes(user?.role), isAdmin=()=>user?.role==='admin';
const brand=()=>'<div class="brand"><div class="mark">JL</div><div><small>INSTITUTO</small><b>JLOPEZ</b><small>GESTIÓN INTEGRAL</small></div></div>';
const notify=(message)=>{const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(notify.t);notify.t=setTimeout(()=>el.classList.remove('show'),4500)};
async function request(path,options={},auth=true){
 if(!config)throw Error('Configurá la conexión con Supabase.');
 const headers={apikey:config.key,'Content-Type':'application/json',...(options.headers||{})};
 if(auth&&session?.access_token)headers.Authorization='Bearer '+session.access_token;
 let res=await fetch(config.url+path,{...options,headers});
 if(res.status===401&&auth&&session?.refresh_token&&path.startsWith('/rest/')){
  await refresh();headers.Authorization='Bearer '+session.access_token;res=await fetch(config.url+path,{...options,headers});
 }
 const raw=await res.text();let result;try{result=JSON.parse(raw)}catch{result=raw}
 if(result?.code==='PGRST205')throw Error('La base del instituto todavía no está instalada. Ejecutá 01_CREAR_BASE_INSTITUTO.sql en Supabase.');
 if(!res.ok)throw Error(result?.message||result?.msg||result?.error_description||result?.error||'Error de conexión ('+res.status+')');
 return result;
}
function storeSession(s){session=s;sessionStorage.setItem('jl_session',JSON.stringify(s))}
async function refresh(){try{storeSession(await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:session.refresh_token})},false))}catch(e){session=null;sessionStorage.removeItem('jl_session');login();throw e}}
async function read(t){let rows=[],offset=0;while(true){let p=await request('/rest/v1/jl_'+t+'?select=*&order=id.asc&limit=500&offset='+offset);rows.push(...p);if(p.length<500) return rows;offset+=500}}
async function rpc(name,body){return request('/rest/v1/rpc/jl_'+name,{method:'POST',body:JSON.stringify(body)})}
async function save(t,body,id){return request('/rest/v1/jl_'+t+(id?'?id=eq.'+encodeURIComponent(id):''),{method:id?'PATCH':'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(body)})}
const list=t=>data[t]||[], find=(t,id)=>list(t).find(x=>x.id===id), name=(t,id)=>find(t,id)?.name||'—';
const editionName=id=>{let e=find('editions',id);return e?name('courses',e.course_id)+' · '+e.name:'—'};
const activeMoves=()=>list('movements').filter(m=>!m.voided_at), sum=ms=>ms.reduce((s,m)=>s+Math.round(Number(m.amount)*100),0)/100;
const paid=i=>sum(activeMoves().filter(m=>m.installment_id===i.id)), due=i=>Math.max(0,Math.round((Number(i.amount)-paid(i))*100)/100);
const studentOf=i=>name('students',find('enrollments',i.enrollment_id)?.student_id);
const editionOf=i=>editionName(find('enrollments',i.enrollment_id)?.edition_id);
const opened=()=>list('cash_sessions').find(s=>!s.closed_at);
function cashTotal(s){let ms=activeMoves().filter(m=>m.cash_session_id===s.id&&m.method==='Efectivo');return Math.round((Number(s.opening)+sum(ms.filter(m=>m.direction==='in'))-sum(ms.filter(m=>m.direction==='out')))*100)/100}
async function load(){
 const profiles=await request('/rest/v1/jl_users?select=*&id=eq.'+session.user.id);user=profiles[0];if(!user?.active)throw Error('Tu usuario existe, pero aún no está habilitado. Pedile al administrador que active tu perfil.');
 let ts=['users'];if(canAcademic())ts.push('students','teachers','courses','editions','enrollments','installments');if(canFinance())ts.push('expenses','cash_sessions','movements');else if(canAcademic())ts.push('movements');
 await Promise.all(ts.map(async t=>{data[t]=await read(t)}));
}
function loginEmail(value){
 const username=String(value||'').trim().toLowerCase();
 if(!/^[a-z0-9][a-z0-9._-]{0,39}$/.test(username))throw Error('Ingresá un nombre de usuario válido.');
 return username+'@instituto-jlopez.example';
}
async function signIn(username,password){
 const normalized=String(username||'').trim().toLowerCase();
 loginEmail(normalized);
 if(normalized==='admin'){
  const resp=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:normalized,password})});
  let result;try{result=await resp.json()}catch{throw Error('No se encuentra la API de acceso. Verificá la publicación en Vercel.');}
  if(!resp.ok)throw Error(result.message||'No se pudo iniciar sesión.');
  return result;
 }
 return request('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email:loginEmail(normalized),password})},false);
}
async function manageUser(body){
 let r=await fetch('/api/users',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify(body)});
 if(r.status===401&&session.refresh_token){await refresh();r=await fetch('/api/users',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify(body)});}
 let result;try{result=await r.json()}catch{throw Error('No está publicada la API de usuarios.');}
 if(!r.ok)throw Error(result.message||'No se pudo guardar el usuario');return result;
}
function login(message=''){
 app.innerHTML='<main class="login"><section class="hero">'+brand()+'<div><h1>Todo tu instituto.<br>En un solo lugar.</h1><p>Administración académica, cobranzas, docentes y caja.</p></div><small>ACCESO PRIVADO · INSTITUTO JLOPEZ</small></section><section class="login-form"><span class="tag">PORTAL ADMINISTRATIVO</span><h1 style="margin-top:20px">Iniciar sesión</h1><p>Ingresá con tu usuario y contraseña.</p><form id="login"><div class="field"><label for="username">Usuario</label><input id="username" required type="text" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Ej.: admin"></div><div class="field"><label>Contraseña</label><input required type="password" name="password" autocomplete="current-password"></div><div id="err">'+(message?'<p class="error">'+esc(message)+'</p>':'')+'</div><button style="width:100%">Ingresar</button></form><p class="muted" style="margin-top:15px">Los datos se almacenan en tu proyecto de Supabase.</p></section></main>';
 $('#login').onsubmit=async e=>{e.preventDefault();let b=e.target.querySelector('button');b.disabled=true;b.textContent='Ingresando…';try{let f=new FormData(e.target);storeSession(await signIn(f.get('username'),f.get('password')));await load();render()}catch(err){session=null;sessionStorage.removeItem('jl_session');login(err.message)}finally{b.disabled=false}};
}
const nav=[['inicio','▦','Panel principal'],['students','♙','Alumnos'],['courses','▤','Cursos'],['intensives','▣','Cursos intensivos'],['editions','▣','Ediciones'],['teachers','♧','Profesores'],['enrollments','▧','Inscripciones'],['installments','$','Cuotas'],['cash','▰','Caja'],['teacherpay','◈','Pagos a profesores'],['expenses','▥','Gastos fijos'],['reports','▥','Informes'],['users','⚙','Usuarios']];
function allowed(p){return p==='inicio'||(['students','courses','intensives','editions','teachers','enrollments','installments'].includes(p)&&canAcademic())||(['cash','teacherpay','expenses','reports'].includes(p)&&canFinance())||(p==='users'&&isAdmin())}
function render(){
 if(!allowed(page))page='inicio';
 app.innerHTML='<div class="shell"><aside class="side">'+brand()+'<nav class="nav">'+nav.filter(n=>allowed(n[0])).map(n=>'<button class="'+(page===n[0]?'on':'')+'" data-nav="'+n[0]+'"><span>'+n[1]+'</span>'+n[2]+'</button>').join('')+'</nav><footer>Instituto JLOPEZ<br><span class="muted" style="color:#afc2df">Gestión académica y financiera</span></footer></aside><main class="main"><header class="top"><button class="secondary mobile-menu" id="menu">☰</button><div><b>'+esc(nav.find(n=>n[0]===page)?.[2])+'</b><div class="muted">'+date(today())+'</div></div><div class="statusline"><span class="tag">'+esc(user.name)+' · '+esc(user.role)+'</span><button class="secondary small" id="reload">Actualizar</button><button class="secondary small" id="logout">Salir</button></div></header><div class="content" id="content"></div></main></div>';
 document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{page=b.dataset.nav;search='';render()});$('#menu').onclick=()=>$('.side').classList.toggle('open');$('#reload').onclick=async()=>{try{await load();render();notify('Actualizado')}catch(e){notify(e.message)}};$('#logout').onclick=async()=>{try{await request('/auth/v1/logout',{method:'POST'})}catch{}session=null;user=null;data={};sessionStorage.removeItem('jl_session');login()};
 view();
}
const button=(label,action,cls='')=>'<button class="'+cls+'" data-action="'+esc(action)+'">'+esc(label)+'</button>';
const head=(title,sub,actions='')=>'<div class="head"><div><h1>'+esc(title)+'</h1><p>'+esc(sub)+'</p></div><div class="actions">'+actions+'</div></div>';
const pill=(s,kind='')=>'<span class="pill '+kind+'">'+esc(s)+'</span>';
const table=(headers,rows)=>'<div class="tablewrap"><table><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+(!rows.length?'<tr><td colspan="'+headers.length+'" class="empty">Sin registros todavía.</td></tr>':rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join(''))+'</tbody></table></div>';
const metric=(title,value,cls='')=>'<div class="metric"><small>'+esc(title)+'</small><strong class="'+cls+'">'+esc(value)+'</strong></div>';
const filter=rows=>rows.filter(r=>JSON.stringify(r).toLowerCase().includes(search.toLowerCase()));
const searchBox=()=>'<input class="search" id="search" placeholder="Buscar…" value="'+esc(search)+'">';
const dateFilter=()=>'<div class="field" style="max-width:220px"><label>Mes</label><input type="month" id="period" value="'+esc(period)+'"></div>';
function movementTable(ms){return table(['Fecha','Concepto','Medio','Importe','Estado',''],ms.slice().sort((a,b)=>b.date.localeCompare(a.date)||String(b.created_at).localeCompare(String(a.created_at))).map(m=>[date(m.date),esc(m.description)+'<div class="muted">'+esc(m.category)+'</div>',esc(m.method),'<b class="'+(m.direction==='in'?'positive':'negative')+'">'+(m.direction==='in'?'+':'−')+money(m.amount)+'</b>',m.voided_at?pill('Anulado','bad')+'<div class="muted">'+esc(m.void_reason)+'</div>':pill('Confirmado','ok'),button('Comprobante','receipt:'+m.id,'secondary small')+(isAdmin()&&!m.voided_at&&(!m.cash_session_id||opened()?.id===m.cash_session_id)?' '+button('Anular','void:'+m.id,'danger small'):'')]))}
const defs={
 students:{title:'Alumnos',sing:'alumno',sub:'Fichas, datos de contacto y estado.',fields:[['name','Nombre y apellido','text',1],['dni','DNI'],['phone','Teléfono'],['email','Correo','email'],['address','Domicilio'],['notes','Observaciones','textarea'],['active','Activo','bool']],cols:['Alumno','DNI','Teléfono','Estado'],row:r=>[esc(r.name),esc(r.dni),esc(r.phone),pill(r.active?'Activo':'Inactivo',r.active?'ok':'bad')]},
 teachers:{title:'Profesores',sing:'profesor',sub:'Docentes y especialidades.',fields:[['name','Nombre y apellido','text',1],['dni','DNI'],['phone','Teléfono'],['email','Correo','email'],['specialty','Especialidad'],['notes','Observaciones','textarea'],['active','Activo','bool']],cols:['Profesor','Especialidad','Teléfono','Estado'],row:r=>[esc(r.name),esc(r.specialty),esc(r.phone),pill(r.active?'Activo':'Inactivo',r.active?'ok':'bad')]},
 courses:{title:'Cursos',sing:'curso',sub:'Catálogo general de cursos presenciales.',fields:[['name','Nombre del curso','text',1],['description','Descripción','textarea'],['active','Activo','bool']],cols:['Curso','Descripción','Estado'],row:r=>[esc(r.name),esc(r.description),pill(r.active?'Activo':'Inactivo',r.active?'ok':'bad')]},
 editions:{title:'Ediciones',sing:'edición',sub:'Comisiones, fechas, valores y docentes por edición.',fields:[['course_id','Curso','ref:courses',1],['teacher_id','Profesor','ref:teachers',1],['name','Nombre de edición','text',1],['start_date','Fecha de inicio','date',1],['end_date','Fecha de finalización','date'],['schedule','Días y horarios'],['capacity','Cupo','int'],['status','Estado','select:Inscripción|En curso|Finalizada|Cancelada',1],['fee','Valor de cada cuota','num',1],['installments','Cantidad de cuotas','int',1],['enrollment_fee','Matrícula','num',1],['teacher_fee','Honorarios totales acordados','num',1]],cols:['Curso / edición','Profesor','Inicio','Cuotas','Estado'],row:r=>[esc(editionName(r.id)),esc(name('teachers',r.teacher_id)),date(r.start_date),esc(r.installments)+' × '+money(r.fee),pill(r.status,r.status==='En curso'?'ok':'')]},
 expenses:{title:'Gastos fijos',sing:'gasto fijo',sub:'Configuración mensual y registro de pagos desde caja.',fields:[['name','Concepto','text',1],['amount','Importe mensual previsto','num',1],['due_day','Día de vencimiento (1–31)','int',1],['active','Activo','bool']],cols:['Concepto','Importe previsto','Vencimiento','Pagado en el mes','Saldo previsto'],row:r=>{let paid=sum(activeMoves().filter(m=>m.expense_id===r.id&&m.period===period));return [esc(r.name),money(r.amount),esc(r.due_day),money(paid),money(Math.max(0,Number(r.amount)-paid))]}},
 users:{title:'Usuarios',sing:'usuario',sub:'Creá usuarios y contraseñas directamente desde el sistema.',fields:[['name','Nombre','text',1],['role','Rol','select:admin|secretaria|caja|consulta',1],['active','Activo','bool']],cols:['Nombre','Usuario','Rol','Estado'],row:r=>[esc(r.name),esc(r.username||(r.id===user.id&&r.role==='admin'?'admin':'Sin alias')),esc(r.role),pill(r.active?'Habilitado':'Pendiente','ok')]}
};
function view(){
 let h='', ms=activeMoves().filter(m=>m.date.slice(0,7)===period), income=sum(ms.filter(m=>m.direction==='in')), out=sum(ms.filter(m=>m.direction==='out'));
 if(page==='inicio'){
 h=head('Panel principal','Resumen actualizado del Instituto JLOPEZ.',canFinance()?button('Ir a caja','go:cash'):canEdit()?button('Nueva inscripción','enroll'):'')+'<div class="metrics">'+(canAcademic()?metric('Alumnos activos',list('students').filter(r=>r.active).length)+metric('Ediciones activas',list('editions').filter(r=>['En curso','Inscripción'].includes(r.status)).length):'')+(canFinance()?metric('Ingresos del mes',money(income),'positive')+metric('Egresos del mes',money(out),'negative'):'')+'</div>';
 if(canFinance())h+='<div class="panels"><section class="panel"><h2>Resultado de movimientos del mes</h2><h1>'+money(income-out)+'</h1><p>Ingresos</p><div class="bartrack"><span style="width:'+Math.round(100*income/Math.max(1,income,out))+'%"></span></div><p style="margin-top:15px">Egresos</p><div class="bartrack out"><span style="width:'+Math.round(100*out/Math.max(1,income,out))+'%"></span></div></section><section class="panel"><h2>Caja principal</h2>'+pill(opened()?'Abierta':'Cerrada',opened()?'ok':'bad')+'<h1 style="margin-top:12px">'+(opened()?money(cashTotal(opened())):'—')+'</h1><p>Efectivo disponible en el turno.</p>'+button('Gestionar caja','go:cash')+'</section></div><div class="panel"><h2>Últimos movimientos</h2>'+movementTable(list('movements').slice().sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))).slice(0,6))+'</div>';
 }else if(page==='intensives'){h=intensiveView();
 }else if(defs[page]){
 let d=defs[page], edit=page==='expenses'?canFinance():page==='users'?isAdmin():canEdit();
 h=head(d.title,d.sub,edit?(page==='users'?button('Nuevo usuario','newuser'):button('Nuevo '+d.sing,'edit:'+page+':new')):'')+'<div class="panel">'+(page==='expenses'?dateFilter():'')+(page==='courses'?'<div class="actions" style="margin-bottom:12px">'+button('Cursos intensivos','go:intensives','secondary')+'</div>':'')+searchBox()+table([...d.cols,'Acciones'],filter(list(page).filter(r=>page!=='editions'||!r.intensive)).map(r=>[...d.row(r),edit&&(page!=='users'||r.id!==user.id)?button('Editar','edit:'+page+':'+r.id,'secondary small')+(page==='users'?' '+button('Contraseña','userpass:'+r.id,'secondary small'):''):'—']))+'</div>';
 }else if(page==='enrollments'){
 h=head('Inscripciones','Cada alumno se vincula a una edición; se generan sus cuotas automáticamente.',canEdit()?button('Nueva inscripción','enroll'):'')+'<div class="panel">'+searchBox()+table(['Alumno','Curso / edición','Fecha','Estado',''],filter(list('enrollments').map(r=>({...r,student:name('students',r.student_id),edition:editionName(r.edition_id)}))).map(r=>[esc(r.student),esc(r.edition),date(r.enrolled_at),pill(r.status,'ok'),button('Ver cuotas','studentfees:'+r.student_id,'secondary small')]))+'</div>';
 }else if(page==='installments'){
 let rows=list('installments').map(i=>({...i,student:studentOf(i),edition:editionOf(i)}));h=head('Cuotas y cobranzas','Estado de cuenta por alumno y edición. Los cobros parciales actualizan automáticamente los saldos.',canFinance()?button('Cobrar cuota','post:Cuota'):'')+'<div class="metrics">'+metric('Pendiente',money(rows.reduce((s,i)=>s+due(i),0)))+metric('Vencido',money(rows.filter(i=>i.due_date<today()).reduce((s,i)=>s+due(i),0)))+'</div><div class="panel">'+searchBox()+table(['Alumno','Curso / edición','Cuota','Vencimiento','Importe','Pagado','Pendiente','Estado',''],filter(rows).sort((a,b)=>a.due_date.localeCompare(b.due_date)).map(i=>[esc(i.student),esc(i.edition),find('editions',find('enrollments',i.enrollment_id)?.edition_id)?.intensive?'Total intensivo':i.number===0?'Matrícula':i.number,date(i.due_date),money(i.amount),money(paid(i)),money(due(i)),due(i)===0?pill('Pagada','ok'):pill(i.due_date<today()?'Vencida':'Pendiente',i.due_date<today()?'bad':''),canFinance()&&due(i)>0?button('Cobrar','collect:'+i.id,'small')+' '+button('Mixto','mix:'+i.id,'secondary small'):'—']))+'</div>';
 }else if(page==='cash'){
 let s=opened();h=head('Caja y movimientos','Registrá cobros, honorarios y gastos. Los movimientos quedan vinculados a su origen.',s?button('Cerrar caja','close','secondary'):button('Abrir caja','open'))+'<div class="metrics">'+metric('Estado',s?'Abierta':'Cerrada')+metric('Efectivo del turno',s?money(cashTotal(s)):'—')+metric('Ingresos del mes',money(income),'positive')+metric('Egresos del mes',money(out),'negative')+'</div><div class="panel"><h2>Registrar operación</h2><div class="actions">'+['Cuota','Honorarios','Gasto fijo','Otro ingreso','Otro gasto'].map(c=>button(c,'post:'+c,'secondary')).join('')+'</div><p class="muted" style="margin-top:12px">'+(s?'Caja abierta.':'Abrí caja para registrar movimientos de hoy. Administración puede cargar históricos.')+'</p></div><div class="panel">'+dateFilter()+searchBox()+movementTable(filter(list('movements').filter(m=>m.date.slice(0,7)===period)))+'</div><div class="panel"><h2>Historial de cajas</h2>'+table(['Apertura','Fondo inicial','Cierre','Esperado','Declarado','Diferencia'],list('cash_sessions').slice().sort((a,b)=>b.opened_at.localeCompare(a.opened_at)).map(s=>[date(s.opened_at),money(s.opening),s.closed_at?date(s.closed_at):pill('Abierta','ok'),s.closed_at?money(s.expected):'—',s.closed_at?money(s.declared):'—',s.closed_at?money(Number(s.declared)-Number(s.expected)):'—']))+'</div>';
 }else if(page==='teacherpay'){
 h=head('Pagos a profesores','Honorarios acordados por edición, pagos y saldo pendiente.',button('Registrar pago','post:Honorarios'))+'<div class="panel">'+table(['Profesor','Edición','Acordado','Pagado','Pendiente'],list('editions').map(e=>{let p=sum(activeMoves().filter(m=>m.edition_id===e.id&&m.category==='Honorarios'));return [esc(name('teachers',e.teacher_id)),esc(editionName(e.id)),money(e.teacher_fee),money(p),money(Math.max(0,Number(e.teacher_fee)-p))]}))+'</div><div class="panel"><h2>Historial</h2>'+movementTable(list('movements').filter(m=>m.category==='Honorarios'))+'</div>';
 }else if(page==='reports'){
 h=head('Informes','Resultados de caja y contribución por edición. No incluye distribución de gastos generales.',button('Exportar CSV','csv','secondary')+button('Imprimir','print','secondary'))+dateFilter()+'<div class="metrics">'+metric('Ingresos',money(income),'positive')+metric('Egresos',money(out),'negative')+metric('Resultado',money(income-out))+metric('Gastos fijos pagados',money(sum(ms.filter(m=>m.category==='Gasto fijo'))))+'</div><div class="panel"><h2>Resultado directo por edición</h2>'+table(['Edición','Ingresos','Honorarios','Resultado directo'],list('editions').map(e=>{let a=sum(ms.filter(m=>m.edition_id===e.id&&m.direction==='in')),b=sum(ms.filter(m=>m.edition_id===e.id&&m.direction==='out'));return [esc(editionName(e.id)),money(a),money(b),money(a-b)]}))+'</div><div class="panel"><h2>Totales por medio de pago</h2>'+table(['Medio','Ingresos','Egresos'],methods.map(m=>[esc(m),money(sum(ms.filter(x=>x.method===m&&x.direction==='in'))),money(sum(ms.filter(x=>x.method===m&&x.direction==='out')))]))+'</div>';
 }
 $('#content').innerHTML=h;
 document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>act(b.dataset.action));
 if($('#search'))$('#search').oninput=e=>{search=e.target.value;view();let i=$('#search');i.focus();i.setSelectionRange(search.length,search.length)};
 if($('#period'))$('#period').onchange=e=>{period=e.target.value;view()};
}
function field([key,label,type='text',required=0],r={}){
 let v=r[key]??(type==='bool'?true:type==='num'?0:type==='date'?today():key==='installments'?1:key==='due_day'?1:'');
 let opts=type.startsWith('ref:')?list(type.slice(4)).filter(x=>x.active!==false||x.id===v).map(x=>[x.id,x.name]):type.startsWith('select:')?type.slice(7).split('|').map(x=>[x,x]):type==='bool'?[[true,'Sí'],[false,'No']]:null;
 if(opts)return '<div class="field"><label for="f_'+key+'">'+esc(label)+'</label><select id="f_'+key+'" name="'+key+'" '+(required?'required':'')+'>'+(type.startsWith('ref:')?'<option value="">Seleccioná…</option>':'')+opts.map(([id,n])=>'<option value="'+esc(id)+'" '+(String(id)===String(v)?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></div>';
 if(type==='textarea')return '<div class="field span2"><label for="f_'+key+'">'+esc(label)+'</label><textarea id="f_'+key+'" name="'+key+'" rows="3">'+esc(v)+'</textarea></div>';
 return '<div class="field"><label for="f_'+key+'">'+esc(label)+'</label><input id="f_'+key+'" name="'+key+'" type="'+(['num','int'].includes(type)?'number':type)+'" '+(type==='password'?'autocomplete="new-password" ':'')+(type==='num'?'min="0" step="0.01"':type==='int'?'min="1" step="1"':'')+' value="'+esc(v)+'" '+(required?'required':'')+'></div>';
}
function modal(title,fields,handler,defaults={},extra=''){
 dialog.innerHTML='<div class="modal-head"><h2>'+esc(title)+'</h2><button class="secondary small" id="cancel-x">Cerrar</button></div><form id="modal-form"><div class="form-grid">'+fields.map(f=>field(f,defaults)).join('')+'</div>'+extra+'<div id="modal-error"></div><div class="modal-actions"><button class="secondary" type="button" id="cancel">Cancelar</button><button type="submit">Confirmar</button></div></form>';
 if(!dialog.open)dialog.showModal();
 $('#cancel').onclick=$('#cancel-x').onclick=()=>{if(!busy)dialog.close()};
 $('#modal-form').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;let btn=e.target.querySelector('[type=submit]');btn.disabled=true;btn.textContent='Guardando…';try{let raw=new FormData(e.target), values={};fields.forEach(([k,,t='text',required])=>{let v=raw.get(k);values[k]=t==='bool'?v==='true':v===''&&!required?null:['num','int'].includes(t)?Number(v):(t==='password'?String(v??''):String(v??'').trim())});await handler(values);dialog.close();try{await load();render();notify('Operación registrada correctamente.')}catch(err){notify('Guardado, pero no se pudo actualizar: '+err.message)}}catch(err){$('#modal-error').innerHTML='<div class="error">'+esc(err.message)+'</div>'}finally{busy=false;btn.disabled=false;btn.textContent='Confirmar'}};
}
const options=(key,label,values,selected='',required=true)=>'<div class="field span2"><label for="f_'+key+'">'+esc(label)+'</label><select id="f_'+key+'" name="'+key+'" '+(required?'required':'')+'><option value="">Seleccioná…</option>'+values.map(([id,n])=>'<option value="'+esc(id)+'" '+(id===selected?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></div>';
function specialModal(title,fields,handler,defaults,extra,bind){
 modal(title,fields,async vals=>{let f=new FormData($('#modal-form'));await handler(vals,f)},defaults,extra);if(bind)bind();
}
function post(category,id){
 if(!canFinance())return;
 if(!opened()&&!isAdmin())return notify('Primero abrí la caja.');
 let fields=[['amount','Importe','num',1],['method','Medio de pago','select:'+methods.join('|'),1],['date','Fecha','date',1],['description','Concepto / referencia','text',1]], defaults={amount:0,method:'Efectivo',date:today(),description:category};
 if(isAdmin())fields.push(['historical','Carga histórica sin caja','bool']);defaults.historical=!opened();
 let extra='', selected=id||'';
 if(category==='Cuota'){let rows=list('installments').filter(i=>due(i)>0);if(!rows.length)return notify('No hay cuotas pendientes. Primero inscribí alumnos.');extra=options('target','Cuota pendiente',rows.map(i=>[i.id,studentOf(i)+' · '+editionOf(i)+' · '+(find('editions',find('enrollments',i.enrollment_id)?.edition_id)?.intensive?'Abono intensivo':i.number===0?'Matrícula':'Cuota '+i.number)+' · Saldo '+money(due(i))]),selected);if(id){let i=find('installments',id);defaults.amount=due(i);defaults.description=studentOf(i)+' · '+editionOf(i)+' · '+(find('editions',find('enrollments',i.enrollment_id)?.edition_id)?.intensive?'Abono intensivo':i.number===0?'Matrícula':'Cuota '+i.number)}}
 if(category==='Honorarios'){if(!list('editions').length)return notify('Creá una edición y asignale un profesor primero.');extra=options('target','Profesor / edición',list('editions').map(e=>[e.id,name('teachers',e.teacher_id)+' · '+editionName(e.id)]))}
 if(category==='Gasto fijo'){if(!list('expenses').length)return notify('Primero configurá un gasto fijo.');extra=options('target','Gasto fijo',list('expenses').map(e=>[e.id,e.name+' · '+money(e.amount)]))+'<div class="field"><label>Período al que corresponde</label><input name="period" type="month" required value="'+esc(period)+'"></div>'}
 let requestId=crypto.randomUUID();
 specialModal(category==='Cuota'?'Registrar cobro':category==='Honorarios'?'Registrar pago docente':'Registrar '+category.toLowerCase(),fields,async(v,f)=>{
 if(v.amount<=0)throw Error('El importe debe ser mayor que cero.');
 let target=f.get('target');await rpc('post',{p_request:requestId,p_category:category,p_description:v.description,p_amount:v.amount,p_method:v.method,p_date:v.date,p_installment:category==='Cuota'?target:null,p_edition:category==='Honorarios'?target:null,p_expense:category==='Gasto fijo'?target:null,p_period:category==='Gasto fijo'?f.get('period'):null,p_historical:Boolean(v.historical)});
 },defaults,extra+(!opened()?'<p class="help">Sin caja abierta: solo se permite carga histórica por administración.</p>':''),()=>{
 let target=$('#f_target');if(target)target.onchange=()=>{let x=target.value;if(category==='Cuota'){let i=find('installments',x);if(i){$('#f_amount').value=due(i);$('#f_description').value=studentOf(i)+' · '+editionOf(i)+' · '+(find('editions',find('enrollments',i.enrollment_id)?.edition_id)?.intensive?'Abono intensivo':i.number===0?'Matrícula':'Cuota '+i.number)}}else if(category==='Honorarios'){let e=find('editions',x);if(e){$('#f_amount').value=Math.max(0,Number(e.teacher_fee)-sum(activeMoves().filter(m=>m.edition_id===x&&m.category==='Honorarios')));$('#f_description').value='Honorarios · '+name('teachers',e.teacher_id)+' · '+editionName(x)}}else{let e=find('expenses',x);if(e){$('#f_amount').value=e.amount;$('#f_description').value=e.name}}};
 });
}
function receipt(id){
 let m=find('movements',id);if(!m)return;
 dialog.innerHTML='<div class="modal-head"><h2>Comprobante interno</h2><button class="secondary small" id="close-receipt">Cerrar</button></div><div id="receipt"><h1>Instituto JLOPEZ</h1><p>Comprobante administrativo · No fiscal</p><hr><p>Referencia: '+esc(m.id)+'</p><h2>'+esc(m.description)+'</h2><p>'+date(m.date)+' · '+esc(m.method)+'</p><h1>'+money(m.amount)+'</h1><p>'+esc(m.category)+' · '+(m.voided_at?'ANULADO':'Confirmado')+'</p></div><button id="print-receipt">Imprimir</button>';dialog.showModal();$('#close-receipt').onclick=()=>dialog.close();$('#print-receipt').onclick=()=>{let win=window.open('','_blank');if(!win)return notify('Habilitá ventanas emergentes para imprimir.');win.document.write('<!doctype html><title>Comprobante JLOPEZ</title><html lang="es"><body style="font-family:system-ui;padding:30px">'+$('#receipt').innerHTML+'</body></html>');win.document.close();win.focus();win.print()};
}
function csv(){
 let rows=[['Fecha','Concepto','Categoría','Medio','Ingreso','Egreso','Estado'],...list('movements').filter(m=>m.date.slice(0,7)===period).map(m=>[m.date,m.description,m.category,m.method,m.direction==='in'?m.amount:'',m.direction==='out'?m.amount:'',m.voided_at?'Anulado':'Confirmado'])];let quote=v=>'"'+String(v??'').replace(/^([=+@-])/,"'$1").replaceAll('"','""')+'"';let blob=new Blob(['\ufeff'+rows.map(r=>r.map(quote).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'});let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='JLOPEZ-movimientos-'+period+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
let intensiveSelected=null,intensiveArchived=false;
const intensiveRows=()=>list('editions').filter(e=>e.intensive);
const intensiveEnrollments=id=>list('enrollments').filter(r=>r.edition_id===id);
const intensiveBill=r=>list('installments').find(i=>i.enrollment_id===r.id);
const existingStudent=(student,edition)=>list('enrollments').some(r=>r.student_id===student&&r.edition_id!==edition&&['Activa','Finalizada'].includes(r.status));
const intensiveStatus=e=>e.hidden_at?'Eliminado (historial)':e.archived_at?'Archivado':e.status;
function intensiveView(){
 let e=find('editions',intensiveSelected);
 if(e?.intensive){
  let rows=intensiveEnrollments(e.id), total=rows.reduce((a,r)=>a+Number(r.final_price||0),0), collected=rows.reduce((a,r)=>a+(intensiveBill(r)?paid(intensiveBill(r)):0),0);
  return head(editionName(e.id),'Curso intensivo · '+(e.intensive_days||[]).map(date).join(' · '),button('Volver','intback','secondary')+(canEdit()&&!e.archived_at&&['Inscripción','En curso'].includes(e.status)?button('Inscribir alumno','intenroll:'+e.id):''))+
  '<div class="metrics">'+metric('Alumnos',String(rows.length))+metric('Total neto',money(total))+metric('Cobrado',money(collected),'positive')+metric('Pendiente',money(Math.max(0,total-collected)))+'</div><div class="panel"><p>'+pill(intensiveStatus(e),e.archived_at?'':'ok')+' · Profesor: '+esc(name('teachers',e.teacher_id))+' · Precio de lista: '+money(e.fee)+'</p>'+searchBox()+table(['Alumno','Precio original','Bonificación','Total','Cobrado','Saldo','Vence','Acciones'],filter(rows.map(r=>({...r,student:name('students',r.student_id)}))).map(r=>{let i=intensiveBill(r),owed=i?due(i):0;return [esc(r.student),money(r.original_price),esc(r.discount_pct)+'%'+(r.discount_reason?'<div class="muted">'+esc(r.discount_reason)+'</div>':''),money(r.final_price),money(i?paid(i):0),money(owed),date(e.start_date),canFinance()&&owed>0?button('Cobrar','collect:'+i.id,'small')+' '+button('Mixto','mix:'+i.id,'secondary small'):'—']}))+'</div>';
 }
 let rows=intensiveRows().filter(e=>intensiveArchived?Boolean(e.archived_at):!e.archived_at);
 return head('Cursos intensivos','Organizá cursos cortos, días de clase, inscripciones y cobros.',(canEdit()?button('Nuevo intensivo','intedit:new'):'')+button(intensiveArchived?'Ver activos':'Ver archivo','inttoggle','secondary'))+
 '<div class="panel">'+searchBox()+table(['Curso / edición','Profesor','Días','Precio total','Inscritos','Estado','Acciones'],filter(rows.map(e=>({...e,course:editionName(e.id)}))).map(e=>[esc(e.course),esc(name('teachers',e.teacher_id)),esc((e.intensive_days||[]).length)+' días<div class="muted">'+date(e.start_date)+' — '+date(e.end_date)+'</div>',money(e.fee),esc(intensiveEnrollments(e.id).length)+(e.capacity?' / '+esc(e.capacity):''),pill(intensiveStatus(e),e.archived_at?'':'ok'),button('Alumnos','intstudents:'+e.id,'secondary small')+(canEdit()?(e.archived_at?button('Restaurar','intarchive:'+e.id+':restore','secondary small'):(button('Editar','intedit:'+e.id,'secondary small')+(['Inscripción','En curso'].includes(e.status)?button('Inscribir','intenroll:'+e.id,'small'):'')+button('Archivar','intarchive:'+e.id+':archive','secondary small')+button('Eliminar de activos','intarchive:'+e.id+':hide','secondary small'))):'')]))+'</div>';
}
function addDay(dateValue=''){
 let row=document.createElement('div');row.className='actions';row.style.marginTop='8px';
 row.innerHTML='<input type="date" class="int-day" required aria-label="Día del curso" value="'+esc(dateValue)+'"><button class="secondary small" type="button">Quitar</button>';
 row.querySelector('button').onclick=()=>{if(document.querySelectorAll('.int-day').length>1)row.remove();else notify('Debe quedar al menos un día.')};
 $('#int-days').appendChild(row);
}
function plusDay(v,days){let d=new Date(v+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}
function intensiveEdit(id){
 let e=id?find('editions',id):null;if(!list('teachers').length)return notify('Primero cargá un profesor.');
 const fields=[['course','Nombre del curso','text',1],['name','Nombre de edición / grupo','text',1],['teacher_id','Profesor','ref:teachers',1],['schedule','Horarios','text'],['capacity','Cupo máximo (opcional)','int'],['fee','Precio total por alumno','num',1],['teacher_fee','Honorarios acordados','num',1],['status','Estado','select:Inscripción|En curso|Finalizada|Cancelada',1]];
 let defaults={...(e||{}),course:e?name('courses',e.course_id):'',name:e?.name||'Edición '+today(),status:e?.status||'Inscripción',fee:e?.fee||0,teacher_fee:e?.teacher_fee||0};
 const extra='<div class="panel"><h3>Días de clase</h3><p class="muted">Agregá 2, 3 o más fechas, consecutivas o no.</p><div id="int-days"></div><button class="secondary" type="button" id="add-day" style="margin-top:12px">+ Agregar día</button></div>';
 specialModal(e?'Editar intensivo':'Nuevo curso intensivo',fields,async(v)=>{
  let days=Array.from(document.querySelectorAll('.int-day')).map(x=>x.value);
  if(!days.length||days.some(x=>!x)||new Set(days).size!==days.length)throw Error('Completá las fechas sin repetir.');
  await rpc('intensive_save',{p_id:id,p_course:v.course,p_name:v.name,p_teacher:v.teacher_id,p_days:days,p_schedule:v.schedule,p_capacity:v.capacity,p_price:v.fee,p_teacher_fee:v.teacher_fee,p_status:v.status});
 },defaults,extra,()=>{
  (e?.intensive_days?.length?e.intensive_days:[today(),plusDay(today(),1),plusDay(today(),2)]).forEach(addDay);
  $('#add-day').onclick=()=>{let rows=Array.from(document.querySelectorAll('.int-day'));addDay(plusDay(rows.at(-1)?.value||today(),1))};
 });
}
function intensiveEnroll(id){
 let e=find('editions',id);if(!e||e.archived_at)return;
 let available=list('students').filter(s=>s.active&&!intensiveEnrollments(id).some(r=>r.student_id===s.id));
 if(!available.length)return notify('No hay alumnos disponibles. Registrá el alumno en la sección Alumnos.');
 let extra='<div class="field"><label for="student-filter">Buscar alumno por nombre o DNI</label><input id="student-filter" placeholder="Ej. Juan Pérez"></div>'+
 options('student','Alumno existente',available.map(s=>[s.id,s.name+(s.dni?' · DNI '+s.dni:'')]))+
 '<div id="loyalty" class="help">Elegí un alumno para comprobar si ya cursa en el instituto.</div><div class="field"><label><input type="checkbox" name="bonus" id="bonus" style="width:auto"> Aplicar bonificación especial</label></div><div id="bonus-fields" hidden><div class="field"><label>Descuento (%)</label><input type="number" name="discount" id="discount" value="0" min="0" max="100" step="0.01"></div><div class="field"><label>Motivo de bonificación</label><input name="reason" id="reason" placeholder="Alumno del instituto / promoción"></div></div><div class="panel"><h3>Precio final</h3><strong id="net">'+money(e.fee)+'</strong><p class="muted">Saldo a completar hasta '+date(e.start_date)+'. Admite pagos parciales y mixtos.</p></div>';
 specialModal('Inscripción · '+editionName(id),[['enrolled','Fecha de inscripción','date',1]],async(v,f)=>{
  let pct=f.get('bonus')?Number(f.get('discount')):0,reason=pct>0?String(f.get('reason')||'').trim():'';
  if(!Number.isFinite(pct)||pct<0||pct>100)throw Error('El descuento debe estar entre 0 y 100.');
  if(pct>0&&reason.length<3)throw Error('Indicá el motivo de la bonificación.');
  await rpc('enroll_intensive',{p_student:f.get('student'),p_edition:id,p_date:v.enrolled,p_discount:pct,p_reason:reason||null});
 },{},extra,()=>{
  const calc=()=>{$('#net').textContent=money(Number(e.fee)*(1-($('#bonus').checked?Number($('#discount').value||0):0)/100));};
  const check=()=>{let selected=$('#f_student').value,prior=existingStudent(selected,id);$('#loyalty').textContent=!selected?'Elegí un alumno.':prior?'¡Este alumno ya está inscripto en otro curso! ¿Deseás aplicarle una bonificación especial?':'Alumno sin otra inscripción activa o finalizada. Podés aplicar una promoción manual.';$('#loyalty').className=prior?'positive help':'help';$('#bonus').checked=false;$('#bonus-fields').hidden=true;$('#discount').value=0;$('#reason').value=prior?'Alumno del instituto':'';calc()};
  $('#student-filter').oninput=()=>{let norm=v=>String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();let q=norm($('#student-filter').value.trim()),rows=available.filter(s=>norm(s.name+' '+(s.dni||'')).includes(q));$('#f_student').innerHTML='<option value="">Seleccioná…</option>'+rows.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name+(s.dni?' · DNI '+s.dni:''))+'</option>').join('');if(rows.length===1)$('#f_student').value=rows[0].id;check()};
  $('#f_student').onchange=check;$('#bonus').onchange=()=>{$('#bonus-fields').hidden=!$('#bonus').checked;calc()};$('#discount').oninput=calc;
 });
}
function intensiveStudents(id){intensiveSelected=id;page='intensives';search='';render()}
function mixedPayment(id){
 if(!canFinance())return;let i=find('installments',id);if(!i||due(i)<=0)return notify('No hay saldo pendiente.');
 if(!opened()&&!isAdmin())return notify('Primero abrí la caja.');
 let fields=[['date','Fecha','date',1],['description','Concepto','text',1]];
 if(isAdmin())fields.push(['historical','Carga histórica sin caja','bool']);
 let ids=Object.fromEntries(methods.map(m=>[m,crypto.randomUUID()]));
 let extra='<p>Saldo pendiente: <b>'+money(due(i))+'</b>. Ingresá monto en al menos dos medios.</p><div class="form-grid">'+methods.map((m,k)=>'<div class="field"><label for="mix-'+k+'">'+esc(m)+'</label><input id="mix-'+k+'" type="number" min="0" step="0.01" name="mix_'+k+'" value="0"></div>').join('')+'</div><p>Total a cobrar: <strong id="mix-total">'+money(0)+'</strong></p>';
 specialModal('Pago mixto / parcial',fields,async(v,f)=>{
  let parts=methods.map((m,k)=>({id:ids[m],method:m,amount:Number(f.get('mix_'+k)||0)})).filter(p=>p.amount!==0);
  if(parts.length<2||parts.some(p=>!Number.isFinite(p.amount)||p.amount<=0))throw Error('Ingresá importes válidos en al menos dos medios.');
  if(parts.reduce((n,p)=>n+Math.round(p.amount*100),0)>Math.round(due(i)*100))throw Error('El importe supera el saldo pendiente.');
  await rpc('post_mixed',{p_parts:parts,p_description:v.description,p_date:v.date,p_installment:id,p_historical:Boolean(v.historical)});
 },{date:today(),description:studentOf(i)+' · '+editionOf(i)+' · Abono mixto',historical:!opened()},extra,()=>{
  methods.forEach((m,k)=>$('#mix-'+k).oninput=()=>{$('#mix-total').textContent=money(methods.reduce((n,x,j)=>n+Number($('#mix-'+j).value||0),0))});
 });
}
function act(action){
 let [a,b,c]=action.split(':');
 if(a==='inttoggle'){intensiveArchived=!intensiveArchived;intensiveSelected=null;search='';render();return}
 if(a==='intback'){intensiveSelected=null;search='';render();return}
 if(a==='newuser'){if(!isAdmin())return;modal('Crear usuario',[['username','Usuario','text',1],['name','Nombre completo','text',1],['password','Contraseña (mínimo 8 caracteres)','password',1],['role','Rol','select:admin|secretaria|caja|consulta',1]],v=>manageUser({...v,action:'create'}),{role:'secretaria'});return}
 if(a==='userpass'){if(!isAdmin())return;modal('Cambiar contraseña',[['password','Nueva contraseña','password',1]],v=>manageUser({action:'password',id:b,password:v.password}));return}
 if(a==='intedit'){if(canEdit())intensiveEdit(b==='new'?null:b);return}
 if(a==='intenroll'){if(canEdit())intensiveEnroll(b);return}
 if(a==='intstudents'){intensiveStudents(b);return}
 if(a==='intarchive'){if(canEdit())modal(c==='hide'?'Ocultar intensivo':c==='restore'?'Restaurar intensivo':'Archivar intensivo',[],()=>rpc('intensive_archive',{p_id:b,p_action:c}),{},'<p>Se conservarán inscripciones, saldos y movimientos de caja. Esta acción no modifica los importes.</p>');return}
 if(a==='mix'){mixedPayment(b);return}
 if(a==='go'){page=b;search='';render();return}
 if(a==='edit'){let d=defs[b], r=c==='new'?{}:find(b,c);if(!d||!r)return;modal((c==='new'?'Nuevo ':'Editar ')+d.sing,d.fields,async v=>{await save(b,v,c==='new'?null:c)},r);return}
 if(a==='enroll'){
 if(!list('students').some(s=>s.active)||!list('editions').some(e=>!e.intensive&&!e.archived_at&&['Inscripción','En curso'].includes(e.status)))return notify('Primero cargá alumnos y una edición disponible.');
 let extra=options('student','Alumno',list('students').filter(s=>s.active).map(s=>[s.id,s.name]))+options('edition','Edición',list('editions').filter(e=>!e.intensive&&!e.archived_at&&['Inscripción','En curso'].includes(e.status)).map(e=>[e.id,editionName(e.id)+' · '+e.installments+' × '+money(e.fee)]));
 specialModal('Nueva inscripción',[['enrolled','Fecha de inscripción','date',1],['due','Vencimiento primera cuota','date',1]],async(v,f)=>rpc('enroll',{p_student:f.get('student'),p_edition:f.get('edition'),p_date:v.enrolled,p_due:v.due}),{},extra);return;
 }
 if(a==='studentfees'){page='installments';search=name('students',b);render();return}
 if(a==='collect'){post('Cuota',b);return}
 if(a==='post'){post(b);return}
 if(a==='open'){modal('Abrir caja',[['opening','Efectivo inicial','num',1]],v=>rpc('open',{p_opening:v.opening}));return}
 if(a==='close'){let s=opened();if(!s)return;modal('Cerrar caja',[['declared','Efectivo contado','num',1],['notes','Observaciones','textarea']],v=>rpc('close',{p_id:s.id,p_declared:v.declared,p_notes:v.notes}),{declared:cashTotal(s)},'<p class="help">Efectivo esperado: '+money(cashTotal(s))+' (no incluye transferencias ni tarjetas).</p>');return}
 if(a==='void'){modal('Anular movimiento',[['reason','Motivo de anulación','textarea',1]],v=>rpc('void',{p_id:b,p_reason:v.reason}),{},'<p class="help">Se conservará el historial y se recalcularán los saldos. No se borrará el registro.</p>');return}
 if(a==='receipt'){receipt(b);return}if(a==='csv'){csv();return}if(a==='print'){window.print();return}
}
(async()=>{if(!session)return login();try{await load();render()}catch(err){session=null;sessionStorage.removeItem('jl_session');login(err.message)}})();
