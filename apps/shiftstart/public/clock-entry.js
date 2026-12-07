// Rendered HTML contains the form, even if a startup request/module cannot finish.
export async function startClock({document=globalThis.document,window=globalThis.window,fetch=globalThis.fetch,loadModule=path=>import(path),timeoutMs=10000}={}){
 const retry=document.getElementById('login-retry');
 retry.addEventListener('click',()=>window.location.reload());
 const controller=new AbortController();
 async function bounded(operation){
  let timer;
  try{
   return await Promise.race([operation,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('STARTUP_TIMEOUT'))},timeoutMs)})]);
  }finally{clearTimeout(timer)}
 }
 try{
  const response=await bounded((async()=>{
   const result=await fetch('/api/auth/config',{credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal});
   return {status:result.status,ok:result.ok,config:result.ok?await result.json():null};
  })());
  if(!response.ok)throw Error('LOGIN_UNAVAILABLE');
  if(response.config?.mode==='password'){
   window.shiftStartAuthMode='password';
   const session=await bounded(fetch('/api/me',{credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal}));
   if(!session.ok){
    if(session.status!==401)throw Error('LOGIN_UNAVAILABLE');
    const {openPasswordLogin}=await bounded(loadModule('./password-login.js?v=shared-login-1'));
    await openPasswordLogin({document,window,fetch});
   }
   document.getElementById('sample-login').hidden=true;
   document.querySelector('header').hidden=false;
  }else if(response.config?.mode==='access'){
   document.getElementById('sample-login').hidden=true;
   document.getElementById('account-status').hidden=false;
   document.querySelector('header').hidden=false;
  }else throw Error('LOGIN_UNAVAILABLE');
  await bounded(loadModule('./app.js'));
 }catch{
  // The cached shell must still expose the encrypted correction vault offline.
  if(window.navigator?.onLine===false){
   try{
    document.getElementById('sample-login').hidden=true;
    document.querySelector('header').hidden=false;
    await loadModule('./app.js');
    return;
   }catch{}
  }
  document.querySelector('header').hidden=true;
  const login=document.getElementById('sample-login');
  login.hidden=false;
  document.getElementById('account-status').hidden=true;
  document.getElementById('login-loading').hidden=true;
  document.getElementById('demo-submit').disabled=true;
  document.getElementById('demo-error').textContent='Sign-in could not finish loading. Check your connection, then select Retry loading.';
  retry.hidden=false;
 }
}
if(typeof document!=='undefined')startClock();
