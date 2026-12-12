// White-label sample policy — replace with employer-approved settings before use.
export const payrollPolicy = Object.freeze({
 approved: false, // Set true only after the employer approves all settings below.
 periodAnchor: '2026-01-04', // First day of an example 14-day period, YYYY-MM-DD
 paydayAnchor: '2026-01-16', // Corresponding example payday, YYYY-MM-DD
 timeZone: 'UTC', // Example only; configure the employer's IANA timezone.
 workweekStartDay: 0, // Sunday=0, Monday=1,...Saturday=6
 workweekStartHour: 0, // 0-23 local time
 bankHolidayCalendar: 'NONE', // NONE or US_FEDERAL; affects payday only.
 paydayAdjustment: 'NONE', // NONE or PREVIOUS_BUSINESS_DAY
 payFrequency:'BIWEEKLY',
 weeklyOvertimeMinutes:2400,
 overtimeMultiplier:1.5,
 warningMinutes:2100,
 unpaidHolidays:[]
});

export function validatePayrollPolicy(policy){
 for(const key of ['periodAnchor','paydayAnchor']){
  const value=policy[key];
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)throw Error('INVALID_PAYROLL_'+key);
 }
 if(!Number.isInteger(policy.workweekStartDay)||policy.workweekStartDay<0||policy.workweekStartDay>6||!Number.isInteger(policy.workweekStartHour)||policy.workweekStartHour<0||policy.workweekStartHour>23)throw Error('INVALID_WORKWEEK_BOUNDARY');
 if(!['NONE','US_FEDERAL'].includes(policy.bankHolidayCalendar)||!['NONE','PREVIOUS_BUSINESS_DAY'].includes(policy.paydayAdjustment)||typeof policy.approved!=='boolean')throw Error('INVALID_PAYROLL_POLICY');
 new Intl.DateTimeFormat('en',{timeZone:policy.timeZone}).format(0);
 if(policy.payFrequency!==undefined&&!['WEEKLY','BIWEEKLY'].includes(policy.payFrequency))throw Error('INVALID_PAY_FREQUENCY');
 if(policy.weeklyOvertimeMinutes!==undefined&&(!Number.isInteger(policy.weeklyOvertimeMinutes)||policy.weeklyOvertimeMinutes<60||policy.weeklyOvertimeMinutes>10080))throw Error('INVALID_OVERTIME_THRESHOLD');
 if(policy.overtimeMultiplier!==undefined&&(!Number.isFinite(policy.overtimeMultiplier)||policy.overtimeMultiplier<1||policy.overtimeMultiplier>3))throw Error('INVALID_OVERTIME_MULTIPLIER');
 if(policy.warningMinutes!==undefined&&(!Number.isInteger(policy.warningMinutes)||policy.warningMinutes<0||policy.warningMinutes>(policy.weeklyOvertimeMinutes??2400)))throw Error('INVALID_WARNING_THRESHOLD');
 if(policy.unpaidHolidays!==undefined&&(!Array.isArray(policy.unpaidHolidays)||policy.unpaidHolidays.length>100||policy.unpaidHolidays.some(value=>typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)))throw Error('INVALID_HOLIDAY_DATES');
 return policy;
}
validatePayrollPolicy(payrollPolicy);
