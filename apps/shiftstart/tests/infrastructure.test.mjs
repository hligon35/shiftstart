import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
test('database setup is scoped to the independent account and database',()=>{
 const check=env=>spawnSync(process.execPath,['scripts/verify-database.mjs'],{cwd:root,env:{...process.env,...env},encoding:'utf8'});
 assert.equal(check({CLOUDFLARE_ACCOUNT_ID:''}).status,0);
 const foreign=check({CLOUDFLARE_ACCOUNT_ID:'another-account'});assert.notEqual(foreign.status,0);assert.match(foreign.stderr,/dedicated Shift Start infrastructure/);
});
test('deployment remains blocked even if a caller sets the readiness environment flag',()=>{
 const result=spawnSync(process.execPath,['scripts/verify-infrastructure.mjs'],{cwd:root,env:{...process.env,SHIFTSTART_INFRASTRUCTURE_READY:'true'},encoding:'utf8'});
 assert.notEqual(result.status,0);assert.match(result.stderr,/explicitly disabled/);assert.match(result.stderr,/payroll policy/);
});
