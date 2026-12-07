import test from 'node:test';
import assert from 'node:assert/strict';
import {totalize,estimateWeekly} from '../../../packages/shiftstart/timecard.js';
import {payPeriodAt,daysInRange,workweeksInRange,readHolidayDates} from '../../../packages/shiftstart/payroll-calendar.js';
import {verifyGeofence} from '../../../packages/shiftstart/policy.js';
import {previewLocationBypass} from '../../../packages/shiftstart/preview-policy.js';
import {emailSender} from '../resend.js';
import {readFileSync} from 'node:fs';
test('paid breaks are paid, lunches unpaid, and open shifts do not invent hours',()=>{
 const events=['IN','PAID_BREAK_START','PAID_BREAK_END','LUNCH_START','LUNCH_END','OUT'].map((event_type,i)=>({event_type,occurred_at:new Date(Date.UTC(2026,11,7,9+i)).toISOString()}));
 assert.equal(totalize(events,'2026-12-07','2026-12-08').paidMinutes,240);
 assert.equal(totalize(events,'2026-12-07','2026-12-08').unpaidLunchMinutes,60);
 assert.equal(totalize(events.slice(0,1),'2026-12-07','2026-12-08').paidMinutes,0);
 assert.equal(totalize(events.slice(0,1),'2026-12-07','2026-12-08').incompleteShift,true);
 assert.deepEqual(estimateWeekly(120,{classification:'NONEXEMPT',hourlyCents:2000,priorPaidMinutes:2340}),{regularMinutes:60,overtimeMinutes:60,classification:'NONEXEMPT',estimatedGrossCents:5000,alert35:true,alert40:true,unofficial:true});
});
test('neutral tenant calendar handles UTC and only marks configured unpaid holidays',()=>{
 const period=payPeriodAt(Date.parse('2026-12-07T12:00:00Z'));
 assert.equal(daysInRange(Date.parse(period.from),Date.parse(period.to)).length,14);
 assert.deepEqual(period.unpaidHolidays,[]);
 const configured=payPeriodAt(Date.parse('2026-12-07T12:00:00Z'),readHolidayDates('2026-12-07'));
 assert.deepEqual(configured.unpaidHolidays,['2026-12-07']);
 assert.throws(()=>readHolidayDates('2026-02-30'));
 const weeks=workweeksInRange(Date.parse(period.from),Date.parse(period.to));assert.equal(weeks.length,2);
 assert.equal(weeks.reduce((sum,w)=>sum+w.to-w.from,0),14*86400000);
});
test('geofence and preview bypass fail closed outside isolated simulation',()=>{
 const env={APP_ENV:'preview',ADP_MODE:'simulated',CLOCK_TESTING_ENABLED:'true',PREVIEW_DISABLE_GEOFENCE:'true'};
 assert.equal(previewLocationBypass(env),true);
 assert.equal(previewLocationBypass({...env,APP_ENV:'production'}),false);
 assert.equal(previewLocationBypass({...env,ADP_MODE:'gateway'}),false);
 const site={enabled:1,geofence_enabled:1,latitude:0,longitude:0,radius_feet:500};
 const location={latitude:0,longitude:0,accuracyMeters:10,capturedAt:Date.now()};
 assert.equal(verifyGeofence({site,location}).allowed,true);
 assert.equal(verifyGeofence({site,location:{...location,latitude:1}}).allowed,false);
 assert.equal(verifyGeofence({site,location:{...location,capturedAt:0}}).reason,'LOCATION_STALE');
});
test('email requires an explicitly configured sender on its verified domain',()=>{
 assert.throws(()=>emailSender({}),/UNVERIFIED/);
 assert.throws(()=>emailSender({RESEND_FROM_ADDRESS:'Clock <clock@foreign.test>',RESEND_VERIFIED_FROM_DOMAIN:'example.test'}),/UNVERIFIED/);
 assert.equal(emailSender({RESEND_FROM_ADDRESS:'Clock <clock@example.test>',RESEND_VERIFIED_FROM_DOMAIN:'example.test'}),'Clock <clock@example.test>');
});
async function calendarFor(policy){
 const source=readFileSync(new URL('../../../packages/shiftstart/payroll-calendar.js',import.meta.url),'utf8')
  .replace("import {payrollPolicy} from './tenant-payroll.js';",'const payrollPolicy='+JSON.stringify({periodAnchor:'2026-01-04',paydayAnchor:'2026-01-16',workweekStartDay:0,workweekStartHour:0,...policy})+';');
 return import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
}
test('tenant calendars handle DST, positive fractional offsets and bank holidays independently of unpaid days',async()=>{
 const eastern=await calendarFor({timeZone:'America/New_York'});
 const spring=eastern.payPeriodAt(Date.parse('2026-03-08T12:00:00Z'));
 assert.equal(Date.parse(spring.to)-Date.parse(spring.from),14*86400000-3600000);
 assert.equal(eastern.daysInRange(Date.parse(spring.from),Date.parse(spring.to)).length,14);
 const india=await calendarFor({timeZone:'Asia/Kolkata'});
 assert.match(india.payPeriodAt(Date.parse('2026-12-07')).from,/T18:30:00.000Z$/);
 const holiday=await calendarFor({timeZone:'UTC',paydayAnchor:'2026-07-04',bankHolidayCalendar:'US_FEDERAL',paydayAdjustment:'PREVIOUS_BUSINESS_DAY'});
 const period=holiday.payPeriodAt(Date.parse('2026-01-05'));assert.equal(period.payday,'July 2, 2026');assert.deepEqual(period.unpaidHolidays,[]);
});
