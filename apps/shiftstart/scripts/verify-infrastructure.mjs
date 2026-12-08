import {readFileSync} from 'node:fs';
import {payrollPolicy} from '../../../packages/shiftstart/tenant-payroll.js';
const config=readFileSync(new URL('../wrangler.toml',import.meta.url),'utf8');
const infrastructure=JSON.parse(readFileSync(new URL('../../../infrastructure.json',import.meta.url),'utf8'));
const errors=[];
if(!infrastructure.deploymentsEnabled)errors.push('Shift Start deployments are explicitly disabled in infrastructure.json.');
if(!/database_id\s*=\s*"[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}"/i.test(config))errors.push('Provision a dedicated Shift Start D1 database.');
if(!payrollPolicy.approved)errors.push('Review and approve the independent employer payroll policy.');
if(process.env.SHIFTSTART_INFRASTRUCTURE_READY!=='true')errors.push('Configure independent authentication, secrets, employee identities, and worksite settings, then set SHIFTSTART_INFRASTRUCTURE_READY=true.');
if(errors.length){console.error('Deployment blocked:\n'+errors.join('\n'));process.exitCode=1;}
