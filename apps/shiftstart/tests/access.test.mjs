import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyAccess} from '../access.js';
test('managed authentication verifies the configured issuer, audience, signature and expiry',async t=>{
 const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const jwk=await crypto.subtle.exportKey('jwk',keys.publicKey);jwk.kid='example-key';
 const env={ACCESS_ISSUER:'https://login.example.test',ACCESS_AUDIENCE:'shiftstart-only'};
 const claims={iss:env.ACCESS_ISSUER,aud:[env.ACCESS_AUDIENCE],sub:'example-employee',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600};
 const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
 async function token(values=claims){const data=encode({alg:'RS256',kid:jwk.kid})+'.'+encode(values);const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(data));return data+'.'+Buffer.from(signature).toString('base64url')}
 const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
 globalThis.fetch=async(url,options)=>{assert.equal(url,env.ACCESS_ISSUER+'/cdn-cgi/access/certs');assert.equal(options.redirect,'manual');return Response.json({keys:[jwk]})};
 const req=jwt=>new Request('https://clock.example.test/api/me',{headers:{'Cf-Access-Jwt-Assertion':jwt}});
 assert.deepEqual(await verifyAccess(req(await token()),env),{sub:claims.sub});
 for(const altered of [{aud:['another-app']},{iss:'https://foreign.example.test'},{exp:1}])assert.equal((await verifyAccess(req(await token({...claims,...altered})),env)).status,401);
 assert.equal((await verifyAccess(req('invalid'),env)).status,401);
 assert.equal((await verifyAccess(req(await token()),{})).status,503);
});
