// Database provisioning is independent of application deployment and payroll approval.
// Scope remote migrations to the separately provisioned Shift Start database only.
import {readFileSync} from 'node:fs';
const infrastructure=JSON.parse(readFileSync(new URL('../../../infrastructure.json',import.meta.url),'utf8'));
const config=readFileSync(new URL('../wrangler.toml',import.meta.url),'utf8');
const field=name=>new RegExp('^'+name+'\\s*=\\s*"([^"]+)"','m').exec(config)?.[1];
const expected=infrastructure.cloudflare;
if(infrastructure.application!=='shiftstart'||field('account_id')!==expected.accountId||
 (process.env.CLOUDFLARE_ACCOUNT_ID&&process.env.CLOUDFLARE_ACCOUNT_ID!==expected.accountId)||
 field('database_name')!==expected.databaseName||field('database_id')!==expected.databaseId||
 !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(expected.databaseId)){
 console.error('Database migration blocked: configuration does not match the dedicated Shift Start infrastructure.');
 process.exitCode=1;
}
