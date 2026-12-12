import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './database.mjs';
import {companyRoute} from '../company.js';
import {companyPermissions} from '../permissions.js';
import {payrollContext} from '../payroll-policies.js';
import {payrollPolicy} from '../../../packages/shiftstart/tenant-payroll.js';
import {attendanceRoute} from '../attendance.js';
import worker from '../worker.js';
import {attendanceGateway,submitAttendancePunch} from '../punch-provider.js';
const origin='https://clock.example.test';
async function call(f,actor,path='',method='GET',data){
 const url=origin+'/api/company'+path;
 const response=await companyRoute(new Request(url,{method,headers:{origin,'content-type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})}),f.env,f.actor(actor),new URL(url).pathname);
 return {...await response.json(),httpStatus:response.status};
}
const branding={displayName:'Example Company',legalName:'Example Company LLC',brandColor:'#224466',logoUrl:'https://example.test/logo.png',supportEmail:'help@example.test',supportUrl:'https://example.test/help',revision:1};
const draft=(overrides={})=>({name:'Weekly proposal',effectiveAt:'2027-01-04T00:00:00.000Z',basedOnId:'shiftstart-baseline',policy:{...payrollPolicy,payFrequency:'WEEKLY',timeZone:'America/Indianapolis',weeklyOvertimeMinutes:2280,overtimeMultiplier:1.75,...overrides}});
test('company settings require permission, validate branding, and detect stale updates',async t=>{
 const f=fixture();t.after(f.close);
 for(const actor of ['worker','other','super']){
  assert.equal((await call(f,actor,'/settings')).httpStatus,403);
  assert.equal((await call(f,actor,'/settings','PUT',branding)).httpStatus,403);
 }
 assert.equal((await call(f,'admin','/settings','PUT',branding)).httpStatus,200);
 assert.equal((await call(f,'worker')).branding.displayName,branding.displayName);
 assert.equal((await call(f,'admin','/settings','PUT',branding)).error,'SETTINGS_CHANGED_RELOAD');
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM audit_log WHERE operation='COMPANY_SETTINGS_UPDATED'").get().n,1);
 for(const change of [{logoUrl:'javascript:alert(1)'},{supportUrl:'https://user:password@example.test/'},{brandColor:'red'},{displayName:''},{deploymentsEnabled:true}]){
  assert.equal((await call(f,'admin','/settings','PUT',{...branding,revision:2,...change})).httpStatus,400);
 }
 assert.equal((await call(f,'admin','/settings')).settings.revision,2);
});
test('permissions are independent of job roles, scoped, revisioned and immediately revocable',async t=>{
 const f=fixture();t.after(f.close);
 const grant={employeeId:'worker',permissions:['manage_company_settings'],revision:0};
 assert.equal((await call(f,'super','/permissions','PUT',grant)).httpStatus,403);
 assert.equal((await call(f,'admin','/permissions','PUT',grant)).httpStatus,200);
 assert.equal((await call(f,'worker','/settings','PUT',branding)).httpStatus,200);
 assert.equal((await call(f,'worker','/payroll-policies','POST',draft())).httpStatus,403);
 assert.equal((await call(f,'admin','/permissions','PUT',grant)).httpStatus,409);
 assert.equal((await call(f,'admin','/permissions','PUT',{employeeId:'admin',permissions:[],revision:0})).error,'OWNER_PERMISSIONS_FIXED');
 assert.equal((await call(f,'admin','/permissions','PUT',{employeeId:'worker',permissions:[],revision:1})).httpStatus,200);
 assert.equal((await call(f,'worker','/settings')).httpStatus,403);
 f.sqlite.exec("UPDATE employees SET role='admin' WHERE id='other'");
 assert.deepEqual((await companyPermissions(f.DB,f.actor('other'))).permissions,[]);
 const compensation=await attendanceRoute(new Request(origin+'/api/attendance/admin/classification',{method:'POST',body:JSON.stringify({employeeId:'worker',classification:'NONEXEMPT',effectiveAt:new Date().toISOString()})}),f.env,f.actor('other'),'/api/attendance/admin/classification');
 assert.equal(compensation.status,403);
});
test('delegated permission managers cannot grant themselves or others privileges they lack',async t=>{
 const f=fixture();t.after(f.close);
 await call(f,'admin','/permissions','PUT',{employeeId:'worker',permissions:['manage_permissions','manage_company_settings'],revision:0});
 assert.equal((await call(f,'worker','/permissions','PUT',{employeeId:'other',permissions:['approve_payroll_policy'],revision:0})).error,'CANNOT_DELEGATE_PERMISSION');
 assert.equal((await call(f,'worker','/permissions','PUT',{employeeId:'other',permissions:['manage_permissions'],revision:0})).httpStatus,403);
 assert.equal((await call(f,'worker','/permissions','PUT',{employeeId:'other',permissions:['manage_company_settings'],revision:0})).httpStatus,200);
 f.sqlite.exec("UPDATE employees SET active=0 WHERE id='other'");
 assert.equal((await call(f,'worker','/permissions','PUT',{employeeId:'other',permissions:[],revision:1})).error,'ACTIVE_EMPLOYEE_REQUIRED');
});
test('policy drafts are immutable versions with effective dates and safe previews',async t=>{
 const f=fixture();t.after(f.close);
 const created=await call(f,'admin','/payroll-policies','POST',draft());
 assert.equal(created.httpStatus,201);assert.equal(created.version.version,2);assert.equal(created.version.status,'DRAFT');assert.equal(created.version.policy.approved,false);
 const id=created.version.id;
 const preview=await call(f,'admin','/payroll-policies/'+id+'/preview','POST',{});
 assert.equal(preview.httpStatus,200);assert.equal(preview.days.length,7);assert.equal(preview.example.overtimeMinutes,220);assert.equal(preview.applied,false);
 assert.equal(preview.policyVersion.effectiveAt,'2027-01-04T00:00:00.000Z');
 assert.equal((await call(f,'admin','/payroll-policies/shiftstart-baseline/preview','POST',{})).httpStatus,200);
 const second=await call(f,'admin','/payroll-policies','POST',{...draft(),name:'Another draft',basedOnId:id});assert.equal(second.version.version,3);
 assert.throws(()=>f.sqlite.prepare('UPDATE payroll_policy_versions SET name=? WHERE id=?').run('Overwrite',id),/new payroll policy version/);
 assert.throws(()=>f.sqlite.prepare('DELETE FROM payroll_policy_versions WHERE id=?').run(id),/history is retained/);
 assert.equal((await call(f,'admin','/payroll-policies/'+id+'/submit','POST',{})).status,'REVIEW');
 assert.equal((await call(f,'admin','/payroll-policies/'+id+'/submit','POST',{})).httpStatus,409);
 for(const action of ['approve','activate'])assert.equal((await call(f,'admin','/payroll-policies/'+id+'/'+action,'POST',{})).error,'PAYROLL_APPROVAL_LOCKED');
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM payroll_policy_versions WHERE json_extract(policy_json,'$.approved')<>0").get().n,0);
});
test('invalid policies and escalation payloads are rejected without changing the baseline',async t=>{
 const f=fixture();t.after(f.close);
 for(const change of [{approved:true},{timeZone:'Not/AZone'},{payFrequency:'MONTHLY'},{periodAnchor:'2026-02-30'},{workweekStartHour:24},{weeklyOvertimeMinutes:0},{overtimeMultiplier:0},{unpaidHolidays:['2026-02-30']},{liveAdpEnabled:true}])assert.equal((await call(f,'admin','/payroll-policies','POST',draft(change))).httpStatus,400,JSON.stringify(change));
 assert.equal((await call(f,'admin','/payroll-policies','POST',{...draft(),status:'ACTIVE'})).httpStatus,400);
 assert.equal((await call(f,'admin','/payroll-policies','POST',{...draft(),effectiveAt:'invalid'})).httpStatus,400);
 assert.equal((await call(f,'admin','/payroll-policies','POST',{...draft(),basedOnId:'foreign-policy'})).httpStatus,404);
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM payroll_policy_versions').get().n,1);
});
test('a proposed policy never changes current or historical timecard policy snapshots',async t=>{
 const f=fixture();t.after(f.close);const at=Date.parse('2026-12-07T12:00:00Z');
 const before=await payrollContext(f.DB,at);
 await call(f,'admin','/payroll-policies','POST',draft());
 const after=await payrollContext(f.DB,at);assert.deepEqual(before.policy,after.policy);assert.deepEqual(before.period,after.period);assert.deepEqual(before.policyVersion,after.policyVersion);
 assert.equal(after.policyVersion.id,'shiftstart-baseline');assert.equal(after.calendar.periodDays,14);
 const query=new URLSearchParams({from:before.period.from,to:before.period.to});
 const response=await attendanceRoute(new Request(origin+'/api/attendance/timecard?'+query),f.env,f.actor('worker'),'/api/attendance/timecard');
 assert.equal(response.status,200);const card=await response.json();assert.equal(card.policyVersion.id,'shiftstart-baseline');assert.equal(card.policyVersion.approved,false);
 assert.throws(()=>f.sqlite.prepare('UPDATE payroll_period_snapshots SET policy_json=?').run('{}'),/immutable/);
 assert.throws(()=>f.sqlite.prepare('DELETE FROM payroll_period_snapshots').run(),/retained/);
});
test('settings API uses authenticated routing and rejects cross-origin changes',async t=>{
 const f=fixture();t.after(f.close);
 const login=await worker.fetch(new Request(origin+'/api/auth/login',{method:'POST',headers:{origin},body:JSON.stringify({username:'worker',password:f.password})}),f.env);
 const cookie=login.headers.get('set-cookie').split(';')[0];
 assert.equal((await worker.fetch(new Request(origin+'/api/company/settings'),f.env)).status,401);
 assert.equal((await worker.fetch(new Request(origin+'/api/company/settings',{method:'PUT',headers:{origin:'https://foreign.test',cookie},body:JSON.stringify(branding)}),f.env)).status,403);
 const me=await worker.fetch(new Request(origin+'/api/me',{headers:{cookie}}),f.env);assert.deepEqual((await me.json()).permissions,[]);
});
test('draft settings cannot unlock deployments, native publishing or live ADP traffic',async t=>{
 const f=fixture();t.after(f.close);
 const state=await call(f,'admin');assert.equal(state.locks.deploymentsEnabled,false);assert.equal(state.locks.liveAdpEnabled,false);assert.equal(state.locks.payrollApprovalEnabled,false);
 assert.throws(()=>attendanceGateway({ADP_GATEWAY_URL:'https://example.test',ADP_GATEWAY_TOKEN:'test',ADP_GATEWAY_ALLOWED_HOST:'example.test'}),/LIVE_ADP_SYNC_DISABLED/);
 let fetched=false;const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);globalThis.fetch=async()=>{fetched=true;throw Error()};
 await assert.rejects(()=>submitAttendancePunch({url:'https://example.test',token:'test'},{id:'id'},{adp_worker_id:'worker'}),/LIVE_ADP_SYNC_DISABLED/);assert.equal(fetched,false);
});
test('delegated reviewers can preview but cannot create drafts or approve payroll',async t=>{
 const f=fixture();t.after(f.close);
 const {version}=await call(f,'admin','/payroll-policies','POST',draft());
 await call(f,'admin','/permissions','PUT',{employeeId:'super',permissions:['approve_payroll_policy'],revision:0});
 assert.equal((await call(f,'super','/payroll-policies')).httpStatus,200);
 assert.equal((await call(f,'super','/payroll-policies/'+version.id+'/preview','POST',{})).httpStatus,200);
 assert.equal((await call(f,'super','/payroll-policies','POST',draft())).httpStatus,403);
 assert.equal((await call(f,'super','/payroll-policies/'+version.id+'/submit','POST',{})).httpStatus,403);
 assert.equal((await call(f,'super','/payroll-policies/'+version.id+'/approve','POST',{})).httpStatus,423);
});
test('concurrent policy proposals receive distinct monotonically increasing version numbers',async t=>{
 const f=fixture();t.after(f.close);
 const results=await Promise.all([call(f,'admin','/payroll-policies','POST',draft()),call(f,'admin','/payroll-policies','POST',{...draft(),name:'Parallel proposal'})]);
 assert.deepEqual(results.map(r=>r.version.version).sort(),[2,3]);
 assert.equal(results.every(r=>r.version.policy.approved===false),true);
});
