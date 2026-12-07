// White-label sample policy — replace with employer-approved settings before use.
export const payrollPolicy = Object.freeze({
 approved: false, // Set true only after the employer approves all settings below.
 periodAnchor: '2026-01-04', // First day of an example 14-day period, YYYY-MM-DD
 paydayAnchor: '2026-01-16', // Corresponding example payday, YYYY-MM-DD
 timeZone: 'UTC', // Example only; configure the employer's IANA timezone.
 workweekStartDay: 0, // Sunday=0, Monday=1,...Saturday=6
 workweekStartHour: 0, // 0-23 local time
 bankHolidayCalendar: 'NONE', // NONE or US_FEDERAL; affects payday only.
 paydayAdjustment: 'NONE' // NONE or PREVIOUS_BUSINESS_DAY
});

export function validatePayrollPolicy(policy){
 for(const key of ['periodAnchor','paydayAnchor']){
  const value=policy[key];
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)throw Error('INVALID_PAYROLL_'+key);
 }
 if(!Number.isInteger(policy.workweekStartDay)||policy.workweekStartDay<0||policy.workweekStartDay>6||!Number.isInteger(policy.workweekStartHour)||policy.workweekStartHour<0||policy.workweekStartHour>23)throw Error('INVALID_WORKWEEK_BOUNDARY');
 if(!['NONE','US_FEDERAL'].includes(policy.bankHolidayCalendar)||!['NONE','PREVIOUS_BUSINESS_DAY'].includes(policy.paydayAdjustment)||typeof policy.approved!=='boolean')throw Error('INVALID_PAYROLL_POLICY');
 new Intl.DateTimeFormat('en',{timeZone:policy.timeZone}).format(0);
 return policy;
}
validatePayrollPolicy(payrollPolicy);
