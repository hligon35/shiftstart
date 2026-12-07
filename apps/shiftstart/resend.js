// Transactional email adapter. Never expose the Resend secret to browsers.
export function emailSender(env){
 const from=env.RESEND_FROM_ADDRESS?.trim();
 const address=/^(?:[^<>\r\n]+ <)?([^<>\s@]+@[^<>\s@]+\.[^<>\s@]+)>?$/.exec(from||'')?.[1];
 const domain=env.RESEND_VERIFIED_FROM_DOMAIN?.trim().toLowerCase();
 if(!address||address.split('@')[1].toLowerCase()!==domain)throw Error('RESEND_FROM_DOMAIN_UNVERIFIED');
 return from;
}
export async function sendTransactional(env,{to,subject,text,idempotencyKey}){
 if(env.EMAIL_ENABLED!=='true')return {status:'DISABLED'};
 if(!env.RESEND_API_KEY)throw Error('RESEND_NOT_CONFIGURED');
 const from=emailSender(env);
 if(typeof to!=='string'||!/^\S+@\S+\.\S+$/.test(to)||to.length>254)throw Error('INVALID_EMAIL');
 if(typeof subject!=='string'||!subject||subject.length>140||typeof text!=='string'||!text||text.length>3000)throw Error('INVALID_MESSAGE');
 const headers={Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json'};
 if(idempotencyKey)headers['Idempotency-Key']=idempotencyKey;
 const res=await fetch('https://api.resend.com/emails',{method:'POST',headers,redirect:'error',signal:AbortSignal.timeout(10000),body:JSON.stringify({from,to:[to],subject,text})});
 if(!res.ok)throw Error(res.status===429||res.status>=500?'RESEND_DELIVERY_FAILED':'RESEND_REJECTED');
 const data=await res.json();
 if(typeof data.id!=='string'||!data.id)throw Error('RESEND_MISSING_MESSAGE_ID');
 return {status:'SENT',id:data.id};
}

export async function readDeliveryState(env,id){
 const res=await fetch('https://api.resend.com/emails/'+encodeURIComponent(id),{
  headers:{Authorization:'Bearer '+env.RESEND_API_KEY},signal:AbortSignal.timeout(10000)
 });
 if(!res.ok)throw Error('RESEND_STATUS_UNAVAILABLE');
 return (await res.json()).last_event;
}
