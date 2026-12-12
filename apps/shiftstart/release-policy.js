import infrastructure from '../../infrastructure.json' with {type:'json'};
// These locks cannot be changed by company settings, permissions, or payroll APIs.
export const releaseLocks=Object.freeze({
 deploymentsEnabled:infrastructure.deploymentsEnabled===true,
 payrollApprovalEnabled:infrastructure.payrollApprovalEnabled===true,
 liveAdpEnabled:infrastructure.liveAdpEnabled===true
});
