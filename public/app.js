'use strict';
const VERSION='1.8';
const $=s=>document.querySelector(s), app=$('#app'), dialog=$('#dialog');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>Number(v||0).toLocaleString('es-AR',{style:'currency',currency:'ARS'});
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const date=v=>v?String(v).slice(0,10).split('-').reverse().join('/'):'—';
const methods=['Efectivo','Transferencia','Débito','Crédito','Mercado Pago','Otro'];
const methodLabel=m=>({Efectivo:'Contado (efectivo)',Débito:'Tarjeta de débito',Crédito:'Tarjeta de crédito'}[m]||m);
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
const paid=i=>sumPrincipal(activeMoves().filter(m=>m.installment_id===i.id)), due=i=>!activeBill(i)?0:Math.max(0,Math.round((Number(i.amount)-paid(i))*100)/100);
const studentOf=i=>name('students',find('enrollments',i.enrollment_id)?.student_id);
const editionOf=i=>editionName(find('enrollments',i.enrollment_id)?.edition_id);
const cents=v=>Math.round(Number(v||0)*100);
const pctOf=e=>Number(e?.teacher_pct??30);
const pctText=v=>Number(v).toLocaleString('es-AR',{maximumFractionDigits:2})+'%';
function teacherSummary(e){
 const received=sumPrincipal(activeMoves().filter(m=>m.edition_id===e.id&&m.category==='Cuota'&&m.direction==='in'));
 const registration=sumPrincipal(activeMoves().filter(m=>m.edition_id===e.id&&m.category==='Inscripción'&&m.direction==='in'));
 const surcharge=surchargeSum(activeMoves().filter(m=>m.edition_id===e.id&&m.direction==='in'));
 const share=Math.round(cents(received)*Math.round(pctOf(e)*100)/10000)/100;
 const paidOut=sum(activeMoves().filter(m=>m.edition_id===e.id&&m.category==='Honorarios'&&m.direction==='out'));
 return {received,registration,surcharge,share,institute:(cents(received)-cents(share))/100,paid:paidOut,balance:(cents(share)-cents(paidOut))/100};
}
const opened=()=>list('cash_sessions').find(s=>!s.closed_at);
function cashTotal(s){let ms=activeMoves().filter(m=>m.cash_session_id===s.id&&m.method==='Efectivo');return Math.round((Number(s.opening)+sum(ms.filter(m=>m.direction==='in'))-sum(ms.filter(m=>m.direction==='out')))*100)/100}
async function load(){
 user=await operate('me');data={};if(!user?.active)throw Error('Tu usuario existe, pero aún no está habilitado. Pedile al administrador que active tu perfil.');
 let version;try{version=await operate('version')}catch(err){if(!session)throw err;throw Error('No se pudo verificar la versión de la base. Revisá la conexión y que hayas ejecutado 08_ACTUALIZACION_V18.sql en Supabase.')}
 if(version!==VERSION)throw Error('La web y la base no coinciden. Ejecutá 08_ACTUALIZACION_V18.sql y actualizá la página.');
 if(canAcademic())await rpc('archive_expired_v18',{});
 let ts=['users'];if(canAcademic())ts.push('students','teachers','courses','editions','enrollments','installments','card_plans');if(canFinance())ts.push('expenses','cash_sessions','movements');else if(canAcademic())ts.push('movements');
 await Promise.all(ts.map(async t=>{data[t]=await read(t)}));
}
async function signIn(username,password){
 const normalized=String(username||'').trim().toLowerCase();
 if(!/^[a-z0-9][a-z0-9._-]{0,39}$/.test(normalized))throw Error('Ingresá un nombre de usuario válido.');
 return db('instituto_login',{p_username:normalized,p_password:password});
}
async function manageUser(body){return operate('user',body)}
function login(message=''){
 app.innerHTML='<main class="login"><section class="hero">'+brand()+'<div><h1>Todo tu instituto.<br>En un solo lugar.</h1><p>Administración académica, cobranzas, docentes y caja.</p></div><small>ACCESO PRIVADO · INSTITUTO JLOPEZ · v1.8</small></section><section class="login-form"><span class="tag">PORTAL ADMINISTRATIVO</span><h1 style="margin-top:20px">Iniciar sesión</h1><p>Ingresá con tu usuario y contraseña.</p><form id="login"><div class="field"><label for="username">Usuario</label><input id="username" required type="text" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Ej.: admin"></div><div class="field"><label>Contraseña</label><input required type="password" name="password" autocomplete="current-password"></div><div id="err">'+(message?'<p class="error">'+esc(message)+'</p>':'')+'</div><button style="width:100%">Ingresar</button></form><p class="muted" style="margin-top:15px">Los datos se almacenan en tu proyecto de Supabase.</p></section></main>';
 $('#login').onsubmit=async e=>{e.preventDefault();let b=e.target.querySelector('button');b.disabled=true;b.textContent='Ingresando…';try{let f=new FormData(e.target);storeSession(await signIn(f.get('username'),f.get('password')));await load();render()}catch(err){clearSession();login(err.message)}finally{b.disabled=false}};
}
const nav=[['inicio','▦','Panel principal'],['enrollments','♙','Inscripciones y alumnos'],['courses','▤','Cursos'],['editions','▣','Ediciones'],['teachers','♧','Profesores'],['installments','$','Cuotas'],['cash','▰','Caja'],['teacherpay','◈','Pagos a profesores'],['expenses','▥','Gastos fijos'],['reports','▥','Informes'],['users','⚙','Usuarios'],['settings','⚙','Configuración']];
function allowed(p){return p==='inicio'||(['students','courses','intensives','editions','teachers','enrollments','installments'].includes(p)&&canAcademic())||(['cash','teacherpay','expenses','reports'].includes(p)&&canFinance())||(['users','settings'].includes(p)&&isAdmin())}
function render(){
 if(!allowed(page))page='inicio';
 app.innerHTML='<div class="shell"><aside class="side">'+brand()+'<nav class="nav">'+nav.filter(n=>allowed(n[0])).map(n=>'<button class="'+(page===n[0]||page==='intensives'&&n[0]==='courses'?'on':'')+'" data-nav="'+n[0]+'"><span>'+n[1]+'</span>'+n[2]+'</button>').join('')+'</nav><footer>Instituto JLOPEZ<br><span class="muted" style="color:#afc2df">Gestión académica y financiera · v1.8</span></footer></aside><main class="main"><header class="top"><button class="secondary mobile-menu" id="menu">☰</button><div><b>'+esc(page==='intensives'?'Cursos intensivos':nav.find(n=>n[0]===page)?.[2])+'</b><div class="muted">'+date(today())+'</div></div><div class="statusline"><span class="tag">'+esc(user.name)+' · '+esc(user.role)+'</span><span class="tag">v1.8</span><button class="secondary small" id="install-app">Instalar app</button><button class="secondary small" id="reload">Actualizar</button><button class="secondary small" id="logout">Salir</button></div></header><div class="content" id="content"></div></main></div>';
 document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{page=b.dataset.nav;search='';render()});$('#menu').onclick=()=>$('.side').classList.toggle('open');$('#reload').onclick=async()=>{try{await load();render();notify('Actualizado')}catch(e){notify(e.message)}};$('#logout').onclick=async()=>{try{await operate('logout')}catch{}clearSession();login()};
 $('#install-app').onclick=installApp;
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
function movementTable(ms){return table(['Fecha','Concepto','Medio','Importe','Estado',''],ms.slice().sort((a,b)=>b.date.localeCompare(a.date)||String(b.created_at).localeCompare(String(a.created_at))).map(m=>[date(m.date),movementConcept(m),movementMedium(m),'<b class="'+(m.direction==='in'?'positive':'negative')+'">'+(m.direction==='in'?'+':'−')+money(m.amount)+'</b>',m.voided_at?pill('Anulado','bad')+'<div class="muted">'+esc(m.void_reason)+'</div>':pill('Confirmado','ok'),button('Comprobante','receipt:'+m.id,'secondary small')+(!m.voided_at&&['Cuota','Inscripción','Honorarios'].includes(m.category)?' '+button('WhatsApp','wa:payment:'+m.id,'wa small'):'')+(isAdmin()&&!m.voided_at&&!find('installments',m.installment_id)?.replaced_by&&(!m.cash_session_id||opened()?.id===m.cash_session_id)?' '+button('Anular','void:'+m.id,'danger small'):'')]))}
const turnOptions='select:Sin definir|Mañana|Tarde|Noche|Otro';
const defs={
 students:{title:'Alumnos',sing:'alumno',sub:'Fichas, datos de contacto y estado.',fields:[['name','Nombre y apellido','text',1],['dni','DNI'],['phone','Teléfono / WhatsApp'],['email','Correo','email'],['address','Domicilio'],['birth_date','Fecha de nacimiento','date'],['notes','Observaciones','textarea'],['active','Activo','bool']],cols:['Alumno','DNI','Teléfono','Estado'],row:r=>[esc(r.name),esc(r.dni),esc(r.phone),pill(r.active?'Activo':'Inactivo',r.active?'ok':'bad')]},
 teachers:{title:'Profesores',sing:'profesor',sub:'Docentes y especialidades.',fields:[['name','Nombre y apellido','text',1],['dni','DNI'],['phone','Teléfono / WhatsApp'],['email','Correo','email'],['specialty','Especialidad'],['default_teacher_pct','Porcentaje profesor (%)','pct',1],['notes','Observaciones','textarea'],['active','Activo','bool']],cols:['Profesor','Especialidad','Teléfono','Profesor / Instituto','Estado'],row:r=>[esc(r.name),esc(r.specialty),esc(r.phone),pctText(r.default_teacher_pct??30)+' / '+pctText(100-(r.default_teacher_pct??30)),pill(r.active?'Activo':'Inactivo',r.active?'ok':'bad')]},
 courses:{title:'Cursos',sing:'curso',sub:'Catálogo general de cursos presenciales.',fields:[['name','Nombre del curso','text',1],['description','Descripción','textarea'],['active','Activo','bool']],cols:['Curso','Descripción','Estado'],row:r=>[esc(r.name),esc(r.description),pill(r.active?'Activo':'Inactivo',r.active?'ok':'bad')]},
 editions:{title:'Ediciones',sing:'edición',sub:'Comisiones, fechas, valores y docentes por edición.',fields:[['course_id','Curso','ref:courses',1],['teacher_id','Profesor','ref:teachers',1],['name','Nombre de edición','text',1],['start_date','Fecha de inicio','date',1],['duration_months','Duración (meses)','int',1],['end_date','Fecha de finalización (opcional)','date'],['schedule','Días y horarios'],['turn','Turno',turnOptions],['capacity','Cupo','int'],['status','Estado','select:Inscripción|En curso|Finalizada|Cancelada',1],['enrollment_fee','Valor de inscripción ($)','num',1],['course_total','Valor total del curso ($) · sin inscripción','num',1],['installments','Cantidad de cuotas','int',1],['teacher_pct','Porcentaje profesor (%)','pct',1]],cols:['Curso / edición','Profesor','Inicio','Turno','Inscripción','Cuotas','Total del curso','Estado'],row:r=>[esc(editionName(r.id)),esc(name('teachers',r.teacher_id)),date(r.start_date),esc(r.turn||'—'),money(registrationPrice(r)),esc(r.installments)+' × aprox. '+money(courseTotal(r)/r.installments),money(courseTotal(r)),pill(r.status,r.status==='En curso'?'ok':'')+'<div class="muted">Docente '+pctText(pctOf(r))+'</div>']},
 expenses:{title:'Gastos fijos',sing:'gasto fijo',sub:'Configuración mensual y registro de pagos desde caja.',fields:[['name','Concepto','text',1],['amount','Importe mensual previsto','num',1],['due_day','Día de vencimiento (1–31)','int',1],['active','Activo','bool']],cols:['Concepto','Importe previsto','Vencimiento','Pagado en el mes','Saldo previsto'],row:r=>{let paid=sum(activeMoves().filter(m=>m.expense_id===r.id&&m.period===period));return [esc(r.name),money(r.amount),esc(r.due_day),money(paid),money(Math.max(0,Number(r.amount)-paid))]}},
 users:{title:'Usuarios',sing:'usuario',sub:'Creá usuarios y contraseñas directamente desde el sistema.',fields:[['name','Nombre','text',1],['role','Rol','select:admin|secretaria|caja|consulta',1],['active','Activo','bool']],cols:['Nombre','Usuario','Rol','Estado'],row:r=>[esc(r.name),esc(r.username||(r.id===user.id&&r.role==='admin'?'admin':'Sin alias')),esc(r.role),pill(r.active?'Habilitado':'Pendiente','ok')]}
};
function view(){
 let h='', ms=activeMoves().filter(m=>m.date.slice(0,7)===period), income=sum(ms.filter(m=>m.direction==='in')), out=sum(ms.filter(m=>m.direction==='out'));
 if(page==='inicio'){
 h=head('Panel principal','Resumen actualizado del Instituto JLOPEZ.',(canEdit()?button('Nueva inscripción','enroll'):'')+(canFinance()?button('Ir a caja','go:cash','secondary'):''))+'<div class="metrics">'+(canAcademic()?metric('Alumnos activos',new Set(list('enrollments').filter(r=>r.status==='Activa'&&!isArchived(find('editions',r.edition_id))).map(r=>r.student_id)).size)+metric('Ediciones activas',list('editions').filter(r=>['En curso','Inscripción'].includes(r.status)).length):'')+(canFinance()?metric('Ingresos del mes',money(income),'positive')+metric('Egresos del mes',money(out),'negative'):'')+'</div>';
 if(canFinance())h+='<div class="panels"><section class="panel"><h2>Resultado de movimientos del mes</h2><h1>'+money(income-out)+'</h1><p>Ingresos</p><div class="bartrack"><span style="width:'+Math.round(100*income/Math.max(1,income,out))+'%"></span></div><p style="margin-top:15px">Egresos</p><div class="bartrack out"><span style="width:'+Math.round(100*out/Math.max(1,income,out))+'%"></span></div></section><section class="panel"><h2>Caja principal</h2>'+pill(opened()?'Abierta':'Cerrada',opened()?'ok':'bad')+'<h1 style="margin-top:12px">'+(opened()?money(cashTotal(opened())):'—')+'</h1><p>Efectivo disponible en el turno.</p>'+button('Gestionar caja','go:cash')+'</section></div><div class="panel"><h2>Últimos movimientos</h2>'+movementTable(list('movements').slice().sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))).slice(0,6))+'</div>';
 }else if(page==='settings'){h=configurationView();
 }else if(page==='intensives'){h=intensiveView();
 }else if(page==='editions'){h=editionView();
 }else if(defs[page]){
 let d=defs[page], edit=page==='expenses'?canFinance():page==='users'?isAdmin():canEdit();
 h=head(d.title,d.sub,(page==='courses'?button('CURSOS INTENSIVOS','go:intensives','secondary'):'')+(edit?(page==='users'?button('Nuevo usuario','newuser'):button((page==='editions'?'Nueva ':'Nuevo ')+d.sing,'edit:'+page+':new')):''))+'<div class="panel">'+(page==='expenses'?dateFilter():'')+searchBox()+table([...d.cols,'Acciones'],filter(list(page).filter(r=>page!=='editions'||!r.intensive)).map(r=>[...d.row(r),edit&&(page!=='users'||r.id!==user.id)?button('Editar','edit:'+page+':'+r.id,'secondary small')+(page==='users'?' '+button('Contraseña','userpass:'+r.id,'secondary small'):''):page==='users'&&isAdmin()?button('Contraseña','userpass:'+r.id,'secondary small'):'—']))+'</div>';
 }else if(page==='enrollments'||page==='students'){h=enrollmentView();
 }else if(page==='installments'){
 let rows=list('installments').map(i=>({...i,student:studentOf(i),edition:editionOf(i)}));h=head('Cuotas y cobranzas','Estado de cuenta por alumno y edición. Los cobros parciales actualizan automáticamente los saldos.',canFinance()?button('Cobrar inscripción','collectkind:inscription','secondary')+button('Cobrar cuota','collectkind:bill')+button('Cobrar curso','collectkind:course','secondary'):'')+'<div class="metrics">'+metric('Inscripción pendiente',money(rows.filter(i=>i.number===0).reduce((s,i)=>s+due(i),0)))+metric('Curso pendiente',money(rows.filter(i=>i.number!==0).reduce((s,i)=>s+due(i),0)))+metric('Cuotas de curso vencidas',money(rows.filter(i=>i.number!==0&&i.due_date<today()).reduce((s,i)=>s+due(i),0)))+'</div><div class="panel">'+searchBox()+table(['Alumno','Curso / edición','Cuota','Vencimiento','Importe','Pagado','Pendiente','Estado',''],filter(rows).sort((a,b)=>a.due_date.localeCompare(b.due_date)).map(i=>[esc(i.student),esc(i.edition),esc(installmentLabel(i)),date(i.due_date),money(i.amount),money(paid(i)),money(due(i)),billStatus(i),installmentActions(i)]))+'</div>';
 }else if(page==='cash'){
 let s=opened();h=head('Caja y movimientos','Registrá cobros, honorarios y gastos. Los movimientos quedan vinculados a su origen.',s?button('Cerrar caja','close','secondary'):button('Abrir caja','open'))+'<div class="metrics">'+metric('Estado',s?'Abierta':'Cerrada')+metric('Efectivo del turno',s?money(cashTotal(s)):'—')+metric('Ingresos del mes',money(income),'positive')+metric('Egresos del mes',money(out),'negative')+'</div>'+collectionMetrics(ms)+'<div class="panel"><h2>Registrar operación</h2><div class="actions">'+button('Cobrar inscripción','collectkind:inscription','secondary')+button('Cobrar cuota','collectkind:bill','secondary')+button('Cobrar curso / adelanto','collectkind:course','secondary')+['Honorarios','Gasto fijo','Otro ingreso','Otro gasto'].map(c=>button(c,'post:'+c,'secondary')).join('')+'</div><p class="muted" style="margin-top:12px">'+(s?'Caja abierta.':'Abrí caja para registrar movimientos de hoy. Administración puede cargar históricos.')+'</p></div><div class="panel">'+dateFilter()+searchBox()+movementTable(filter(list('movements').filter(m=>m.date.slice(0,7)===period)))+'</div><div class="panel"><h2>Historial de cajas</h2>'+table(['Apertura','Fondo inicial','Cierre','Esperado','Declarado','Diferencia'],list('cash_sessions').slice().sort((a,b)=>b.opened_at.localeCompare(a.opened_at)).map(s=>[date(s.opened_at),money(s.opening),s.closed_at?date(s.closed_at):pill('Abierta','ok'),s.closed_at?money(s.expected):'—',s.closed_at?money(s.declared):'—',s.closed_at?money(Number(s.declared)-Number(s.expected)):'—']))+'</div>';
 }else if(page==='teacherpay'){
 let rows=filter(list('editions').map(e=>({...e,teacher:name('teachers',e.teacher_id),course:editionName(e.id)})));
 h=head('Pagos a profesores','Distribución de la recaudación real, pagos y saldos por edición.',button('Registrar pago','post:Honorarios'))+
 '<div class="panel"><p class="help">30% docente / 70% instituto por defecto, o el porcentaje configurado en la ficha del profesor. Cambiá el reparto por edición (también en intensivos). Se calcula sobre el importe base del curso efectivamente cobrado. Las inscripciones nuevas y los recargos de tarjeta quedan para el instituto. Los movimientos históricos conservan su categoría.</p>'+searchBox()+table(['Profesor / curso','Base curso','Reparto','Devengado docente','Instituto (curso)','Inscripción y recargos','Pagado','Saldo docente','Acciones'],rows.map(e=>{let t=teacherSummary(e);return [esc(e.teacher)+'<div class="muted">'+esc(e.course)+'</div>',money(t.received),'<b>'+pctText(pctOf(e))+'</b> / '+pctText(100-pctOf(e)),money(t.share),money(t.institute),money(t.registration+t.surcharge),money(t.paid),t.balance<0?pill('Adelanto '+money(-t.balance),''):'<b>'+money(t.balance)+'</b>',button('Abonar','teacherpay:'+e.id,'small')+(canEdit()?' '+button('Reparto','share:'+e.id,'secondary small'):'')+' '+button('WhatsApp resumen','wa:teacher:'+e.id,'wa small')]}))+'</div><div class="panel"><h2>Historial de pagos a profesores</h2>'+movementTable(list('movements').filter(m=>m.category==='Honorarios'))+'</div>';
 }else if(page==='reports'){
 h=head('Informes','Resultados de caja y contribución por edición. No incluye distribución de gastos generales.',button('Exportar CSV','csv','secondary')+button('Imprimir','print','secondary'))+dateFilter()+'<div class="metrics">'+metric('Ingresos',money(income),'positive')+metric('Egresos',money(out),'negative')+metric('Resultado',money(income-out))+metric('Gastos fijos pagados',money(sum(ms.filter(m=>m.category==='Gasto fijo'))))+'</div>'+collectionMetrics(ms)+'<div class="panel"><h2>Resultado directo por edición</h2>'+table(['Edición','Ingresos','Honorarios','Resultado directo'],list('editions').map(e=>{let a=sum(ms.filter(m=>m.edition_id===e.id&&m.direction==='in')),b=sum(ms.filter(m=>m.edition_id===e.id&&m.direction==='out'));return [esc(editionName(e.id)),money(a),money(b),money(a-b)]}))+'</div><div class="panel"><h2>Totales por medio de pago</h2>'+table(['Medio','Ingresos','Egresos'],methods.map(m=>[esc(m),money(sum(ms.filter(x=>x.method===m&&x.direction==='in'))),money(sum(ms.filter(x=>x.method===m&&x.direction==='out')))]))+'</div>';
 }
 $('#content').innerHTML=h;
 document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>act(b.dataset.action));
 if($('#search'))$('#search').oninput=e=>{search=e.target.value;view();let i=$('#search');i.focus();i.setSelectionRange(search.length,search.length)};
 if($('#period'))$('#period').onchange=e=>{period=e.target.value;view()};
 if($('#enrollment-filter'))$('#enrollment-filter').onchange=e=>{enrollmentFilter=e.target.value;view()};
 document.querySelectorAll('[data-course-group]').forEach(x=>x.ontoggle=()=>x.open?expandedCourses.add(x.dataset.courseGroup):expandedCourses.delete(x.dataset.courseGroup));
 document.querySelectorAll('[data-edition-group]').forEach(x=>x.ontoggle=()=>x.open?expandedEditions.add(x.dataset.editionGroup):expandedEditions.delete(x.dataset.editionGroup));
}
function field([key,label,type='text',required=0],r={}){
 let v=r[key]??(type==='pct'?30:type==='bool'?true:type==='num'?0:type==='date'?(key==='birth_date'?'':today()):key==='installments'?1:key==='due_day'?1:'');
 let opts=type.startsWith('ref:')?list(type.slice(4)).filter(x=>x.active!==false||x.id===v).map(x=>[x.id,x.name]):type.startsWith('select:')?type.slice(7).split('|').map(x=>[x,x]):type==='bool'?[[true,'Sí'],[false,'No']]:null;
 if(opts)return '<div class="field"><label for="f_'+key+'">'+esc(label)+'</label><select id="f_'+key+'" name="'+key+'" '+(required?'required':'')+'>'+(type.startsWith('ref:')?'<option value="">Seleccioná…</option>':'')+opts.map(([id,n])=>'<option value="'+esc(id)+'" '+(String(id)===String(v)?'selected':'')+'>'+esc(key==='method'?methodLabel(n):n)+'</option>').join('')+'</select></div>';
 if(type==='textarea')return '<div class="field span2"><label for="f_'+key+'">'+esc(label)+'</label><textarea id="f_'+key+'" name="'+key+'" rows="3">'+esc(v)+'</textarea></div>';
 return '<div class="field"><label for="f_'+key+'">'+esc(label)+'</label><input id="f_'+key+'" name="'+key+'" type="'+(['num','int','pct'].includes(type)?'number':type)+'" '+(type==='password'?'autocomplete="new-password" ':'')+(type==='pct'?'min="0" max="100" step="0.01"':type==='num'?'min="0" step="0.01"':type==='int'?'min="1" step="1"':'')+' value="'+esc(v)+'" '+(required?'required':'')+'></div>';
}
function modal(title,fields,handler,defaults={},extra=''){
 dialog.innerHTML='<div class="modal-head"><h2>'+esc(title)+'</h2><button class="secondary small" id="cancel-x">Cerrar</button></div><form id="modal-form"><div class="form-grid">'+fields.map(f=>field(f,defaults)).join('')+'</div>'+extra+'<div id="modal-error"></div><div class="modal-actions"><button class="secondary" type="button" id="cancel">Cancelar</button><button type="submit">Confirmar</button></div></form>';
 if(!dialog.open)dialog.showModal();
 $('#cancel').onclick=$('#cancel-x').onclick=()=>{if(!busy)dialog.close()};
 $('#modal-form').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;let btn=e.target.querySelector('[type=submit]');btn.disabled=true;btn.textContent='Guardando…';try{let raw=new FormData(e.target), values={};fields.forEach(([k,,t='text',required])=>{let v=raw.get(k);values[k]=t==='bool'?v==='true':v===''&&!required?null:['num','int','pct'].includes(t)?Number(v):(t==='password'?String(v??''):String(v??'').trim())});let outcome=await handler(values);dialog.close();try{await load();render();notify('Operación registrada correctamente.');if(outcome?.enrollmentId)enrollmentReceipt(outcome.enrollmentId,outcome.receiptId,outcome.feeReceiptId,outcome.courseReceiptId);else if(outcome?.receiptId)receipt(outcome.receiptId);}catch(err){notify('Guardado, pero no se pudo actualizar: '+err.message)}}catch(err){if($('#modal-error'))$('#modal-error').innerHTML='<div class="error">'+esc(err.message)+'</div>'}finally{busy=false;btn.disabled=false;btn.textContent='Confirmar'}};
}
const options=(key,label,values,selected='',required=true)=>'<div class="field span2"><label for="f_'+key+'">'+esc(label)+'</label><select id="f_'+key+'" name="'+key+'" '+(required?'required':'')+'><option value="">Seleccioná…</option>'+values.map(([id,n])=>'<option value="'+esc(id)+'" '+(id===selected?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></div>';
function specialModal(title,fields,handler,defaults,extra,bind){
 modal(title,fields,async vals=>{let f=new FormData($('#modal-form'));return handler(vals,f)},defaults,extra);if(bind)bind();
}
function post(category,id){
 if(category==='Cuota')return collectionModal('bill',id||'');
 if(category==='Inscripción')return collectionModal('inscription',id||'');
 if(!canFinance())return;
 if(!opened()&&!isAdmin())return notify('Primero abrí la caja.');
 let fields=[['amount','Importe','num',1],['method','Medio de pago','select:'+methods.join('|'),1],['date','Fecha','date',1],['description','Concepto / referencia','text',1]], defaults={amount:0,method:'Efectivo',date:today(),description:category};
 if(isAdmin())fields.push(['historical','Carga histórica sin caja','bool']);defaults.historical=!opened();
 let extra='', selected=id||'';
 if(category==='Honorarios'){if(!list('editions').length)return notify('Creá una edición y asignale un profesor primero.');extra=options('target','Profesor / edición',list('editions').map(e=>[e.id,name('teachers',e.teacher_id)+' · '+editionName(e.id)+' · Saldo '+money(Math.max(0,teacherSummary(e).balance))]),selected);if(id){let e=find('editions',id);defaults.amount=Math.max(0,teacherSummary(e).balance);defaults.description='Honorarios · '+name('teachers',e.teacher_id)+' · '+editionName(e.id)}}
 if(category==='Gasto fijo'){if(!list('expenses').length)return notify('Primero configurá un gasto fijo.');extra=options('target','Gasto fijo',list('expenses').map(e=>[e.id,e.name+' · '+money(e.amount)]))+'<div class="field"><label>Período al que corresponde</label><input name="period" type="month" required value="'+esc(period)+'"></div>'}
 let requestId=crypto.randomUUID();
 specialModal(category==='Cuota'?'Registrar cobro':category==='Honorarios'?'Registrar pago docente':'Registrar '+category.toLowerCase(),fields,async(v,f)=>{
 if(v.amount<=0)throw Error('El importe debe ser mayor que cero.');
 let target=f.get('target');let mid=await rpc('post',{p_request:requestId,p_category:category,p_description:v.description,p_amount:v.amount,p_method:v.method,p_date:v.date,p_installment:category==='Cuota'?target:null,p_edition:category==='Honorarios'?target:null,p_expense:category==='Gasto fijo'?target:null,p_period:category==='Gasto fijo'?f.get('period'):null,p_historical:Boolean(v.historical)});return {receiptId:mid};
 },defaults,extra+(!opened()?'<p class="help">Sin caja abierta: solo se permite carga histórica por administración.</p>':''),()=>{
 let target=$('#f_target');if(target)target.onchange=()=>{let x=target.value;if(category==='Honorarios'){let e=find('editions',x);if(e){$('#f_amount').value=Math.max(0,teacherSummary(e).balance);$('#f_description').value='Honorarios · '+name('teachers',e.teacher_id)+' · '+editionName(x)}}else{let e=find('expenses',x);if(e){$('#f_amount').value=e.amount;$('#f_description').value=e.name}}};
 });
}
function installmentLabel(i){
 if(!i)return '—';
 const e=find('editions',find('enrollments',i.enrollment_id)?.edition_id);
 return i.plan_id?'Plan de pago · cuota '+(billsOf(find('enrollments',i.enrollment_id)).filter(b=>b.plan_id===i.plan_id).findIndex(b=>b.id===i.id)+1):i.number===0?'Inscripción':e?.intensive?'Abono intensivo':'Cuota '+i.number;
}
function installmentActions(i){
 const pending=due(i)>0;
 const last=activeMoves().filter(m=>m.installment_id===i.id).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)))[0];
 let out=canFinance()&&pending?button(i.number===0?'Cobrar inscripción':i.due_date>today()?'Adelantar':'Cobrar','collect:'+i.id,'small')+' '+button('Mixto','mix:'+i.id,'secondary small'):'';
 if(last)out+=' '+button('Historial de pagos','paymenthistory:'+i.id,'secondary small')+' '+button('WhatsApp último pago','wa:payment:'+last.id,'wa small');
 if(pending&&i.due_date<today())out+=' '+button('Avisar vencimiento','wa:overdue:'+i.id,'wa small');
 return out||'—';
}
const docText=(title,lines)=>['*INSTITUTO JLOPEZ*','*'+title+'*',...lines,'','Comprobante administrativo / información de gestión.','Gracias por confiar en nosotros.'].join('\n');
function enrollmentDocument(id){
 let r=find('enrollments',id),e=r&&find('editions',r.edition_id),contact=r&&find('students',r.student_id);
 if(!r||!e||!contact)return null;
 let bills=billsOf(r),fee=registrationBill(r),title='Comprobante de inscripción';
 let lines=['Alumno: '+contact.name,'Curso: '+editionName(e.id),'Inscripción: '+date(r.enrolled_at),'Estado: '+r.status,'Inicio: '+date(e.start_date)];
 if(e.intensive)lines.push('Días: '+(e.intensive_days||[]).map(date).join(', '));
 if(r.turn||e.turn)lines.push('Turno: '+(r.turn||e.turn));
 if(e.schedule)lines.push('Horarios: '+e.schedule);
 lines.push('Valor de inscripción: '+money(fee?.amount??r.registration_fee??0),'Inscripción abonada (base): '+money(registrationReceived(r)),'Saldo inscripción: '+money(registrationDue(r)));
 if(r.final_price!=null){lines.push('Precio original del curso: '+money(r.original_price??r.final_price),'Bonificación: '+(r.discount_monthly!=null?money(r.discount_monthly)+' por cuota':pctText(r.discount_pct||0)),'Valor acordado del curso: '+money(r.final_price));}
 else lines.push('Valor original del curso: '+money(bills.filter(i=>!i.plan_id&&i.number!==0).reduce((n,i)=>n+Number(i.amount),0)));
 lines.push('Curso abonado (base): '+money(courseReceived(r)),'Saldo curso: '+money(courseDue(r)));
 let actual=activeMoves().filter(m=>bills.some(i=>i.id===m.installment_id));lines.push('Recargos de tarjeta cobrados: '+money(surchargeSum(actual)),'Total efectivamente recibido: '+money(sum(actual)));
 let first=bills.filter(i=>activeBill(i)&&i.number!==0).sort((a,b)=>a.due_date.localeCompare(b.due_date))[0];if(first)lines.push('Primer vencimiento del curso: '+date(first.due_date));
 lines.push('Referencia: '+r.id);
 return {title,contact,lines,text:docText(title,lines)};
}
function paymentDocument(id){
 let m=find('movements',id);if(!m)return null;
 let rows=m.payment_group?list('movements').filter(x=>x.payment_group===m.payment_group):[m], confirmed=rows.filter(x=>!x.voided_at);
 let amount=sum(confirmed),allVoided=!confirmed.length,partiallyVoided=confirmed.length<rows.length&&!allVoided;
 let i=m.installment_id&&find('installments',m.installment_id),r=i&&find('enrollments',i.enrollment_id);
 let e=find('editions',m.edition_id||r?.edition_id);
 let contact=['Cuota','Inscripción'].includes(m.category)&&r?find('students',r.student_id):m.category==='Honorarios'&&e?find('teachers',m.teacher_recipient_id||e.teacher_id):null;
 let title=m.category==='Honorarios'?'Comprobante de pago a profesor':m.category==='Inscripción'||i?.number===0?'Comprobante de pago de inscripción':i?(m.date<i.due_date?'Comprobante de adelanto':'Comprobante de pago'):'Comprobante de movimiento';
 let lines=[];
 if(contact)lines.push((m.category==='Honorarios'?'Profesor: ':'Alumno: ')+contact.name);
 if(e)lines.push('Curso: '+editionName(e.id));
 let multi=new Set(rows.map(x=>x.installment_id)).size>1;
 if(i&&multi&&m.category==='Cuota')title='Comprobante de pago del curso';
 if(i&&multi)lines.push('Concepto: '+m.description,'Cuotas incluidas: '+[...new Set(rows.map(x=>installmentLabel(find('installments',x.installment_id))))].join(', '));
 else if(i)lines.push('Concepto: '+installmentLabel(i),'Vencimiento: '+date(i.due_date));
 else lines.push('Concepto: '+m.description);
 lines.push('Fecha del pago: '+date(m.date));
 if(rows.length>1&&confirmed.length){lines.push('Medios confirmados: '+methods.filter(k=>confirmed.some(m=>m.method===k)).map(k=>k+' '+money(sum(confirmed.filter(m=>m.method===k)))).join(' / '));}
 else lines.push('Medio: '+m.method);
 if(i&&confirmed.length){
  lines.push('Importe base aplicado: '+money(sumPrincipal(confirmed)),'Recargo tarjeta: '+money(surchargeSum(confirmed)));
  let cards=new Map();for(let x of confirmed){if(x.card_details){let k=x.card_details.charge_id||x.id;if(!cards.has(k))cards.set(k,[]);cards.get(k).push(x)}}
  for(let a of cards.values()){let q=a[0].card_details;lines.push('Tarjeta: '+q.name+' · '+q.plan_name+' · '+q.count+' cuota(s)','Coeficiente aplicado: '+coefficientText(q.coefficient)+' · Interés adicional: '+pctText(q.extra_pct||0),'Total de tarjeta confirmado: '+money(sum(a))+' · Cuota aprox.: '+money(Number(q.gross_total??sum(a))/q.count))}
 }
 if(allVoided)lines.push('Importe original anulado: '+money(sum(rows)));
 lines.push('Importe confirmado: '+money(amount),'Estado: '+(allVoided?'ANULADO':partiallyVoided?'Parcialmente anulado':'Confirmado'));
 if(i)lines.push('Saldo pendiente actual (al '+date(today())+'): '+money(multi?courseDue(r):due(i)));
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
 let lines=['Profesor: '+contact.name,'Curso: '+editionName(e.id),'Al '+date(today()),'Base curso confirmada: '+money(t.received),'Participación docente: '+pctText(pctOf(e))+' ('+money(t.share)+')','Participación instituto (curso): '+pctText(100-pctOf(e))+' ('+money(t.institute)+')','Inscripciones y recargos para instituto: '+money(t.registration+t.surcharge),'Total abonado: '+money(t.paid),t.balance<0?'Adelanto neto: '+money(-t.balance):'Saldo a abonar: '+money(t.balance)];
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
function enrollmentReceipt(id,mid,feeMid,courseMid){
 showDocument(enrollmentDocument(id));
 if(dialog.open){let ref=[['Ver comprobante de inscripción pagada',feeMid],['Ver comprobante del curso',courseMid],['Ver comprobante del cobro',mid]];
 for(let [label,x] of ref){if(x){let b=document.createElement('button');b.className='secondary';b.textContent=label;b.onclick=()=>receipt(x);dialog.querySelector('.actions')?.append(b)}}
 }
}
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
 let rows=[['Fecha','Concepto','Categoría','Medio','Base','Recargo tarjeta','Tarjeta / plan','Cuotas tarjeta','Ingreso','Egreso','Estado'],...list('movements').filter(m=>m.date.slice(0,7)===period).map(m=>[m.date,m.description,m.category,m.method,m.principal_amount??m.amount,surchargeOf(m),m.card_details?m.card_details.name+' · '+m.card_details.plan_name:'',m.card_details?.count||'',m.direction==='in'?m.amount:'',m.direction==='out'?m.amount:'',m.voided_at?'Anulado':'Confirmado'])];let quote=v=>'"'+String(v??'').replace(/^([=+@-])/,"'$1").replaceAll('"','""')+'"';let blob=new Blob(['\ufeff'+rows.map(r=>r.map(quote).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'});let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='JLOPEZ-movimientos-'+period+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
let intensiveSelected=null,intensiveArchived=false;
const intensiveRows=()=>list('editions').filter(e=>e.intensive);
const intensiveEnrollments=id=>list('enrollments').filter(r=>r.edition_id===id);
const intensiveBill=r=>billsOf(r).find(i=>i.number!==0);
const existingStudent=(student,edition)=>list('enrollments').some(r=>r.student_id===student&&r.edition_id!==edition&&['Activa','Finalizada'].includes(r.status));
const intensiveStatus=e=>e.hidden_at?'Eliminado (historial)':e.archived_at?'Archivado':e.status;
function intensiveView(){
 let e=find('editions',intensiveSelected);
 if(e?.intensive){
  let rows=intensiveEnrollments(e.id), total=rows.reduce((a,r)=>a+Number(r.final_price||0),0), collected=rows.reduce((a,r)=>a+(intensiveBill(r)?paid(intensiveBill(r)):0),0);
  return head(editionName(e.id),'Curso intensivo · '+(e.intensive_days||[]).map(date).join(' · '),button('Volver','intback','secondary')+(canEdit()&&!e.archived_at&&['Inscripción','En curso'].includes(e.status)?button('Inscribir alumno','intenroll:'+e.id)+button('Bonificación % (alumno existente)','intpercent:'+e.id,'secondary'):''))+
  '<div class="metrics">'+metric('Alumnos',String(rows.length))+metric('Total neto',money(total))+metric('Cobrado',money(collected),'positive')+metric('Pendiente curso',money(rows.reduce((s,r)=>s+cents(courseDue(r)),0)/100))+'</div><div class="panel"><p>'+pill(intensiveStatus(e),e.archived_at?'':'ok')+' · Profesor: '+esc(name('teachers',e.teacher_id))+' · Precio de lista: '+money(e.fee)+'</p>'+searchBox()+table(['Alumno','Precio original','Bonificación','Total curso','Cobrado curso','Saldo curso','Saldo inscripción','Vence','Acciones'],filter(rows.map(r=>({...r,student:name('students',r.student_id)}))).map(r=>{let i=intensiveBill(r),owed=i?due(i):0;return [esc(r.student)+(r.status==='Baja'?' '+pill('De baja','bad'):''),money(r.original_price),esc(r.discount_pct)+'%'+(r.discount_reason?'<div class="muted">'+esc(r.discount_reason)+'</div>':''),money(r.final_price),money(i?paid(i):0),money(owed),money(registrationDue(r)),date(e.start_date),(canFinance()&&registrationDue(r)>0?button('Cobrar inscripción','collectkind:inscription:'+r.id,'small')+' ':'')+(i?installmentActions(i):'')+' '+button('Comprobante','enrollreceipt:'+r.id,'secondary small')+' '+button('WhatsApp inscripción','wa:enrollment:'+r.id,'wa small')]}))+'</div>';
 }
 let rows=intensiveRows().filter(e=>intensiveArchived?Boolean(e.archived_at):!e.archived_at);
 return head('Cursos intensivos','Organizá cursos cortos, días de clase, inscripciones y cobros.',button('Volver a cursos','go:courses','secondary')+(canEdit()?button('Nuevo intensivo','intedit:new'):'')+button(intensiveArchived?'Ver activos':'Ver archivo','inttoggle','secondary'))+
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
 const fields=[['course','Nombre del curso','text',1],['name','Nombre de edición / grupo','text',1],['teacher_id','Profesor','ref:teachers',1],['schedule','Horarios','text'],['capacity','Cupo máximo (opcional)','int'],['enrollment_fee','Valor de inscripción ($)','num',1],['fee','Precio total por alumno (sin inscripción)','num',1],['teacher_pct','Porcentaje profesor (%)','pct',1],['status','Estado','select:Inscripción|En curso|Finalizada|Cancelada',1]];
 let defaults={...(e||{}),course:e?name('courses',e.course_id):'',name:e?.name||'Edición '+today(),status:e?.status||'Inscripción',fee:e?.fee||0,teacher_fee:e?.teacher_fee||0,teacher_pct:pctOf(e)};
 const extra='<p class="help">El instituto recibe el resto del porcentaje del profesor, calculado sobre cobros reales.</p><div class="panel"><h3>Días de clase</h3><p class="muted">Agregá 2, 3 o más fechas, consecutivas o no.</p><div id="int-days"></div><button class="secondary" type="button" id="add-day" style="margin-top:12px">+ Agregar día</button></div>';
 specialModal(e?'Editar intensivo':'Nuevo curso intensivo',fields,async(v)=>{
  let days=Array.from(document.querySelectorAll('.int-day')).map(x=>x.value);
  if(!days.length||days.some(x=>!x)||new Set(days).size!==days.length)throw Error('Completá las fechas sin repetir.');
  await rpc('intensive_save',{p_id:id,p_course:v.course,p_name:v.name,p_teacher:v.teacher_id,p_days:days,p_schedule:v.schedule,p_capacity:v.capacity,p_price:v.fee,p_registration_fee:v.enrollment_fee,p_teacher_fee:e?.teacher_fee||0,p_teacher_pct:v.teacher_pct,p_status:v.status});
 },defaults,extra,()=>{
  (e?.intensive_days?.length?e.intensive_days:[today(),plusDay(today(),1),plusDay(today(),2)]).forEach(addDay);
  $('#f_teacher_id').onchange=()=>{$('#f_teacher_pct').value=find('teachers',$('#f_teacher_id').value)?.default_teacher_pct??30};
  $('#add-day').onclick=()=>{let rows=Array.from(document.querySelectorAll('.int-day'));addDay(plusDay(rows.at(-1)?.value||today(),1))};
 });
}
function intensiveStudents(id){intensiveSelected=id;page='intensives';search='';render()}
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
 if(a==='intenroll'){if(canEdit())newEnrollment('',b);return}
 if(a==='intpercent'){if(canEdit())newEnrollment('',b,true);return}
 if(a==='intstudents'){intensiveStudents(b);return}
 if(a==='intarchive'){if(canEdit())modal(c==='hide'?'Ocultar intensivo':c==='restore'?'Restaurar intensivo':'Archivar intensivo',[],()=>rpc('intensive_archive',{p_id:b,p_action:c}),{},'<p>Se conservarán inscripciones, saldos y movimientos de caja. Esta acción no modifica los importes.</p>');return}
 if(a==='mix'){collectionModal('bill',b,true);return}
 if(a==='cardedit'){cardEdit(b==='new'?null:b);return}
 if(a==='collectkind'){collectionModal(b,c||'');return}
 if(a==='go'){page=b;search='';render();return}
 if(a==='edit'){if(b==='students'&&!canEdit())return;if(b==='teachers'){if(canEdit())teacherEdit(c==='new'?null:c);return}if(b==='editions'){if(canEdit())editionEdit(c==='new'?null:c);return}let d=defs[b], r=c==='new'?{}:find(b,c);if(!d||!r)return;modal((c==='new'?'Nuevo ':'Editar ')+d.sing,d.fields,async v=>{await save(b,v,c==='new'?null:c)},r,b==='teachers'?'<p class="help">Porcentaje predeterminado para nuevas ediciones. Las ediciones y pagos existentes no cambian.</p>':'');return}
 if(a==='editiontoggle'){editionArchived=!editionArchived;search='';render();return}
 if(a==='enrollmentarchiveview'){showArchivedStudents=!showArchivedStudents;render();return}
 if(a==='editionarchive'){if(canEdit())modal('Cerrar y archivar edición',[],()=>rpc('archive_edition_v18',{id:b}),{},'<p>La edición dejará de admitir inscripciones nuevas. Se mantienen los alumnos, las cuotas pendientes, los cobros y los honorarios. No se modifica caja.</p>');return}
 if(a==='editregistration'){editRegistration(b);return}
 if(a==='removeenrollment'){removeEnrollment(b);return}
 if(a==='removestudent'){if(isAdmin())modal('Eliminar alumno sin inscripciones',[],()=>rpc('delete_student_v18',{id:b}),{},'<p>Se eliminará la ficha si no tiene inscripciones. Esta acción no se puede deshacer.</p>');return}
 if(a==='enroll'){newEnrollment();return}
 if(a==='enrollstudent'){newEnrollment(b);return}
 if(a==='enrollmentfees'){enrollmentFees(b);return}
 if(a==='plan'){planPayment(b);return}
 if(a==='withdraw'){withdrawEnrollment(b);return}
 if(a==='enrollmentturn'){let r=find('enrollments',b);if(canEdit()&&r)modal('Modificar turno',[['turn','Turno',turnOptions,1]],v=>rpc('turn_v16',{id:b,turn:v.turn}),{turn:r.turn||find('editions',r.edition_id)?.turn||'Sin definir'});return}
 if(a==='editbill'){let i=find('installments',b);if(canEdit()&&i&&activeBill(i)&&due(i)>0)modal('Editar cuota',[['amount','Importe total de la cuota','num',1],['due','Vencimiento','date',1]],v=>rpc('edit_bill_v16',{id:b,...v}),{amount:i.amount,due:i.due_date},'<p class="help">Cobrado: '+money(paid(i))+'. Se conserva el historial y el importe no puede ser menor al cobrado.</p>');return}
 if(a==='studentfees'){page='installments';search=name('students',b);render();return}
 if(a==='collect'){collectionModal('bill',b);return}
 if(a==='post'){post(b);return}
 if(a==='open'){modal('Abrir caja',[['opening','Efectivo inicial','num',1]],v=>rpc('open',{p_opening:v.opening}));return}
 if(a==='close'){let s=opened();if(!s)return;modal('Cerrar caja',[['declared','Efectivo contado','num',1],['notes','Observaciones','textarea']],v=>rpc('close',{p_id:s.id,p_declared:v.declared,p_notes:v.notes}),{declared:cashTotal(s)},'<p class="help">Efectivo esperado: '+money(cashTotal(s))+' (no incluye transferencias ni tarjetas).</p>');return}
 if(a==='void'){modal('Anular movimiento',[['reason','Motivo de anulación','textarea',1]],v=>rpc('void',{p_id:b,p_reason:v.reason}),{},'<p class="help">Se conservará el historial y se recalcularán los saldos. Los cobros agrupados se anulan completos, incluyendo recargos. No se realiza una devolución automática de tarjeta.</p>');return}
 if(a==='receipt'){receipt(b);return}if(a==='csv'){csv();return}if(a==='print'){window.print();return}
}
const courseTotal=e=>Number(e?.intensive?e.fee:e?.course_total??(Number(e?.fee||0)*Number(e?.installments||1)));
const billsOf=r=>list('installments').filter(i=>i.enrollment_id===r.id).sort((a,b)=>a.number-b.number);
const activeBill=i=>!i.replaced_by&&!i.cancelled_at&&find('enrollments',i.enrollment_id)?.status!=='Baja';
const lateBills=r=>billsOf(r).filter(i=>i.number!==0&&due(i)>0&&i.due_date<today());
const outstanding=r=>billsOf(r).reduce((s,i)=>s+cents(due(i)),0)/100;
function enrollmentStatus(r){
 if(r.status==='Baja')return ['De baja','bad'];
 if(r.status==='Finalizada')return ['Finalizada',''];
 const late=lateBills(r).length;
 if(late>2)return ['En mora','bad'];if(late)return ['Atrasado','warn'];
 if(billsOf(r).some(i=>i.plan_id&&due(i)>0))return ['Plan de pago',''];
 if(courseDue(r)===0&&registrationDue(r)===0)return ['Curso abonado','ok'];
 if(registrationDue(r)>0)return ['Inscripción pendiente','warn'];
 return ['Al día','ok'];
}
function billStatus(i){
 if(i.replaced_by)return pill('Refinanciada');
 if(i.cancelled_at||(!activeBill(i)&&paid(i)<Number(i.amount)))return pill('Baja / cancelada','bad');
 return due(i)===0?pill('Pagada','ok'):pill(i.due_date<today()?'Vencida':'Pendiente',i.due_date<today()?'bad':'');
}
let editionArchived=false,showArchivedStudents=false;
let enrollmentFilter='Todos',expandedEditions=new Set(),expandedCourses=new Set(),openedCourseDefaults=false;
function enrollmentView(){
 const all=list('enrollments'), active=all.filter(r=>r.status==='Activa'&&!isArchived(find('editions',r.edition_id))), late=active.filter(r=>lateBills(r).length);
 if(!openedCourseDefaults){let e=list('editions').find(e=>all.some(r=>r.edition_id===e.id));if(e){expandedCourses.add(e.course_id);expandedEditions.add(e.id)}openedCourseDefaults=true}
 let h=head('Inscripciones y alumnos','Inscribí alumnos, organizá los cursos y administrá cuotas y bonificaciones.',(canEdit()?button('Nueva inscripción','enroll'):'')+button(showArchivedStudents?'Ver ediciones activas':'Ver ediciones archivadas','enrollmentarchiveview','secondary'));
 h+='<div class="metrics">'+metric('Alumnos activos',new Set(active.map(r=>r.student_id)).size)+metric('Al día',active.filter(r=>!lateBills(r).length&&registrationDue(r)===0).length,'positive')+metric('Cuotas vencidas',late.length,'negative')+metric('Inscripción pendiente',active.filter(r=>registrationDue(r)>0).length)+metric('De baja',all.filter(r=>r.status==='Baja').length)+'</div>';
 h+='<div class="panel"><div class="form-grid"><div class="field"><label>Buscar alumno, DNI, curso o edición</label>'+searchBox()+'</div><div class="field"><label>Estado</label><select id="enrollment-filter">'+['Todos','Al día','Con deuda','Plan de pago','Curso abonado','Inscripción pendiente','De baja','Finalizada'].map(x=>'<option '+(x===enrollmentFilter?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></div></div><h2>Alumnos por curso</h2>';
 const matched=r=>{
  let e=find('editions',r.edition_id),s=find('students',r.student_id),q=search.toLowerCase(),status=enrollmentStatus(r)[0];
  let visible=enrollmentFilter==='Todos'?r.status!=='Baja':enrollmentFilter==='Con deuda'?r.status==='Activa'&&lateBills(r).length>0:enrollmentFilter==='Al día'?r.status==='Activa'&&lateBills(r).length===0&&registrationDue(r)===0:enrollmentFilter==='Inscripción pendiente'?r.status==='Activa'&&registrationDue(r)>0:status===enrollmentFilter;
  return visible&&(showArchivedStudents?isArchived(e):!isArchived(e))&&[s?.name,s?.dni,s?.phone,editionName(r.edition_id),r.turn,e?.turn].join(' ').toLowerCase().includes(q);
 };
 let rendered=0;
 for(let c of list('courses').slice().sort((a,b)=>a.name.localeCompare(b.name))){
  const editions=list('editions').filter(e=>e.course_id===c.id), rows=all.filter(r=>editions.some(e=>e.id===r.edition_id)&&matched(r));
  if(!rows.length)continue;rendered++;
  let open=expandedCourses.has(c.id)||Boolean(search);
  h+='<details class="course-group" data-course-group="'+esc(c.id)+'" '+(open?'open':'')+'><summary><div><b>'+esc(c.name)+'</b><div class="muted">'+rows.length+' inscripción(es) · '+editions.filter(e=>rows.some(r=>r.edition_id===e.id)).length+' edición(es)</div></div>'+pill(rows.filter(r=>lateBills(r).length).length+' con deuda',rows.some(r=>lateBills(r).length)?'warn':'ok')+'</summary>';
  for(let e of editions){let rs=rows.filter(r=>r.edition_id===e.id);if(!rs.length)continue;
   h+='<details class="edition-group" data-edition-group="'+esc(e.id)+'" '+(expandedEditions.has(e.id)||Boolean(search)?'open':'')+'><summary><div><b>'+esc(e.name)+(e.intensive?' · Intensivo':'')+'</b><div class="muted">'+esc(e.turn||e.schedule||'Turno sin definir')+' · '+rs.length+' alumnos'+(e.archived_at?' · Archivada':'')+'</div></div>'+pill(rs.filter(r=>lateBills(r).length).length+' con deuda',rs.some(r=>lateBills(r).length)?'warn':'ok')+'</summary>'+
    table(['Alumno','Turno','Estado','Vencidas curso','Inscripción pendiente','Curso pendiente','Acciones'],rs.sort((a,b)=>name('students',a.student_id).localeCompare(name('students',b.student_id))).map(r=>{
     let s=find('students',r.student_id),st=enrollmentStatus(r),normal=billsOf(r).find(i=>!i.plan_id&&i.number>0),bonus=Number(r.discount_monthly||r.discount_pct||0)>0;
     return [esc(s?.name)+(s?.dni?'<div class="muted">DNI '+esc(s.dni)+'</div>':'')+(bonus?pill('Bonificado','ok'):'')+(normal?'<div class="muted">Cuota '+money(normal.amount)+'</div>':''),esc(r.turn||e.turn||'—'),pill(...st),esc(lateBills(r).length),registrationDue(r)>0?'<b class="negative">'+money(registrationDue(r))+'</b>':money(0),money(courseDue(r)),button('Cuotas','enrollmentfees:'+r.id,'secondary small')+(canFinance()&&registrationDue(r)>0?' '+button('Cobrar inscripción','collectkind:inscription:'+r.id,'small'):'')+(canFinance()&&courseDue(r)>0?' '+button('Cobrar curso','collectkind:course:'+r.id,'secondary small'):'')+' '+button('Comprobante','enrollreceipt:'+r.id,'secondary small')+' '+button('WhatsApp','wa:enrollment:'+r.id,'wa small')+(canEdit()?button('Editar datos','edit:students:'+r.student_id,'secondary small')+ (r.status==='Activa'?button('Editar inscripción','editregistration:'+r.id,'secondary small')+(lateBills(r).length>2?button('Plan de pago','plan:'+r.id,'small'):'')+button('Eliminar / baja','removeenrollment:'+r.id,'danger small'):(isAdmin()&&!retentionHistory(r)?button('Eliminar registro','removeenrollment:'+r.id,'danger small'):'')):'')];
    }))+'</details>';
  }
  h+='</details>';
 }
 if(!rendered)h+='<div class="empty">No hay inscripciones para este filtro.</div>';
 const unassigned=list('students').filter(s=>!all.some(r=>r.student_id===s.id)&&JSON.stringify(s).toLowerCase().includes(search.toLowerCase()));
 if(unassigned.length&&enrollmentFilter==='Todos')h+='<h2 style="margin-top:20px">Alumnos sin inscripción</h2>'+table(['Alumno','DNI','Contacto','Acciones'],unassigned.map(s=>[esc(s.name),esc(s.dni),esc(s.phone),canEdit()?button('Inscribir','enrollstudent:'+s.id,'small')+button('Editar','edit:students:'+s.id,'secondary small')+(isAdmin()?button('Eliminar','removestudent:'+s.id,'danger small'):''):'—']));
 return h+'</div>';
}
function isArchived(e){return Boolean(e&&(e.archived_at||['Finalizada','Cancelada'].includes(e.status)));}
function effectiveEditionEnd(e){
 if(e.end_date)return e.end_date;
 if(!e.duration_months||!e.start_date)return '';
 const [y,m,d]=e.start_date.split('-').map(Number),target=new Date(Date.UTC(y,m-1+Number(e.duration_months),1));
 const last=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate();
 target.setUTCDate(Math.min(d,last));return target.toISOString().slice(0,10);
}
function editionView(){
 const d=defs.editions,rows=filter(list('editions').filter(e=>!e.intensive&&isArchived(e)===editionArchived));
 return head(editionArchived?'Ediciones archivadas':'Ediciones','Cierre al finalizar la duración. El historial académico y financiero permanece disponible.',button(editionArchived?'Ver activas':'Ver archivo','editiontoggle','secondary')+(!editionArchived&&canEdit()?button('Nueva edición','edit:editions:new'):''))+
 '<div class="panel">'+searchBox()+table([...d.cols,'Duración / fin','Acciones'],rows.map(e=>[...d.row(e),(e.duration_months?esc(e.duration_months)+' meses':'Sin duración definida')+'<div class="muted">'+date(effectiveEditionEnd(e))+(e.archived_at?' · Archivada':'')+'</div>',canEdit()&&!isArchived(e)?button('Editar','edit:editions:'+e.id,'secondary small')+button('Cerrar y archivar','editionarchive:'+e.id,'danger small'):'Historial conservado']))+'</div>';
}
function conceptLocked(r,fee){
 const bills=billsOf(r).filter(i=>(i.number===0)===fee);
 return bills.some(i=>i.plan_id||i.replaced_by||i.cancelled_at||list('movements').some(m=>m.installment_id===i.id));
}
function retentionHistory(r){
 return billsOf(r).some(i=>i.plan_id||i.replaced_by||list('movements').some(m=>m.installment_id===i.id));
}
function editRegistration(id){
 const r=find('enrollments',id);if(!canEdit()||r?.status!=='Activa')return;
 const e=find('editions',r.edition_id),feeLocked=conceptLocked(r,true),courseLocked=conceptLocked(r,false),locked=feeLocked||courseLocked;
 const b=billsOf(r),normal=b.filter(i=>i.number>0&&!i.plan_id&&!i.replaced_by&&!i.cancelled_at),fee=registrationBill(r);
 const fields=[['turn','Turno',turnOptions,1]];
 if(!locked)fields.push(['enrolled','Fecha de inscripción','date',1]);
 if(!feeLocked)fields.push(['registration','Importe de inscripción ($)','num',1],['fee_due','Vencimiento inscripción','date',1]);
 if(!courseLocked)fields.push(['total','Valor del curso sin inscripción ($)','num',1],['count','Cantidad de cuotas','int',1],['discount','Bonificación por cuota ($)','num',1],['reason','Motivo de descuento'],['due','Primer vencimiento del curso','date',1]);
 let extra='<p>'+esc(name('students',r.student_id))+' · '+esc(editionName(r.edition_id))+'</p>';
 if(!locked){
  extra+=options('student','Alumno',list('students').filter(s=>s.active||s.id===r.student_id).map(s=>[s.id,s.name+(s.dni?' · '+s.dni:'')]),r.student_id)+options('edition','Edición',list('editions').filter(x=>x.id===r.edition_id||!isArchived(x)).map(x=>[x.id,editionName(x.id)]),r.edition_id);
 }
 extra+='<p class="help">Los importes se mantienen separados. '+(locked?'Los conceptos con movimientos o planes no se reescriben. Podés corregir el turno y los conceptos sin historial. Para corregir un cobro, usá Caja y su anulación autorizada.':'Podés corregir la ficha, edición, fechas e importes. Se regenerarán solamente las cuotas sin historial.')+'</p>'+
 (feeLocked?'<p>Inscripción con historial: '+money(fee?.amount||0)+' · pendiente '+money(registrationDue(r))+'</p>':'')+
 (courseLocked?'<p>Curso con historial: '+money(r.final_price??normal.reduce((a,i)=>a+Number(i.amount),0))+' · pendiente '+money(courseDue(r))+'</p>':'')+
 '<div class="pricing" id="edit-registration-summary"></div>';
 specialModal('Editar inscripción',fields,async(v,f)=>{
  if(!courseLocked&&(!Number.isInteger(v.count)||v.count<1||v.count>60||v.discount*v.count>v.total))throw Error('Revisá el importe, las cuotas y la bonificación.');
  return rpc('edit_enrollment_v18',{id,...v,student:locked?r.student_id:f.get('student'),edition:locked?r.edition_id:f.get('edition'),edit_fee:!feeLocked,edit_course:!courseLocked});
 },{turn:r.turn||e?.turn||'Sin definir',enrolled:r.enrolled_at,registration:Number(fee?.amount??r.registration_fee??0),fee_due:fee?.due_date||r.enrolled_at,total:Number(r.original_price??normal.reduce((a,i)=>a+Number(i.amount),0)),count:normal.length||e?.installments||1,discount:Number(r.discount_monthly||0),reason:r.discount_reason||'',due:normal[0]?.due_date||e?.start_date||today()},extra,()=>{
  const calc=()=>{let reg=feeLocked?Number(fee?.amount??r.registration_fee??0):Number($('#f_registration').value||0),total=courseLocked?Number(r.final_price??normal.reduce((a,i)=>a+Number(i.amount),0)):Number($('#f_total').value||0)-Number($('#f_discount').value||0)*Number($('#f_count').value||1);$('#edit-registration-summary').innerHTML='<div>Inscripción <b>'+money(reg)+'</b></div><div>Curso (bonificado) <b>'+money(total)+'</b></div><div>Total de ambos conceptos <strong>'+money(reg+total)+'</strong></div>';};
  $('#modal-form').addEventListener('input',calc);calc();
 });
}
function removeEnrollment(id){
 const r=find('enrollments',id);if(!canEdit()||!r)return;
 const hard=isAdmin()&&!retentionHistory(r);
 modal(hard?'Eliminar inscripción de '+name('students',r.student_id):'Dar de baja a '+name('students',r.student_id),hard?[['delete_student','Eliminar también la ficha si no tiene otras inscripciones','bool']]:[['reason','Motivo de baja','textarea',1]],v=>rpc('remove_enrollment_v18',{id,...v}),hard?{delete_student:true}:{reason:'Dejó de asistir'},'<p class="help">'+(hard?'No hay historial financiero: se borrará esta inscripción y sus cuotas. Si marcás Sí, se borrará la ficha únicamente cuando no tenga otras inscripciones.':'Se archivará esta inscripción como baja y se cancelará su deuda pendiente. Se conservan todos los cobros, anulaciones, comprobantes y movimientos de caja. Las demás inscripciones no cambian.')+'</p>');
}
function teacherEdit(id){
 let t=id?find('teachers',id):null;
 specialModal(t?'Editar profesor':'Nuevo profesor',defs.teachers.fields,v=>save('teachers',v,id),{...t,default_teacher_pct:t?.default_teacher_pct??30},'<div class="pricing" id="teacher-split"></div><p class="help">Este porcentaje se propone al crear una edición nueva. Las ediciones existentes y los pagos anteriores no cambian.</p>',()=>{
  let calc=()=>{let p=Math.max(0,Math.min(100,Number($('#f_default_teacher_pct').value)||0));$('#teacher-split').innerHTML='<div>Profesor <b>'+pctText(p)+'</b></div><div>Instituto <strong>'+pctText(100-p)+'</strong></div><div>Ejemplo sobre $100.000: <b>'+money(p*1000)+' / '+money((100-p)*1000)+'</b></div>'};$('#f_default_teacher_pct').oninput=calc;calc();
 });
}
function editionEdit(id){
 let e=id?find('editions',id):null,d=defs.editions;
 if(e&&isArchived(e))return notify('La edición está archivada: su historial se conserva.');
 let defaults={...e,duration_months:e?.duration_months??e?.installments??1,end_date:e?.end_date||'',course_total:e?courseTotal(e):0,enrollment_fee:registrationPrice(e),installments:e?.installments||1,teacher_pct:pctOf(e),status:e?.status||'Inscripción',turn:e?.turn||'Sin definir'};
 specialModal(e?'Editar edición':'Nueva edición',d.fields,async v=>{
  if(v.installments<1||v.installments>60||!Number.isInteger(v.installments))throw Error('Cantidad de cuotas entre 1 y 60.');
  if(!Number.isInteger(v.duration_months)||v.duration_months<1||v.duration_months>120)throw Error('Duración entre 1 y 120 meses.');
  if(v.end_date&&v.end_date<v.start_date)throw Error('La fecha de fin no puede ser anterior al inicio.');
  v.fee=Math.round(v.course_total*100/v.installments)/100;
  await save('editions',v,id);
 },defaults,'<div class="panel"><h3>Cuota mensual estimada</h3><strong id="edition-monthly">—</strong><p class="muted">La inscripción se cobra por separado. Se ajusta la diferencia de centavos al generar cuotas. Los cambios de precio no modifican inscripciones ni cobros anteriores.</p></div><p class="help">El porcentaje inicial se toma del profesor seleccionado; podés cambiarlo solo para esta edición.</p>',()=>{
  const calc=()=>{$('#edition-monthly').textContent=money(Number($('#f_course_total').value||0)/Math.max(1,Number($('#f_installments').value||1)))};
  $('#f_course_total').oninput=$('#f_installments').oninput=calc;
  $('#f_teacher_id').onchange=()=>{$('#f_teacher_pct').value=find('teachers',$('#f_teacher_id').value)?.default_teacher_pct??30};
  calc();
 });
}
// Centavos: la inscripción nunca forma parte del capital del curso.
function enrollmentAmounts(total,reg,n,d,choice){
 let net=total-d*n,first=Math.floor(net/n)+(net%n>0?1:0);
 return {total,reg,n,d,net,choice,feeAmount:choice==='start'?0:reg,courseAmount:choice==='both_total'?net:choice==='both_first'?first:0};
}
function newEnrollment(preselected='',editionId='',percentPreferred=false){
 if(!canEdit())return;
 const editions=list('editions').filter(e=>!isArchived(e)&&['Inscripción','En curso'].includes(e.status));
 if(!editions.length)return notify('Primero cargá una edición disponible.');
 const known=list('students').filter(s=>s.active), req=crypto.randomUUID(),feeGroup=crypto.randomUUID(),courseGroup=crypto.randomUUID();
 const core=[['name','Nombre y apellido','text',1],['dni','DNI'],['phone','Teléfono / WhatsApp'],['email','Correo electrónico','email'],['address','Domicilio'],['birth_date','Fecha de nacimiento','date'],['notes','Observaciones','textarea']];
 let extra='<h3>1. Datos del alumno</h3><div class="field"><label>Buscar alumno existente por nombre o DNI</label><input id="student-lookup" placeholder="Nombre o DNI"></div>'+options('student','Alumno existente (o dejá vacío para cargar uno nuevo)',known.map(s=>[s.id,s.name+(s.dni?' · DNI '+s.dni:'')]),preselected,false)+'<div id="student-data" class="form-grid">'+core.map(f=>field(f,{birth_date:''})).join('')+'</div><div class="help" id="loyalty">Completá los datos o elegí un alumno existente.</div><h3>2. Curso, edición y turno</h3>'+
 options('course','Curso',list('courses').filter(c=>editions.some(e=>e.course_id===c.id)).map(c=>[c.id,c.name]),find('editions',editionId)?.course_id||'')+options('edition','Edición',editions.map(e=>[e.id,editionName(e.id)]),editionId)+
 '<div class="form-grid">'+field(['turn','Turno',turnOptions],{turn:'Sin definir'})+field(['enrolled','Fecha de inscripción','date',1])+field(['due','Vencimiento primera cuota del curso','date',1])+'</div><div class="panel"><div id="enrollment-pricing"></div><label class="checkline"><input id="bonus" type="checkbox"> Alumno bonificado (solo curso)</label><div id="bonus-details" hidden><div class="form-grid"><div class="field"><label>Tipo de descuento</label><select id="bonus-type"><option value="amount">Importe por cuota ($)</option><option value="pct" '+(percentPreferred?'selected':'')+'>Porcentaje del curso (%)</option></select></div>'+field(['discount','Descuento','num'])+field(['reason','Motivo de descuento'])+'</div></div><div id="enrollment-totals" class="pricing"></div></div>'+
 '<h3>3. Inscripción y pago</h3><div class="panel"><div class="field"><label for="enroll-mode">¿Qué abona?</label><select id="enroll-mode">'+(isAdmin()?'<option value="solo">Solo inscripción</option><option value="both_first">Inscripción y cuota</option><option value="both_total">Inscripción y totalidad del curso</option>':'')+'<option value="start">Paga al inicio</option></select></div>'+
 '<div id="fee-pay-details" hidden><h3>Pago de inscripción · <span id="fee-pay-amount"></span></h3>'+paymentBox('fee')+'</div><div id="course-pay-details" hidden><h3>Pago del curso · <span id="course-pay-amount"></span></h3>'+paymentBox('coursepay')+'</div></div>'+
 (!isAdmin()?'<p class="help">Secretaría registra la inscripción; caja podrá cobrar ambos conceptos por separado.</p>':'')+
 '<div id="enroll-payment-date" hidden class="form-grid">'+field(['pay_date','Fecha de cobro','date'])+field(['historical','Carga histórica sin caja','bool'],{historical:false})+'</div>'+
 (!opened()&&isAdmin()?'<p class="help">No hay caja abierta. Abrí caja antes de confirmar cobros, o seleccioná carga histórica si corresponde.</p>':'')+
 '<div class="pricing" id="payment-summary"></div>';
 function values(){
  let e=find('editions',$('#f_edition').value),n=e?.intensive?1:e?.installments||1,total=cents(courseTotal(e)),reg=cents(registrationPrice(e)),raw=Number($('#f_discount').value)||0;
  let d=$('#bonus').checked?($('#bonus-type').value==='pct'?Math.round(total*raw/100/n):cents(raw)):0;
  return {...enrollmentAmounts(total,reg,n,d,$('#enroll-mode').value),e,raw};

 }
 specialModal('Nueva inscripción',[],async(_,f)=>{
  let v=values(),selected=f.get('student');
  if(!v.e)throw Error('Elegí una edición.');
  if(!Number.isSafeInteger(v.net)||v.d<0||v.net<0||($('#bonus').checked&&$('#bonus-type').value==='pct'&&v.raw>100))throw Error('Descuento inválido.');
  if(v.feeAmount<0||v.feeAmount>v.reg||v.courseAmount<0||v.courseAmount>v.net)throw Error('Ingresá un importe válido para cada concepto.');
  let feeParts=v.feeAmount>0?readPayment('fee',v.feeAmount,true).parts:[],courseParts=v.courseAmount>0?readPayment('coursepay',v.courseAmount,true).parts:[];
  let mode=v.courseAmount===0?'inicio':v.courseAmount===v.net?'total':'anticipo';
  let student_data=Object.fromEntries(core.map(([k])=>[k,String(f.get(k)||'').trim()]));
  if(!selected&&!student_data.name)throw Error('Ingresá el nombre del alumno.');
  if(!selected&&student_data.dni&&known.some(s=>s.dni===student_data.dni))throw Error('El DNI ya está registrado. Seleccioná el alumno existente.');
  return rpc('enroll_v18',{choice:v.choice,id:req,fee_group:feeGroup,course_group:courseGroup,student:selected||null,student_data,edition:v.e.id,turn:f.get('turn'),enrolled:f.get('enrolled'),due:f.get('due'),discount:v.d/100,reason:f.get('reason'),mode,expected_registration:v.reg/100,expected_course:v.total/100,fee_parts:feeParts,course_parts:courseParts,pay_date:f.get('pay_date'),historical:f.get('historical')==='true'});
 },{},extra,()=>{
  const norm=x=>String(x||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  const checkStudent=()=>{let s=find('students',$('#f_student').value),e=$('#f_edition').value;$('#student-data').hidden=Boolean(s);$('#student-data').style.display=s?'none':'grid';core.forEach(([k])=>{$('#f_'+k).disabled=Boolean(s)});let prior=s&&existingStudent(s.id,e);$('#loyalty').textContent=prior?'¡Alumno de otro curso! ¿Deseás aplicarle una bonificación especial?':s?'Alumno existente seleccionado.':'Completá los datos del alumno nuevo.';if(prior&&!$('#f_reason').value)$('#f_reason').value='Alumno del instituto';};
  const searchStudents=value=>{let q=norm(value).trim(),rows=known.filter(s=>norm(s.name+' '+(s.dni||'')).includes(q));let prev=$('#f_student').value;$('#f_student').innerHTML='<option value="">Cargar alumno nuevo</option>'+rows.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name+(s.dni?' · DNI '+s.dni:''))+'</option>').join('');if(rows.some(s=>s.id===prev))$('#f_student').value=prev;else if(q&&rows.length===1&&(norm(rows[0].name)===q||norm(rows[0].dni)===q))$('#f_student').value=rows[0].id;checkStudent();};
  bindPay('fee');bindPay('coursepay');
  const calc=()=>{
   let v=values(),net=Math.max(0,v.net);$('#bonus-details').hidden=!$('#bonus').checked;
   $('#enrollment-pricing').innerHTML='<b>Curso: '+money(v.total/100)+'</b><div class="muted">'+v.n+' cuota(s) de aprox. '+money(v.total/v.n/100)+' · No incluye inscripción.</div>';
   $('#enrollment-totals').innerHTML='<div>Descuento del curso <b>'+money(v.d*v.n/100)+'</b></div><div>Cuota bonificada <b>'+money(net/v.n/100)+'</b></div><div>Valor final del curso <strong>'+money(net/100)+'</strong></div><div>Inscripción separada <b>'+money(v.reg/100)+'</b></div><div>Total ambos conceptos <b>'+money((net+v.reg)/100)+'</b></div>';
   $('#fee-pay-details').hidden=v.feeAmount<=0;$('#fee-pay-amount').textContent=money(v.feeAmount/100);
   $('#course-pay-details').hidden=v.courseAmount<=0;$('#course-pay-amount').textContent=money(v.courseAmount/100);
   let qf=v.feeAmount>0?showPayment('fee',v.feeAmount):{gross:0,extra:0},qc=v.courseAmount>0?showPayment('coursepay',v.courseAmount):{gross:0,extra:0};
   $('#enroll-payment-date').hidden=!(v.feeAmount>0||v.courseAmount>0);
   $('#payment-summary').innerHTML='<div>Inscripción abonada (base) <b>'+money(v.feeAmount/100)+'</b></div><div>Curso abonado (base) <b>'+money(v.courseAmount/100)+'</b></div><div>Recargos tarjeta <b>'+money((qf.extra+qc.extra)/100)+'</b></div><div>Total ingreso a caja hoy <strong class="positive">'+money((qf.gross+qc.gross)/100)+'</strong></div><div>Saldo inscripción <b>'+money(Math.max(0,v.reg-v.feeAmount)/100)+'</b></div><div>Saldo curso <b>'+money(Math.max(0,net-v.courseAmount)/100)+'</b></div>';
  };
  const selectEdition=()=>{let e=find('editions',$('#f_edition').value);if(e){$('#f_course').value=e.course_id;$('#f_turn').value=e.turn||'Sin definir';if(!$('#f_turn').value)$('#f_turn').value='Otro';$('#f_due').value=e.start_date;$('#f_due').readOnly=Boolean(e.intensive)}checkStudent();calc()};
  const selectCourse=()=>{let cid=$('#f_course').value,prev=$('#f_edition').value,rows=editions.filter(e=>!cid||e.course_id===cid);$('#f_edition').innerHTML='<option value="">Seleccioná…</option>'+rows.map(e=>'<option value="'+esc(e.id)+'">'+esc(e.name+(e.intensive?' · Intensivo':''))+'</option>').join('');if(rows.some(e=>e.id===prev))$('#f_edition').value=prev;else if(rows.length===1)$('#f_edition').value=rows[0].id;selectEdition()};
  $('#student-lookup').oninput=e=>searchStudents(e.target.value);$('#f_student').onchange=checkStudent;
  $('#f_name').onchange=()=>{let same=known.filter(s=>norm(s.name)===norm($('#f_name').value));if(same.length===1){$('#f_student').value=same[0].id;if($('#f_student').value)checkStudent();else searchStudents($('#f_name').value)}};
  $('#f_dni').onchange=()=>{let same=known.find(s=>s.dni&&norm(s.dni)===norm($('#f_dni').value));if(same){searchStudents(same.dni);$('#f_student').value=same.id;checkStudent()}};
  $('#f_course').onchange=selectCourse;$('#f_edition').onchange=selectEdition;
  $('#modal-form').addEventListener('input',calc);$('#modal-form').addEventListener('change',calc);$('#f_name').required=false;selectCourse();
 });
}
function enrollmentFees(id){
 let r=find('enrollments',id);if(!r)return;
 dialog.innerHTML='<div class="modal-head"><h2>Cuotas · '+esc(name('students',r.student_id))+'</h2><button class="secondary small" id="close-fees">Cerrar</button></div><p>'+esc(editionName(r.edition_id))+' · '+pill(...enrollmentStatus(r))+' · Inscripción pendiente '+money(registrationDue(r))+' · Curso pendiente '+money(courseDue(r))+'</p>'+
 (canEdit()&&lateBills(r).length>2&&r.status==='Activa'?button('Generar plan de pago','plan:'+id,'small'):'')+
 table(['Cuota','Vencimiento','Importe','Pagado','Pendiente','Estado','Acciones'],billsOf(r).map(i=>[esc(installmentLabel(i)),date(i.due_date),money(i.amount),money(paid(i)),money(due(i)),billStatus(i),installmentActions(i)+(canEdit()&&activeBill(i)&&r.status==='Activa'&&due(i)>0?button('Editar cuota','editbill:'+i.id,'secondary small'):'')]));
 if(!dialog.open)dialog.showModal();$('#close-fees').onclick=()=>dialog.close();dialog.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>act(b.dataset.action));
}
function planPayment(id){
 let r=find('enrollments',id),late=r?lateBills(r):[];if(!canEdit()||r?.status!=='Activa'||late.length<3)return notify('Se requieren al menos tres cuotas vencidas.');
 let debt=late.reduce((s,i)=>s+cents(due(i)),0)/100,req=crypto.randomUUID();
 specialModal('Generar plan de pago',[['count','Cantidad de pagos','int',1],['first_due','Primer vencimiento','date',1],['interest','Interés total (%)','num',1]],v=>rpc('plan_v16',{...v,plan:req,id,expected_debt:debt}),{count:3,first_due:plusDay(today(),7),interest:0},'<p>'+esc(name('students',r.student_id))+' · '+esc(editionName(r.edition_id))+'</p><p class="help">'+late.length+' cuotas vencidas · Deuda '+money(debt)+'. Se refinancia solamente la deuda vencida. Las cuotas futuras permanecen sin cambios.</p><div id="plan-totals" class="pricing"></div><p class="muted">No se registra ingreso de caja hasta cobrar. Las cuotas originales quedan en el historial.</p>',()=>{
  let calc=()=>{let interest=Math.round(cents(debt)*Number($('#f_interest').value||0)/100)/100,total=debt+interest,n=Math.max(1,Number($('#f_count').value||1));$('#plan-totals').innerHTML='<div>Interés <b>'+money(interest)+'</b></div><div>Total refinanciado <b>'+money(total)+'</b></div><div>Pago estimado <strong>'+money(total/n)+'</strong></div>'};$('#f_count').oninput=$('#f_interest').oninput=calc;calc();
 });
}
function withdrawEnrollment(id){
 let r=find('enrollments',id);if(!canEdit()||r?.status!=='Activa')return;
 modal('Dar de baja a '+name('students',r.student_id),[['date','Fecha de baja','date',1],['reason','Motivo de baja','textarea',1]],v=>rpc('withdraw_v16',{...v,id}),{date:today(),reason:'Dejó de asistir'},'<p class="help">Se cancela el saldo pendiente de esta inscripción y queda archivada. No se borra ningún cobro ni se cambia la caja. Otras inscripciones del alumno siguen activas.</p>');
}

function movementConcept(m){let i=find('installments',m.installment_id),r=i&&find('enrollments',i.enrollment_id);return (r?.status==='Baja'?'<span class="withdrawn-name">'+esc(name('students',r.student_id))+'</span> '+pill('Alumno de baja','bad')+'<div class="muted">'+esc(m.description)+'</div>':esc(m.description))+'<div class="muted">'+esc(m.category)+'</div>';}
// Configuración de tarjetas y cotizador. Los coeficientes son multiplicadores, no porcentajes.
const registrationPrice=e=>Number(e?.enrollment_fee||0);
const sumPrincipal=ms=>ms.reduce((s,m)=>s+cents(m.principal_amount??m.amount),0)/100;
const surchargeOf=m=>Math.max(0,(cents(m.amount)-cents(m.principal_amount??m.amount))/100);
const surchargeSum=ms=>ms.reduce((s,m)=>s+cents(surchargeOf(m)),0)/100;
const registrationBill=r=>billsOf(r).find(i=>i.number===0);
const registrationDue=r=>{const i=registrationBill(r);return i?due(i):0};
const courseDue=r=>billsOf(r).filter(i=>i.number!==0).reduce((s,i)=>s+cents(due(i)),0)/100;
const registrationReceived=r=>{const i=registrationBill(r);return i?paid(i):0};
const courseReceived=r=>billsOf(r).filter(i=>i.number!==0).reduce((s,i)=>s+cents(paid(i)),0)/100;
const coefficientText=n=>Number(n).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:6});
const validPlans=()=>list('card_plans').filter(p=>p.active).sort((a,b)=>(a.name+' '+a.plan_name).localeCompare(b.name+' '+b.plan_name));
const coefficientCounts=p=>Array.from({length:12},(_,i)=>i+1).filter(n=>p?.coefficients?.[n]!=null);
const isCard=m=>m==='Crédito'||m==='Débito';
const amountRound=(base,scaled,divisor)=>Number((BigInt(base)*BigInt(scaled)+BigInt(divisor)/2n)/BigInt(divisor));
function cardCalculation(base,coef=1,extra=0){
 if(!Number.isSafeInteger(base)||base<0||!Number.isFinite(coef)||coef<1||coef>100||!Number.isFinite(extra)||extra<0||extra>1000)throw Error('Monto o interés inválido.');
 const byCoefficient=amountRound(base,Math.round((coef-1)*1000000),1000000),byExtra=amountRound(base,Math.round(extra*100),10000);
 return {base,byCoefficient,byExtra,gross:base+byCoefficient+byExtra};
}
function configurationView(){
 return head('Configuración','Tarjetas, planes de financiación y coeficientes de cobro.',button('Nueva tarjeta / plan','cardedit:new'))+
 '<div class="panel"><h2>Tarjetas y planes</h2><p class="help">Configurá los coeficientes informados por tu medio de cobro. Ejemplo ficticio: 1,250000 significa un recargo del 25%. Dejá en blanco las cuotas que ese plan no ofrece. No se cargan tasas reales automáticamente.</p>'+
 table(['Tarjeta','Plan','Cuotas disponibles','Estado','Acciones'],list('card_plans').slice().sort((a,b)=>a.name.localeCompare(b.name)||a.plan_name.localeCompare(b.plan_name)).map(p=>[esc(p.name),esc(p.plan_name),coefficientCounts(p).map(n=>pill(n+' × '+coefficientText(p.coefficients[n]))).join(' '),pill(p.active?'Activo':'Inactivo',p.active?'ok':'bad'),button('Editar','cardedit:'+p.id,'secondary small')]))+'</div>';
}
function cardEdit(id){
 if(!isAdmin())return;
 let p=id?find('card_plans',id):null;
 const fields=[['name','Tarjeta / entidad','text',1],['plan_name','Nombre del plan','text',1],['active','Disponible para cobrar','bool']];
 let extra='<p class="help">Ingresá un multiplicador de 1 en adelante. Ejemplo: 1,20 = 20% de recargo; 1,00 = sin recargo. Se admiten hasta 6 decimales. Vacío = cuota no disponible.</p><div class="coefficient-grid">'+Array.from({length:12},(_,i)=>i+1).map(n=>'<div class="field"><label for="coef-'+n+'">'+n+' '+(n===1?'cuota':'cuotas')+'</label><input type="number" min="1" max="100" step="0.000001" inputmode="decimal" id="coef-'+n+'" name="coef_'+n+'" placeholder="No disponible" value="'+esc(p?.coefficients?.[n]??'')+'"><small id="coef-pct-'+n+'" class="muted"></small></div>').join('')+'</div>';
 specialModal(p?'Editar tarjeta / plan':'Nueva tarjeta / plan',fields,async(v,f)=>{
  const coefficients={};
  for(let n=1;n<=12;n++){let x=f.get('coef_'+n);if(x!==null&&x!==''){let val=Number(x);if(!Number.isFinite(val)||val<1||val>100)throw Error('Revisá el coeficiente de '+n+' cuotas.');coefficients[n]=val;}}
  if(!Object.keys(coefficients).length)throw Error('Cargá al menos un coeficiente.');
  await rpc('card_save_v17',{...v,id:id||null,coefficients});
 },p||{plan_name:'',active:true},extra,()=>{
  for(let n=1;n<=12;n++){let el=$('#coef-'+n);let calc=()=>{$('#coef-pct-'+n).textContent=el.value&&Number(el.value)>=1?'Recargo: '+pctText((Number(el.value)-1)*100):'No disponible'};el.oninput=calc;calc();}
 });
}
function payCardHtml(prefix,method){
 const key=prefix+(method==='Débito'?'-debit':'-credit');
 return '<div class="card-payment" id="'+key+'-box" hidden><b>'+esc(methodLabel(method))+'</b><div class="form-grid"><div class="field"><label for="'+key+'-plan">Tarjeta y plan</label><select id="'+key+'-plan"><option value="">Sin plan configurado / manual</option>'+validPlans().filter(p=>method!=='Débito'||p.coefficients?.[1]!=null).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name+' · '+p.plan_name)+'</option>').join('')+'</select></div><div class="field"><label for="'+key+'-count">Cuotas de la tarjeta</label><select id="'+key+'-count"></select></div></div><label class="checkline"><input id="'+key+'-apply" type="checkbox" disabled> Aplicar coeficiente del plan</label><label class="checkline"><input id="'+key+'-extra-on" type="checkbox"> Aplicar interés adicional (%)</label><div class="field" id="'+key+'-extra-box" hidden><label for="'+key+'-extra">Interés adicional sobre el importe base (%)</label><input type="number" min="0" max="1000" step="0.01" value="0" id="'+key+'-extra"></div><div class="muted" id="'+key+'-info"></div></div>';
}
function paymentBox(prefix){
 return '<div class="payment-box"><div class="field"><label for="'+prefix+'-method">Medio de pago</label><select id="'+prefix+'-method">'+[...methods,'Mixto'].map(m=>'<option value="'+esc(m)+'">'+esc(methodLabel(m))+'</option>').join('')+'</select></div><div id="'+prefix+'-mixed" class="form-grid" hidden>'+methods.map((m,k)=>'<div class="field"><label for="'+prefix+'-part-'+k+'">'+esc(methodLabel(m))+' · importe base ($)</label><input type="number" min="0" step="0.01" value="0" id="'+prefix+'-part-'+k+'"></div>').join('')+'</div>'+payCardHtml(prefix,'Crédito')+payCardHtml(prefix,'Débito')+'<div class="pricing" id="'+prefix+'-quote"></div></div>';
}
function cardControls(prefix,method){
 const key=prefix+(method==='Débito'?'-debit':'-credit'), plan=$('#'+key+'-plan'), count=$('#'+key+'-count'), apply=$('#'+key+'-apply');
 const refresh=()=>{let p=find('card_plans',plan.value),prev=Number(count.value),ns=p?coefficientCounts(p):Array.from({length:12},(_,i)=>i+1);if(method==='Débito')ns=ns.filter(n=>n===1);count.innerHTML=ns.map(n=>'<option value="'+n+'">'+n+' '+(n===1?'cuota':'cuotas')+'</option>').join('');if(ns.includes(prev))count.value=String(prev);apply.disabled=!p;apply.checked=Boolean(p)};
 plan.onchange=refresh;refresh();
}
function readPayment(prefix,amount,strict=false){
 if(!Number.isSafeInteger(amount)||amount<0)throw Error('Importe inválido.');
 const method=$('#'+prefix+'-method').value,mixed=method==='Mixto';
 const selected=mixed?methods.map((m,k)=>({method:m,base:cents($('#'+prefix+'-part-'+k).value)})).filter(p=>p.base!==0):amount>0?[{method,base:amount}]:[];
 const allocated=selected.reduce((s,p)=>s+p.base,0);
 if(selected.some(p=>p.base<=0))throw Error('Ingresá importes positivos.');
 if(strict&&amount>0&&mixed&&(selected.length<2||allocated!==amount))throw Error('Distribuí exactamente el importe base entre al menos dos medios.');
 let gross=0;
 const parts=selected.map(({method,base})=>{
  let quote={gross:base},card=null;
  if(isCard(method)){
   const key=prefix+(method==='Débito'?'-debit':'-credit'),p=find('card_plans',$('#'+key+'-plan').value),count=Number($('#'+key+'-count').value),applied=Boolean(p&&$('#'+key+'-apply').checked),conf=p?Number(p.coefficients?.[count]):null,extra=$('#'+key+'-extra-on').checked?Number($('#'+key+'-extra').value):0;
   if(!Number.isInteger(count)||count<1||count>12||p&&!Number.isFinite(conf))throw Error('Elegí una cantidad de cuotas válida.');
   quote=cardCalculation(base,applied?conf:1,extra);
   card={plan_id:p?.id||null,count,apply_coefficient:applied,expected_coefficient:conf,extra_pct:extra};
  }
  gross+=quote.gross;
  return {method,amount:base/100,expected_gross:quote.gross/100,card};
 });
 return {parts,allocated,gross,extra:gross-allocated,mixed};
}
function showPayment(prefix,amount){
 const method=$('#'+prefix+'-method').value,mixed=method==='Mixto';$('#'+prefix+'-mixed').hidden=!mixed;
 for(const m of ['Crédito','Débito']){
  const key=prefix+(m==='Débito'?'-debit':'-credit'),base=mixed?cents($('#'+prefix+'-part-'+methods.indexOf(m)).value):method===m?amount:0;
  $('#'+key+'-box').hidden=!(method===m||mixed&&base>0);$('#'+key+'-extra-box').hidden=!$('#'+key+'-extra-on').checked;
  let p=find('card_plans',$('#'+key+'-plan').value),n=Number($('#'+key+'-count').value)||1,cf=p?.coefficients?.[n],on=$('#'+key+'-apply').checked;
  if(!$('#'+key+'-box').hidden){try{
   let q=cardCalculation(Math.max(0,base),on&&cf?Number(cf):1,$('#'+key+'-extra-on').checked?Number($('#'+key+'-extra').value):0);
   $('#'+key+'-info').textContent=(cf!=null?'Coeficiente configurado: '+coefficientText(cf)+' · '+(on?'Aplicado':'No aplicado')+' · ':'')+'Recargo plan: '+money(q.byCoefficient/100)+' · Interés adicional: '+money(q.byExtra/100)+' · '+n+' cuota(s) de tarjeta de aprox. '+money(q.gross/n/100);
  }catch(e){$('#'+key+'-info').textContent=e.message;}}
 }
 try{
  let q=readPayment(prefix,amount);
  $('#'+prefix+'-quote').innerHTML='<div>Importe base <b>'+money(amount/100)+'</b></div>'+(mixed?'<div>Falta distribuir <b class="'+(q.allocated!==amount?'negative':'positive')+'">'+money((amount-q.allocated)/100)+'</b></div>':'')+'<div>Recargo de tarjeta <b>'+money(q.extra/100)+'</b></div><div>Total a cobrar <strong>'+money(q.gross/100)+'</strong></div>';
  return q;
 }catch(e){$('#'+prefix+'-quote').textContent=e.message;return {gross:0,extra:0,parts:[]};}
}
function bindPay(prefix){cardControls(prefix,'Crédito');cardControls(prefix,'Débito');}
function collectionModal(kind,id='',mixed=false){
 if(!canFinance())return;
 if(!opened()&&!isAdmin())return notify('Primero abrí la caja.');
 let rows,targets,title,selected=id;
 if(kind==='bill'){
  rows=list('installments').filter(i=>due(i)>0&&i.number!==0);if(id){let i=find('installments',id);if(i?.number===0)return collectionModal('inscription',i.enrollment_id,mixed);}
  targets=rows.map(i=>[i.id,studentOf(i)+' · '+editionOf(i)+' · '+installmentLabel(i)+' · Saldo '+money(due(i))]);title='Cobrar cuota del curso';
 }else{
  rows=list('enrollments').filter(r=>(kind==='inscription'?registrationDue(r):courseDue(r))>0);
  targets=rows.map(r=>[r.id,name('students',r.student_id)+' · '+editionName(r.edition_id)+' · Saldo '+money(kind==='inscription'?registrationDue(r):courseDue(r))]);title=kind==='inscription'?'Cobrar inscripción':'Cobrar curso / adelanto de cuotas';
 }
 if(!targets.length)return notify('No hay saldo pendiente de ese concepto.');
 if(selected&&!targets.some(t=>t[0]===selected))return notify('Ese concepto ya no tiene saldo.');
 let req=crypto.randomUUID(),bal=()=>{let t=$('#f_target').value;return kind==='bill'?due(find('installments',t)||{id:'',amount:0}):t?(kind==='inscription'?registrationDue(find('enrollments',t)):courseDue(find('enrollments',t))):0};
 let fields=[['date','Fecha de cobro','date',1]];if(isAdmin())fields.push(['historical','Carga histórica sin caja','bool']);
 let extra=options('target',kind==='bill'?'Cuota del alumno':'Alumno / edición',targets,selected)+'<div class="field"><label for="collect-amount">Importe base que abona ($)</label><input id="collect-amount" type="number" min="0.01" step="0.01" value="0" required></div><p class="muted" id="collection-balance"></p>'+paymentBox('collect')+(!opened()?'<p class="help">No hay caja abierta. Solo administración puede cargar históricos si corresponde.</p>':'');
 specialModal(title,fields,async(v,f)=>{
  const target=f.get('target'),amount=cents($('#collect-amount').value);
  if(!target||amount<=0||amount>cents(bal()))throw Error('Ingresá un importe que no supere el saldo pendiente.');
  let q=readPayment('collect',amount,true);
  return rpc('collect_v17',{id:req,kind,enrollment:kind==='bill'?null:target,installment:kind==='bill'?target:null,date:v.date,historical:Boolean(v.historical),parts:q.parts});
 },{date:today(),historical:false},extra,()=>{
  bindPay('collect');if(mixed)$('#collect-method').value='Mixto';
  const calc=()=>{$('#collection-balance').textContent='Saldo del concepto: '+money(bal());showPayment('collect',cents($('#collect-amount').value))};
  $('#f_target').onchange=()=>{$('#collect-amount').value=bal();calc()};$('#modal-form').addEventListener('input',calc);$('#modal-form').addEventListener('change',calc);if(!selected&&targets.length===1)$('#f_target').value=targets[0][0];$('#collect-amount').value=bal();calc();
 });
}

