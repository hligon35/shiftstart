import {createPayrollCalendar} from '../../packages/shiftstart/payroll-calendar.js';
import {payrollPolicy,validatePayrollPolicy} from '../../packages/shiftstart/tenant-payroll.js';
export function validateDraftPolicy(value){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('INVALID_PAYROLL_POLICY');
 const allowed=Object.keys(payrollPolicy);
 if(Object.keys(value).some(key=>!allowed.includes(key))||('approved' in value&&value.approved!==false))throw Error('INVALID_PAYROLL_POLICY');
 const policy={...payrollPolicy,...value,approved:false};
 validatePayrollPolicy(policy);
 // Exercise timezone and workweek boundary resolution before accepting a version.
 const calendar=createPayrollCalendar(policy),period=calendar.payPeriodAt(Date.now());
 calendar.workweeksInRange(Date.parse(period.from),Date.parse(period.to));
 return policy;
}
export function policyVersion(row){
 return {id:row.id,version:row.version,status:row.status,name:row.name,effectiveAt:row.effective_at,
  policy:JSON.parse(row.policy_json),basedOnId:row.based_on_id,createdAt:row.created_at,submittedAt:row.submitted_at};
}
export async function payrollContext(db,instant,{from,to}={}){
 let snapshot=from&&to?await db.prepare('SELECT * FROM payroll_period_snapshots WHERE period_from=? AND period_to=?').bind(from,to).first():
  await db.prepare('SELECT * FROM payroll_period_snapshots WHERE period_from<=? AND period_to>? ORDER BY period_from DESC LIMIT 1')
   .bind(new Date(instant).toISOString(),new Date(instant).toISOString()).first();
 const baseline=await db.prepare("SELECT * FROM payroll_policy_versions WHERE status='BASELINE' ORDER BY version LIMIT 1").first();
 if(!baseline)throw Error('PAYROLL_POLICY_NOT_CONFIGURED');
 let policy=JSON.parse(snapshot?.policy_json||baseline.policy_json);
 let calendar=createPayrollCalendar(policy),period=calendar.payPeriodAt(instant);
 if(from&&to&&(period.from!==from||period.to!==to))throw Error('PAY_PERIOD_RANGE_REQUIRED');
 if(!snapshot){
  await db.prepare('INSERT OR IGNORE INTO payroll_period_snapshots(period_from,period_to,policy_version_id,policy_json) VALUES(?,?,?,?)')
   .bind(period.from,period.to,baseline.id,baseline.policy_json).run();
  snapshot=await db.prepare('SELECT * FROM payroll_period_snapshots WHERE period_from=? AND period_to=?').bind(period.from,period.to).first();
  policy=JSON.parse(snapshot.policy_json);calendar=createPayrollCalendar(policy);period=calendar.payPeriodAt(instant);
 }
 const version=await db.prepare('SELECT version,name FROM payroll_policy_versions WHERE id=?').bind(snapshot.policy_version_id).first();
 return {policy,calendar,period,policyVersion:{id:snapshot.policy_version_id,version:version.version,name:version.name,approved:false,snapshotted:true}};
}
