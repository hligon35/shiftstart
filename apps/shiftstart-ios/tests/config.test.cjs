const test=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {httpsOrigin,isAllowedNavigation}=require('../navigation');
const configPath=require.resolve('../app.config');
const project=require('../project.config.json');
function config(values={}){const env={...process.env};for(const key of ['EXPO_PUBLIC_CLOCK_URL','EAS_PROJECT_ID','EXPO_PUBLIC_CLOCK_LOGIN_ORIGINS'])delete env[key];return spawnSync(process.execPath,['-e','console.log(JSON.stringify(require('+JSON.stringify(configPath)+').expo))'],{env:{...env,...values},encoding:'utf8'})}
test('wrapper is linked only to the independent Shift Start project, with distribution disabled',()=>{
 const result=config();assert.equal(result.status,0,result.stderr);const expo=JSON.parse(result.stdout);
 assert.equal(expo.extra.clockUrl,project.clockUrl);assert.equal(expo.extra.eas.projectId,project.projectId);assert.equal(expo.owner,project.owner);assert.equal(expo.updates.enabled,false);
 assert.equal(expo.slug,'shiftstart');assert.equal(expo.ios.bundleIdentifier,'com.alphazonelabs.shiftstart');
});
test('independent HTTPS origin, login origins and EAS project can be configured',()=>{
 const result=config({EXPO_PUBLIC_CLOCK_URL:'https://clock.example.test/',EXPO_PUBLIC_CLOCK_LOGIN_ORIGINS:'https://login.example.test',EAS_PROJECT_ID:'11111111-1111-4111-8111-111111111111'});
 assert.equal(result.status,0,result.stderr);const expo=JSON.parse(result.stdout);
 assert.equal(expo.extra.clockUrl,'https://clock.example.test');assert.equal(expo.updates.url,'https://u.expo.dev/11111111-1111-4111-8111-111111111111');
 assert.notEqual(config({EXPO_PUBLIC_CLOCK_LOGIN_ORIGINS:'https://login.example.test/path'}).status,0);
});
test('WebView restricts navigation to explicitly configured HTTPS origins',()=>{
 const clock='https://clock.example.test';
 assert.equal(isAllowedNavigation(clock+'/timecard',clock),true);
 assert.equal(httpsOrigin(clock+'/login?email=person@example.test'),clock);
 assert.equal(isAllowedNavigation('https://unrelated.cloudflareaccess.com',clock),false);
 assert.equal(isAllowedNavigation('https://login.example.test/callback',clock,['https://login.example.test']),true);
 for(const url of ['http://clock.example.test','javascript:alert(1)','https://clock.example.test@evil.test/','https://clock.example.test.evil.test/','https://clock.example.test\\@evil.test'])assert.equal(isAllowedNavigation(url,clock),false,url);
});
test('distribution guard rejects missing independent infrastructure',()=>{
 const result=spawnSync(process.execPath,['scripts/verify-ota-config.cjs'],{cwd:require('node:path').resolve(__dirname,'..'),env:{...process.env,SHIFTSTART_INFRASTRUCTURE_READY:'false'},encoding:'utf8'});
 assert.notEqual(result.status,0);assert.match(result.stderr,/Distribution is blocked/);
});
