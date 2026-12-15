const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const elements=new Map();const make=(id)=>({id,value:'',checked:false,hidden:false,disabled:false,innerHTML:'',textContent:'',style:{},classList:{add(){},remove(){}},querySelector(){return null},querySelectorAll(){return []}});
const doc={querySelector(sel){if(!elements.has(sel))elements.set(sel,make(sel));return elements.get(sel)},querySelectorAll(){return []}};
const ctx=vm.createContext({console,Intl,Date,Math,JSON,Set,Map,Number,String,Array,Object,BigInt,crypto:require('crypto').webcrypto,sessionStorage:{getItem(){return null}},document:doc,window:{addEventListener(){}},navigator:{},setTimeout,clearTimeout});
vm.runInContext(fs.readFileSync('public/app.js','utf8').split('(async()=>{if(!session)')[0],ctx);
const q=x=>vm.runInContext(x,ctx);
q(`
 user={id:'u',name:'Admin',role:'admin',active:true};
 data={
 students:[{id:'s',name:'Juan Pérez',active:true,dni:'1',phone:'1234567890'}],
 teachers:[{id:'t',name:'Profe',default_teacher_pct:30}],
 courses:[{id:'c',name:'Línea blanca'}],
 editions:[{id:'e',course_id:'c',teacher_id:'t',name:'Edición 1',fee:50000,course_total:300000,enrollment_fee:20000,installments:6,teacher_pct:30,status:'Inscripción'}],
 enrollments:[{id:'r',student_id:'s',edition_id:'e',status:'Activa',enrolled_at:'2026-12-15',registration_fee:20000,original_price:300000,final_price:300000}],
 installments:[{id:'f',enrollment_id:'r',number:0,amount:20000,due_date:'2026-12-15'},...Array.from({length:6},(_,i)=>({id:'i'+i,enrollment_id:'r',number:i+1,amount:50000,due_date:'2027-01-15'}))],
 movements:[],cash_sessions:[],expenses:[],card_plans:[{id:'p',name:'Naranja X',plan_name:'Plan Z (ejemplo)',active:true,coefficients:{'1':1,'3':1.25,'6':1.4}}]
 };
`);
assert.equal(q("registrationDue(data.enrollments[0])"),20000);
assert.equal(q("courseDue(data.enrollments[0])"),300000);
assert.equal(q("courseTotal(data.editions[0])"),300000);
assert.equal(q("registrationPrice(data.editions[0])"),20000);
assert.match(q("enrollmentView()"),/Inscripción pendiente/);
assert.match(q("configurationView()"),/Naranja X/);
assert.match(q("configurationView()"),/Plan Z/);
assert.equal(q("cardCalculation(30000000,1.25,0).gross"),37500000);
assert.equal(q("cardCalculation(30000000,1.25,5).gross"),39000000);
assert.equal(q("cardCalculation(30000000,1,0).gross"),30000000);
assert.equal(q("cardCalculation(5000000,1.20,5).gross"),6250000);
assert.equal(q("cardCalculation(1,1.5,0).gross"),2);
assert.equal(q("cardCalculation(19999999,1.234567,3.21).gross"),q("19999999+amountRound(19999999,234567,1000000)+amountRound(19999999,321,10000)"));
const set=(id,value,checked)=>{let el=doc.querySelector('#'+id);el.value=String(value);if(checked!==undefined)el.checked=checked};
set('t-method','Crédito');set('t-credit-plan','p');set('t-credit-count','3');set('t-credit-apply','',true);set('t-credit-extra-on','',true);set('t-credit-extra','5');
let p=q("readPayment('t',30000000,true)");
assert.equal(p.parts[0].amount,300000);assert.equal(p.parts[0].expected_gross,390000);assert.equal(p.parts[0].card.count,3);
set('t-credit-apply','',false);p=q("readPayment('t',30000000,true)");assert.equal(p.gross,31500000);
set('t-credit-extra-on','',false);p=q("readPayment('t',30000000,true)");assert.equal(p.gross,30000000);
set('t-method','Mixto');for(let i=0;i<6;i++)set('t-part-'+i,0);set('t-part-0',20000);set('t-part-3',30000);set('t-credit-apply','',true);
p=q("readPayment('t',5000000,true)");assert.equal(p.parts.length,2);assert.equal(p.gross,5750000);assert.throws(()=>q("readPayment('t',5010000,true)"));
q(`
data.movements=[
 {id:'m0',installment_id:'f',edition_id:'e',date:'2026-12-15',created_at:'2026-12-15',amount:20000,principal_amount:20000,method:'Efectivo',description:'Inscripción',direction:'in',category:'Inscripción',payment_group:'gf'},
 {id:'m1',installment_id:'i0',edition_id:'e',date:'2026-12-15',created_at:'2026-12-15',amount:62500,principal_amount:50000,method:'Crédito',description:'Curso',direction:'in',category:'Cuota',payment_group:'gc',card_details:{charge_id:'charge',name:'Naranja X',plan_name:'Plan Z',count:3,coefficient:1.25,extra_pct:0,gross_total:62500}}
];`);
assert.equal(q("registrationDue(data.enrollments[0])"),0);
assert.equal(q("courseDue(data.enrollments[0])"),250000);
assert.equal(q("paid(data.installments[1])"),50000);
assert.equal(q("sum(activeMoves())"),82500);
assert.equal(q("surchargeSum(activeMoves())"),12500);
assert.equal(q("teacherSummary(data.editions[0]).share"),15000);
assert.equal(q("teacherSummary(data.editions[0]).registration"),20000);
assert.equal(q("teacherSummary(data.editions[0]).surcharge"),12500);
assert.match(q("paymentDocument('m0').title"),/inscripción/);
assert.match(q("paymentDocument('m1').lines.join(' ')"),/Naranja X/);
assert.match(q("paymentDocument('m1').lines.join(' ')"),/12.500/);
assert.match(q("enrollmentDocument('r').lines.join(' ')"),/Saldo curso:.*250.000/);
assert.match(q("collectionMetrics(activeMoves())"),/Inscripciones/);
q("data.movements[1].voided_at='2026-12-15'");
assert.equal(q("courseDue(data.enrollments[0])"),300000);
assert.equal(q("teacherSummary(data.editions[0]).share"),0);
q("data.enrollments[0].status='Baja'");
assert.equal(q("courseDue(data.enrollments[0])"),0);assert.equal(q("sum(activeMoves())"),20000);
assert.match(q("movementConcept(data.movements[0])"),/Alumno de baja/);
assert.match(q("defs.editions.fields.map(x=>x[1]).join(' ')"),/Valor de inscripción/);
assert.ok(q("allowed('settings')"));
q("user.role='caja'");assert.equal(q("allowed('settings')"),false);
// Los cuatro modos de inscripción y el cálculo exacto en centavos.
for(const [choice,fee,course] of [['solo',2000000,0],['both_first',2000000,5833334],['both_total',2000000,35000000],['start',0,0]]){
 const a=q(`enrollmentAmounts(35000000,2000000,6,0,'${choice}')`);
 assert.equal(a.feeAmount,fee);assert.equal(a.courseAmount,course);assert.equal(a.net,35000000);
 assert.equal(a.net-a.courseAmount,35000000-course);
}
const bonus=q("enrollmentAmounts(42000000,2000000,6,1000000,'both_first')");
assert.equal(bonus.net,36000000);assert.equal(bonus.feeAmount,2000000);assert.equal(bonus.courseAmount,6000000);
assert.equal(q("effectiveEditionEnd({start_date:'2026-08-31',duration_months:6})"),'2027-02-28');
assert.equal(q("effectiveEditionEnd({start_date:'2026-08-31',duration_months:6,end_date:'2027-02-15'})"),'2027-02-15');
q("user.role='admin'; data.enrollments[0].status='Activa'; data.movements=[]");
assert.equal(q("conceptLocked(data.enrollments[0],true)"),false);
q("data.movements=[{installment_id:'f',voided_at:'2026-12-15',amount:20000}]");
assert.equal(q("conceptLocked(data.enrollments[0],true)"),true);
assert.equal(q("conceptLocked(data.enrollments[0],false)"),false);
assert.match(q("enrollmentView()"),/Editar inscripción/);
assert.match(q("enrollmentView()"),/Eliminar \/ baja/);
assert.match(q("editionView()"),/Cerrar y archivar/);
q("data.editions[0].archived_at='2026-12-15'; data.editions[0].status='Finalizada'");
assert.doesNotMatch(q("editionView()"),/Edición 1/);
q("editionArchived=true");
assert.match(q("editionView()"),/Edición 1/);
assert.match(q("editionView()"),/Historial conservado/);
assert.doesNotMatch(q("enrollmentView()"),/Juan Pérez/);
q("showArchivedStudents=true");assert.match(q("enrollmentView()"),/Juan Pérez/);
console.log('OK: comprobaciones adicionales v1.8 (4 modalidades, bonificación, historial, cierre y archivo).');
console.log('OK: 37 comprobaciones de inscripción separada, planes, coeficientes, interés opcional, pago mixto, principal, caja, docente, comprobantes, anulaciones y permisos.');
