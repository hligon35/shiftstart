// White-label sample policy — replace with employer-approved settings before use.
export const payrollPolicy = Object.freeze({
 periodAnchor: '2026-01-04', // First day of an example 14-day period, YYYY-MM-DD
 paydayAnchor: '2026-01-16', // Corresponding example payday, YYYY-MM-DD
 timeZone: 'America/New_York', // IANA timezone
 workweekStartDay: 1, // Sunday=0, Monday=1,...Saturday=6
 workweekStartHour: 9 // 0-23 local time
});
