import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.js';
import {attendanceRoute} from '../attendance.js';
import {noticeStatements,deliverAttendanceEmail} from '../attendance-notices.js';
import {fixture} from './database.mjs';
import {runAttendanceJobs} from '../attendance-jobs.js';

const origin='https://clock.example.test';
function request(path,method='GET',data,headers={}){return new Request(origin+path,{method,headers:{origin,'content-type':'application/json',...headers},...(data===undefined?{}:{body:JSON.stringify(data)})})}
async function call(f,id,path,method='GET',data){const response=await attendanceRoute(request('/api/attendance/'+path,method,data),f.env,f.actor(id),new URL(origin+'/api/attendance/'+path).pathname);return {...await response.json(),status:response.status}}
test('independent authentication, cookie lifecycle, CSRF and preview restrictions',async t=>{
 const f=fixture();t.after(f.close);
 assert.equal((await worker.fetch(request('/api/me'),f.env)).status,401);
 const login=await worker.fetch(request('/api/auth/login','POST',{username:'worker',password:f.password}),f.env);
 assert.equal(login.status,200);
 const cookie=login.headers.get('set-cookie').split(';')[0];assert.match(cookie,/^__Host-shiftstart_session=/);
 const me=await worker.fetch(request('/api/me','GET',undefined,{cookie}),f.env);assert.equal((await me.json()).id,'worker');
 assert.equal((await worker.fetch(request('/api/auth/logout','POST',{}, {cookie,origin:'https://foreign.example.test'}),f.env)).status,403);
 assert.equal((await worker.fetch(request('/api/me','GET',undefined,{cookie:cookie.replace('shiftstart','another-app')}),f.env)).status,401);
 assert.equal((await worker.fetch(request('/api/me','GET',undefined,{cookie}),{...f.env,APP_ENV:'production'})).status,503);
 assert.equal((await worker.fetch(request('/api/auth/logout','POST',{}, {cookie}),f.env)).status,200);
 assert.equal((await worker.fetch(request('/api/me','GET',undefined,{cookie}),f.env)).status,401);
});
test('competing punch submissions cannot both pass the same state check',async t=>{
 const f=fixture();t.after(f.close);
 const batch=f.DB.batch.bind(f.DB);let competing=false;
 f.DB.batch=async statements=>{
  if(!competing&&statements[0].sql.includes('INSERT OR IGNORE INTO attendance_events')){
   competing=true;
   assert.equal((await call(f,'worker','events','POST',{type:'IN',worksiteId:'site',requestId:crypto.randomUUID()})).status,201);
  }
  return batch(statements);
 };
 const result=await call(f,'worker','events','POST',{type:'IN',worksiteId:'site',requestId:crypto.randomUUID()});
 assert.equal(result.error,'INVALID_PUNCH_SEQUENCE');
 assert.equal((await call(f,'worker','events')).events.length,1);
});
test('live provider failures preserve receipt and status checks never resubmit payroll',async t=>{
 const f=fixture();t.after(f.close);
 Object.assign(f.env,{APP_ENV:'production',CLOCK_AUTH_MODE:'access',ADP_MODE:'gateway',ADP_GATEWAY_URL:'https://gateway.example.test/punch',ADP_GATEWAY_ALLOWED_HOST:'gateway.example.test',ADP_GATEWAY_TOKEN:'fictional-token'});
 f.sqlite.exec("UPDATE employees SET adp_worker_id='fictional-worker' WHERE id='worker'");
 const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
 let posts=0;globalThis.fetch=async()=>{posts++;throw Error('connection lost')};
 const payload={type:'IN',worksiteId:'site',requestId:crypto.randomUUID()};
 const first=await call(f,'worker','events','POST',payload);assert.equal(first.status,202);assert.equal(first.event.provider_state,'UNKNOWN');
 assert.equal((await call(f,'worker','events','POST',payload)).duplicate,true);assert.equal(posts,1);
 globalThis.fetch=async(url,options)=>{assert.equal(options.method,'GET');return Response.json({state:'CONFIRMED'})};
 assert.equal((await call(f,'worker','events/'+first.event.id+'/status','POST')).event.provider_state,'CONFIRMED');
 assert.equal((await call(f,'worker','events')).events.length,1);
});
test('all six clock actions, invalid order, idempotency, timecard and notifications',async t=>{
 const f=fixture();t.after(f.close);
 const payload={worksiteId:'site',type:'OUT',requestId:crypto.randomUUID()};
 assert.equal((await call(f,'worker','events','POST',payload)).error,'INVALID_PUNCH_SEQUENCE');
 for(const type of ['IN','PAID_BREAK_START','PAID_BREAK_END','LUNCH_START','LUNCH_END','OUT']){
  payload.type=type;payload.requestId=crypto.randomUUID();
  const first=await call(f,'worker','events','POST',payload);assert.equal(first.status,201,JSON.stringify(first));
  const repeat=await call(f,'worker','events','POST',payload);assert.equal(repeat.duplicate,true);
  assert.equal((await call(f,'worker','events','POST',{...payload,type:type==='IN'?'OUT':'IN'})).error,'IDEMPOTENCY_CONFLICT');
 }
 assert.equal((await call(f,'worker','events')).events.length,6);
 assert.equal((await call(f,'worker','state')).lastEvent.event_type,'OUT');
 const timecard=await call(f,'worker','timecard');assert.equal(timecard.status,200);assert.equal(timecard.daily.length,14);assert.equal(timecard.officialPayroll,false);
 assert.equal((await call(f,'worker','notifications')).items.length,6);
 const id=(await call(f,'worker','notifications')).items[0].id;
 await call(f,'other','notifications/'+id,'DELETE');assert.equal((await call(f,'worker','notifications')).items.length,6);
 await call(f,'worker','notifications/'+id,'DELETE');assert.equal((await call(f,'worker','notifications')).items.length,5);
});
test('correction approvals affect clock state and timecards, and enforce review scope',async t=>{
 const f=fixture();t.after(f.close);
 const payload={type:'IN',worksiteId:'site',requestedAt:new Date(Date.now()-3600000).toISOString(),reason:'Missed starting punch',source:'ONLINE',requestId:crypto.randomUUID()};
 const created=await call(f,'worker','requests','POST',payload);assert.equal(created.status,201);
 assert.equal((await call(f,'worker','requests','POST',payload)).duplicate,true);
 const review={id:created.request.id,decision:'APPROVED',reason:'Verified shift start'};
 assert.equal((await call(f,'other','review','POST',review)).status,403);
 assert.equal((await call(f,'super','review','POST',review)).status,200);
 assert.equal((await call(f,'super','review','POST',review)).error,'ALREADY_REVIEWED');
 assert.equal((await call(f,'worker','state')).lastEvent.event_type,'IN');
 assert.equal((await call(f,'worker','events','POST',{type:'OUT',worksiteId:'site',requestId:crypto.randomUUID()})).status,201);
 assert.equal((await call(f,'worker','timecard')).totals.paidMinutes,60);
 assert.equal((await call(f,'other','timecard?employeeId=worker')).status,403);
 assert.equal((await call(f,'worker','requests','POST',{...payload,source:'OFFLINE',employeeId:'other',requestId:crypto.randomUUID()})).error,'OFFLINE_OWNER_MISMATCH');
});
test('settings: schedules, email preference, roster and reporting authorization',async t=>{
 const f=fixture();t.after(f.close);
 assert.equal((await call(f,'worker','profile')).role,'employee');
 assert.equal((await call(f,'super','profile')).role,'supervisor');
 assert.equal((await call(f,'worker','email-preference','PUT',{enabled:false})).enabled,false);
 assert.equal((await call(f,'worker','email-preference')).enabled,false);
 assert.equal((await call(f,'worker','admin/employees')).status,403);
 assert.equal((await call(f,'admin','admin/employees')).employees.length,4);
 const schedule={employeeId:'worker',startAt:new Date(Date.now()-7200000).toISOString(),endAt:new Date(Date.now()-3600000).toISOString()};
 assert.equal((await call(f,'other','schedules','POST',schedule)).status,403);
 assert.equal((await call(f,'super','schedules','POST',schedule)).status,201);
 assert.equal((await call(f,'worker','schedules')).schedules.length,1);
 assert.equal((await call(f,'worker','report')).status,403);
 const report=await call(f,'super','report');assert.equal(report.status,200);assert.equal(report.employees.length,1);assert.equal(report.employees[0].id,'worker');
 for(const path of ['review','schedules','email-preference','admin/employees','admin/rate','admin/classification','requests','events']){
  assert.ok((await call(f,'admin',path,'POST',null)).status<500,path);
 }
});
test('notification email uses tenant sender, durable outbox, deduplication and opt-out',async t=>{
 const f=fixture();t.after(f.close);
 Object.assign(f.env,{EMAIL_ENABLED:'true',RESEND_API_KEY:'fictional',RESEND_FROM_ADDRESS:'Shift Start <clock@example.test>',RESEND_VERIFIED_FROM_DOMAIN:'example.test'});
 await f.DB.batch(noticeStatements(f.env,'worker','Test notice','Example notification',{signal:'test'}));
 await f.DB.batch(noticeStatements(f.env,'worker','Test notice','Example notification',{signal:'test'}));
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM attendance_email_outbox').get().n,1);
 const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
 let sent=0;globalThis.fetch=async(url,options)=>{sent++;assert.equal(JSON.parse(options.body).from,f.env.RESEND_FROM_ADDRESS);return Response.json({id:'test-message'})};
 const now=Date.now();await deliverAttendanceEmail(f.env,now);assert.equal(sent,1);
 const notice=(await call(f,'worker','notifications')).items[0];await call(f,'worker','notifications/'+notice.id,'DELETE');
 assert.equal(f.sqlite.prepare('SELECT state FROM attendance_email_outbox').get().state,'ACCEPTED');
 globalThis.fetch=async()=>Response.json({last_event:'delivered'});
 await deliverAttendanceEmail(f.env,now+16*60000);
 assert.equal(f.sqlite.prepare('SELECT state FROM attendance_email_outbox').get().state,'DELIVERED');
 await call(f,'worker','email-preference','PUT',{enabled:false});
 await f.DB.batch(noticeStatements(f.env,'worker','Opt out','Inbox only'));
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM attendance_email_outbox').get().n,1);
});
test('owner settings and roster staging use only the dedicated database',async t=>{
 const f=fixture();t.after(f.close);
 f.sqlite.exec("UPDATE employees SET role='admin' WHERE id='worker'");
 const login=await worker.fetch(request('/api/auth/login','POST',{username:'worker',password:f.password}),f.env);
 const cookie=login.headers.get('set-cookie').split(';')[0];
 const save=await worker.fetch(request('/api/admin/sites','POST',{id:'site',name:'Dedicated site',latitude:1,longitude:2,radiusFeet:750,geofenceEnabled:true},{cookie}),f.env);
 assert.equal(save.status,200);assert.equal(f.sqlite.prepare("SELECT radius_feet FROM worksites WHERE id='site'").get().radius_feet,750);
 assert.equal((await worker.fetch(request('/api/admin/sites','POST',null,{cookie}),f.env)).status,400);
 assert.equal((await worker.fetch(request('/api/admin/assignments','PUT',{employeeId:'other',worksiteId:'site'},{cookie}),f.env)).status,200);
 const added=await call(f,'admin','admin/employees','POST',{name:'Fictional employee',email:'fictional@example.test',role:'employee',worksiteId:'site'});
 assert.equal(added.status,201);assert.equal(added.invitationSent,false);
 assert.equal(f.sqlite.prepare('SELECT active FROM employees WHERE id=?').get(added.id).active,0);
 assert.equal((await call(f,'admin','admin/classification','POST',{employeeId:'worker',classification:'NONEXEMPT',effectiveAt:new Date().toISOString()})).status,201);
 assert.equal((await call(f,'admin','admin/rate','POST',{employeeId:'worker',hourlyCents:2000,effectiveAt:new Date().toISOString()})).status,201);
});
test('scheduled attendance reminders are scoped and deduplicated across repeated jobs',async t=>{
 const f=fixture();t.after(f.close);const now=Date.now();
 f.sqlite.prepare('INSERT INTO work_schedules(id,employee_id,start_at,end_at,created_by) VALUES(?,?,?,?,?)').run('missed','worker',new Date(now-7200000).toISOString(),new Date(now-3600000).toISOString(),'admin');
 await runAttendanceJobs(f.env,now);await runAttendanceJobs(f.env,now+1000);
 const recipients=f.sqlite.prepare('SELECT employee_id FROM attendance_notifications ORDER BY employee_id').all().map(r=>r.employee_id);
 assert.deepEqual(recipients,['admin','super','worker']);
});
