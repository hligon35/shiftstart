// Run only after verifying the administrator's identity through Shift Start Access.
// Generated SQL and local owner configuration stay private; no passwords are created.
import {randomUUID} from 'node:crypto';
import {writeFileSync} from 'node:fs';
const email=process.env.SHIFTSTART_ADMIN_EMAIL?.trim().toLowerCase();
const subject=process.env.SHIFTSTART_ADMIN_SUBJECT?.trim();
if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!subject||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(subject))throw Error('Set the verified Shift Start administrator email and Access subject UUID.');
const quote=value=>"'"+value.replaceAll("'","''")+"'";
const id=randomUUID();
const sql=`INSERT INTO employees(id,identity_sub,display_name,email,role,active)
 VALUES(${[id,subject,'Shift Start Administrator',email,'admin'].map(quote).join(',')},1)
 ON CONFLICT(identity_sub) DO NOTHING;
INSERT OR IGNORE INTO company_owners(employee_id) SELECT id FROM employees WHERE identity_sub=${quote(subject)} AND role='admin' AND active=1;
`;
writeFileSync(new URL('./admin-bootstrap.sql',import.meta.url),sql,{mode:0o600});
console.log('Generated private scripts/admin-bootstrap.sql for the independently verified administrator.');
console.log('Apply only to shiftstart_db after scripts/verify-database.mjs passes.');