function collectionMetrics(ms){let inms=ms.filter(m=>m.direction==='in');return '<div class="metrics">'+metric('Inscripciones (base)',money(sumPrincipal(inms.filter(m=>m.category==='Inscripción'))),'positive')+metric('Cursos (base)',money(sumPrincipal(inms.filter(m=>m.category==='Cuota'))),'positive')+metric('Recargos tarjeta',money(surchargeSum(inms)))+'</div>'}
function movementMedium(m){return esc(methodLabel(m.method))+(m.card_details?'<div class="muted">'+esc(m.card_details.name+' · '+m.card_details.plan_name+' · '+m.card_details.count+' cuotas')+'</div>':'')+(surchargeOf(m)>0?'<div class="muted">Base '+money(m.principal_amount)+' · Recargo '+money(surchargeOf(m))+'</div>':'')}
let pwaPrompt=null;
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();pwaPrompt=event;});
window.addEventListener('appinstalled',()=>{pwaPrompt=null;notify('Instituto JLOPEZ instalado.');});
async function installApp(){
 if(window.matchMedia('(display-mode: standalone)').matches||navigator.standalone)return notify('La aplicación ya está instalada.');
 if(pwaPrompt){let prompt=pwaPrompt;pwaPrompt=null;await prompt.prompt();await prompt.userChoice;return;}
 dialog.innerHTML='<div class="modal-head"><h2>Instalar Instituto JLOPEZ</h2><button class="secondary small" id="pwa-close">Cerrar</button></div><p><b>Android o PC (Chrome/Edge):</b> abrí el menú del navegador y elegí Instalar aplicación o Añadir a pantalla de inicio.</p><p><b>iPhone/iPad:</b> abrilo en Safari, tocá Compartir y luego Añadir a pantalla de inicio.</p><p class="muted">La aplicación requiere Internet para acceder a los datos y registrar operaciones.</p>';
 if(!dialog.open)dialog.showModal();$('#pwa-close').onclick=()=>dialog.close();
}
if('serviceWorker' in navigator&&window.isSecureContext){
 window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(err=>console.warn('PWA:',err.message)));
}
(async()=>{if(!session)return login();try{await load();render()}catch(err){clearSession();login(err.message)}})();
