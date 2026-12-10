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
let session=get(sessionStorage,'jl_session_v14'), user=null, data={}, page='inicio', search='', period=today().slice(0,7), busy=false;
const canAcademic=()=>['admin','secretaria','caja'].includes(user?.role), canEdit=()=>['admin','secretaria'].includes(user?.role), canFinance=()=>['admin','caja'].includes(user?.role), isAdmin=()=>user?.role==='admin';
const brand=()=>'<div class="brand"><div class="mark">JL</div><div><small>INSTITUTO</small><b>JLOPEZ</b><small>GESTIÓN INTEGRAL</small></div></div>';
const notify=(message)=>{const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(notify.t);notify.t=setTimeout(()=>el.classList.remove('show'),4500)};
// La clave pública solo permite llamar a dos RPC protegidas. Nunca se usa una clave secreta.
async function db(fn,body){
 const res=await fetch(config.url+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},body:JSON.stringify(body)});
 let value;try{value=await res.json()}catch{throw Error('No se pudo conectar con Supabase.')}
 if(value?.expired){clearSession();if(dialog.open)dialog.close();login('Sesión vencida. Volvé a ingresar.');throw Error('Sesión vencida.')}
 if(value?.code==='PGRST202'||value?.code==='PGRST205')throw Error('La base del instituto no está actualizada. Revisá la instalación SQL.');
 if(!res.ok||value?.error)throw Error(value?.message||value?.error||'Error de conexión ('+res.status+')');
 return value;
}
function clearSession(){session=null;user=null;data={};sessionStorage.removeItem('jl_session_v14');sessionStorage.removeItem('jl_session')}
function storeSession(s){session=s;sessionStorage.setItem('jl_session_v14',JSON.stringify(s));sessionStorage.removeItem('jl_session')}
async function operate(action,body={}){return db('instituto_operar',{p_token:session?.access_token||'',p_action:action,p_data:body})}
async function read(t){let rows=[],offset=0;while(true){let p=await operate('read',{table:t,offset});rows.push(...p);if(p.length<500)return rows;offset+=500}}
async function rpc(name,body){return operate('rpc',{name,body})}
async function save(t,body,id){return operate('save',{table:t,body,id:id||null})}
const list=t=>data[t]||[], find=(t,id)=>list(t).find(x=>x.id===id), name=(t,id)=>find(t,id)?.name||'—';
const editionName=id=>{let e=find('editions',id);return e?name('courses',e.course_id)+' · '+e.name:'—'};
const activeMoves=()=>list('movements').filter(m=>!m.voided_at), sum=ms=>ms.reduce((s,m)=>s+Math.round(Number(m.amount)*100),0)/100;
const paid=i=>sum(activeMoves().filter(m=>m.installment_id===i.id)), due=i=>Math.max(0,Math.round((Number(i.amount)-paid(i))*100)/100);
const studentOf=i=>name('students',find('enrollments',i.enrollment_id)?.student_id);
const editionOf=i=>editionName(find('enrollments',i.enrollment_id)?.edition_id);
const cents=v=>Math.round(Number(v||0)*100);
const pctOf=e=>Number(e?.teacher_pct??30);
const pctText=v=>Number(v).toLocaleString('es-AR',{maximumFractionDigits:2})+'%';
function teacherSummary(e){
 const received=sum(activeMoves().filter(m=>m.edition_id===e.id&&m.category==='Cuota'&&m.direction==='in'));
 const share=Math.round(cents(received)*Math.round(pctOf(e)*100)/10000)/100;
 const paidOut=sum(activeMoves().filter(m=>m.edition_id===e.id&&m.category==='Honorarios'&&m.direction==='out'));
 return {received,share,institute:(cents(received)-cents(share))/100,paid:paidOut,balance:(cents(share)-cents(paidOut))/100};
}
const opened=()=>list('cash_sessions').find(s=>!s.closed_at);
function cashTotal(s){let ms=activeMoves().filter(m=>m.cash_session_id===s.id&&m.method==='Efectivo');return Math.round((Number(s.opening)+sum(ms.filter(m=>m.direction==='in'))-sum(ms.filter(m=>m.direction==='out')))*100)/100}
async function load(){
 user=await operate('me');data={};if(!user?.active)throw Error('Tu usuario existe, pero aún no está habilitado. Pedile al administrador que active tu perfil.');
 let ts=['users'];if(canAcademic())ts.push('students','teachers','courses','editions','enrollments','installments');if(canFinance())ts.push('expenses','cash_sessions','movements');else if(canAcademic())ts.push('movements');
 await Promise.all(ts.map(async t=>{data[t]=await read(t)}));
}
async function signIn(username,password){
 const normalized=String(username||'').trim().toLowerCase();
 if(!/^[a-z0-9][a-z0-9._-]{0,39}$/.test(normalized))throw Error('Ingresá un nombre de usuario válido.');
 return db('instituto_login',{p_username:normalized,p_password:password});
}
async function manageUser(body){return operate('user',body)}
function login(message=''){
 app.innerHTML='<main class="login"><section class="hero">'+brand()+'<div><h1>Todo tu instituto.<br>En un solo lugar.</h1><p>Administración académica, cobranzas, docentes y caja.</p></div><small>ACCESO PRIVADO · INSTITUTO JLOPEZ</small></section><section class="login-form"><span class="tag">PORTAL ADMINISTRATIVO</span><h1 style="margin-top:20px">Iniciar sesión</h1><p>Ingresá con tu usuario y contraseña.</p><form id="login"><div class="field"><label for="username">Usuario</label><input id="username" required type="text" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Ej.: admin"></div><div class="field"><label>Contraseña</label><input required type="password" name="password" autocomplete="current-password"></div><div id="err">'+(message?'<p class="error">'+esc(message)+'</p>':'')+'</div><button style="width:100%">Ingresar</button></form><p class="muted" style="margin-top:15px">Los datos se almacenan en tu proyecto de Supabase.</p></section></main>';
 $('#login').onsubmit=async e=>{e.preventDefault();let b=e.target.querySelector('button');b.disabled=true;b.textContent='Ingresando…';try{let f=new FormData(e.target);storeSession(await signIn(f.get('username'),f.get('password')));await load();render()}catch(err){clearSession();login(err.message)}finally{b.disabled=false}};
}
const nav=[['inicio','▦','Panel principal'],['students','♙','Alumnos'],['courses','▤','Cursos'],['editions','▣','Ediciones'],['teachers','♧','Profesores'],['enrollments','▧','Inscripciones'],['installments','$','Cuotas'],['cash','▰','Caja'],['teacherpay','◈','Pagos a profesores'],['expenses','▥','Gastos fijos'],['reports','▥','Informes'],['users','⚙','Usuarios']];
function allowed(p){return p==='inicio'||(['students','courses','intensives','editions','teachers','enrollments','installments'].includes(p)&&canAcademic())||(['cash','teacherpay','expenses','reports'].includes(p)&&canFinance())||(p==='users'&&isAdmin())}
function render(){
 if(!allowed(page))page='inicio';
 const currentTitle=page==='intensives'?'Cursos intensivos':(nav.find(n=>n[0]===page)?.[2]||'Instituto JLOPEZ');
 app.innerHTML='<div class="shell"><aside class="side">'+brand()+'<nav class="nav">'+nav.filter(n=>allowed(n[0])).map(n=>'<button class="'+(page===n[0]?'on':'')+'" data-nav="'+n[0]+'"><span>'+n[1]+'</span>'+n[2]+'</button>').join('')+'</nav><footer>Instituto JLOPEZ<br><span class="muted" style="color:#afc2df">Gestión académica y financiera</span></footer></aside><main class="main"><header class="top"><button class="secondary mobile-menu" id="menu">☰</button><div><b>'+esc(currentTitle)+'</b><div class="muted">'+date(today())+'</div></div><div class="statusline"><span class="tag">'+esc(user.name)+' · '+esc(user.role)+'</span><button class="secondary small" id="reload">Actualizar</button><button class="secondary small" id="logout">Salir</button></div></header><div class="content" id="content"></div></main></div>';
 document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{page=b.dataset.nav;search='';render()});$('#menu').onclick=()=>$('.side').classList.toggle('open');$('#reload').onclick=async()=>{try{await load();render();notify('Actualizado')}catch(e){notify(e.message)}};$('#logout').onclick=async()=>{try{await operate('logout')}catch{}clearSession();login()};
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
function movementTable(ms){return table(['Fecha','Concepto','Medio','Importe','Estado',''],ms.slice().sort((a,b)=>b.date.localeCompare(a.date)||String(b.created_at).localeCompare(String(a.created_at))).map(m=>[date(m.date),esc(m.description)+'<div class="muted">'+esc(m.category)+'</div>',esc(m.method),'<b class="'+(m.direction==='in'?'positive':'negative')+'">'+(m.direction==='in'?'+':'−')+money(m.amount)+'</b>',m.voided_at?pill('Anulado','bad')+'<div class="muted">'+esc(m.void_reason)+'</div>':pill('Confirmado','ok'),button('Comprobante','receipt:'+m.id,'secondary small')+(!m.voided_at&&['Cuota','Honorarios'].includes(m.category)?' '+button('WhatsApp','wa:payment:'+m.id,'wa small'):'')+(isAdmin()&&!m.voided_at&&(!m.cash_session_id||opened()?.id===m.cash_session_id)?' '+button('Anular','void:'+m.id,'danger small'):'')]))}
const defs={
 students:{title:'Alumnos',sing:'alumno',sub:'Fichas, datos de contacto y estado.',fields:[['name','Nombre y apellido','text',1],['dni','DNI'],['phone','Teléfono / WhatsApp'],['email','Correo','email'],['address','Domicilio'],['notes','Observaciones','textarea'],['active','Activo','bool']],cols:['Alumno','DNI','Teléfono','Estado'],row:r=>[esc(r.name),esc(r.dni),esc(r.phone),pill(r.active?'Activo':'Inactivo',r.active?'ok':'bad')]},
 teachers:{title:'Profesores',sing:'profesor',sub:'Docentes y especialidades.',fields:[['name','Nombre y apellido','text',1],['dni','DNI'],['phone','Teléfono / WhatsApp'],['email','Correo','email'],['specialty','Especialidad'],['notes','Observaciones','textarea'],['active','Activo','bool']],cols:['Profesor','Especialidad','Teléfono','Estado'],row:r=>[esc(r.name),esc(r.specialty),esc(r.phone),pill(r.active?'Activo':'Inactivo',r.active?'ok':'bad')]},
 courses:{title:'Cursos',sing:'curso',sub:'Catálogo general de cursos presenciales.',fields:[['name','Nombre del curso','text',1],['description','Descripción','textarea'],['active','Activo','bool']],cols:['Curso','Descripción','Estado'],row:r=>[esc(r.name),esc(r.description),pill(r.active?'Activo':'Inactivo',r.active?'ok':'bad')]},
 editions:{title:'Ediciones',sing:'edición',sub:'Comisiones, fechas, valores y docentes por edición.',fields:[['course_id','Curso','ref:courses',1],['teacher_id','Profesor','ref:teachers',1],['name','Nombre de edición','text',1],['start_date','Fecha de inicio','date',1],['end_date','Fecha de finalización','date'],['schedule','Días y horarios'],['capacity','Cupo','int'],['status','Estado','select:Inscripción|En curso|Finalizada|Cancelada',1],['fee','Valor de cada cuota','num',1],['installments','Cantidad de cuotas','int',1],['enrollment_fee','Matrícula','num',1],['teacher_pct','Porcentaje profesor (%)','pct',1]],cols:['Curso / edición','Profesor','Inicio','Cuotas','Estado'],row:r=>[esc(editionName(r.id)),esc(name('teachers',r.teacher_id)),date(r.start_date),esc(r.installments)+' × '+money(r.fee),pill(r.status,r.status==='En curso'?'ok':'')+'<div class="muted">Docente '+pctText(pctOf(r))+'</div>']},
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
 let pageActions='';
 if(edit){
  if(page==='users')pageActions=button('Nuevo usuario','newuser');
  else if(page==='courses')pageActions=button('CURSOS INTENSIVOS','go:intensives','secondary')+button('Nuevo curso','edit:courses:new');
  else pageActions=button('Nuevo '+d.sing,'edit:'+page+':new');
 }
 h=head(d.title,d.sub,pageActions)+'<div class="panel">'+(page==='expenses'?dateFilter():'')+searchBox()+table([...d.cols,'Acciones'],filter(list(page).filter(r=>page!=='editions'||!r.intensive)).map(r=>[...d.row(r),edit&&(page!=='users'||r.id!==user.id)?button('Editar','edit:'+page+':'+r.id,'secondary small')+(page==='users'?' '+button('Contraseña','userpass:'+r.id,'secondary small'):''):page==='users'&&isAdmin()?button('Contraseña','userpass:'+r.id,'secondary small'):'—']))+'</div>';
 }else if(page==='enrollments'){
 h=head('Inscripciones','Cada alumno se vincula a una edición; se generan sus cuotas automáticamente.',canEdit()?button('Nueva inscripción','enroll'):'')+'<div class="panel">'+searchBox()+table(['Alumno','Curso / edición','Fecha','Estado',''],filter(list('enrollments').map(r=>({...r,student:name('students',r.student_id),edition:editionName(r.edition_id)}))).map(r=>[esc(r.student),esc(r.edition),date(r.enrolled_at),pill(r.status,'ok'),button('Ver cuotas','studentfees:'+r.student_id,'secondary small')+' '+button('Comprobante','enrollreceipt:'+r.id,'secondary small')+' '+button('WhatsApp','wa:enrollment:'+r.id,'wa small')]))+'</div>';
 }else if(page==='installments'){
 let rows=list('installments').map(i=>({...i,student:studentOf(i),edition:editionOf(i)}));h=head('Cuotas y cobranzas','Estado de cuenta por alumno y edición. Los cobros parciales actualizan automáticamente los saldos.',canFinance()?button('Cobrar cuota','post:Cuota'):'')+'<div class="metrics">'+metric('Pendiente',money(rows.reduce((s,i)=>s+due(i),0)))+metric('Vencido',money(rows.filter(i=>i.due_date<today()).reduce((s,i)=>s+due(i),0)))+'</div><div class="panel">'+searchBox()+table(['Alumno','Curso / edición','Cuota','Vencimiento','Importe','Pagado','Pendiente','Estado',''],filter(rows).sort((a,b)=>a.due_date.localeCompare(b.due_date)).map(i=>[esc(i.student),esc(i.edition),find('editions',find('enrollments',i.enrollment_id)?.edition_id)?.intensive?'Total intensivo':i.number===0?'Matrícula':i.number,date(i.due_date),money(i.amount),money(paid(i)),money(due(i)),due(i)===0?pill('Pagada','ok'):pill(i.due_date<today()?'Vencida':'Pendiente',i.due_date<today()?'bad':''),installmentActions(i)]))+'</div>';
 }else if(page==='cash'){
 let s=opened();h=head('Caja y movimientos','Registrá cobros, honorarios y gastos. Los movimientos quedan vinculados a su origen.',s?button('Cerrar caja','close','secondary'):button('Abrir caja','open'))+'<div class="metrics">'+metric('Estado',s?'Abierta':'Cerrada')+metric('Efectivo del turno',s?money(cashTotal(s)):'—')+metric('Ingresos del mes',money(income),'positive')+metric('Egresos del mes',money(out),'negative')+'</div><div class="panel"><h2>Registrar operación</h2><div class="actions">'+['Cuota','Honorarios','Gasto fijo','Otro ingreso','Otro gasto'].map(c=>button(c,'post:'+c,'secondary')).join('')+'</div><p class="muted" style="margin-top:12px">'+(s?'Caja abierta.':'Abrí caja para registrar movimientos de hoy. Administración puede cargar históricos.')+'</p></div><div class="panel">'+dateFilter()+searchBox()+movementTable(filter(list('movements').filter(m=>m.date.slice(0,7)===period)))+'</div><div class="panel"><h2>Historial de cajas</h2>'+table(['Apertura','Fondo inicial','Cierre','Esperado','Declarado','Diferencia'],list('cash_sessions').slice().sort((a,b)=>b.opened_at.localeCompare(a.opened_at)).map(s=>[date(s.opened_at),money(s.opening),s.closed_at?date(s.closed_at):pill('Abierta','ok'),s.closed_at?money(s.expected):'—',s.closed_at?money(s.declared):'—',s.closed_at?money(Number(s.declared)-Number(s.expected)):'—']))+'</div>';
 }else if(page==='teacherpay'){
 let rows=filter(list('editions').map(e=>({...e,teacher:name('teachers',e.teacher_id),course:editionName(e.id)})));
 h=head('Pagos a profesores','Distribución de la recaudación real, pagos y saldos por edición.',button('Registrar pago','post:Honorarios'))+
 '<div class="panel"><p class="help">30% docente / 70% instituto por defecto. Cambiá el reparto por edición (también en intensivos). Se calcula sobre matrículas y cuotas efectivamente cobradas, sin anulaciones. Los pagos reales permanecen intactos.</p>'+searchBox()+table(['Profesor / curso','Cobrado','Reparto','Devengado docente','Parte instituto','Pagado','Saldo docente','Acciones'],rows.map(e=>{let t=teacherSummary(e);return [esc(e.teacher)+'<div class="muted">'+esc(e.course)+'</div>',money(t.received),'<b>'+pctText(pctOf(e))+'</b> / '+pctText(100-pctOf(e)),money(t.share),money(t.institute),money(t.paid),t.balance<0?pill('Adelanto '+money(-t.balance),''):'<b>'+money(t.balance)+'</b>',button('Abonar','teacherpay:'+e.id,'small')+(canEdit()?' '+button('Reparto','share:'+e.id,'secondary small'):'')+' '+button('WhatsApp resumen','wa:teacher:'+e.id,'wa small')]}))+'</div><div class="panel"><h2>Historial de pagos a profesores</h2>'+movementTable(list('movements').filter(m=>m.category==='Honorarios'))+'</div>';
 }else if(page==='reports'){
 h=head('Informes','Resultados de caja y contribución por edición. No incluye distribución de gastos generales.',button('Exportar CSV','csv','secondary')+button('Imprimir','print','secondary'))+dateFilter()+'<div class="metrics">'+metric('Ingresos',money(income),'positive')+metric('Egresos',money(out),'negative')+metric('Resultado',money(income-out))+metric('Gastos fijos pagados',money(sum(ms.filter(m=>m.category==='Gasto fijo'))))+'</div><div class="panel"><h2>Resultado directo por edición</h2>'+table(['Edición','Ingresos','Honorarios','Resultado directo'],list('editions').map(e=>{let a=sum(ms.filter(m=>m.edition_id===e.id&&m.direction==='in')),b=sum(ms.filter(m=>m.edition_id===e.id&&m.direction==='out'));return [esc(editionName(e.id)),money(a),money(b),money(a-b)]}))+'</div><div class="panel"><h2>Totales por medio de pago</h2>'+table(['Medio','Ingresos','Egresos'],methods.map(m=>[esc(m),money(sum(ms.filter(x=>x.method===m&&x.direction==='in'))),money(sum(ms.filter(x=>x.method===m&&x.direction==='out')))]))+'</div>';
 }
 $('#content').innerHTML=h;
 document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>act(b.dataset.action));
 if($('#search'))$('#search').oninput=e=>{search=e.target.value;view();let i=$('#search');i.focus();i.setSelectionRange(search.length,search.length)};
 if($('#period'))$('#period').onchange=e=>{period=e.target.value;view()};
}
function field([key,label,type='text',required=0],r={}){
 let v=r[key]??(type==='pct'?30:type==='bool'?true:type==='num'?0:type==='date'?today():key==='installments'?1:key==='due_day'?1:'');
 let opts=type.startsWith('ref:')?list(type.slice(4)).filter(x=>x.active!==false||x.id===v).map(x=>[x.id,x.name]):type.startsWith('select:')?type.slice(7).split('|').map(x=>[x,x]):type==='bool'?[[true,'Sí'],[false,'No']]:null;
 if(opts)return '<div class="field"><label for="f_'+key+'">'+esc(label)+'</label><select id="f_'+key+'" name="'+key+'" '+(required?'required':'')+'>'+(type.startsWith('ref:')?'<option value="">Seleccioná…</option>':'')+opts.map(([id,n])=>'<option value="'+esc(id)+'" '+(String(id)===String(v)?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></div>';
 if(type==='textarea')return '<div class="field span2"><label for="f_'+key+'">'+esc(label)+'</label><textarea id="f_'+key+'" name="'+key+'" rows="3">'+esc(v)+'</textarea></div>';
 return '<div class="field"><label for="f_'+key+'">'+esc(label)+'</label><input id="f_'+key+'" name="'+key+'" type="'+(['num','int','pct'].includes(type)?'number':type)+'" '+(type==='password'?'autocomplete="new-password" ':'')+(type==='pct'?'min="0" max="100" step="0.01"':type==='num'?'min="0" step="0.01"':type==='int'?'min="1" step="1"':'')+' value="'+esc(v)+'" '+(required?'required':'')+'></div>';
}
function modal(title,fields,handler,defaults={},extra=''){
 dialog.innerHTML='<div class="modal-head"><h2>'+esc(title)+'</h2><button class="secondary small" id="cancel-x">Cerrar</button></div><form id="modal-form"><div class="form-grid">'+fields.map(f=>field(f,defaults)).join('')+'</div>'+extra+'<div id="modal-error"></div><div class="modal-actions"><button class="secondary" type="button" id="cancel">Cancelar</button><button type="submit">Confirmar</button></div></form>';
 if(!dialog.open)dialog.showModal();
 $('#cancel').onclick=$('#cancel-x').onclick=()=>{if(!busy)dialog.close()};
 $('#modal-form').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;let btn=e.target.querySelector('[type=submit]');btn.disabled=true;btn.textContent='Guardando…';try{let raw=new FormData(e.target), values={};fields.forEach(([k,,t='text',required])=>{let v=raw.get(k);values[k]=t==='bool'?v==='true':v===''&&!required?null:['num','int','pct'].includes(t)?Number(v):(t==='password'?String(v??''):String(v??'').trim())});let outcome=await handler(values);dialog.close();try{await load();render();notify('Operación registrada correctamente.');if(outcome?.receiptId)receipt(outcome.receiptId);if(outcome?.enrollmentId)enrollmentReceipt(outcome.enrollmentId);}catch(err){notify('Guardado, pero no se pudo actualizar: '+err.message)}}catch(err){if($('#modal-error'))$('#modal-error').innerHTML='<div class="error">'+esc(err.message)+'</div>'}finally{busy=false;btn.disabled=false;btn.textContent='Confirmar'}};
}
const options=(key,label,values,selected='',required=true)=>'<div class="field span2"><label for="f_'+key+'">'+esc(label)+'</label><select id="f_'+key+'" name="'+key+'" '+(required?'required':'')+'><option value="">Seleccioná…</option>'+values.map(([id,n])=>'<option value="'+esc(id)+'" '+(id===selected?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></div>';
function specialModal(title,fields,handler,defaults,extra,bind){
 modal(title,fields,async vals=>{let f=new FormData($('#modal-form'));return handler(vals,f)},defaults,extra);if(bind)bind();
}
function post(category,id){
 if(!canFinance())return;
 if(!opened()&&!isAdmin())return notify('Primero abrí la caja.');
 let fields=[['amount','Importe','num',1],['method','Medio de pago','select:'+methods.join('|'),1],['date','Fecha','date',1],['description','Concepto / referencia','text',1]], defaults={amount:0,method:'Efectivo',date:today(),description:category};
 if(isAdmin())fields.push(['historical','Carga histórica sin caja','bool']);defaults.historical=!opened();
 let extra='', selected=id||'';
 if(category==='Cuota'){let rows=list('installments').filter(i=>due(i)>0);if(!rows.length)return notify('No hay cuotas pendientes. Primero inscribí alumnos.');extra=options('target','Cuota pendiente',rows.map(i=>[i.id,studentOf(i)+' · '+editionOf(i)+' · '+(find('editions',find('enrollments',i.enrollment_id)?.edition_id)?.intensive?'Abono intensivo':i.number===0?'Matrícula':'Cuota '+i.number)+' · Saldo '+money(due(i))]),selected);if(id){let i=find('installments',id);defaults.amount=due(i);defaults.description=studentOf(i)+' · '+editionOf(i)+' · '+(find('editions',find('enrollments',i.enrollment_id)?.edition_id)?.intensive?'Abono intensivo':i.number===0?'Matrícula':'Cuota '+i.number)}}
 if(category==='Honorarios'){if(!list('editions').length)return notify('Creá una edición y asignale un profesor primero.');extra=options('target','Profesor / edición',list('editions').map(e=>[e.id,name('teachers',e.teacher_id)+' · '+editionName(e.id)+' · Saldo '+money(Math.max(0,teacherSummary(e).balance))]),selected);if(id){let e=find('editions',id);defaults.amount=Math.max(0,teacherSummary(e).balance);defaults.description='Honorarios · '+name('teachers',e.teacher_id)+' · '+editionName(e.id)}}
 if(category==='Gasto fijo'){if(!list('expenses').length)return notify('Primero configurá un gasto fijo.');extra=options('target','Gasto fijo',list('expenses').map(e=>[e.id,e.name+' · '+money(e.amount)]))+'<div class="field"><label>Período al que corresponde</label><input name="period" type="month" required value="'+esc(period)+'"></div>'}
 let requestId=crypto.randomUUID();
 specialModal(category==='Cuota'?'Registrar cobro':category==='Honorarios'?'Registrar pago docente':'Registrar '+category.toLowerCase(),fields,async(v,f)=>{
 if(v.amount<=0)throw Error('El importe debe ser mayor que cero.');
 let target=f.get('target');let mid=await rpc('post',{p_request:requestId,p_category:category,p_description:v.description,p_amount:v.amount,p_method:v.method,p_date:v.date,p_installment:category==='Cuota'?target:null,p_edition:category==='Honorarios'?target:null,p_expense:category==='Gasto fijo'?target:null,p_period:category==='Gasto fijo'?f.get('period'):null,p_historical:Boolean(v.historical)});return {receiptId:mid};
 },defaults,extra+(!opened()?'<p class="help">Sin caja abierta: solo se permite carga histórica por administración.</p>':''),()=>{
 let target=$('#f_target');if(target)target.onchange=()=>{let x=target.value;if(category==='Cuota'){let i=find('installments',x);if(i){$('#f_amount').value=due(i);$('#f_description').value=studentOf(i)+' · '+editionOf(i)+' · '+(find('editions',find('enrollments',i.enrollment_id)?.edition_id)?.intensive?'Abono intensivo':i.number===0?'Matrícula':'Cuota '+i.number)}}else if(category==='Honorarios'){let e=find('editions',x);if(e){$('#f_amount').value=Math.max(0,teacherSummary(e).balance);$('#f_description').value='Honorarios · '+name('teachers',e.teacher_id)+' · '+editionName(x)}}else{let e=find('expenses',x);if(e){$('#f_amount').value=e.amount;$('#f_description').value=e.name}}};
 });
}
function installmentLabel(i){
 const e=find('editions',find('enrollments',i.enrollment_id)?.edition_id);
 return e?.intensive?'Abono intensivo':i.number===0?'Matrícula':'Cuota '+i.number;
}
function installmentActions(i){
 const pending=due(i)>0;
 const last=activeMoves().filter(m=>m.installment_id===i.id).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)))[0];
 let out=canFinance()&&pending?button(i.due_date>today()?'Adelantar':'Cobrar','collect:'+i.id,'small')+' '+button('Mixto','mix:'+i.id,'secondary small'):'';
 if(last)out+=' '+button('Historial de pagos','paymenthistory:'+i.id,'secondary small')+' '+button('WhatsApp último pago','wa:payment:'+last.id,'wa small');
 if(pending&&i.due_date<today())out+=' '+button('Avisar vencimiento','wa:overdue:'+i.id,'wa small');
 return out||'—';
}
const docText=(title,lines)=>['*INSTITUTO JLOPEZ*','*'+title+'*',...lines,'','Comprobante administrativo / información de gestión.','Gracias por confiar en nosotros.'].join('\n');
function enrollmentDocument(id){
 let r=find('enrollments',id),e=r&&find('editions',r.edition_id),contact=r&&find('students',r.student_id);
 if(!r||!e||!contact)return null;
 let bills=list('installments').filter(i=>i.enrollment_id===id).sort((a,b)=>a.due_date.localeCompare(b.due_date)),total=bills.reduce((n,i)=>n+cents(i.amount),0)/100;
 let title='Comprobante de inscripción';
 let lines=['Alumno: '+contact.name,'Curso: '+editionName(e.id),'Inscripción: '+date(r.enrolled_at),'Estado: '+r.status,'Inicio: '+date(e.start_date)];
 if(e.intensive)lines.push('Días: '+(e.intensive_days||[]).map(date).join(', '));
 if(e.schedule)lines.push('Horarios: '+e.schedule);
 if(e.intensive){lines.push('Precio original: '+money(r.original_price??e.fee),'Bonificación: '+pctText(r.discount_pct||0),'Total final: '+money(r.final_price??total));}
 else {lines.push('Matrícula: '+money(bills.filter(i=>i.number===0).reduce((s,i)=>s+Number(i.amount),0)));let regular=bills.filter(i=>i.number>0);lines.push('Cuotas generadas: '+regular.length,'Total de inscripción y cuotas: '+money(total));}
 if(bills.length)lines.push('Primer vencimiento: '+date(bills[0].due_date));
 lines.push('Referencia: '+r.id);
 return {title,contact,lines,text:docText(title,lines)};
}
function paymentDocument(id){
 let m=find('movements',id);if(!m)return null;
 let rows=m.payment_group?list('movements').filter(x=>x.payment_group===m.payment_group):[m], confirmed=rows.filter(x=>!x.voided_at);
 let amount=sum(confirmed),allVoided=!confirmed.length,partiallyVoided=confirmed.length<rows.length&&!allVoided;
 let i=m.installment_id&&find('installments',m.installment_id),r=i&&find('enrollments',i.enrollment_id);
 let e=find('editions',m.edition_id||r?.edition_id);
 let contact=m.category==='Cuota'&&r?find('students',r.student_id):m.category==='Honorarios'&&e?find('teachers',m.teacher_recipient_id||e.teacher_id):null;
 let title=m.category==='Honorarios'?'Comprobante de pago a profesor':i?(m.date<i.due_date?'Comprobante de adelanto':'Comprobante de pago'):'Comprobante de movimiento';
 let lines=[];
 if(contact)lines.push((m.category==='Honorarios'?'Profesor: ':'Alumno: ')+contact.name);
 if(e)lines.push('Curso: '+editionName(e.id));
 if(i)lines.push('Concepto: '+installmentLabel(i),'Vencimiento: '+date(i.due_date));
 else lines.push('Concepto: '+m.description);
 lines.push('Fecha del pago: '+date(m.date));
 if(rows.length>1){lines.push('Medios: '+rows.map(x=>x.method+' '+money(x.amount)+(x.voided_at?' (anulado)':'')).join(' / '));}
 else lines.push('Medio: '+m.method);
 if(allVoided)lines.push('Importe original anulado: '+money(sum(rows)));
 lines.push('Importe confirmado: '+money(amount),'Estado: '+(allVoided?'ANULADO':partiallyVoided?'Parcialmente anulado':'Confirmado'));
 if(i)lines.push('Saldo pendiente actual (al '+date(today())+'): '+money(due(i)));
 lines.push('Referencia: '+(m.payment_group||m.id));
 if(allVoided)contact=null;
 return {title,contact,lines,text:docText(title,lines),warning:m.category==='Honorarios'&&!m.teacher_recipient_id?'Pago anterior a la actualización: verificá que el profesor actual de la edición sea el destinatario correcto.':''};
}
function overdueDocument(id){
 let i=find('installments',id),r=i&&find('enrollments',i.enrollment_id),contact=r&&find('students',r.student_id);
 if(!i||!contact||due(i)<=0||i.due_date>=today())return notify('La cuota ya no figura vencida.');
 let title='Recordatorio de cuota vencida';
 let lines=['Hola '+contact.name+', esperamos que estés muy bien.','Te recordamos que registramos un saldo pendiente.','Curso: '+editionOf(i),'Concepto: '+installmentLabel(i),'Vencimiento: '+date(i.due_date),'Saldo pendiente al '+date(today())+': '+money(due(i)),'Si ya realizaste el pago, por favor envianos el comprobante. ¡Muchas gracias!'];
 return {title,contact,lines,text:docText(title,lines)};
}
function teacherDocument(id){
 let e=find('editions',id),contact=e&&find('teachers',e.teacher_id);if(!contact)return null;
 let t=teacherSummary(e),title='Resumen de liquidación docente';
 let lines=['Profesor: '+contact.name,'Curso: '+editionName(e.id),'Al '+date(today()),'Recaudación confirmada: '+money(t.received),'Participación docente: '+pctText(pctOf(e))+' ('+money(t.share)+')','Participación instituto: '+pctText(100-pctOf(e))+' ('+money(t.institute)+')','Total abonado: '+money(t.paid),t.balance<0?'Adelanto neto: '+money(-t.balance):'Saldo a abonar: '+money(t.balance)];
 return {title,contact,lines,text:docText(title,lines)};
}
// Para celulares argentinos, 10 dígitos nacionales -> +54 9.
function suggestedPhone(value){
 let raw=String(value||'').trim(),d=raw.replace(/\D/g,'');
 if(raw.startsWith('+'))return '+'+d;
 if(d.startsWith('00'))return '+'+d.slice(2);
 if(d.length===10)return '+549'+d;
 if(d.length===11&&d.startsWith('0'))return '+549'+d.slice(1);
 if(d.startsWith('54')&&[12,13].includes(d.length))return '+'+d;
 return raw;
}
function whatsapp(item){
 if(!item?.contact)return notify('No hay un destinatario asociado a este comprobante.');
 dialog.innerHTML='<div class="modal-head"><h2>Enviar por WhatsApp</h2><button class="secondary small" id="wa-close">Cerrar</button></div><p>Destinatario: <b>'+esc(item.contact.name)+'</b></p>'+(item.warning?'<p class="help">'+esc(item.warning)+'</p>':'')+'<form id="wa-form"><div class="field"><label for="wa-phone">Número de WhatsApp (formato internacional)</label><input id="wa-phone" type="tel" required value="'+esc(suggestedPhone(item.contact.phone))+'" placeholder="+54 9 ..."><p class="muted">Confirmá el número antes de abrir el chat. Para celulares argentinos: +54 9, código de área y número sin 15.</p></div><div class="field"><label for="wa-text">Mensaje (podés editarlo)</label><textarea id="wa-text" rows="12" required>'+esc(item.text)+'</textarea></div><div id="wa-error"></div><div class="modal-actions"><button class="wa" type="submit">Abrir WhatsApp</button></div></form>';
 if(!dialog.open)dialog.showModal();
 $('#wa-close').onclick=()=>dialog.close();
 $('#wa-form').onsubmit=ev=>{ev.preventDefault();let raw=$('#wa-phone').value.trim(),digits=raw.replace(/\D/g,''),msg=$('#wa-text').value.trim();
  if(!raw.startsWith('+')||!/^[1-9]\d{7,14}$/.test(digits)||!/^\+[\d\s()-]+$/.test(raw)||!msg){$('#wa-error').textContent='Ingresá un número internacional válido y un mensaje.';return;}
  let url='https://wa.me/'+digits+'?text='+encodeURIComponent(msg);
  let link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.click();
 };
}
function showDocument(item){
 if(!item)return notify('Comprobante no disponible.');
 dialog.innerHTML='<div class="modal-head"><h2>'+esc(item.title)+'</h2><button class="secondary small" id="close-receipt">Cerrar</button></div><div id="receipt" class="receipt-card"><h1>Instituto JLOPEZ</h1><p>Comprobante administrativo · No fiscal</p><hr><h2>'+esc(item.title)+'</h2>'+item.lines.map(x=>'<p>'+esc(x)+'</p>').join('')+'</div><div class="actions"><button id="print-receipt">Imprimir</button>'+(item.contact?'<button id="wa-receipt" class="wa">Enviar por WhatsApp</button>':'')+'</div>';
 if(!dialog.open)dialog.showModal();$('#close-receipt').onclick=()=>dialog.close();
 if(item.contact)$('#wa-receipt').onclick=()=>whatsapp(item);
 $('#print-receipt').onclick=()=>{let win=window.open('','_blank');if(!win)return notify('Habilitá ventanas emergentes para imprimir.');win.document.write('<!doctype html><html lang="es"><title>Comprobante JLOPEZ</title><body style="font-family:system-ui;padding:30px">'+$('#receipt').innerHTML+'</body></html>');win.document.close();win.focus();win.print()};
}
function receipt(id){showDocument(paymentDocument(id))}
function enrollmentReceipt(id){showDocument(enrollmentDocument(id))}
function paymentHistory(id){
 let i=find('installments',id);if(!i)return;
 let rows=list('movements').filter(m=>m.installment_id===id).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
 let seen=new Set();
 rows=rows.filter(m=>{let k=m.payment_group||m.id;if(seen.has(k))return false;seen.add(k);return true});
 dialog.innerHTML='<div class="modal-head"><h2>Historial · '+esc(installmentLabel(i))+'</h2><button class="secondary small" id="close-history">Cerrar</button></div><p>'+esc(studentOf(i))+' · '+esc(editionOf(i))+' · Saldo '+money(due(i))+'</p>'+table(['Fecha','Pago','Acciones'],rows.map(m=>{let doc=paymentDocument(m.id);return [date(m.date),esc(doc.title)+'<div class="muted">'+esc(doc.lines.find(x=>x.startsWith('Importe confirmado:'))||'')+'</div>',button('Comprobante','receipt:'+m.id,'secondary small')+(doc.contact?' '+button('WhatsApp','wa:payment:'+m.id,'wa small'):'')]}));
 if(!dialog.open)dialog.showModal();$('#close-history').onclick=()=>dialog.close();
 dialog.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>act(b.dataset.action));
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
  '<div class="metrics">'+metric('Alumnos',String(rows.length))+metric('Total neto',money(total))+metric('Cobrado',money(collected),'positive')+metric('Pendiente',money(Math.max(0,total-collected)))+'</div><div class="panel"><p>'+pill(intensiveStatus(e),e.archived_at?'':'ok')+' · Profesor: '+esc(name('teachers',e.teacher_id))+' · Precio de lista: '+money(e.fee)+'</p>'+searchBox()+table(['Alumno','Precio original','Bonificación','Total','Cobrado','Saldo','Vence','Acciones'],filter(rows.map(r=>({...r,student:name('students',r.student_id)}))).map(r=>{let i=intensiveBill(r),owed=i?due(i):0;return [esc(r.student),money(r.original_price),esc(r.discount_pct)+'%'+(r.discount_reason?'<div class="muted">'+esc(r.discount_reason)+'</div>':''),money(r.final_price),money(i?paid(i):0),money(owed),date(e.start_date),(i?installmentActions(i):'')+' '+button('Comprobante','enrollreceipt:'+r.id,'secondary small')+' '+button('WhatsApp inscripción','wa:enrollment:'+r.id,'wa small')]}))+'</div>';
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
 const fields=[['course','Nombre del curso','text',1],['name','Nombre de edición / grupo','text',1],['teacher_id','Profesor','ref:teachers',1],['schedule','Horarios','text'],['capacity','Cupo máximo (opcional)','int'],['fee','Precio total por alumno','num',1],['teacher_pct','Porcentaje profesor (%)','pct',1],['status','Estado','select:Inscripción|En curso|Finalizada|Cancelada',1]];
 let defaults={...(e||{}),course:e?name('courses',e.course_id):'',name:e?.name||'Edición '+today(),status:e?.status||'Inscripción',fee:e?.fee||0,teacher_fee:e?.teacher_fee||0,teacher_pct:pctOf(e)};
 const extra='<p class="help">El instituto recibe el resto del porcentaje del profesor, calculado sobre cobros reales.</p><div class="panel"><h3>Días de clase</h3><p class="muted">Agregá 2, 3 o más fechas, consecutivas o no.</p><div id="int-days"></div><button class="secondary" type="button" id="add-day" style="margin-top:12px">+ Agregar día</button></div>';
 specialModal(e?'Editar intensivo':'Nuevo curso intensivo',fields,async(v)=>{
  let days=Array.from(document.querySelectorAll('.int-day')).map(x=>x.value);
  if(!days.length||days.some(x=>!x)||new Set(days).size!==days.length)throw Error('Completá las fechas sin repetir.');
  await rpc('intensive_save',{p_id:id,p_course:v.course,p_name:v.name,p_teacher:v.teacher_id,p_days:days,p_schedule:v.schedule,p_capacity:v.capacity,p_price:v.fee,p_teacher_fee:e?.teacher_fee||0,p_teacher_pct:v.teacher_pct,p_status:v.status});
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
  return {enrollmentId:await rpc('enroll_intensive',{p_student:f.get('student'),p_edition:id,p_date:v.enrolled,p_discount:pct,p_reason:reason||null})};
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
  let mids=await rpc('post_mixed',{p_parts:parts,p_description:v.description,p_date:v.date,p_installment:id,p_historical:Boolean(v.historical)});return {receiptId:mids[0]};
 },{date:today(),description:studentOf(i)+' · '+editionOf(i)+' · Abono mixto',historical:!opened()},extra,()=>{
  methods.forEach((m,k)=>$('#mix-'+k).oninput=()=>{$('#mix-total').textContent=money(methods.reduce((n,x,j)=>n+Number($('#mix-'+j).value||0),0))});
 });
}
function act(action){
 let [a,b,c]=action.split(':');
 if(a==='wa'){let item=b==='payment'?paymentDocument(c):b==='enrollment'?enrollmentDocument(c):b==='overdue'?overdueDocument(c):b==='teacher'?teacherDocument(c):null;if(item&&item.contact)whatsapp(item);return}
 if(a==='paymenthistory'){paymentHistory(b);return}
 if(a==='enrollreceipt'){enrollmentReceipt(b);return}
 if(a==='teacherpay'){post('Honorarios',b);return}
 if(a==='share'){let e=find('editions',b);if(!e||!canEdit())return;modal('Distribución · '+editionName(b),[['percentage','Porcentaje para el profesor (%)','pct',1]],v=>operate('teacher_share',{id:b,percentage:v.percentage}),{percentage:pctOf(e)},'<p class="help">El instituto recibe el porcentaje restante. Modifica el cálculo de todo lo cobrado en esta edición, sin alterar ningún movimiento de caja.</p>');return}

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
 if(a==='edit'){let d=defs[b], r=c==='new'?{}:find(b,c);if(!d||!r)return;modal((c==='new'?'Nuevo ':'Editar ')+d.sing,d.fields,async v=>{await save(b,v,c==='new'?null:c)},r,b==='editions'?'<p class="help">Porcentaje del profesor sobre lo efectivamente cobrado. El instituto recibe el resto; cambiarlo recalcula el reparto de la edición.</p>':'');return}
 if(a==='enroll'){
 if(!list('students').some(s=>s.active)||!list('editions').some(e=>!e.intensive&&!e.archived_at&&['Inscripción','En curso'].includes(e.status)))return notify('Primero cargá alumnos y una edición disponible.');
 let extra=options('student','Alumno',list('students').filter(s=>s.active).map(s=>[s.id,s.name]))+options('edition','Edición',list('editions').filter(e=>!e.intensive&&!e.archived_at&&['Inscripción','En curso'].includes(e.status)).map(e=>[e.id,editionName(e.id)+' · '+e.installments+' × '+money(e.fee)]));
 specialModal('Nueva inscripción',[['enrolled','Fecha de inscripción','date',1],['due','Vencimiento primera cuota','date',1]],async(v,f)=>({enrollmentId:await rpc('enroll',{p_student:f.get('student'),p_edition:f.get('edition'),p_date:v.enrolled,p_due:v.due})}),{},extra);return;
 }
 if(a==='studentfees'){page='installments';search=name('students',b);render();return}
 if(a==='collect'){post('Cuota',b);return}
 if(a==='post'){post(b);return}
 if(a==='open'){modal('Abrir caja',[['opening','Efectivo inicial','num',1]],v=>rpc('open',{p_opening:v.opening}));return}
 if(a==='close'){let s=opened();if(!s)return;modal('Cerrar caja',[['declared','Efectivo contado','num',1],['notes','Observaciones','textarea']],v=>rpc('close',{p_id:s.id,p_declared:v.declared,p_notes:v.notes}),{declared:cashTotal(s)},'<p class="help">Efectivo esperado: '+money(cashTotal(s))+' (no incluye transferencias ni tarjetas).</p>');return}
 if(a==='void'){modal('Anular movimiento',[['reason','Motivo de anulación','textarea',1]],v=>rpc('void',{p_id:b,p_reason:v.reason}),{},'<p class="help">Se conservará el historial y se recalcularán los saldos. No se borrará el registro.</p>');return}
 if(a==='receipt'){receipt(b);return}if(a==='csv'){csv();return}if(a==='print'){window.print();return}
}
(async()=>{if(!session)return login();try{await load();render()}catch(err){clearSession();login(err.message)}})();
