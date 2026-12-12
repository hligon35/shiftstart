import {companyPermissions,hasPermission,PERMISSIONS} from './permissions.js';
import {validateDraftPolicy,policyVersion} from './payroll-policies.js';
import {createPayrollCalendar} from '../../packages/shiftstart/payroll-calendar.js';
import {estimateWeekly} from '../../packages/shiftstart/timecard.js';
import {releaseLocks} from './release-policy.js';
import {auditStatement} from './attendance-records.js';
const json=(value,status=200)=>Response.json(value,{status,headers:{'cache-control':'no-store'}});
const fail=(error,status=400)=>json({error},status);
async function body(request){const raw=await request.text();if(raw.length>12000)throw Error();const data=JSON.parse(raw);if(!data||typeof data!=='object'||Array.isArray(data))throw Error();return data}
const text=(value,max)=>typeof value==='string'&&value.length<=max&&!/[\u0000-\u001f]/.test(value);
function safeUrl(value){if(!value)return true;try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password}catch{return false}}
export async function companyRoute(request,env,actor,path){
 const db=env.DB,access=await companyPermissions(db,actor),method=request.method;
 const settings=()=>db.prepare("SELECT * FROM company_settings WHERE id='shiftstart'").first();
 if(path==='/api/company'&&method==='GET'){
  const s=await settings();return json({branding:{displayName:s.display_name,brandColor:s.brand_color,logoUrl:s.logo_url,supportEmail:s.support_email,supportUrl:s.support_url},...access,locks:releaseLocks});
 }
 if(path==='/api/company/settings'){
  if(!hasPermission(access,'manage_company_settings'))return fail('PERMISSION_REQUIRED',403);
  if(method==='GET')return json({settings:await settings()});
  if(method==='PUT'){
   let data;try{data=await body(request)}catch{return fail('INVALID_COMPANY_SETTINGS')}
   const allowed=['displayName','legalName','brandColor','logoUrl','supportEmail','supportUrl','revision'];
   if(Object.keys(data).some(k=>!allowed.includes(k))||!text(data.displayName,100)||!data.displayName.trim()||!text(data.legalName,160)||
    !/^#[a-f0-9]{6}$/i.test(data.brandColor)||!text(data.logoUrl,500)||!safeUrl(data.logoUrl)||!text(data.supportUrl,500)||!safeUrl(data.supportUrl)||
    !text(data.supportEmail,254)||(data.supportEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.supportEmail))||!Number.isInteger(data.revision))return fail('INVALID_COMPANY_SETTINGS');
   const receipt=crypto.randomUUID();
   const [result]=await db.batch([
    db.prepare("UPDATE company_settings SET display_name=?,legal_name=?,brand_color=?,logo_url=?,support_email=?,support_url=?,revision=revision+1,updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE id='shiftstart' AND revision=?")
     .bind(data.displayName.trim(),data.legalName.trim(),data.brandColor.toLowerCase(),data.logoUrl,data.supportEmail.trim(),data.supportUrl,actor.id,data.revision),
    db.prepare("INSERT INTO audit_log(id,actor_id,operation,resource_id,detail) SELECT ?,?,'COMPANY_SETTINGS_UPDATED','shiftstart',? WHERE changes()=1")
     .bind(receipt,actor.id,JSON.stringify({previousRevision:data.revision}))
   ]);
   return result.meta?.changes===1?json({settings:await settings()}):fail('SETTINGS_CHANGED_RELOAD',409);
  }
 }
 if(path==='/api/company/permissions'){
  if(!hasPermission(access,'manage_permissions'))return fail('PERMISSION_REQUIRED',403);
  if(method==='GET'){
   const {results}=await db.prepare(`SELECT e.id,e.display_name,e.active,CASE WHEN o.employee_id IS NULL THEN 0 ELSE 1 END AS owner,
    COALESCE(a.permissions_json,'[]') AS permissions_json,COALESCE(a.revision,0) AS revision
    FROM employees e LEFT JOIN company_owners o ON o.employee_id=e.id LEFT JOIN company_permission_assignments a ON a.employee_id=e.id ORDER BY e.display_name LIMIT 200`).all();
   return json({available:PERMISSIONS,employees:results.map(e=>({...e,permissions:e.owner?[...PERMISSIONS]:JSON.parse(e.permissions_json),permissions_json:undefined}))});
  }
  if(method==='PUT'){
   let data;try{data=await body(request)}catch{return fail('INVALID_PERMISSION_ASSIGNMENT')}
   if(typeof data.employeeId!=='string'||!Array.isArray(data.permissions)||data.permissions.length>PERMISSIONS.length||new Set(data.permissions).size!==data.permissions.length||
    data.permissions.some(p=>!PERMISSIONS.includes(p))||!Number.isInteger(data.revision)||data.revision<0||Object.keys(data).some(k=>!['employeeId','permissions','revision'].includes(k)))return fail('INVALID_PERMISSION_ASSIGNMENT');
   if(!access.owner&&(data.permissions.includes('manage_permissions')||data.permissions.some(p=>!hasPermission(access,p))))return fail('CANNOT_DELEGATE_PERMISSION',403);
   const employee=await db.prepare('SELECT id,active FROM employees WHERE id=?').bind(data.employeeId).first();
   if(!employee?.active)return fail('ACTIVE_EMPLOYEE_REQUIRED');
   if(await db.prepare('SELECT employee_id FROM company_owners WHERE employee_id=?').bind(data.employeeId).first())return fail('OWNER_PERMISSIONS_FIXED',409);
   const existing=await db.prepare('SELECT revision FROM company_permission_assignments WHERE employee_id=?').bind(data.employeeId).first();
   if((existing?.revision??0)!==data.revision)return fail('PERMISSIONS_CHANGED_RELOAD',409);
   const id=crypto.randomUUID();
   const sql=existing?'UPDATE company_permission_assignments SET permissions_json=?,updated_by=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE employee_id=? AND revision=?':
    'INSERT OR IGNORE INTO company_permission_assignments(permissions_json,updated_by,employee_id,revision) VALUES(?,?,?,1)';
   const params=[JSON.stringify([...data.permissions].sort()),actor.id,data.employeeId,...(existing?[data.revision]:[])];
   const [changed]=await db.batch([
    db.prepare(sql).bind(...params),
    db.prepare("INSERT INTO audit_log(id,actor_id,operation,resource_id,detail) SELECT ?,?,'COMPANY_PERMISSIONS_CHANGED',?,? WHERE changes()=1")
     .bind(id,actor.id,data.employeeId,JSON.stringify({permissions:data.permissions}))
   ]);
   return changed.meta?.changes===1?json({saved:true,revision:data.revision+1}):fail('PERMISSIONS_CHANGED_RELOAD',409);
  }
 }
 if(path==='/api/company/payroll-policies'){
  if(!hasPermission(access,'manage_payroll_settings')&&!hasPermission(access,'approve_payroll_policy'))return fail('PERMISSION_REQUIRED',403);
  if(method==='GET'){
   const rows=await db.prepare('SELECT * FROM payroll_policy_versions ORDER BY version DESC LIMIT 100').all();
   return json({versions:rows.results.map(policyVersion),approvalEnabled:false,activationEnabled:false});
  }
  if(method==='POST'){
   if(!hasPermission(access,'manage_payroll_settings'))return fail('PERMISSION_REQUIRED',403);
   let data,policy;try{data=await body(request);policy=validateDraftPolicy(data.policy)}catch{return fail('INVALID_PAYROLL_POLICY')}
   if(Object.keys(data).some(k=>!['name','effectiveAt','policy','basedOnId'].includes(k))||!text(data.name,120)||!data.name.trim()||typeof data.effectiveAt!=='string'||!/^\d{4}-\d{2}-\d{2}T/.test(data.effectiveAt)||!Number.isFinite(Date.parse(data.effectiveAt))||Date.parse(data.effectiveAt)<Date.parse('2000-01-01')||Date.parse(data.effectiveAt)>Date.parse('2100-01-01')||data.effectiveAt.length>35)return fail('INVALID_POLICY_VERSION');
   if(data.basedOnId!==undefined&&data.basedOnId!==null&&(typeof data.basedOnId!=='string'||!await db.prepare('SELECT id FROM payroll_policy_versions WHERE id=?').bind(data.basedOnId).first()))return fail('POLICY_VERSION_NOT_FOUND',404);
   const id=crypto.randomUUID();
   await db.batch([
    db.prepare("INSERT INTO payroll_policy_versions(id,version,status,name,effective_at,policy_json,based_on_id,created_by) SELECT ?,COALESCE(MAX(version),0)+1,'DRAFT',?,?,?,?,? FROM payroll_policy_versions")
     .bind(id,data.name.trim(),new Date(data.effectiveAt).toISOString(),JSON.stringify(policy),data.basedOnId??null,actor.id),
    auditStatement(db,actor.id,'PAYROLL_POLICY_DRAFT_CREATED',id)
   ]);
   return json({version:policyVersion(await db.prepare('SELECT * FROM payroll_policy_versions WHERE id=?').bind(id).first())},201);
  }
 }
 const match=/^\/api\/company\/payroll-policies\/([^/]+)\/(preview|submit|approve|activate)$/.exec(path);
 if(match&&method==='POST'){
  const [,id,action]=match;
  const allowed=action==='preview'?(hasPermission(access,'manage_payroll_settings')||hasPermission(access,'approve_payroll_policy')):
   hasPermission(access,action==='approve'||action==='activate'?'approve_payroll_policy':'manage_payroll_settings');
  if(!allowed)return fail('PERMISSION_REQUIRED',403);
  const row=await db.prepare('SELECT * FROM payroll_policy_versions WHERE id=?').bind(id).first();if(!row)return fail('POLICY_VERSION_NOT_FOUND',404);
  if(action==='approve'||action==='activate')return fail('PAYROLL_APPROVAL_LOCKED',423);
  if(action==='submit'){
   const [changed]=await db.batch([
    db.prepare("UPDATE payroll_policy_versions SET status='REVIEW',submitted_by=?,submitted_at=CURRENT_TIMESTAMP WHERE id=? AND status='DRAFT'").bind(actor.id,id),
    db.prepare("INSERT INTO audit_log(id,actor_id,operation,resource_id,detail) SELECT ?,?,'PAYROLL_POLICY_SUBMITTED',?,'{}' WHERE changes()=1").bind(crypto.randomUUID(),actor.id,id)
   ]);
   return changed.meta?.changes===1?json({status:'REVIEW',approved:false}):fail('POLICY_NOT_DRAFT',409);
  }
  let data;try{data=await body(request)}catch{return fail('INVALID_PREVIEW')}
  const instant=data.asOf===undefined?(row.status==='BASELINE'?Date.now():Date.parse(row.effective_at)):Date.parse(data.asOf);
  if(!Number.isFinite(instant)||instant<Date.parse('2000-01-01')||instant>Date.parse('2100-01-01'))return fail('INVALID_PREVIEW_DATE');
  const minutes=data.workedMinutes??2500,rate=data.hourlyCents??2000;
  if(!Number.isInteger(minutes)||minutes<0||minutes>10080||!Number.isInteger(rate)||rate<0||rate>100000000||Object.keys(data).some(k=>!['asOf','workedMinutes','hourlyCents'].includes(k)))return fail('INVALID_PREVIEW');
  const policy=JSON.parse(row.policy_json);let calendar,period;
  try{calendar=createPayrollCalendar(policy);period=calendar.payPeriodAt(instant);calendar.workweeksInRange(Date.parse(period.from),Date.parse(period.to))}catch{return fail('POLICY_BOUNDARY_INVALID_FOR_DATE')}
  return json({policyVersion:policyVersion(row),period,days:calendar.daysInRange(Date.parse(period.from),Date.parse(period.to)),
   workweeks:calendar.workweeksInRange(Date.parse(period.from),Date.parse(period.to)),
   example:{workedMinutes:minutes,hourlyCents:rate,...estimateWeekly(minutes,{...policy,classification:'NONEXEMPT',hourlyCents:rate})},
   approved:false,applied:false,officialPayroll:false});
 }
 return fail('NOT_FOUND',404);
}
