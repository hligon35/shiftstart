#!/usr/bin/env node
import {readFileSync,readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';

const root=resolve(import.meta.dirname,'..');
const paths=[
 'worker.js','access.js','attendance.js','attendance-records.js','attendance-report.js',
 'attendance-jobs.js','attendance-notices.js','punch-provider.js','password-auth.js',
 'resend.js','company.js','permissions.js','payroll-policies.js','release-policy.js','public/app.js','public/clock-entry.js','public/offline-worker.js',
 'public/offline-vault.js','public/password-login.js',
 '../../packages/shiftstart/payroll-calendar.js','../../packages/shiftstart/tenant-payroll.js',
 '../../packages/shiftstart/timecard.js','../../packages/shiftstart/policy.js',
 '../../packages/shiftstart/preview-policy.js','scripts/bootstrap-preview.mjs'
];
for(const path of paths){
 const result=spawnSync(process.execPath,['--check',resolve(root,path)],{encoding:'utf8'});
 if(result.status!==0)throw Error(path+': '+result.stderr);
}
const html=readFileSync(resolve(root,'public/index.html'),'utf8');
const js=readFileSync(resolve(root,'public/app.js'),'utf8');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
if(new Set(ids).size!==ids.length)throw Error('Duplicate HTML IDs');
for(const m of js.matchAll(/\$\('([^']+)'\)/g))if(!ids.includes(m[1]))throw Error('Missing element: '+m[1]);
for(const [a,b] of [['<details','</details>'],['<section','</section>']])
 if(html.split(a).length!==html.split(b).length)throw Error('Unbalanced '+a);
if((html.match(/data-attendance=/g)||[]).length!==6)throw Error('Expected six punch actions');
if(/Indiana Records Managers|IRM Time Clock/.test(html))throw Error('IRM branding remains in app UI');
for(const dir of ['public','../../packages/shiftstart','../shiftstart-ios']){
 for(const file of readdirSync(resolve(root,dir),{withFileTypes:true})){
  if(!file.isFile()||! /\.(?:js|html|css|toml|webmanifest)$/.test(file.name))continue;
  const content=readFileSync(resolve(root,dir,file.name),'utf8');
  if(/\birm\b|irm[-_]|Indiana Records Managers/i.test(content))throw Error('Legacy tenant reference: '+dir+'/'+file.name);
 }
}
console.log('Shift Start source checks passed.');
