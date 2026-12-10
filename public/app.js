'use strict';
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
const paid=i=>sum(activeMoves().filter(m=>m.installment_id===i.id)), due=i=>!activeBill(i)?0:Math.max(0,Math.round((Number(i.amount)-paid(i))*100)/100);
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
const nav=[['inicio','▦','Panel principal'],['enrollments','♙','Inscripciones y alumnos'],['courses','▤','Cursos'],['editions','▣','Ediciones'],['teachers','♧','Profesores'],['installments','$','Cuotas'],['cash','▰','Caja'],['teacherpay','◈','Pagos a profesores'],['expenses','▥','Gastos fijos'],['reports','▥','Informes'],['users','⚙','Usuarios']];
function allowed(p){return p==='inicio'||(['students','courses','intensives','editions','teachers','enrollments','installments'].includes(p)&&canAcademic())||(['cash','teacherpay','expenses','reports'].includes(p)&&canFinance())||(p==='users'&&isAdmin())}
function render(){
 if(!allowed(page))page='inicio';
 app.innerHTML='<div class="shell"><aside class="side">'+brand()+'<nav class="nav">'+nav.filter(n=>allowed(n[0])).map(n=>'<button class="'+(page===n[0]||page==='intensives'&&n[0]==='courses'?'on':'')+'" data-nav="'+n[0]+'"><span>'+n[1]+'</span>'+n[2]+'</button>').join('')+'</nav><footer>Instituto JLOPEZ<br><span class="muted" style="color:#afc2df">Gestión académica y financiera</span></footer></aside><main class="main"><header class="top"><button class="secondary mobile-menu" id="menu">☰</button><div><b>'+esc(page==='intensives'?'Cursos intensivos':nav.find(n=>n[0]===page)?.[2])+'</b><div class="muted">'+date(today())+'</div></div><div class="statusline"><span class="tag">'+esc(user.name)+' · '+esc(user.role)+'</span><button class="secondary small" id="reload">Actualizar</button><button class="secondary small" id="logout">Salir</button></div></header><div class="content" id="content"></div></main></div>';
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
function movementTable(ms){return table(['Fecha','Concepto','Medio','Importe','Estado',''],ms.slice().sort((a,b)=>b.date.localeCompare(a.date)||String(b.created_at).localeCompare(String(a.created_at))).map(m=>[date(m.date),movementConcept(m),esc(m.method),'<b class="'+(m.direction==='in'?'positive':'negative')+'">'+(m.direction==='in'?'+':'−')+money(m.amount)+'</b>',m.voided_at?pill('Anulado','bad')+'<div class="muted">'+esc(m.void_reason)+'</div>':pill('Confirmado','ok'),button('Comprobante','receipt:'+m.id,'secondary small')+(!m.voided_at&&['Cuota','Honorarios'].includes(m.category)?' '+button('WhatsApp','wa:payment:'+m.id,'wa small'):'')+(isAdmin()&&!m.voided_at&&!find('installments',m.installment_id)?.replaced_by&&(!m.cash_session_id||opened()?.id===m.cash_session_id)?' '+button('Anular','void:'+m.id,'danger small'):'')]))}
const turnOptions='select:Sin definir|Mañana|Tarde|Noche|Otro';
const defs={
 students:{title:'Alumnos',sing:'alumno',sub:'Fichas, datos de contacto y estado.',fields:[['name','Nombre y apellido','text',1],['dni','DNI'],['phone','Teléfono / WhatsApp'],['email','Correo','email'],['address','Domicilio'],['birth_date','Fecha de nacimiento','date'],['notes','Observaciones','textarea'],['active','Activo','bool']],cols:['Alumno','DNI','Teléfono','Estado'],row:r=>[esc(r.name),esc(r.dni),esc(r.phone),pill(r.active?'Activo':'Inactivo',r.active?'ok':'bad')]},
 teachers:{title:'Profesores',sing:'profesor',sub:'Docentes y especialidades.',fields:[['name','Nombre y apellido','text',1],['dni','DNI'],['phone','Teléfono / WhatsApp'],['email','Correo','email'],['specialty','Especialidad'],['default_teacher_pct','Porcentaje profesor (%)','pct',1],['notes','Observaciones','textarea'],['active','Activo','bool']],cols:['Profesor','Especialidad','Teléfono','Profesor / Instituto','Estado'],row:r=>[esc(r.name),esc(r.specialty),esc(r.phone),pctText(r.default_teacher_pct??30)+' / '+pctText(100-(r.default_teacher_pct??30)),pill(r.active?'Activo':'Inactivo',r.active?'ok':'bad')]},
 courses:{title:'Cursos',sing:'curso',sub:'Catálogo general de cursos presenciales.',fields:[['name','Nombre del curso','text',1],['description','Descripción','textarea'],['active','Activo','bool']],cols:['Curso','Descripción','Estado'],row:r=>[esc(r.name),esc(r.description),pill(r.active?'Activo':'Inactivo',r.active?'ok':'bad')]},
 editions:{title:'Ediciones',sing:'edición',sub:'Comisiones, fechas, valores y docentes por edición.',fields:[['course_id','Curso','ref:courses',1],['teacher_id','Profesor','ref:teachers',1],['name','Nombre de edición','text',1],['start_date','Fecha de inicio','date',1],['end_date','Fecha de finalización','date'],['schedule','Días y horarios'],['turn','Turno',turnOptions],['capacity','Cupo','int'],['status','Estado','select:Inscripción|En curso|Finalizada|Cancelada',1],['course_total','Valor total del curso ($)','num',1],['installments','Cantidad de cuotas','int',1],['teacher_pct','Porcentaje profesor (%)','pct',1]],cols:['Curso / edición','Profesor','Inicio','Turno','Cuotas','Total del curso','Estado'],row:r=>[esc(editionName(r.id)),esc(name('teachers',r.teacher_id)),date(r.start_date),esc(r.turn||'—'),esc(r.installments)+' × aprox. '+money(courseTotal(r)/r.installments),money(courseTotal(r)),pill(r.status,r.status==='En curso'?'ok':'')+'<div class="muted">Docente '+pctText(pctOf(r))+'</div>']},
 expenses:{title:'Gastos fijos',sing:'gasto fijo',sub:'Configuración mensual y registro de pagos desde caja.',fields:[['name','Concepto','text',1],['amount','Importe mensual previsto','num',1],['due_day','Día de vencimiento (1–31)','int',1],['active','Activo','bool']],cols:['Concepto','Importe previsto','Vencimiento','Pagado en el mes','Saldo previsto'],row:r=>{let paid=sum(activeMoves().filter(m=>m.expense_id===r.id&&m.period===period));return [esc(r.name),money(r.amount),esc(r.due_day),money(paid),money(Math.max(0,Number(r.amount)-paid))]}},
 users:{title:'Usuarios',sing:'usuario',sub:'Creá usuarios y contraseñas directamente desde el sistema.',fields:[['name','Nombre','text',1],['role','Rol','select:admin|secretaria|caja|consulta',1],['active','Activo','bool']],cols:['Nombre','Usuario','Rol','Estado'],row:r=>[esc(r.name),esc(r.username||(r.id===user.id&&r.role==='admin'?'admin':'Sin alias')),esc(r.role),pill(r.active?'Habilitado':'Pendiente','ok')]}
};
function view(){
 let h='', ms=activeMoves().filter(m=>m.date.slice(0,7)===period), income=sum(ms.filter(m=>m.direction==='in')), out=sum(ms.filter(m=>m.direction==='out'));
 if(page==='inicio'){
 h=head('Panel principal','Resumen actualizado del Instituto JLOPEZ.',(canEdit()?button('Nueva inscripción','enroll'):'')+(canFinance()?button('Ir a caja','go:cash','secondary'):''))+'<div class="metrics">'+(canAcademic()?metric('Alumnos activos',new Set(list('enrollments').filter(r=>r.status==='Activa').map(r=>r.student_id)).size)+metric('Ediciones activas',list('editions').filter(r=>['En curso','Inscripción'].includes(r.status)).length):'')+(canFinance()?metric('Ingresos del mes',money(income),'positive')+metric('Egresos del mes',money(out),'negative'):'')+'</div>';
 if(canFinance())h+='<div class="panels"><section class="panel"><h2>Resultado de movimientos del mes</h2><h1>'+money(income-out)+'</h1><p>Ingresos</p><div class="bartrack"><span style="width:'+Math.round(100*income/Math.max(1,income,out))+'%"></span></div><p style="margin-top:15px">Egresos</p><div class="bartrack out"><span style="width:'+Math.round(100*out/Math.max(1,income,out))+'%"></span></div></section><section class="panel"><h2>Caja principal</h2>'+pill(opened()?'Abierta':'Cerrada',opened()?'ok':'bad')+'<h1 style="margin-top:12px">'+(opened()?money(cashTotal(opened())):'—')+'</h1><p>Efectivo disponible en el turno.</p>'+button('Gestionar caja','go:cash')+'</section></div><div class="panel"><h2>Últimos movimientos</h2>'+movementTable(list('movements').slice().sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))).slice(0,6))+'</div>';
 }else if(page==='intensives'){h=intensiveView();
 }else if(defs[page]){
 let d=defs[page], edit=page==='expenses'?canFinance():page==='users'?isAdmin():canEdit();
 h=head(d.title,d.sub,(page==='courses'?button('CURSOS INTENSIVOS','go:intensives','secondary'):'')+(edit?(page==='users'?button('Nuevo usuario','newuser'):button((page==='editions'?'Nueva ':'Nuevo ')+d.sing,'edit:'+page+':new')):''))+'<div class="panel">'+(page==='expenses'?dateFilter():'')+searchBox()+table([...d.cols,'Acciones'],filter(list(page).filter(r=>page!=='editions'||!r.intensive)).map(r=>[...d.row(r),edit&&(page!=='users'||r.id!==user.id)?button('Editar','edit:'+page+':'+r.id,'secondary small')+(page==='users'?' '+button('Contraseña','userpass:'+r.id,'secondary small'):''):page==='users'&&isAdmin()?button('Contraseña','userpass:'+r.id,'secondary small'):'—']))+'</div>';
 }else if(page==='enrollments'||page==='students'){h=enrollmentView();
 }else if(page==='installments'){
 let rows=list('installments').map(i=>({...i,student:studentOf(i),edition:editionOf(i)}));h=head('Cuotas y cobranzas','Estado de cuenta por alumno y edición. Los cobros parciales actualizan automáticamente los saldos.',canFinance()?button('Cobrar cuota','post:Cuota'):'')+'<div class="metrics">'+metric('Pendiente',money(rows.reduce((s,i)=>s+due(i),0)))+metric('Vencido',money(rows.filter(i=>i.due_date<today()).reduce((s,i)=>s+due(i),0)))+'</div><div class="panel">'+searchBox()+table(['Alumno','Curso / edición','Cuota','Vencimiento','Importe','Pagado','Pendiente','Estado',''],filter(rows).sort((a,b)=>a.due_date.localeCompare(b.due_date)).map(i=>[esc(i.student),esc(i.edition),esc(installmentLabel(i)),date(i.due_date),money(i.amount),money(paid(i)),money(due(i)),billStatus(i),installmentActions(i)]))+'</div>';
 }else if(page==='cash'){
 let s=opened();h=head('Caja y movimientos','Registrá cobros, honorarios y gastos. Los movimientos quedan vinculados a su origen.',s?button('Cerrar caja','close','secondary'):button('Abrir caja','open'))+'<div class="metrics">'+metric('Estado',s?'Abierta':'Cerrada')+metric('Efectivo del turno',s?money(cashTotal(s)):'—')+metric('Ingresos del mes',money(income),'positive')+metric('Egresos del mes',money(out),'negative')+'</div><div class="panel"><h2>Registrar operación</h2><div class="actions">'+['Cuota','Honorarios','Gasto fijo','Otro ingreso','Otro gasto'].map(c=>button(c,'post:'+c,'secondary')).join('')+'</div><p class="muted" style="margin-top:12px">'+(s?'Caja abierta.':'Abrí caja para registrar movimientos de hoy. Administración puede cargar históricos.')+'</p></div><div class="panel">'+dateFilter()+searchBox()+movementTable(filter(list('movements').filter(m=>m.date.slice(0,7)===period)))+'</div><div class="panel"><h2>Historial de cajas</h2>'+table(['Apertura','Fondo inicial','Cierre','Esperado','Declarado','Diferencia'],list('cash_sessions').slice().sort((a,b)=>b.opened_at.localeCompare(a.opened_at)).map(s=>[date(s.opened_at),money(s.opening),s.closed_at?date(s.closed_at):pill('Abierta','ok'),s.closed_at?money(s.expected):'—',s.closed_at?money(s.declared):'—',s.closed_at?money(Number(s.declared)-Number(s.expected)):'—']))+'</div>';
 }else if(page==='teacherpay'){
 let rows=filter(list('editions').map(e=>({...e,teacher:name('teachers',e.teacher_id),course:editionName(e.id)})));
 h=head('Pagos a profesores','Distribución de la recaudación real, pagos y saldos por edición.',button('Registrar pago','post:Honorarios'))+
 '<div class="panel"><p class="help">30% docente / 70% instituto por defecto, o el porcentaje configurado en la ficha del profesor. Cambiá el reparto por edición (también en intensivos). Se calcula sobre matrículas y cuotas efectivamente cobradas, sin anulaciones. Los pagos reales permanecen intactos.</p>'+searchBox()+table(['Profesor / curso','Cobrado','Reparto','Devengado docente','Parte instituto','Pagado','Saldo docente','Acciones'],rows.map(e=>{let t=teacherSummary(e);return [esc(e.teacher)+'<div class="muted">'+esc(e.course)+'</div>',money(t.received),'<b>'+pctText(pctOf(e))+'</b> / '+pctText(100-pctOf(e)),money(t.share),money(t.institute),money(t.paid),t.balance<0?pill('Adelanto '+money(-t.balance),''):'<b>'+money(t.balance)+'</b>',button('Abonar','teacherpay:'+e.id,'small')+(canEdit()?' '+button('Reparto','share:'+e.id,'secondary small'):'')+' '+button('WhatsApp resumen','wa:teacher:'+e.id,'wa small')]}))+'</div><div class="panel"><h2>Historial de pagos a profesores</h2>'+movementTable(list('movements').filter(m=>m.category==='Honorarios'))+'</div>';
 }else if(page==='reports'){
 h=head('Informes','Resultados de caja y contribución por edición. No incluye distribución de gastos generales.',button('Exportar CSV','csv','secondary')+button('Imprimir','print','secondary'))+dateFilter()+'<div class="metrics">'+metric('Ingresos',money(income),'positive')+metric('Egresos',money(out),'negative')+metric('Resultado',money(income-out))+metric('Gastos fijos pagados',money(sum(ms.filter(m=>m.category==='Gasto fijo'))))+'</div><div class="panel"><h2>Resultado directo por edición</h2>'+table(['Edición','Ingresos','Honorarios','Resultado directo'],list('editions').map(e=>{let a=sum(ms.filter(m=>m.edition_id===e.id&&m.direction==='in')),b=sum(ms.filter(m=>m.edition_id===e.id&&m.direction==='out'));return [esc(editionName(e.id)),money(a),money(b),money(a-b)]}))+'</div><div class="panel"><h2>Totales por medio de pago</h2>'+table(['Medio','Ingresos','Egresos'],methods.map(m=>[esc(m),money(sum(ms.filter(x=>x.method===m&&x.direction==='in'))),money(sum(ms.filter(x=>x.method===m&&x.direction==='out')))]))+'</div>';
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
 $('#modal-form').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;let btn=e.target.querySelector('[type=submit]');btn.disabled=true;btn.textContent='Guardando…';try{let raw=new FormData(e.target), values={};fields.forEach(([k,,t='text',required])=>{let v=raw.get(k);values[k]=t==='bool'?v==='true':v===''&&!required?null:['num','int','pct'].includes(t)?Number(v):(t==='password'?String(v??''):String(v??'').trim())});let outcome=await handler(values);dialog.close();try{await load();render();notify('Operación registrada correctamente.');if(outcome?.enrollmentId)enrollmentReceipt(outcome.enrollmentId,outcome.receiptId);else if(outcome?.receiptId)receipt(outcome.receiptId);}catch(err){notify('Guardado, pero no se pudo actualizar: '+err.message)}}catch(err){if($('#modal-error'))$('#modal-error').innerHTML='<div class="error">'+esc(err.message)+'</div>'}finally{busy=false;btn.disabled=false;btn.textContent='Confirmar'}};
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
 if(category==='Cuota'){let rows=list('installments').filter(i=>due(i)>0);if(!rows.length)return notify('No hay cuotas pendientes. Primero inscribí alumnos.');extra=options('target','Cuota pendiente',rows.map(i=>[i.id,studentOf(i)+' · '+editionOf(i)+' · '+installmentLabel(i)+' · Saldo '+money(due(i))]),selected);if(id){let i=find('installments',id);defaults.amount=due(i);defaults.description=studentOf(i)+' · '+editionOf(i)+' · '+installmentLabel(i)}}
 if(category==='Honorarios'){if(!list('editions').length)return notify('Creá una edición y asignale un profesor primero.');extra=options('target','Profesor / edición',list('editions').map(e=>[e.id,name('teachers',e.teacher_id)+' · '+editionName(e.id)+' · Saldo '+money(Math.max(0,teacherSummary(e).balance))]),selected);if(id){let e=find('editions',id);defaults.amount=Math.max(0,teacherSummary(e).balance);defaults.description='Honorarios · '+name('teachers',e.teacher_id)+' · '+editionName(e.id)}}
 if(category==='Gasto fijo'){if(!list('expenses').length)return notify('Primero configurá un gasto fijo.');extra=options('target','Gasto fijo',list('expenses').map(e=>[e.id,e.name+' · '+money(e.amount)]))+'<div class="field"><label>Período al que corresponde</label><input name="period" type="month" required value="'+esc(period)+'"></div>'}
 let requestId=crypto.randomUUID();
 specialModal(category==='Cuota'?'Registrar cobro':category==='Honorarios'?'Registrar pago docente':'Registrar '+category.toLowerCase(),fields,async(v,f)=>{
 if(v.amount<=0)throw Error('El importe debe ser mayor que cero.');
 let target=f.get('target');let mid=await rpc('post',{p_request:requestId,p_category:category,p_description:v.description,p_amount:v.amount,p_method:v.method,p_date:v.date,p_installment:category==='Cuota'?target:null,p_edition:category==='Honorarios'?target:null,p_expense:category==='Gasto fijo'?target:null,p_period:category==='Gasto fijo'?f.get('period'):null,p_historical:Boolean(v.historical)});return {receiptId:mid};
 },defaults,extra+(!opened()?'<p class="help">Sin caja abierta: solo se permite carga histórica por administración.</p>':''),()=>{
 let target=$('#f_target');if(target)target.onchange=()=>{let x=target.value;if(category==='Cuota'){let i=find('installments',x);if(i){$('#f_amount').value=due(i);$('#f_description').value=studentOf(i)+' · '+editionOf(i)+' · '+installmentLabel(i)}}else if(category==='Honorarios'){let e=find('editions',x);if(e){$('#f_amount').value=Math.max(0,teacherSummary(e).balance);$('#f_description').value='Honorarios · '+name('teachers',e.teacher_id)+' · '+editionName(x)}}else{let e=find('expenses',x);if(e){$('#f_amount').value=e.amount;$('#f_description').value=e.name}}};
 });
}
function installmentLabel(i){
 const e=find('editions',find('enrollments',i.enrollment_id)?.edition_id);
 return i.plan_id?'Plan de pago · cuota '+(billsOf(find('enrollments',i.enrollment_id)).filter(b=>b.plan_id===i.plan_id).findIndex(b=>b.id===i.id)+1):e?.intensive?'Abono intensivo':i.number===0?'Matrícula (histórica)':'Cuota '+i.number;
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
 let bills=billsOf(r),total=bills.reduce((n,i)=>n+cents(i.amount),0)/100, collected=bills.reduce((n,i)=>n+cents(paid(i)),0)/100;
 let title='Comprobante de inscripción';
 let lines=['Alumno: '+contact.name,'Curso: '+editionName(e.id),'Inscripción: '+date(r.enrolled_at),'Estado: '+r.status,'Inicio: '+date(e.start_date)];
 if(e.intensive)lines.push('Días: '+(e.intensive_days||[]).map(date).join(', '));
 if(r.turn||e.turn)lines.push('Turno: '+(r.turn||e.turn));
 if(e.schedule)lines.push('Horarios: '+e.schedule);
 if(r.final_price!=null){lines.push('Precio original: '+money(r.original_price??r.final_price),'Bonificación: '+(r.discount_monthly!=null?money(r.discount_monthly)+' por cuota':pctText(r.discount_pct||0)),'Valor acordado: '+money(r.final_price));}
 else lines.push('Valor original de cuotas e inscripción histórica: '+money(bills.filter(i=>!i.plan_id).reduce((n,i)=>n+Number(i.amount),0)));
 lines.push('Total efectivamente abonado: '+money(collected),'Saldo pendiente actual: '+money(outstanding(r)));
 let initial=activeMoves().filter(m=>m.payment_group===r.id);if(initial.length)lines.push('Cobro de inscripción: '+money(sum(initial)), 'Medios: '+methods.filter(k=>initial.some(m=>m.method===k)).map(k=>methodLabel(k)+' '+money(sum(initial.filter(m=>m.method===k)))).join(' / '));
 let first=bills.filter(activeBill).sort((a,b)=>a.due_date.localeCompare(b.due_date))[0];if(first)lines.push('Primer vencimiento: '+date(first.due_date));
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
 let multi=new Set(rows.map(x=>x.installment_id)).size>1;
 if(i&&multi)lines.push('Concepto: '+m.description,'Cuotas incluidas: '+[...new Set(rows.map(x=>installmentLabel(find('installments',x.installment_id))))].join(', '));
 else if(i)lines.push('Concepto: '+installmentLabel(i),'Vencimiento: '+date(i.due_date));
 else lines.push('Concepto: '+m.description);
 lines.push('Fecha del pago: '+date(m.date));
 if(rows.length>1&&confirmed.length){lines.push('Medios confirmados: '+methods.filter(k=>confirmed.some(m=>m.method===k)).map(k=>k+' '+money(sum(confirmed.filter(m=>m.method===k)))).join(' / '));}
 else lines.push('Medio: '+m.method);
 if(allVoided)lines.push('Importe original anulado: '+money(sum(rows)));
 lines.push('Importe confirmado: '+money(amount),'Estado: '+(allVoided?'ANULADO':partiallyVoided?'Parcialmente anulado':'Confirmado'));
 if(i)lines.push('Saldo pendiente actual (al '+date(today())+'): '+money(multi?outstanding(r):due(i)));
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
function enrollmentReceipt(id,mid){showDocument(enrollmentDocument(id));if(mid&&dialog.open){let b=document.createElement('button');b.className='secondary';b.textContent='Ver comprobante del cobro';b.onclick=()=>receipt(mid);dialog.querySelector('.actions')?.append(b)}}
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
  return head(editionName(e.id),'Curso intensivo · '+(e.intensive_days||[]).map(date).join(' · '),button('Volver','intback','secondary')+(canEdit()&&!e.archived_at&&['Inscripción','En curso'].includes(e.status)?button('Inscribir alumno','intenroll:'+e.id)+button('Bonificación % (alumno existente)','intpercent:'+e.id,'secondary'):''))+
  '<div class="metrics">'+metric('Alumnos',String(rows.length))+metric('Total neto',money(total))+metric('Cobrado',money(collected),'positive')+metric('Pendiente',money(rows.reduce((s,r)=>s+cents(outstanding(r)),0)/100))+'</div><div class="panel"><p>'+pill(intensiveStatus(e),e.archived_at?'':'ok')+' · Profesor: '+esc(name('teachers',e.teacher_id))+' · Precio de lista: '+money(e.fee)+'</p>'+searchBox()+table(['Alumno','Precio original','Bonificación','Total','Cobrado','Saldo','Vence','Acciones'],filter(rows.map(r=>({...r,student:name('students',r.student_id)}))).map(r=>{let i=intensiveBill(r),owed=i?due(i):0;return [esc(r.student)+(r.status==='Baja'?' '+pill('De baja','bad'):''),money(r.original_price),esc(r.discount_pct)+'%'+(r.discount_reason?'<div class="muted">'+esc(r.discount_reason)+'</div>':''),money(r.final_price),money(i?paid(i):0),money(owed),date(e.start_date),(i?installmentActions(i):'')+' '+button('Comprobante','enrollreceipt:'+r.id,'secondary small')+' '+button('WhatsApp inscripción','wa:enrollment:'+r.id,'wa small')]}))+'</div>';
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
 const fields=[['course','Nombre del curso','text',1],['name','Nombre de edición / grupo','text',1],['teacher_id','Profesor','ref:teachers',1],['schedule','Horarios','text'],['capacity','Cupo máximo (opcional)','int'],['fee','Precio total por alumno','num',1],['teacher_pct','Porcentaje profesor (%)','pct',1],['status','Estado','select:Inscripción|En curso|Finalizada|Cancelada',1]];
 let defaults={...(e||{}),course:e?name('courses',e.course_id):'',name:e?.name||'Edición '+today(),status:e?.status||'Inscripción',fee:e?.fee||0,teacher_fee:e?.teacher_fee||0,teacher_pct:pctOf(e)};
 const extra='<p class="help">El instituto recibe el resto del porcentaje del profesor, calculado sobre cobros reales.</p><div class="panel"><h3>Días de clase</h3><p class="muted">Agregá 2, 3 o más fechas, consecutivas o no.</p><div id="int-days"></div><button class="secondary" type="button" id="add-day" style="margin-top:12px">+ Agregar día</button></div>';
 specialModal(e?'Editar intensivo':'Nuevo curso intensivo',fields,async(v)=>{
  let days=Array.from(document.querySelectorAll('.int-day')).map(x=>x.value);
  if(!days.length||days.some(x=>!x)||new Set(days).size!==days.length)throw Error('Completá las fechas sin repetir.');
  await rpc('intensive_save',{p_id:id,p_course:v.course,p_name:v.name,p_teacher:v.teacher_id,p_days:days,p_schedule:v.schedule,p_capacity:v.capacity,p_price:v.fee,p_teacher_fee:e?.teacher_fee||0,p_teacher_pct:v.teacher_pct,p_status:v.status});
 },defaults,extra,()=>{
  (e?.intensive_days?.length?e.intensive_days:[today(),plusDay(today(),1),plusDay(today(),2)]).forEach(addDay);
  $('#f_teacher_id').onchange=()=>{$('#f_teacher_pct').value=find('teachers',$('#f_teacher_id').value)?.default_teacher_pct??30};
  $('#add-day').onclick=()=>{let rows=Array.from(document.querySelectorAll('.int-day'));addDay(plusDay(rows.at(-1)?.value||today(),1))};
 });
}
function intensiveEnroll(id){
 let e=find('editions',id);if(!e||e.archived_at)return;
 let available=list('students').filter(s=>s.active&&!intensiveEnrollments(id).some(r=>r.student_id===s.id));
 if(!available.length)return newEnrollment('',id);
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
 if(a==='intenroll'){if(canEdit())newEnrollment('',b);return}
 if(a==='intpercent'){if(canEdit())intensiveEnroll(b);return}
 if(a==='intstudents'){intensiveStudents(b);return}
 if(a==='intarchive'){if(canEdit())modal(c==='hide'?'Ocultar intensivo':c==='restore'?'Restaurar intensivo':'Archivar intensivo',[],()=>rpc('intensive_archive',{p_id:b,p_action:c}),{},'<p>Se conservarán inscripciones, saldos y movimientos de caja. Esta acción no modifica los importes.</p>');return}
 if(a==='mix'){mixedPayment(b);return}
 if(a==='go'){page=b;search='';render();return}
 if(a==='edit'){if(b==='students'&&!canEdit())return;if(b==='teachers'){if(canEdit())teacherEdit(c==='new'?null:c);return}if(b==='editions'){if(canEdit())editionEdit(c==='new'?null:c);return}let d=defs[b], r=c==='new'?{}:find(b,c);if(!d||!r)return;modal((c==='new'?'Nuevo ':'Editar ')+d.sing,d.fields,async v=>{await save(b,v,c==='new'?null:c)},r,b==='teachers'?'<p class="help">Porcentaje predeterminado para nuevas ediciones. Las ediciones y pagos existentes no cambian.</p>':'');return}
 if(a==='enroll'){newEnrollment();return}
 if(a==='enrollstudent'){newEnrollment(b);return}
 if(a==='enrollmentfees'){enrollmentFees(b);return}
 if(a==='plan'){planPayment(b);return}
 if(a==='withdraw'){withdrawEnrollment(b);return}
 if(a==='enrollmentturn'){let r=find('enrollments',b);if(canEdit()&&r)modal('Modificar turno',[['turn','Turno',turnOptions,1]],v=>rpc('turn_v16',{id:b,turn:v.turn}),{turn:r.turn||find('editions',r.edition_id)?.turn||'Sin definir'});return}
 if(a==='editbill'){let i=find('installments',b);if(canEdit()&&i&&activeBill(i)&&due(i)>0)modal('Editar cuota',[['amount','Importe total de la cuota','num',1],['due','Vencimiento','date',1]],v=>rpc('edit_bill_v16',{id:b,...v}),{amount:i.amount,due:i.due_date},'<p class="help">Cobrado: '+money(paid(i))+'. Se conserva el historial y el importe no puede ser menor al cobrado.</p>');return}
 if(a==='studentfees'){page='installments';search=name('students',b);render();return}
 if(a==='collect'){post('Cuota',b);return}
 if(a==='post'){post(b);return}
 if(a==='open'){modal('Abrir caja',[['opening','Efectivo inicial','num',1]],v=>rpc('open',{p_opening:v.opening}));return}
 if(a==='close'){let s=opened();if(!s)return;modal('Cerrar caja',[['declared','Efectivo contado','num',1],['notes','Observaciones','textarea']],v=>rpc('close',{p_id:s.id,p_declared:v.declared,p_notes:v.notes}),{declared:cashTotal(s)},'<p class="help">Efectivo esperado: '+money(cashTotal(s))+' (no incluye transferencias ni tarjetas).</p>');return}
 if(a==='void'){modal('Anular movimiento',[['reason','Motivo de anulación','textarea',1]],v=>rpc('void',{p_id:b,p_reason:v.reason}),{},'<p class="help">Se conservará el historial y se recalcularán los saldos. No se borrará el registro.</p>');return}
 if(a==='receipt'){receipt(b);return}if(a==='csv'){csv();return}if(a==='print'){window.print();return}
}
const courseTotal=e=>Number(e?.intensive?e.fee:e?.course_total??(Number(e?.fee||0)*Number(e?.installments||1)));
const billsOf=r=>list('installments').filter(i=>i.enrollment_id===r.id).sort((a,b)=>a.number-b.number);
const activeBill=i=>!i.replaced_by&&!i.cancelled_at&&find('enrollments',i.enrollment_id)?.status!=='Baja';
const lateBills=r=>billsOf(r).filter(i=>due(i)>0&&i.due_date<today());
const outstanding=r=>billsOf(r).reduce((s,i)=>s+cents(due(i)),0)/100;
function enrollmentStatus(r){
 if(r.status==='Baja')return ['De baja','bad'];
 if(r.status==='Finalizada')return ['Finalizada',''];
 const late=lateBills(r).length;
 if(late>2)return ['En mora','bad'];if(late)return ['Atrasado','warn'];
 if(billsOf(r).some(i=>i.plan_id&&due(i)>0))return ['Plan de pago',''];
 if(outstanding(r)===0)return ['Curso abonado','ok'];
 return ['Al día','ok'];
}
function billStatus(i){
 if(i.replaced_by)return pill('Refinanciada');
 if(i.cancelled_at||(!activeBill(i)&&paid(i)<Number(i.amount)))return pill('Baja / cancelada','bad');
 return due(i)===0?pill('Pagada','ok'):pill(i.due_date<today()?'Vencida':'Pendiente',i.due_date<today()?'bad':'');
}
let enrollmentFilter='Todos',expandedEditions=new Set(),expandedCourses=new Set(),openedCourseDefaults=false;
function enrollmentView(){
 const all=list('enrollments'), active=all.filter(r=>r.status==='Activa'), late=active.filter(r=>lateBills(r).length);
 if(!openedCourseDefaults){let e=list('editions').find(e=>all.some(r=>r.edition_id===e.id));if(e){expandedCourses.add(e.course_id);expandedEditions.add(e.id)}openedCourseDefaults=true}
 let h=head('Inscripciones y alumnos','Inscribí alumnos, organizá los cursos y administrá cuotas y bonificaciones.',canEdit()?button('Nueva inscripción','enroll'):'');
 h+='<div class="metrics">'+metric('Alumnos activos',new Set(active.map(r=>r.student_id)).size)+metric('Inscripciones al día',active.length-late.length,'positive')+metric('Inscripciones con deuda',late.length,'negative')+metric('De baja',all.filter(r=>r.status==='Baja').length)+'</div>';
 h+='<div class="panel"><div class="form-grid"><div class="field"><label>Buscar alumno, DNI, curso o edición</label>'+searchBox()+'</div><div class="field"><label>Estado</label><select id="enrollment-filter">'+['Todos','Al día','Con deuda','Plan de pago','Curso abonado','De baja','Finalizada'].map(x=>'<option '+(x===enrollmentFilter?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></div></div><h2>Alumnos por curso</h2>';
 const matched=r=>{
  let e=find('editions',r.edition_id),s=find('students',r.student_id),q=search.toLowerCase(),status=enrollmentStatus(r)[0];
  let visible=enrollmentFilter==='Todos'?r.status!=='Baja':enrollmentFilter==='Con deuda'?r.status==='Activa'&&lateBills(r).length>0:enrollmentFilter==='Al día'?r.status==='Activa'&&lateBills(r).length===0:status===enrollmentFilter;
  return visible&&[s?.name,s?.dni,s?.phone,editionName(r.edition_id),r.turn,e?.turn].join(' ').toLowerCase().includes(q);
 };
 let rendered=0;
 for(let c of list('courses').slice().sort((a,b)=>a.name.localeCompare(b.name))){
  const editions=list('editions').filter(e=>e.course_id===c.id), rows=all.filter(r=>editions.some(e=>e.id===r.edition_id)&&matched(r));
  if(!rows.length)continue;rendered++;
  let open=expandedCourses.has(c.id)||Boolean(search);
  h+='<details class="course-group" data-course-group="'+esc(c.id)+'" '+(open?'open':'')+'><summary><div><b>'+esc(c.name)+'</b><div class="muted">'+rows.length+' inscripción(es) · '+editions.filter(e=>rows.some(r=>r.edition_id===e.id)).length+' edición(es)</div></div>'+pill(rows.filter(r=>lateBills(r).length).length+' con deuda',rows.some(r=>lateBills(r).length)?'warn':'ok')+'</summary>';
  for(let e of editions){let rs=rows.filter(r=>r.edition_id===e.id);if(!rs.length)continue;
   h+='<details class="edition-group" data-edition-group="'+esc(e.id)+'" '+(expandedEditions.has(e.id)||Boolean(search)?'open':'')+'><summary><div><b>'+esc(e.name)+(e.intensive?' · Intensivo':'')+'</b><div class="muted">'+esc(e.turn||e.schedule||'Turno sin definir')+' · '+rs.length+' alumnos'+(e.archived_at?' · Archivada':'')+'</div></div>'+pill(rs.filter(r=>lateBills(r).length).length+' con deuda',rs.some(r=>lateBills(r).length)?'warn':'ok')+'</summary>'+
    table(['Alumno','Turno','Estado','Vencidas','Saldo','Acciones'],rs.sort((a,b)=>name('students',a.student_id).localeCompare(name('students',b.student_id))).map(r=>{
     let s=find('students',r.student_id),st=enrollmentStatus(r),normal=billsOf(r).find(i=>!i.plan_id&&i.number>0),bonus=Number(r.discount_monthly||r.discount_pct||0)>0;
     return [esc(s?.name)+(s?.dni?'<div class="muted">DNI '+esc(s.dni)+'</div>':'')+(bonus?pill('Bonificado','ok'):'')+(normal?'<div class="muted">Cuota '+money(normal.amount)+'</div>':''),esc(r.turn||e.turn||'—'),pill(...st),esc(lateBills(r).length),money(outstanding(r)),button('Cuotas','enrollmentfees:'+r.id,'secondary small')+' '+button('Comprobante','enrollreceipt:'+r.id,'secondary small')+' '+button('WhatsApp','wa:enrollment:'+r.id,'wa small')+(canEdit()?button('Editar datos','edit:students:'+r.student_id,'secondary small')+ (r.status==='Activa'?button('Turno','enrollmentturn:'+r.id,'secondary small')+(lateBills(r).length>2?button('Plan de pago','plan:'+r.id,'small'):'')+button('Dar de baja','withdraw:'+r.id,'danger small'):''):'')];
    }))+'</details>';
  }
  h+='</details>';
 }
 if(!rendered)h+='<div class="empty">No hay inscripciones para este filtro.</div>';
 const unassigned=list('students').filter(s=>!all.some(r=>r.student_id===s.id)&&JSON.stringify(s).toLowerCase().includes(search.toLowerCase()));
 if(unassigned.length&&enrollmentFilter==='Todos')h+='<h2 style="margin-top:20px">Alumnos sin inscripción</h2>'+table(['Alumno','DNI','Contacto','Acciones'],unassigned.map(s=>[esc(s.name),esc(s.dni),esc(s.phone),canEdit()?button('Inscribir','enrollstudent:'+s.id,'small')+button('Editar','edit:students:'+s.id,'secondary small'):'—']));
 return h+'</div>';
}
function teacherEdit(id){
 let t=id?find('teachers',id):null;
 specialModal(t?'Editar profesor':'Nuevo profesor',defs.teachers.fields,v=>save('teachers',v,id),{...t,default_teacher_pct:t?.default_teacher_pct??30},'<div class="pricing" id="teacher-split"></div><p class="help">Este porcentaje se propone al crear una edición nueva. Las ediciones existentes y los pagos anteriores no cambian.</p>',()=>{
  let calc=()=>{let p=Math.max(0,Math.min(100,Number($('#f_default_teacher_pct').value)||0));$('#teacher-split').innerHTML='<div>Profesor <b>'+pctText(p)+'</b></div><div>Instituto <strong>'+pctText(100-p)+'</strong></div><div>Ejemplo sobre $100.000: <b>'+money(p*1000)+' / '+money((100-p)*1000)+'</b></div>'};$('#f_default_teacher_pct').oninput=calc;calc();
 });
}
function editionEdit(id){
 let e=id?find('editions',id):null,d=defs.editions;
 let defaults={...e,course_total:e?courseTotal(e):0,installments:e?.installments||1,teacher_pct:pctOf(e),status:e?.status||'Inscripción',turn:e?.turn||'Sin definir'};
 specialModal(e?'Editar edición':'Nueva edición',d.fields,async v=>{
  if(v.installments<1||v.installments>60||!Number.isInteger(v.installments))throw Error('Cantidad de cuotas entre 1 y 60.');
  v.fee=Math.round(v.course_total*100/v.installments)/100;
  await save('editions',v,id);
 },defaults,'<div class="panel"><h3>Cuota mensual estimada</h3><strong id="edition-monthly">—</strong><p class="muted">Se ajusta la diferencia de centavos al generar cuotas. Los cambios de precio no modifican inscripciones ni cobros anteriores.</p></div><p class="help">El porcentaje inicial se toma del profesor seleccionado; podés cambiarlo solo para esta edición.</p>',()=>{
  const calc=()=>{$('#edition-monthly').textContent=money(Number($('#f_course_total').value||0)/Math.max(1,Number($('#f_installments').value||1)))};
  $('#f_course_total').oninput=$('#f_installments').oninput=calc;
  $('#f_teacher_id').onchange=()=>{$('#f_teacher_pct').value=find('teachers',$('#f_teacher_id').value)?.default_teacher_pct??30};
  calc();
 });
}
function newEnrollment(preselected='',editionId=''){
 if(!canEdit())return;
 const editions=list('editions').filter(e=>!e.archived_at&&['Inscripción','En curso'].includes(e.status));
 if(!editions.length)return notify('Primero cargá una edición disponible.');
 const known=list('students').filter(s=>s.active), req=crypto.randomUUID();
 const core=[['name','Nombre y apellido','text',1],['dni','DNI'],['phone','Teléfono / WhatsApp'],['email','Correo electrónico','email'],['address','Domicilio'],['birth_date','Fecha de nacimiento','date'],['notes','Observaciones','textarea']];
 let extra='<h3>1. Datos del alumno</h3><div class="field"><label>Buscar alumno existente por nombre o DNI</label><input id="student-lookup" placeholder="Nombre o DNI"></div>'+options('student','Alumno existente (o dejá vacío para cargar uno nuevo)',known.map(s=>[s.id,s.name+(s.dni?' · DNI '+s.dni:'')]),preselected,false)+'<div id="student-data" class="form-grid">'+core.map(f=>field(f,{birth_date:''})).join('')+'</div><div class="help" id="loyalty">Completá los datos o elegí un alumno existente.</div><h3>2. Curso, edición y turno</h3>'+
 options('course','Curso',list('courses').filter(c=>editions.some(e=>e.course_id===c.id)).map(c=>[c.id,c.name]),find('editions',editionId)?.course_id||'')+options('edition','Edición',editions.map(e=>[e.id,editionName(e.id)]),editionId)+
 '<div class="form-grid">'+field(['turn','Turno',turnOptions],{turn:'Sin definir'})+field(['enrolled','Fecha de inscripción','date',1])+field(['due','Vencimiento primera cuota','date',1])+'</div><div class="panel"><div id="enrollment-pricing"></div><label class="checkline"><input id="bonus" type="checkbox"> Alumno bonificado</label><div id="bonus-details" hidden><div class="form-grid">'+field(['discount','Descuento por cuota ($)','num',1])+field(['reason','Motivo de descuento'])+'</div></div><div id="enrollment-totals" class="pricing"></div></div><h3>3. Inscripción y pago</h3>'+
 '<div class="field"><label>¿Qué abona?</label><select id="f_mode" name="mode">'+(isAdmin()?'<option value="total">Abona la totalidad del curso</option><option value="anticipo">Solo inscripción / anticipo</option>':'')+'<option value="inicio" selected>Abona al inicio del curso / sin cobro hoy</option></select></div>'+
 (!isAdmin()?'<p class="help">La inscripción se guarda sin cobro. El personal de caja puede registrar el pago desde Cuotas.</p>':'')+
 '<div id="payment-details" hidden>'+(opened()?'':'<p class="help">No hay caja abierta. Abrí caja antes de confirmar un cobro, o seleccioná carga histórica si corresponde.</p>')+'<div class="form-grid">'+field(['received','Importe recibido hoy ($)','num',1])+field(['method','Medio de pago','select:Efectivo|Transferencia|Débito|Crédito|Mercado Pago|Otro|Mixto',1])+field(['pay_date','Fecha de cobro','date',1])+field(['historical','Carga histórica sin caja','bool'],{historical:false})+'</div><div id="mixed-details" hidden class="form-grid">'+methods.map((m,k)=>field(['part_'+k,methodLabel(m)+' ($)','num'],{})).join('')+'</div><p id="mixed-check" class="muted"></p></div><div class="pricing" id="payment-summary"></div>';
 specialModal('Nueva inscripción',[],async(_,f)=>{
  let e=find('editions',f.get('edition')),selected=f.get('student');
  if(!e)throw Error('Elegí una edición.');
  let n=e.intensive?1:e.installments,total=cents(courseTotal(e)),d=$('#bonus').checked?cents(f.get('discount')):0,net=total-d*n,mode=f.get('mode'),amt=mode==='inicio'?0:mode==='total'?net:cents(f.get('received'));
  if(d<0||net<0)throw Error('El descuento supera el valor del curso.');
  if(mode==='anticipo'&&(amt<=0||amt>=net))throw Error('El anticipo debe ser mayor a cero y menor que el total.');
  let parts=[];
  if(amt>0){if(f.get('method')==='Mixto'){parts=methods.map((method,k)=>({method,amount:cents(f.get('part_'+k))/100})).filter(p=>p.amount>0);if(parts.length<2||parts.reduce((s,p)=>s+cents(p.amount),0)!==amt)throw Error('Distribuí el total entre al menos dos medios.');}else parts=[{method:f.get('method'),amount:amt/100}];}
  let student_data=Object.fromEntries(core.map(([k])=>[k,String(f.get(k)||'').trim()]));
  if(!selected&&!student_data.name)throw Error('Ingresá el nombre del alumno.');
  if(!selected&&student_data.dni&&known.some(s=>s.dni===student_data.dni))throw Error('El DNI ya está registrado. Seleccioná el alumno existente.');
  return rpc('enroll_v16',{id:req,student:selected||null,student_data,edition:e.id,turn:f.get('turn'),enrolled:f.get('enrolled'),due:f.get('due'),discount:d/100,reason:f.get('reason'),mode,parts,pay_date:f.get('pay_date'),historical:f.get('historical')==='true'});
 },{},extra,()=>{
  const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const checkStudent=()=>{let s=find('students',$('#f_student').value),e=$('#f_edition').value;$('#student-data').hidden=Boolean(s);$('#student-data').style.display=s?'none':'grid';core.forEach(([k])=>{$('#f_'+k).disabled=Boolean(s)});let prior=s&&existingStudent(s.id,e);$('#loyalty').textContent=prior?'¡Alumno de otro curso! ¿Deseás aplicar una bonificación especial?':s?'Alumno existente seleccionado.':'Completá los datos del alumno nuevo.';if(prior&&!$('#f_reason').value)$('#f_reason').value='Alumno del instituto';};
  const searchStudents=value=>{let q=norm(value).trim(),rows=known.filter(s=>norm(s.name+' '+(s.dni||'')).includes(q));let prev=$('#f_student').value;$('#f_student').innerHTML='<option value="">Cargar alumno nuevo</option>'+rows.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name+(s.dni?' · DNI '+s.dni:''))+'</option>').join('');if(rows.some(s=>s.id===prev))$('#f_student').value=prev;else if(q&&rows.length===1&&(norm(rows[0].name)===q||norm(rows[0].dni)===q))$('#f_student').value=rows[0].id;checkStudent();};
  const calc=()=>{let e=find('editions',$('#f_edition').value),n=e?.intensive?1:e?.installments||1,total=cents(courseTotal(e)),d=$('#bonus').checked?Math.max(0,cents($('#f_discount').value)):0,net=Math.max(0,total-d*n);$('#bonus-details').hidden=!$('#bonus').checked;$('#enrollment-pricing').innerHTML='<b>Valor original: '+money(total/100)+'</b><div class="muted">'+n+' cuota(s) de aproximadamente '+money(total/n/100)+'</div>';$('#enrollment-totals').innerHTML='<div>Descuento total <b>'+money(d*n/100)+'</b></div><div>Cuota bonificada <b>'+money(net/n/100)+'</b></div><div>Valor final del curso <strong>'+money(net/100)+'</strong></div>';let mode=$('#f_mode').value,amt=mode==='inicio'?0:mode==='total'?net:cents($('#f_received').value);$('#payment-details').hidden=mode==='inicio';$('#f_received').readOnly=mode==='total';if(mode==='total')$('#f_received').value=net/100;let mix=$('#f_method').value==='Mixto'&&mode!=='inicio';$('#mixed-details').hidden=!mix;$('#mixed-details').style.display=mix?'grid':'none';$('#mixed-check').textContent=mix?'Pendiente de distribuir: '+money((amt-methods.reduce((s,m,k)=>s+cents($('#f_part_'+k).value),0))/100):'';$('#payment-summary').innerHTML='<div>Ingreso a caja hoy <b class="positive">'+money(amt/100)+'</b></div><div>Saldo pendiente <b>'+money(Math.max(0,net-amt)/100)+'</b></div>';};
  const selectEdition=()=>{let e=find('editions',$('#f_edition').value);if(e){$('#f_course').value=e.course_id;$('#f_turn').value=e.turn||'Sin definir';if(!$('#f_turn').value)$('#f_turn').value='Otro';$('#f_due').value=e.start_date;$('#f_due').readOnly=Boolean(e.intensive)}checkStudent();calc()};
  const selectCourse=()=>{let cid=$('#f_course').value,prev=$('#f_edition').value,rows=editions.filter(e=>!cid||e.course_id===cid);$('#f_edition').innerHTML='<option value="">Seleccioná…</option>'+rows.map(e=>'<option value="'+esc(e.id)+'">'+esc(e.name+(e.intensive?' · Intensivo':''))+'</option>').join('');if(rows.some(e=>e.id===prev))$('#f_edition').value=prev;else if(rows.length===1)$('#f_edition').value=rows[0].id;selectEdition()};
  $('#student-lookup').oninput=e=>searchStudents(e.target.value);$('#f_student').onchange=checkStudent;$('#f_name').onchange=()=>{let same=known.filter(s=>norm(s.name)===norm($('#f_name').value));if(same.length===1){$('#f_student').value=same[0].id;if($('#f_student').value)checkStudent();else searchStudents($('#f_name').value)}};$('#f_dni').onchange=()=>{let same=known.find(s=>s.dni&&norm(s.dni)===norm($('#f_dni').value));if(same){searchStudents(same.dni);$('#f_student').value=same.id;checkStudent()}};
  $('#f_course').onchange=selectCourse;$('#f_edition').onchange=selectEdition;$('#modal-form').addEventListener('input',calc);$('#modal-form').addEventListener('change',calc);selectCourse();
  // Los campos ocultos no deben impedir la selección de pago sin cobro o descuento.
  $('#f_discount').required=false;$('#f_received').required=false;$('#f_pay_date').required=false;$('#f_name').required=false;
 });
}
function enrollmentFees(id){
 let r=find('enrollments',id);if(!r)return;
 dialog.innerHTML='<div class="modal-head"><h2>Cuotas · '+esc(name('students',r.student_id))+'</h2><button class="secondary small" id="close-fees">Cerrar</button></div><p>'+esc(editionName(r.edition_id))+' · '+pill(...enrollmentStatus(r))+' · Saldo '+money(outstanding(r))+'</p>'+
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
(async()=>{if(!session)return login();try{await load();render()}catch(err){clearSession();login(err.message)}})();
