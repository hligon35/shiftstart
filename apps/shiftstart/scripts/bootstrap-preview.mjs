#!/usr/bin/env node
// Provision a dedicated Shift Start preview administrator without storing credentials in source control.
// Execute locally using SHIFTSTART_ADMIN_* and SHIFTSTART_SITE_* environment variables.
import {randomBytes,pbkdf2Sync,randomUUID} from 'node:crypto';
import {writeFileSync,mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
const required=['SHIFTSTART_ADMIN_USERNAME','SHIFTSTART_ADMIN_PASSWORD','SHIFTSTART_ADMIN_NAME','SHIFTSTART_SITE_NAME','SHIFTSTART_SITE_LAT','SHIFTSTART_SITE_LONG'];
for(const key of required)if(!process.env[key]){console.error('Missing '+key);process.exit(1)}
const username=process.env.SHIFTSTART_ADMIN_USERNAME.trim().toLowerCase();
const password=process.env.SHIFTSTART_ADMIN_PASSWORD;
const name=process.env.SHIFTSTART_ADMIN_NAME.trim();
const site=process.env.SHIFTSTART_SITE_NAME.trim();
const latitude=Number(process.env.SHIFTSTART_SITE_LAT),longitude=Number(process.env.SHIFTSTART_SITE_LONG);
if(!/^[a-z0-9._-]{3,80}$/.test(username)||password.length<16||name.length<2||!site||!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180)throw Error('Invalid username, password (minimum 16 characters), employee, or worksite details.');
const employeeId=randomUUID(),siteId=randomUUID(),salt=randomBytes(16).toString('hex');
const passwordHash=pbkdf2Sync(password,Buffer.from(salt,'hex'),100000,32,'sha256').toString('hex');
const quote=s=>"'"+String(s).replaceAll("'","''")+"'";
const sql=[
'INSERT INTO employees(id,identity_sub,display_name,role,active) VALUES('+[employeeId,'password:'+username,name,'admin',1].map(v=>typeof v==='number'?v:quote(v)).join(',')+');',
'INSERT INTO company_owners(employee_id) VALUES('+quote(employeeId)+');',
'INSERT INTO worksites(id,name,latitude,longitude,radius_feet,geofence_enabled,enabled) VALUES('+[quote(siteId),quote(site),latitude,longitude,500,0,1].join(',')+');',
'INSERT INTO assignments(employee_id,worksite_id) VALUES('+[quote(employeeId),quote(siteId)].join(',')+');',
'INSERT INTO clock_password_accounts(username,employee_id,salt,password_hash,iterations,active) VALUES('+[quote(username),quote(employeeId),quote(salt),quote(passwordHash),100000,1].join(',')+');',
''
].join('\n');
const target=resolve('scripts/preview-bootstrap.sql');mkdirSync(dirname(target),{recursive:true});
writeFileSync(target,sql,{encoding:'utf8',mode:0o600});
console.log('Generated private SQL: '+target);
console.log('Apply after migrations: npx wrangler d1 execute shiftstart_db --remote --config wrangler.toml --file scripts/preview-bootstrap.sql');
console.log('Then delete the generated SQL. The password was not stored in the repository. Do not commit this file.');
