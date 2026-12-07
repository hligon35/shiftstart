// Preview-only test login; bootstrap administrators explicitly, no default accounts.
const COOKIE='__Host-shiftstart_session';
const DUMMY_SALT='00000000000000000000000000000000';
export const authSchema=[
 `CREATE TABLE IF NOT EXISTS clock_password_accounts(username TEXT PRIMARY KEY,employee_id TEXT NOT NULL REFERENCES employees(id),salt TEXT NOT NULL,password_hash TEXT NOT NULL,iterations INTEGER NOT NULL,active INTEGER NOT NULL DEFAULT 1)`,
 `CREATE TABLE IF NOT EXISTS clock_password_sessions(token_hash TEXT PRIMARY KEY,username TEXT NOT NULL REFERENCES clock_password_accounts(username),expires_ms INTEGER NOT NULL)`,
 `CREATE TABLE IF NOT EXISTS clock_login_attempts(key_hash TEXT PRIMARY KEY,attempts INTEGER NOT NULL,reset_ms INTEGER NOT NULL)`
];
const initialized=new WeakMap();
export const passwordMode=env=>env.CLOCK_AUTH_MODE==='password';
export const testLoginEnabled=env=>passwordMode(env)&&env.APP_ENV==='preview'&&env.ADP_MODE==='simulated'&&env.CLOCK_TESTING_ENABLED==='true';
const json=(data,status=200,headers={})=>Response.json(data,{status,headers:{'cache-control':'no-store',...headers}});
const hex=value=>[...new Uint8Array(value)].map(n=>n.toString(16).padStart(2,'0')).join('');
const bytes=value=>Uint8Array.from(value.match(/../g)||[],b=>parseInt(b,16));
const digest=async value=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
const equal=(a,b)=>{if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0};
const cookie=value=>`${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${value?43200:0}`;
function sessionToken(request){const values=(request.headers.get('cookie')||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(COOKIE+'='));return values.length===1&&/^[a-f0-9]{64}$/.test(values[0].slice(COOKIE.length+1))?values[0].slice(COOKIE.length+1):null}
async function initialize(DB){
 if(!initialized.has(DB)){
  const promise=DB.batch(authSchema.map(sql=>DB.prepare(sql)));
  initialized.set(DB,promise);
  promise.catch(()=>initialized.delete(DB));
 }
 return initialized.get(DB);
}
export async function passwordEmployee(request,env){
 const token=sessionToken(request);if(!token)return null;
 try{
  return await env.DB.prepare(`SELECT e.* FROM clock_password_sessions s JOIN clock_password_accounts a ON a.username=s.username
   JOIN employees e ON e.id=a.employee_id WHERE s.token_hash=? AND s.expires_ms>? AND a.active=1 AND e.active=1`)
   .bind(await digest(token),Date.now()).first();
 }catch{return null}
}
export async function passwordAuthRoute(request,env,path){
 if(!testLoginEnabled(env))return json({error:'TEST_LOGIN_CONFIGURATION_REQUIRED'},503);
 if(!env.DB)return json({error:'DATABASE_NOT_CONFIGURED'},503);
 if(path==='/api/auth/logout'&&request.method==='POST'){
  const token=sessionToken(request);if(token)await env.DB.prepare('DELETE FROM clock_password_sessions WHERE token_hash=?').bind(await digest(token)).run();
  return json({ok:true},200,{'set-cookie':cookie('')});
 }
 if(path!=='/api/auth/login'||request.method!=='POST')return json({error:'NOT_FOUND'},404);
 let data;
 try{const raw=await request.text();if(raw.length>2048)throw Error();data=JSON.parse(raw);if(!data||typeof data!=='object'||Array.isArray(data))throw Error()}catch{return json({error:'INVALID_LOGIN'},400)}
 if(typeof data.username!=='string'||typeof data.password!=='string'||data.username.length>80||data.password.length>200)return json({error:'INVALID_LOGIN'},400);
 await initialize(env.DB);
 const key=await digest('clock-login:'+request.headers.get('CF-Connecting-IP'));
 const now=Date.now();
 await env.DB.prepare(`INSERT INTO clock_login_attempts(key_hash,attempts,reset_ms) VALUES(?,1,?) ON CONFLICT(key_hash) DO UPDATE SET
  attempts=CASE WHEN reset_ms<=? THEN 1 ELSE attempts+1 END,reset_ms=CASE WHEN reset_ms<=? THEN excluded.reset_ms ELSE reset_ms END`).bind(key,now+900000,now,now).run();
 const attempt=await env.DB.prepare('SELECT attempts FROM clock_login_attempts WHERE key_hash=?').bind(key).first();
 if(attempt.attempts>10)return json({error:'LOGIN_RATE_LIMITED'},429,{'retry-after':'900'});
 const account=await env.DB.prepare(`SELECT a.* FROM clock_password_accounts a JOIN employees e ON e.id=a.employee_id
  WHERE a.username=? AND a.active=1 AND e.active=1`).bind(data.username.trim().toLowerCase()).first();
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(data.password),'PBKDF2',false,['deriveBits']);
 const actual=hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:bytes(account?.salt||DUMMY_SALT),iterations:account?.iterations||100000,hash:'SHA-256'},material,256));
 if(!account||!equal(actual,account.password_hash))return json({error:'INVALID_CREDENTIALS'},401);
 const token=hex(crypto.getRandomValues(new Uint8Array(32)));
 await env.DB.batch([
  env.DB.prepare('DELETE FROM clock_password_sessions WHERE expires_ms<=?').bind(now),
  env.DB.prepare('INSERT INTO clock_password_sessions(token_hash,username,expires_ms) VALUES(?,?,?)').bind(await digest(token),account.username,now+43200000)
 ]);
 return json({ok:true},200,{'set-cookie':cookie(token)});
}
