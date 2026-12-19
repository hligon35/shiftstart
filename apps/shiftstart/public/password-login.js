export async function openPasswordLogin({document=globalThis.document,window=globalThis.window,fetch=globalThis.fetch}={}){
 const card=document.getElementById('sample-login');
 document.getElementById('account-status').hidden=true;
 document.querySelector('header').hidden=true;
 card.hidden=false;
 const button=document.getElementById('demo-submit');button.disabled=false;
 document.getElementById('login-loading').hidden=true;
 return new Promise(resolve=>card.querySelector('form').addEventListener('submit',async event=>{
  event.preventDefault();if(button.disabled)return;button.disabled=true;
  const password=document.getElementById('demo-password');
  const data={username:document.getElementById('demo-user').value.trim(),password:password.value};password.value='';
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
  try{
   const response=await fetch('/api/auth/login',{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',signal:controller.signal,headers:{'content-type':'application/json'},body:JSON.stringify(data)});
   const result=await response.json();
   if(!response.ok||!result.ok)throw Error(result.error==='LOGIN_RATE_LIMITED'?'Too many attempts. Wait 15 minutes and try again.':result.error==='INVALID_CREDENTIALS'?'Username or password is incorrect.':'Sign-in is temporarily unavailable. Try again or contact your administrator.');
   window.shiftStartAuthMode='password';card.hidden=true;document.querySelector('header').hidden=false;resolve();
  }catch(error){document.getElementById('demo-error').textContent=error.name==='AbortError'?'Sign-in timed out. Retry.':error.message;button.disabled=false;password.focus()}
  finally{clearTimeout(timer);data.password=''}
 }));
}
