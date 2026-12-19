const $=id=>document.getElementById(id);let me=null,assignedSite=null,managedSites=[];let busy=false;let testLocationBypass=false;let refreshing=null;let lastRefreshAt=0;
let refreshAfterPunch=false;
let correctionIntent=null;
const signInErrors=new Set(['ACCESS_LOGIN_REQUIRED','ACCESS_TOKEN_NOT_FORWARDED','ACCESS_TOKEN_INVALID_OR_EXPIRED','SIGN_IN_REQUIRED']);
const notificationToggle=$('notifications-toggle');
const notificationPanel=$('notifications-panel');
const alertsList=$('notifications-list');
const localAlerts=[];
const statusAlerts=new Map();
const pendingDeletions=new Map();
let nextAlertId=0;
let notificationRevision=0;
let serverAlerts=[];
let swipe=null;
const clean=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const providerLabel=state=>({SIMULATED:'Saved · payroll not connected',CONFIRMED:'Confirmed',PENDING:'Awaiting confirmation',UNKNOWN:'Needs verification',FAILED:'Not confirmed'}[state]||'Needs review');
const eventLabel=type=>PUNCH_ACTIONS[type]?.label||'Attendance update';
const requestLabel=state=>({PENDING:'Awaiting review',APPROVED:'Approved',REJECTED:'Declined'}[state]||'Needs review');
function userMessage(message){
 const messages={
  PERMISSION_REQUIRED:'You do not have permission to make this change. Contact your administrator.',
  ADMIN_REQUIRED:'An administrator must make this change.',OWNER_REQUIRED:'The company owner must make this change.',
  FORBIDDEN:'You do not have access to this information.',REVIEW_FORBIDDEN:'You can only review requests for your assigned employees.',
  WORKSITE_NOT_ASSIGNED:'No worksite is assigned to your account. Contact your administrator.',
  INVALID_WORKSITE:'Choose an available worksite.',INVALID_WORKSITE_ID:'Choose an available worksite.',
  INVALID_COMPANY_SETTINGS:'Check the company name, color, email, and website addresses, then try again.',
  INVALID_PERMISSION_ASSIGNMENT:'Choose an employee and valid permissions.',ACTIVE_EMPLOYEE_REQUIRED:'Activate the employee account before assigning permissions.',
  OWNER_PERMISSIONS_FIXED:'Company owners keep full access. Their permissions cannot be changed here.',
  CANNOT_DELEGATE_PERMISSION:'You can only assign permissions that you hold. Only an owner can add permission managers.',
  PERMISSIONS_CHANGED_RELOAD:'These permissions changed elsewhere. Close and reopen Company permissions before saving.',
  SETTINGS_CHANGED_RELOAD:'These settings changed elsewhere. Close and reopen Company settings before saving.',
  INVALID_PAYROLL_POLICY:'Check the payroll dates, time zone, overtime rules, and holiday dates.',
  INVALID_POLICY_VERSION:'Enter a policy name and a valid proposed effective date.',
  POLICY_BOUNDARY_INVALID_FOR_DATE:'These payroll dates cannot be calculated. Check the time zone and pay period dates.',
  INVALID_PREVIEW:'Check the hours, rate, and date used for this calculation.',INVALID_PREVIEW_DATE:'Choose a valid date for the calculation.',
  POLICY_VERSION_NOT_FOUND:'This policy version is unavailable. Refresh the policy list.',
  POLICY_NOT_DRAFT:'This policy has already been submitted. Refresh the policy list.',
  PAYROLL_APPROVAL_LOCKED:'Payroll approval is currently unavailable. You can still save drafts and submit them for review.',
  LIVE_ADP_SYNC_DISABLED:'The payroll connection is off. No information was sent to ADP.',
  LIVE_ATTENDANCE_NOT_CONFIGURED:'Attendance recording is not available yet. Contact your administrator.',
  ADP_NOT_CONFIGURED:'The payroll connection needs to be set up by your administrator.',
  ADP_EMPLOYEE_NOT_LINKED:'Your employee account needs to be linked to payroll. Contact your administrator.',
  PROVIDER_STATUS_UNAVAILABLE:'We could not confirm this attendance entry. Check its status before trying again.',
  PAY_RATES_SYNC_FROM_ADP:'Hourly rates are managed through your payroll provider.',
  INVALID_PUNCH_SEQUENCE:'Your attendance status changed. Refresh before choosing your next action.',
  IDEMPOTENCY_CONFLICT:'This attendance request has already been recorded. Refresh to see its status.',
  INVALID_EVENT:'Check the attendance entry and try again.',INVALID_REQUEST:'Enter a valid time and a reason of at least 10 characters.',
  INVALID_REVIEW:'Enter a review decision and a reason of at least 5 characters.',ALREADY_REVIEWED:'This request has already been reviewed. Refresh the list.',
  INVALID_SCHEDULE:'Choose an employee and an end time after the start time.',SCHEDULE_NOT_FOUND:'This scheduled shift is no longer available.',
  INVALID_RATE:'Enter a valid hourly rate.',INVALID_CLASSIFICATION:'Choose a valid overtime classification.',
  INVALID_EMPLOYEE:'Enter the employee’s name, email, role, and worksite.',
  EMPLOYEE_ALREADY_EXISTS_OR_INVALID:'This employee may already exist. Check the roster and employee details.',
  INVALID_ASSIGNMENT:'Choose a valid employee and supervisor.',INVALID_PREFERENCE:'This preference could not be saved. Refresh and try again.',
  INVALID_NOTIFICATION:'This alert is no longer available. Refresh your alerts.',
  NOT_FOUND:'This item is no longer available. Refresh and try again.',REPORT_NOT_FOUND:'The attendance report is not available.',
  OFFLINE_OWNER_MISMATCH:'These saved requests belong to another account. Sign in with the account that saved them.',
  PAY_PERIOD_RANGE_REQUIRED:'Choose a valid pay period.',
  'Failed to fetch':'We could not connect. Check your internet connection and try again.',
  'Invalid server response':'We could not load the response. Please try again.'
 };
 return messages[message]||(/^[A-Z][A-Z0-9_]+$/.test(message)?'We could not complete this request. Refresh and try again, or contact your administrator.':message);
}
function setUnread(unread){
 notificationToggle.toggleAttribute('data-unread',unread);
 notificationToggle.setAttribute('aria-label',unread?'Alerts, new messages':'Alerts');
}
function renderAlerts(){
 swipe=null;
 const alerts=[...localAlerts,...statusAlerts.values(),...serverAlerts].filter(alert=>!alert.dismissed).sort((a,b)=>b.receivedAt-a.receivedAt);
 alertsList.innerHTML=alerts.length?alerts.map(({id,title,message,type,receivedAt})=>
  '<div class="alert-swipe" data-alert-id="'+clean(id)+'"><span class="alert-swipe-action" aria-hidden="true">Delete</span>'+
  '<div class="alert-entry '+type+'"><div><strong>'+clean(title)+'</strong><p>'+clean(message)+'</p>'+
  '<time datetime="'+receivedAt.toISOString()+'">'+clean(receivedAt.toLocaleString())+'</time></div>'+
  '<button class="alert-delete" type="button" aria-label="Delete alert: '+clean(title)+'"'+(pendingDeletions.has(id)?' disabled':'')+'>'+
  '<span class="material-symbols-rounded" aria-hidden="true">close</span></button></div></div>'
 ).join(''):'<p class="hint">No alerts.</p>';
}
function announceAlert(message){
 $('notice').textContent=message;
 if(notificationPanel.hidden)setUnread(true);
 renderAlerts();
}
function note(message,type='info'){
 message=userMessage(message);
 const title={info:'Update',success:'Success',error:'Error'}[type];
 localAlerts.unshift({id:'local:'+nextAlertId++,title,message,type,receivedAt:new Date()});
 if(localAlerts.length>30)localAlerts.pop();
 announceAlert(message);
}
function setStatusAlert(key,title,message,type='warning'){
 if(!message){
  if(statusAlerts.delete(key))renderAlerts();
 }else if(statusAlerts.get(key)?.message!==message){
  statusAlerts.set(key,{id:'status:'+key,title,message,type,receivedAt:new Date()});
  announceAlert(message);
 }
}
async function api(path,options={}){
 // Access may redirect an expired API session to a cross-origin login page. Open
 // login as a document navigation so it can set cookies in this browser session.
 const res=await fetch('/api'+path,{...options,cache:'no-store',credentials:'same-origin',redirect:'manual',headers:{'content-type':'application/json','x-requested-with':'XMLHttpRequest',...options.headers}});
 if(res.type==='opaqueredirect'||res.redirected||(res.status>=300&&res.status<400))throw Error('ACCESS_LOGIN_REQUIRED');
 if(res.status===401&&!res.headers.get('content-type')?.includes('application/json'))throw Error('ACCESS_LOGIN_REQUIRED');
 if(res.status===403&&!res.headers.get('content-type')?.includes('application/json'))throw Error('ACCESS_POLICY_DENIED');
 let json;try{json=await res.json()}catch{throw Error('Invalid server response')}
 if(!res.ok)throw Object.assign(Error(json.error||'Request failed'),{status:res.status});
 return json;
}
function fillOptions(select,items,label,placeholder){
 const previous=select.value;
 select.replaceChildren(new Option(placeholder,''),...items.map(item=>new Option(item[label],item.id)));
 if(items.some(item=>item.id===previous))select.value=previous;
}
function showManagedSite(){
 const site=managedSites.find(item=>item.id===$('managed-site').value);
 $('site-name').value=site?.name??'';
 $('latitude').value=site?.latitude??'';
 $('longitude').value=site?.longitude??'';
 $('radius').value=site?.radius_feet??500;
 $('radius-output').textContent=$('radius').value+' feet';
 $('geofence-enabled').checked=Boolean(site?.geofence_enabled);
}
async function loadSites(){
 const account=me;
 const {sites}=await api('/sites');
 if(me!==account)return;
 assignedSite=sites[0]??null;
 $('site').textContent=assignedSite?.name??'No worksite assigned';
}
async function loadManagedSites(){
 const account=me;
 const {sites}=await api('/admin/sites');
 if(me!==account)return;
 managedSites=sites;
 fillOptions($('managed-site'),sites,'name','Choose a worksite');
 fillOptions($('worksite-assignment'),sites,'name','Choose a worksite');
 showManagedSite();
}
function getLocation(){
 return new Promise((resolve,reject)=>{
  if(!navigator.geolocation)return reject(Error('This device does not support location verification.'));
  navigator.geolocation.getCurrentPosition(p=>resolve({latitude:p.coords.latitude,longitude:p.coords.longitude,accuracyMeters:p.coords.accuracy,capturedAt:p.timestamp}),e=>reject(Error(e.code===1?'Location permission is required. Enable location access and retry.':'Could not verify a current location. Move into open space and retry.')),{enableHighAccuracy:true,maximumAge:0,timeout:15000});
 });
}
const PUNCH_ACTIONS={
 IN:{label:'Clock In',icon:'login'},
 OUT:{label:'Clock Out',icon:'logout'},
 LUNCH_START:{label:'Start Lunch',icon:'restaurant'},
 LUNCH_END:{label:'End Lunch',icon:'restaurant_menu'},
 PAID_BREAK_START:{label:'Start Paid Break',icon:'coffee'},
 PAID_BREAK_END:{label:'End Paid Break',icon:'free_breakfast'}
};
let pendingPunchAction=null;
let dialogRestoreFocus=null;
function closePunchDialog(){
 $('punch-dialog').hidden=true;
 pendingPunchAction=null;
 if(dialogRestoreFocus?.isConnected)dialogRestoreFocus.focus();
 dialogRestoreFocus=null;
}
function showPunchDialog({title,message,icon='error',confirmAction=null}){
 dialogRestoreFocus=document.activeElement;
 pendingPunchAction=confirmAction;
 $('punch-dialog-title').textContent=title;
 $('punch-dialog-message').textContent=message;
 $('punch-dialog-icon').textContent=icon;
 $('punch-dialog-confirm').hidden=!confirmAction;
 $('punch-dialog-cancel').textContent=confirmAction?'Cancel':'Close';
 $('punch-dialog').hidden=false;
 $('punch-dialog-card').focus();
}
$('punch-dialog-cancel').addEventListener('click',closePunchDialog);
$('punch-dialog-confirm').addEventListener('click',()=>{
 const action=pendingPunchAction;
 closePunchDialog();
 if(action)punch(action);
});
$('punch-dialog').addEventListener('keydown',event=>{
 if(event.key==='Escape'){event.preventDefault();closePunchDialog()}
 if(event.key==='Tab'){
  const actions=[...$('punch-dialog').querySelectorAll('button:not([hidden])')];
  if(event.shiftKey&&document.activeElement===actions[0]){event.preventDefault();actions.at(-1).focus()}
  else if(!event.shiftKey&&document.activeElement===actions.at(-1)){event.preventDefault();actions[0].focus()}
 }
});
async function requestPunch(type){
 if(busy||!me)return;
 if(!assignedSite){
  const message='No worksite is assigned to your account. Contact the owner.';
  note(message,'error');
  return showPunchDialog({title:'Worksite unavailable',message});
 }
 const action=PUNCH_ACTIONS[type];
 if(!action)return;
 const account=me;
 try{
  const {lastEvent}=await api('/attendance/state');
  if(me!==account)return;
  const last=lastEvent?.event_type??null;
  const active=last!==null&&last!=='OUT';
  const error=(
   (type==='IN'&&active)?'You are already clocked in.':
   (type==='OUT'&&!active)?'You must clock in before clocking out.':
   ((type==='LUNCH_START'||type==='PAID_BREAK_START')&&!active)?'You must clock in before starting lunch or a paid break.':
   (type==='LUNCH_START'&&last==='LUNCH_START')?'You are already on lunch.':
   (type==='LUNCH_END'&&last!=='LUNCH_START')?'You must start lunch before ending it.':
   (type==='PAID_BREAK_START'&&last==='PAID_BREAK_START')?'You are already on a paid break.':
   (type==='PAID_BREAK_END'&&last!=='PAID_BREAK_START')?'You must start a paid break before ending it.':
   ((type==='LUNCH_START'&&last==='PAID_BREAK_START')||(type==='PAID_BREAK_START'&&last==='LUNCH_START'))?'End your current break before starting another.':null
  );
  if(error)return showPunchDialog({title:'Punch not allowed',message:error});
  showPunchDialog({title:'Confirm '+action.label,message:'Are you sure you want to '+action.label.toLowerCase()+' now?',icon:action.icon,confirmAction:type});
 }catch(error){
  if(me!==account)return;
  if(signInErrors.has(error.message)||error.message==='ACCOUNT_NOT_PROVISIONED')showAccountError(error);
  else showPunchDialog({title:'Could not check status',message:'Unable to verify your attendance status. Please retry.'});
 }
}
const punchIntents=new Map();
const punchKey=(employeeId,siteId,type)=>'shiftstart-clock-punch:'+JSON.stringify([employeeId,siteId,type]);
function rememberPunch(key,id){
 if(id)punchIntents.set(key,id);else punchIntents.delete(key);
 try{if(id)sessionStorage.setItem(key,id);else sessionStorage.removeItem(key)}catch{}
}
function knownPunchRequestId(key){
 let id=punchIntents.get(key);
 try{id||=sessionStorage.getItem(key)}catch{}
 return id;
}
function punchRequestId(key){
 const id=knownPunchRequestId(key)||crypto.randomUUID();
 rememberPunch(key,id);
 return id;
}
async function punch(type){
 if(busy)return;const site=assignedSite;if(!site)return showPunchDialog({title:'Worksite unavailable',message:'No worksite is assigned to your account. Contact the owner.'});
 busy=true;document.querySelectorAll('[data-attendance]').forEach(b=>b.disabled=true);
 const account=me;
 const key=punchKey(account.id,site.id,type);
 const requestId=punchRequestId(key);
 try{
  note('Submitting '+type.toLowerCase().replaceAll('_',' ')+'…');
  const location=site.geofence_enabled&&!testLocationBypass?await getLocation():null;
  const {event:p}=await api('/attendance/events',{method:'POST',body:JSON.stringify({type,worksiteId:site.id,requestId,location})});
  if(!['PENDING','UNKNOWN'].includes(p.provider_state))rememberPunch(key,null);
  if(me!==account)return;
  note(p.provider_state==='CONFIRMED'?'Attendance confirmed.':p.provider_state==='SIMULATED'?'Attendance saved. Payroll connection is off.':'Attendance: '+providerLabel(p.provider_state)+'. Check its status before trying again.',p.provider_state==='UNKNOWN'?'error':'success');
  await attendanceHistory();
 }catch(e){
  if(e.status>=400&&e.status<500)rememberPunch(key,null);
  if(me!==account)return;
  if(signInErrors.has(e.message)||e.message==='ACCOUNT_NOT_PROVISIONED')showAccountError(e);
  else if(e.message==='INVALID_PUNCH_SEQUENCE')showPunchDialog({title:'Punch not allowed',message:'Your attendance status changed. Refresh and try a valid punch.'});
  else note(e.message,'error');
 }finally{
  busy=false;
  document.querySelectorAll('[data-attendance]').forEach(b=>b.disabled=false);
  if(refreshAfterPunch){refreshAfterPunch=false;refreshAccount()}
 }
}
function clearAccountDetails(){
 if(!$('punch-dialog').hidden)closePunchDialog();
 $('greeting-name').textContent='User!';
 assignedSite=null;managedSites=[];testLocationBypass=false;
 resetCompanyControls();
 correctionIntent=null;
 $('site').textContent='No worksite assigned';
 for(const id of ['managed-site','worksite-employee','worksite-assignment','employee-name','attendance-history','my-corrections','correction-list','employee-list','timecard-summary'])$(id).replaceChildren();
 localAlerts.length=0;serverAlerts=[];statusAlerts.clear();
 pendingDeletions.clear();notificationRevision++;
 $('notice').textContent='';
 setUnread(false);renderAlerts();
 $('timecard-summary').hidden=true;
 $('timecard-day-panel').hidden=true;
 $('timecard-days').replaceChildren();
 $('correction-shift-field').hidden=true;
 $('correction-shift').replaceChildren();
 $('attendance-report-rows').replaceChildren();
 $('attendance-report-status').textContent='';
 reportFilter='';
 $('attendance-report').open=false;
 $('email-preferences').open=false;
 $('attendance-email').disabled=true;
 $('attendance-delivery-status').hidden=true;
 $('attendance-delivery-status').textContent='';
 lockOffline();
 for(const form of $('app').querySelectorAll('form'))form.reset();
}
function showAccountError(error){
 const code=error.message;
 const signIn=signInErrors.has(code);
 const unprovisioned=code==='ACCOUNT_NOT_PROVISIONED';
 me=null;
 $('app').hidden=true;
 $('settings-toggle').hidden=true;
 $('account-status').hidden=false;
 $('notifications-refresh').hidden=true;
 closeNotifications();
 $('admin').hidden=true;
 $('supervisor-panel').hidden=true;
 $('attendance-report-panel').hidden=true;
 clearAccountDetails();
 $('sign-in').hidden=!signIn;
 $('retry-account').hidden=false;
 $('connection').textContent=signIn?'Sign in required':unprovisioned?'Account inactive':'Connection unavailable';
 const message={
  ACCESS_LOGIN_REQUIRED:'Your session has ended. Sign in again to continue.',
  ACCESS_TOKEN_NOT_FORWARDED:'We could not complete your secure sign-in. Sign in again. If this continues, contact your administrator.',
  ACCESS_TOKEN_INVALID_OR_EXPIRED:'Your sign-in could not be verified. Sign in again or contact your administrator.',
  SIGN_IN_REQUIRED:window.shiftStartAuthMode==='password'?'Your session has ended. Open sign-in to continue.':'Sign in to continue to your account.',
  ACCESS_POLICY_DENIED:'You do not have access to this account. Contact your administrator for help.',
  ACCOUNT_NOT_PROVISIONED:'You’re signed in, but your employee account is not active yet. Ask your administrator to activate it.',
  ACCESS_CONFIGURATION_REQUIRED:'Your company’s sign-in setup needs attention. Contact your administrator.',
  ACCESS_VERIFICATION_UNAVAILABLE:'The sign-in service is temporarily unavailable. Please try again.'
 }[code]||'Time Clock could not refresh your account. Retry the connection.';
 $('account-heading').textContent=signIn?'Sign in to Time Clock':unprovisioned?'Your account needs activation':'Unable to connect';
 $('account-message').textContent=message;
 // Only display known diagnostic codes; never echo arbitrary server details.
 const diagnostic=signIn||unprovisioned||['ACCESS_POLICY_DENIED','ACCESS_CONFIGURATION_REQUIRED','ACCESS_VERIFICATION_UNAVAILABLE'].includes(code)?code:'CONNECTION_FAILED';
 $('account-code').textContent='Support code: '+diagnostic;
 $('account-code').hidden=false;
 note(message+' ('+diagnostic+')','error');
 positionOfflineRequests();
}
async function refreshAccount(){
 if(refreshing)return refreshing;
 $('settings-toggle').hidden=!me;
 $('account-status').setAttribute('aria-busy','true');
 $('retry-account').disabled=true;
 $('sign-in').disabled=true;
 if(!me){
  $('account-status').hidden=false;
  $('account-heading').textContent='Connecting to your account';
  $('account-message').textContent='Checking your secure sign-in. This may take a moment.';
  $('account-code').hidden=true;
 }
 $('app').inert=true;
 refreshing=(async()=>{
  try{
   const account=await api('/me');
   if(me&&(me.id!==account.id||me.role!==account.role||me.canManageWorksites!==account.canManageWorksites||JSON.stringify(me.permissions)!==JSON.stringify(account.permissions))){
    $('app').hidden=true;
    clearAccountDetails();
   }
   me=account;
   if(offlineVault&&offlineVault.employee!==account.id)lockOffline();
   const profile=await api('/attendance/profile');
   testLocationBypass=Boolean(profile.previewLocationBypass);
   setStatusAlert('preview','Location verification',testLocationBypass?
    'Location verification is off for this account. Attendance is not sent to payroll.':'');
   $('supervisor-panel').hidden=!['admin','supervisor'].includes(profile.role);
   $('attendance-report-panel').hidden=$('supervisor-panel').hidden;
   $('pay-rate-form').hidden=profile.previewRates===false||!canCompany('manage_payroll_settings');
   $('classification-form').hidden=!canCompany('manage_payroll_settings');
   const [worksites,...activity]=await Promise.allSettled([
    loadSites(),attendanceHistory(),notifications(),corrections(),loadCompany(),
    ...(me.role==='admin'?[employees()]:[]),...(me.canManageWorksites?[loadManagedSites()]:[]),
    ...(currentScreen==='timecard'?[loadTimecard()]:[])
   ]);
   const sessionFailure=activity.find(result=>result.status==='rejected'&&
    (signInErrors.has(result.reason.message)||result.reason.message==='ACCOUNT_NOT_PROVISIONED'));
   if(sessionFailure)throw sessionFailure.reason;
   if(worksites.status==='rejected')throw worksites.reason;
   $('employee-name').textContent=me.name;
   $('greeting-name').textContent=(String(me.name||'').trim().split(/\s+/)[0]||'User')+'!';
   updateGreeting();
   $('mode').textContent=me.mode==='gateway'?'Payroll connected':'Payroll not connected';
   $('payroll-connection-status').textContent=me.mode==='gateway'?'':'Attendance is saved here. Payroll connection is off.';
   $('admin').hidden=me.role!=='admin';
   $('worksite-settings').hidden=!me.canManageWorksites;
   $('notifications-refresh').hidden=false;
   $('app').hidden=false;
   $('settings-toggle').hidden=false;
   $('account-status').hidden=true;
   $('sign-in').hidden=true;
   $('connection').textContent='Signed in';
   lastRefreshAt=Date.now();
   positionOfflineRequests();
   if(offlineVault)syncOfflineDrafts().catch(error=>note(error.message,'error'));
   const incomplete=activity.some(result=>result.status==='rejected');
   $('retry-account').hidden=!incomplete;
   if(incomplete){$('account-status').hidden=false;$('account-heading').textContent='Some details could not refresh';$('account-message').textContent='Your account is signed in. Retry to reload missing attendance details.';$('account-code').hidden=true;note('Signed in. Some attendance details could not refresh. Retry the connection.','error');return}
  }catch(e){
   showAccountError(e);
  }
 })();
 try{await refreshing}finally{refreshing=null;$('app').inert=false;$('account-status').setAttribute('aria-busy','false');$('retry-account').disabled=false;$('sign-in').disabled=false}
}
function resumeClock(){
 if(document.visibilityState==='hidden')return;
 if(busy){refreshAfterPunch=true;return}
 if(Date.now()-lastRefreshAt<1000)return;
 refreshAccount();
}
$('sign-in').addEventListener('click',()=>window.location.reload());
$('retry-account').addEventListener('click',()=>refreshAccount());
window.addEventListener('shiftstart-resume',resumeClock);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')resumeClock()});
window.addEventListener('pageshow',event=>{if(event.persisted)resumeClock()});

$('managed-site').addEventListener('change',showManagedSite);
$('radius').addEventListener('input',()=>{$('radius-output').textContent=$('radius').value+' feet'});
document.querySelectorAll('[data-attendance]').forEach(b=>b.addEventListener('click',()=>requestPunch(b.dataset.attendance)));
$('site-form').addEventListener('submit',async e=>{
 e.preventDefault();
 const id=$('managed-site').value;
 try{await api('/admin/sites',{method:'POST',body:JSON.stringify({id,name:$('site-name').value,latitude:Number($('latitude').value),longitude:Number($('longitude').value),radiusFeet:Number($('radius').value),geofenceEnabled:$('geofence-enabled').checked})});await Promise.all([loadSites(),loadManagedSites()]);note('Worksite settings saved. Future punch requests use the new geofence.','success')}catch(err){note(err.message,'error')}
});
$('worksite-assignment-form').addEventListener('submit',async e=>{
 e.preventDefault();
 const employeeId=$('worksite-employee').value,worksiteId=$('worksite-assignment').value;
 try{
  await api('/admin/assignments',{method:'PUT',body:JSON.stringify({employeeId,worksiteId})});
  if(employeeId===me?.id)await loadSites();
  e.target.reset();
  note('Assigned worksite updated.','success');
 }catch(err){note(err.message,'error')}
});

async function attendanceHistory(){
 const account=me;
 const {events}=await api('/attendance/events');
 if(me!==account)return;
 for(const event of events){
  const key=punchKey(account.id,event.worksite_id,event.event_type);
  if(event.client_request_id&&!['PENDING','UNKNOWN'].includes(event.provider_state)&&
   knownPunchRequestId(key)===event.client_request_id)rememberPunch(key,null);
 }
 const history=$('attendance-history');
 history.replaceChildren();
 if(!events.length){history.innerHTML='<p class="hint">No attendance events recorded.</p>';return}
 for(const event of events.slice(0,15)){
  const row=document.createElement('div');
  row.className='history-row';
  row.innerHTML='<div><strong>'+clean(eventLabel(event.event_type))+'</strong><small>'+
   clean(new Date(event.occurred_at).toLocaleString())+'</small><small class="state">'+clean(providerLabel(event.provider_state))+'</small></div>';
  if(['PENDING','UNKNOWN'].includes(event.provider_state)){
   const check=document.createElement('button');
   check.type='button';
   check.textContent='Check status';
   check.addEventListener('click',async()=>{
    check.disabled=true;
    try{
     const {event:receipt}=await api('/attendance/events/'+encodeURIComponent(event.id)+'/status',{method:'POST'});
     if(me!==account)return;
     const key=punchKey(account.id,event.worksite_id,event.event_type);
     if(!['PENDING','UNKNOWN'].includes(receipt.provider_state)&&knownPunchRequestId(key)===event.client_request_id)rememberPunch(key,null);
     note('Attendance: '+providerLabel(receipt.provider_state)+'.');
     await attendanceHistory();
    }catch(error){if(me===account)note(error.message,'error')}
    finally{check.disabled=false}
   });
   row.append(check);
  }
  history.append(row);
 }
}
async function notifications(){
 const account=me;
 const revision=++notificationRevision;
 const {items}=await api('/attendance/notifications');
 if(me!==account||revision!==notificationRevision)return;
 const previous=new Set(serverAlerts.map(alert=>alert.id));
 serverAlerts=items.slice(0,20).map(item=>{
  const timestamp=item.created_at.replace(' ','T');
  const receivedAt=new Date(/(?:Z|[+-]\d\d:\d\d)$/i.test(timestamp)?timestamp:timestamp+'Z');
  return {id:'server:'+item.id,notificationId:item.id,title:item.event_kind,message:item.detail,type:'info',receivedAt};
 }).filter(alert=>Number.isFinite(alert.receivedAt.getTime()));
 if(serverAlerts.some(alert=>!previous.has(alert.id))&&notificationPanel.hidden)setUnread(true);
 renderAlerts();
}
async function deleteAlert(id,restoreFocus){
 const serverAlert=serverAlerts.find(alert=>alert.id===id);
 if(serverAlert){
  if(pendingDeletions.has(id))return;
  const deletion=Symbol();
  pendingDeletions.set(id,deletion);
  renderAlerts();
  try{
   await api('/attendance/notifications/'+encodeURIComponent(serverAlert.notificationId),{method:'DELETE'});
   if(pendingDeletions.get(id)!==deletion)return;
   notificationRevision++;
   serverAlerts=serverAlerts.filter(alert=>alert.id!==id);
  }catch(error){
   if(pendingDeletions.get(id)!==deletion)return;
   note(error.message,'error');
  }
  pendingDeletions.delete(id);
 }else{
  const index=localAlerts.findIndex(alert=>alert.id===id);
  if(index!==-1)localAlerts.splice(index,1);
  for(const alert of statusAlerts.values())if(alert.id===id)alert.dismissed=true;
 }
 renderAlerts();
 if(restoreFocus&&!notificationPanel.hidden)(alertsList.querySelector('.alert-delete')??notificationToggle).focus();
}

alertsList.addEventListener('click',event=>{
 const button=event.target.closest('.alert-delete');
 if(button)deleteAlert(button.closest('.alert-swipe').dataset.alertId,event.detail===0);
});
alertsList.addEventListener('pointerdown',event=>{
 const row=event.target.closest('.alert-swipe');
 if(swipe||!row||!event.isPrimary||event.button!==0||event.target.closest('button'))return;
 swipe={row,pointerId:event.pointerId,x:event.clientX,y:event.clientY};
 row.setPointerCapture(event.pointerId);
});
alertsList.addEventListener('pointermove',event=>{
 if(!swipe||swipe.pointerId!==event.pointerId)return;
 const left=swipe.x-event.clientX,vertical=Math.abs(swipe.y-event.clientY);
 if(!swipe.row.classList.contains('dragging')){
  if(vertical>8&&vertical>=Math.abs(left)){finishSwipe(event,false);return}
  if(left<=8||left<=vertical)return;
  swipe.row.classList.add('dragging');
 }
 swipe.row.querySelector('.alert-entry').style.transform='translateX('+-Math.max(0,left)+'px)';
});
function finishSwipe(event,release){
 if(!swipe||swipe.pointerId!==event.pointerId)return;
 const {row,x,y}=swipe;
 swipe=null;
 const left=x-event.clientX;
 const width=row.getBoundingClientRect().width;
 const shouldDelete=release&&width>0&&left>Math.abs(y-event.clientY)&&left>width*.3;
 row.classList.remove('dragging');
 row.querySelector('.alert-entry').style.transform='';
 if(shouldDelete)deleteAlert(row.dataset.alertId,false);
}
alertsList.addEventListener('pointerup',event=>finishSwipe(event,true));
alertsList.addEventListener('pointercancel',event=>finishSwipe(event,false));
alertsList.addEventListener('lostpointercapture',event=>finishSwipe(event,false));
async function corrections(){
 const account=me;
 const {requests}=await api('/attendance/requests');const panel=$('correction-list');
 if(!account||me!==account)return;
 const my=$('my-corrections');if(my)my.innerHTML=requests.filter(x=>x.employee_id===me.id).length?requests.filter(x=>x.employee_id===me.id).map(x=>'<div class="history-row"><div><strong>'+clean(eventLabel(x.event_type))+'</strong><small>'+clean(new Date(x.requested_at).toLocaleString())+'</small></div><span class="state">'+clean(requestLabel(x.status))+'</span></div>').join(''):'<p class="hint">No requests submitted.</p>';
 if(!panel)return;
 const review=me.role==='admin'||!$('supervisor-panel').hidden;
 panel.innerHTML=requests.length?requests.map(x=>'<div class="history-row"><div><strong>'+clean(x.display_name)+' — '+clean(eventLabel(x.event_type))+'</strong><small>'+clean(new Date(x.requested_at).toLocaleString())+' · '+clean(requestLabel(x.status))+'</small><small>'+clean(x.reason)+'</small></div>'+(review&&x.status==='PENDING'?'<div><button data-review="'+clean(x.id)+'" data-decision="APPROVED">Approve</button><button data-review="'+clean(x.id)+'" data-decision="REJECTED">Reject</button></div>':'')+'</div>').join(''):'<p class="hint">No correction requests.</p>';
 panel.querySelectorAll('[data-review]').forEach(button=>button.addEventListener('click',async()=>{
  const reason=prompt('Required review reason (at least 5 characters):');if(reason===null)return;
  if(reason.trim().length<5)return note('Enter a review reason with at least 5 characters.','error');
  button.disabled=true;
  try{await api('/attendance/review',{method:'POST',body:JSON.stringify({id:button.dataset.review,decision:button.dataset.decision,reason})});note('Correction review recorded; not submitted to payroll.','success');await Promise.all([corrections(),notifications()])}catch(e){note(e.message,'error')}finally{button.disabled=false}
 }));
}
$('attendance-refresh').addEventListener('click',()=>Promise.all([attendanceHistory(),loadTimecard()]).catch(e=>note(e.message,'error')));
$('notifications-refresh').addEventListener('click',()=>notifications().catch(e=>note(e.message,'error')));
async function loadTimecard(){
 const account=me;
 const x=await api('/attendance/timecard');
 if(me!==account)return;
 $('pay-period-label').textContent=x.payPeriod.label;
 $('payday-label').textContent=(x.payPeriod.unofficial?'Estimated payday: ':'Scheduled payday: ')+x.payPeriod.payday;
 const hours=x.totals.paidHours.toFixed(2);
 const lunch=(x.totals.unpaidLunchMinutes/60).toFixed(2);
 const overtime=(x.estimates.overtimeMinutes/60).toFixed(2);
 const summary=$('timecard-summary');summary.hidden=false;summary.replaceChildren();
 const metrics=[['Paid hours',hours],['Unpaid lunch',lunch+' hr'],['Potential overtime',overtime+' hr']];
 for(const [label,value] of metrics){
  const card=document.createElement('div');card.className='metric';
  const title=document.createElement('span');title.className='metric-label';title.textContent=label;
  const amount=document.createElement('strong');amount.textContent=value;
  card.append(title,amount);summary.append(card);
 }
 const days=$('timecard-days');
 $('timecard-day-panel').hidden=!x.daily?.length;
 days.replaceChildren();
 if(x.daily?.length){
  const workweekList=(x.weekly||[]).map(week=>'<li>Week of '+clean(dateTime(week.workweekFrom,x.payPeriod.timeZone))+' · '+
   clean(hoursLabel(week.paidMinutes))+' in this pay period</li>').join('');
  days.innerHTML='<ul>'+workweekList+'</ul><ul>'+x.daily.map(day=>'<li>'+clean(day.date)+' · '+
   clean(hoursLabel(day.paidMinutes))+' worked · '+clean(hoursLabel(day.unpaidLunchMinutes))+' lunch'+
   (day.unpaidHoliday?' · Unpaid holiday':'')+'</li>').join('')+'</ul>';
 }
 setStatusAlert('incomplete-shift','Timecard',x.totals.incompleteShift?'An incomplete shift requires review.':'');
}
async function loadCorrectionShifts(){
 const account=me;
 const {schedules}=await api('/attendance/schedules');
 if(me!==account)return;
 const shift=$('correction-shift');
 const selected=shift.value;
 shift.replaceChildren(new Option('No related shift',''),...schedules.map(row=>
  new Option(dateTime(row.start_at)+' – '+dateTime(row.end_at),row.id)));
 if(schedules.some(row=>row.id===selected))shift.value=selected;
 $('correction-shift-field').hidden=!schedules.length;
}
$('correction-form').addEventListener('submit',async e=>{
 e.preventDefault();const site=assignedSite;if(!site)return note('No worksite assigned.','error');
 const button=e.target.querySelector('button[type="submit"]');if(button.disabled)return;
 const account=me;
 const date=new Date($('correction-time').value);if(!Number.isFinite(date.getTime()))return note('Invalid correction date','error');
 const payload={type:$('correction-type').value,worksiteId:site.id,requestedAt:date.toISOString(),reason:$('correction-reason').value,source:$('correction-gps').checked?'GPS_EXCEPTION':'ONLINE',scheduleId:$('correction-shift').value||null};
 const key=JSON.stringify([account.id,payload]);
 if(correctionIntent?.key!==key)correctionIntent={key,requestId:crypto.randomUUID()};
 payload.requestId=correctionIntent.requestId;button.disabled=true;
 try{await api('/attendance/requests',{method:'POST',body:JSON.stringify(payload)});if(me!==account)return;correctionIntent=null;e.target.reset();note('Your correction request was sent to your supervisor for review.','success');await corrections()}catch(err){if(me===account)note(err.message,'error')}finally{button.disabled=false}
});
$('schedule-form').addEventListener('submit',async e=>{
 e.preventDefault();const start=new Date($('schedule-start').value),end=new Date($('schedule-end').value);
 if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime()))return note('Invalid schedule dates','error');
 try{await api('/attendance/schedules',{method:'POST',body:JSON.stringify({employeeId:$('schedule-employee').value,startAt:start.toISOString(),endAt:end.toISOString()})});e.target.reset();note('Schedule recorded.','success')}catch(err){note(err.message,'error')}
});

async function employees(){
 const account=me;
 const {employees:items}=await api('/attendance/admin/employees');
 if(me!==account)return;
 if(me?.canManageWorksites)fillOptions($('worksite-employee'),items,'display_name','Choose an employee');
 $('employee-list').innerHTML=items.length?items.map(x=>'<div class="history-row"><div><strong>'+clean(x.display_name)+'</strong><small>'+clean(x.email||'No email')+' · '+clean(x.id)+'</small></div><span class="state">'+(x.active?'Active':'Inactive')+(x.is_supervisor?' · Supervisor':'')+'</span></div>').join(''):'<p class="hint">No employee records.</p>';
}
$('employee-refresh').addEventListener('click',()=>employees().catch(e=>note(e.message,'error')));
$('employee-form').addEventListener('submit',async e=>{
 e.preventDefault();const site=assignedSite;if(!site)return note('No worksite assigned.','error');
 try{const data=await api('/attendance/admin/employees',{method:'POST',body:JSON.stringify({name:$('employee-name-input').value,email:$('employee-email-input').value,role:$('employee-role-input').value,worksiteId:site.id})});e.target.reset();note('Employee added. Their account needs activation before they can sign in. No invitation has been sent.','success');await employees()}catch(err){note(err.message,'error')}
});
$('assignment-form').addEventListener('submit',async e=>{
 e.preventDefault();
 try{await api('/attendance/admin/supervisor-assignment',{method:'POST',body:JSON.stringify({supervisorId:$('assignment-supervisor').value,employeeId:$('assignment-employee').value})});e.target.reset();note('Supervisor assignment saved.','success')}catch(err){note(err.message,'error')}
});
$('classification-form').addEventListener('submit',async e=>{
 e.preventDefault();
 try{await api('/attendance/admin/classification',{method:'POST',body:JSON.stringify({employeeId:$('classification-employee').value,classification:$('classification-type').value,effectiveAt:new Date().toISOString()})});note('Classification recorded with an effective date.','success')}catch(err){note(err.message,'error')}
});
$('pay-rate-form').addEventListener('submit',async e=>{
 e.preventDefault();const cents=Math.round(Number($('rate-hourly').value)*100);
 try{await api('/attendance/admin/rate',{method:'POST',body:JSON.stringify({employeeId:$('rate-employee').value,hourlyCents:cents,effectiveAt:new Date().toISOString()})});e.target.reset();note('Hourly rate saved, effective now.','success')}catch(err){note(err.message,'error')}
});

function updateGreeting(){
 const hour=new Date().getHours();
 $('greeting-time').textContent=hour<12?'Good Morning,':hour<17?'Good Afternoon,':'Good Evening,';
}
function tick(){$('clock').textContent=new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'});updateGreeting()}
const requestTabs=$('request-tabs');
const requestTabButtons=[...requestTabs.querySelectorAll('[role="tab"]')];
function selectRequestTab(selected){
 for(const tab of requestTabButtons){
  const active=tab===selected;
  tab.setAttribute('aria-selected',String(active));
  tab.tabIndex=active?0:-1;
  $(tab.getAttribute('aria-controls')).hidden=!active;
 }
}
for(const tab of requestTabButtons)tab.addEventListener('click',()=>selectRequestTab(tab));
requestTabs.addEventListener('keydown',event=>{
 const index=requestTabButtons.indexOf(event.target);
 if(index===-1)return;
 const last=requestTabButtons.length-1;
 const target={
  ArrowLeft:index===0?last:index-1,
  ArrowRight:index===last?0:index+1,
  Home:0,
  End:last
 }[event.key];
 if(target===undefined)return;
 event.preventDefault();
 const tab=requestTabButtons[target];
 selectRequestTab(tab);
 tab.focus();
});

function closeNotifications(){
 notificationPanel.hidden=true;
 notificationToggle.setAttribute('aria-expanded','false');
}
notificationToggle.addEventListener('click',async()=>{
 const opening=notificationPanel.hidden;
 notificationPanel.hidden=!opening;
 notificationToggle.setAttribute('aria-expanded',String(opening));
 if(opening){
  setUnread(false);
  renderAlerts();
  if(me)notifications().catch(e=>note(e.message,'error'));
 }
});
document.addEventListener('click',event=>{
 if(!notificationPanel.hidden&&!notificationPanel.contains(event.target)&&!notificationToggle.contains(event.target))closeNotifications();
});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeNotifications()});
$('app').addEventListener('invalid',event=>{
 const field=event.target;
 event.preventDefault();
 if(field!==field.form?.querySelector('input:invalid,select:invalid'))return;
 const label=field.labels[0]?.textContent;
 note(label?label+': '+field.validationMessage:field.validationMessage,'error');
 field.focus();
},true);
const screens=['clock','recent','timecard','settings'];
let currentScreen='clock',lastMainScreen='clock';
function showScreen(name){
 if(!screens.includes(name))return;
 closeNotifications();
 if(name==='settings'){
  lastMainScreen=currentScreen==='settings'?lastMainScreen:currentScreen;
 }else{lastMainScreen=name}
 currentScreen=name;
 screens.forEach(screen=>{$(screen+'-screen').hidden=screen!==name});
 $('screen-title').textContent={clock:'Clock',recent:'Request',timecard:'Timecard',settings:'Settings'}[name];
 $('settings-toggle').setAttribute('aria-expanded',String(name==='settings'));
 $('settings-toggle').setAttribute('aria-label',name==='settings'?'Return to '+lastMainScreen:'Open settings');
 document.querySelectorAll('[data-screen]').forEach(button=>{
  const active=button.dataset.screen===name;
  button.classList.toggle('active',active);
  if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
 });
 if(name==='timecard'&&me&&!refreshing)loadTimecard().catch(e=>note(e.message,'error'));
 if(name==='recent'&&me)loadCorrectionShifts().catch(e=>note(e.message,'error'));
 if(name==='settings'&&me)loadCompany().catch(e=>note(e.message,'error'));
 window.scrollTo({top:0,behavior:'instant'});
}
$('settings-toggle').addEventListener('click',()=>showScreen(currentScreen==='settings'?lastMainScreen:'settings'));
$('settings-refresh').addEventListener('click',()=>refreshAccount());
$('access-sign-out').addEventListener('click',()=>{
 showAccountError(Error('SIGN_IN_REQUIRED'));
 if(window.shiftStartAuthMode==='password')api('/auth/logout',{method:'POST'}).then(()=>window.location.assign('./')).catch(()=>note('Could not sign out. Retry.','error'));
 else window.location.assign('/cdn-cgi/access/logout');
});
document.querySelectorAll('[data-screen]').forEach(button=>button.addEventListener('click',()=>showScreen(button.dataset.screen)));

const hoursLabel=minutes=>(minutes/60).toFixed(2)+' hr';
const dateTime=(value,timeZone)=>new Date(value).toLocaleString(undefined,timeZone?{timeZone,timeZoneName:'short'}:undefined);
let reportCursor=null;
let reportVersion=0;
let reportFilter='';
async function loadAttendanceReport(employeeId,append=false){
 const account=me;
 const version=++reportVersion;
 const query=new URLSearchParams(employeeId?{employeeId}:append?{after:reportCursor}:{});
 if(!employeeId&&reportFilter)query.set('filter',reportFilter);
 const report=await api('/attendance/report?'+query);
 if(account!==me||version!==reportVersion)return;
 const rows=$('attendance-report-rows');
 if(!append)rows.replaceChildren();
 $('attendance-report-status').textContent=report.payPeriod.label+' · Updated '+dateTime(report.asOf);
 $('attendance-report-back').hidden=!employeeId;
 $('attendance-report-more').hidden=!report.next;
 reportCursor=report.next;
 for(const employee of report.employees){
  const row=document.createElement('section');
  row.className='history-row report-row';
  const latest=employee.latest;
  row.innerHTML='<div><h3>'+clean(employee.name)+'</h3><small>'+
   clean(latest?eventLabel(latest.status)+' · '+dateTime(latest.at)+' · '+providerLabel(latest.providerState):'No attendance recorded')+
   '</small><small>'+clean(hoursLabel(employee.paidMinutes)+' worked · '+hoursLabel(employee.plannedMinutes)+' scheduled')+
   '</small><small>'+clean(employee.missedShifts+' missed shifts · '+employee.pendingCorrections+' pending corrections · '+employee.geofenceExceptions+' GPS exceptions')+
   '</small><small>'+clean(hoursLabel(employee.workweek.paidMinutes)+' this workweek · '+hoursLabel(employee.workweek.overtimeMinutes)+' potential overtime')+'</small></div>';
  if(!employeeId){
   const button=document.createElement('button');
   button.type='button';button.textContent='View attendance';
   button.addEventListener('click',()=>loadAttendanceReport(employee.id).catch(error=>note(error.message,'error')));
   row.append(button);
  }else{
   const detail=[
    ['Schedules',employee.schedules.map(shift=>{
     const difference=shift.arrivalDifferenceMinutes;
     const arrival=difference===null?'':difference===0?' · On time':' · '+Math.abs(difference)+' min '+(difference<0?'early':'late');
     return dateTime(shift.start_at)+' – '+dateTime(shift.end_at)+' · '+hoursLabel(shift.workedMinutes)+' worked'+
      (shift.missed?' · Needs review':arrival);
    })],
    ['Attendance events',employee.events.map(event=>dateTime(event.occurred_at)+' · '+eventLabel(event.event_type)+' · '+providerLabel(event.provider_state))],
    ['Corrections',employee.corrections.map(request=>dateTime(request.requested_at)+' · '+eventLabel(request.event_type)+' · '+requestLabel(request.status))],
    ['GPS exceptions',employee.exceptions.map(exception=>dateTime(exception.at.replace(' ','T')+'Z')+
     (exception.reason?' · '+exception.reason:'') )]
   ];
   for(const [title,items] of detail){
    const group=document.createElement('section');
    group.className='attendance-report-section';
    group.innerHTML='<h3>'+clean(title)+'</h3>'+(items.length?
     '<ul>'+items.map(item=>'<li>'+clean(item)+'</li>').join('')+'</ul>':'<p class="hint">No records.</p>');
    row.append(group);
   }
  }
  rows.append(row);
 }
 if(!report.employees.length&&!append)rows.textContent='No employees to report.';
}
$('attendance-report').addEventListener('toggle',()=>{
 if($('attendance-report').open)loadAttendanceReport().catch(error=>note(error.message,'error'));
});
$('attendance-report-back').addEventListener('click',()=>loadAttendanceReport().catch(error=>note(error.message,'error')));
$('attendance-report-more').addEventListener('click',()=>loadAttendanceReport(null,true).catch(error=>note(error.message,'error')));
$('attendance-report-filter').addEventListener('submit',event=>{
 event.preventDefault();
 reportFilter=$('attendance-report-name').value.trim();
 loadAttendanceReport().catch(error=>note(error.message,'error'));
});

$('email-preferences').addEventListener('toggle',async()=>{
 if(!$('email-preferences').open||!me)return;
 const account=me;
 const input=$('attendance-email');
 input.disabled=true;
 try{
  const preference=await api('/attendance/email-preference');
  if(me!==account)return;
  input.checked=preference.enabled;
  input.disabled=false;
  if(account.role==='admin'){
   const {states}=await api('/attendance/admin/delivery');
   if(me!==account)return;
   const status=$('attendance-delivery-status');
   status.textContent=states.map(row=>row.state.toLowerCase()+': '+row.count).join(' · ')||'No email delivery records.';
   status.hidden=false;
  }
 }catch(error){if(me===account)note(error.message,'error')}
});
$('attendance-email').addEventListener('change',async event=>{
 const input=event.target,account=me,enabled=input.checked;
 input.disabled=true;
 try{await api('/attendance/email-preference',{method:'PUT',body:JSON.stringify({enabled})})}
 catch(error){if(me===account){input.checked=!enabled;note(error.message,'error')}}
 finally{if(me===account)input.disabled=false}
});

let offlineVault=null;
let offlineSync=null;
let offlineModule;
let offlineShellRefreshed=false;
const offlineTools=()=>offlineModule??=import('./offline-vault.js');
const offlineSupported='indexedDB' in window&&'serviceWorker' in navigator&&Boolean(crypto.subtle);
function positionOfflineRequests(){
 if(!offlineSupported)return;
 const details=$('offline-requests'),shell=$('offline-shell');
 const visible=Boolean(me)||navigator.onLine===false;
 shell.hidden=Boolean(me)||!visible;
 details.hidden=!visible;
 if(me){
  $('request-new-panel').append(details);
  $('offline-id').value=me.id;
  $('offline-id').readOnly=true;
  if(!offlineShellRefreshed)navigator.serviceWorker.getRegistration().then(registration=>{
   if(registration?.active){
    offlineShellRefreshed=true;
    registration.active.postMessage('refresh-shell');
   }
  }).catch(()=>{});
 }else{
  shell.append(details);
  $('offline-id').value='';
  $('offline-id').readOnly=false;
  details.open=visible;
 }
}
function lockOffline(){
 offlineVault=null;
 $('offline-passphrase').value='';
 $('offline-form').reset();
 $('offline-form').hidden=true;
 $('offline-unlock').hidden=false;
 $('offline-status').textContent='';
 $('offline-drafts').replaceChildren();
}
async function renderOfflineDrafts(vault){
 const drafts=await (await offlineTools()).queuedDrafts(vault);
 if(offlineVault!==vault)return;
 $('offline-sync').disabled=!me||me.id!==vault.employee||navigator.onLine===false||Boolean(offlineSync)||!drafts.length;
 $('offline-status').textContent=drafts.length?drafts.length+' unsent correction request'+(drafts.length===1?'':'s')+'.':'No unsent requests.';
 $('offline-drafts').replaceChildren(...drafts.map(draft=>{
  const item=document.createElement('li');
  const text=document.createElement('p');
  text.textContent=draft.type.replaceAll('_',' ')+' · '+dateTime(draft.requestedAt)+' · Unsent';
  const reason=document.createElement('p');
  reason.textContent=draft.reason;
  const discard=document.createElement('button');
  discard.type='button';discard.textContent='Discard draft';discard.disabled=Boolean(offlineSync);
  discard.addEventListener('click',async()=>{
   if(offlineSync||offlineVault!==vault||!window.confirm('Discard this unsent correction?'))return;
   try{
    await (await offlineTools()).deleteDraft(vault,draft.requestId);
    await renderOfflineDrafts(vault);
   }catch(error){if(offlineVault===vault)note(error.message,'error')}
  });
  item.append(text,reason,discard);
  return item;
 }));
}
$('offline-unlock').addEventListener('submit',async event=>{
 event.preventDefault();
 const account=me,employee=account?.id||$('offline-id').value.trim();
 const password=$('offline-passphrase'),passphrase=password.value;
 password.value='';
 const button=event.submitter||event.target.querySelector('button');
 button.disabled=true;
 try{
  const tools=await offlineTools();
  const vault=await tools.unlockVault(employee,passphrase,account&&assignedSite?.id);
  if(me!==account)return;
  offlineVault=vault;
  $('offline-form').hidden=false;
  $('offline-unlock').hidden=true;
  await renderOfflineDrafts(vault);
  if(account){
   await navigator.serviceWorker.register('./offline-worker.js');
   await syncOfflineDrafts();
  }
 }catch(error){if(me===account)note(error.message,'error')}
 finally{button.disabled=false}
});
$('offline-form').addEventListener('submit',async event=>{
 event.preventDefault();
 const vault=offlineVault;
 if(!vault)return;
 const type=$('offline-event').value,at=new Date($('offline-time').value),reason=$('offline-reason').value.trim();
 if(!Number.isFinite(at.getTime())||Math.abs(Date.now()-at.getTime())>31*86400000||reason.length<10){
  note('Enter a local time within 31 days and a reason of at least 10 characters.','error');
  return;
 }
 try{
  const tools=await offlineTools();
  await tools.queueDraft(vault,{type,requestedAt:at.toISOString(),reason,worksiteId:assignedSite?.id||vault.site,
   employeeId:vault.employee,source:'OFFLINE',requestId:crypto.randomUUID()});
  if(offlineVault!==vault)return;
  event.target.reset();
  await renderOfflineDrafts(vault);
  await syncOfflineDrafts();
 }catch(error){if(offlineVault===vault)note(error.message,'error')}
});
async function syncOfflineDrafts(){
 const vault=offlineVault;
 if(offlineSync||!me||vault?.employee!==me.id||navigator.onLine===false)return;
 const account=me;
 $('offline-sync').disabled=true;
 offlineSync=(async()=>{
  const tools=await offlineTools();
  const records=await tools.queuedDrafts(vault);
  let sent=0;
  for(const draft of records){
   if(offlineVault!==vault||me!==account)return;
   try{
    await api('/attendance/requests',{method:'POST',body:JSON.stringify(draft)});
    await tools.deleteDraft(vault,draft.requestId);
    sent++;
   }catch(error){
    if(offlineVault===vault&&me===account)note('Offline request remains unsent ('+error.message+').','error');
    if(signInErrors.has(error.message)||error instanceof TypeError)break;
   }
  }
  if(sent&&offlineVault===vault&&me===account){
   note(sent+' saved correction request'+(sent===1?'':'s')+' submitted for review.','success');
   await corrections();
  }
 })();
 try{await offlineSync}finally{
  offlineSync=null;
  if(offlineVault===vault)await renderOfflineDrafts(vault);
 }
}
$('offline-sync').addEventListener('click',()=>syncOfflineDrafts().catch(error=>note(error.message,'error')));
$('offline-lock').addEventListener('click',lockOffline);
window.addEventListener('pagehide',lockOffline);
window.addEventListener('online',()=>refreshAccount());
window.addEventListener('offline',()=>{$('offline-sync').disabled=true;positionOfflineRequests()});

let companyRevision=0,permissionEmployees=[],policyVersions=[],policyBaseId=null;
const permissionNames={manage_company_settings:'Manage company settings',manage_payroll_settings:'Draft payroll policies',approve_payroll_policy:'Review payroll policies',manage_permissions:'Manage permissions'};
const canCompany=permission=>me?.permissions?.includes(permission);
function applyBranding(branding={}){
 const name=branding.displayName||'Shift Start';
 const color=/^#[a-f0-9]{6}$/i.test(branding.brandColor||'')?branding.brandColor:'#0d7573';
 const linear=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 const light=.2126*linear[0]+.7152*linear[1]+.0722*linear[2];
 document.documentElement.style.setProperty('--company-color',color);
 document.documentElement.style.setProperty('--company-foreground',light>.179?'#000000':'#ffffff');
 $('company-brand-name').textContent=name;document.title=name+' · Time Clock';
 const logo=$('company-logo');logo.hidden=!branding.logoUrl;logo.referrerPolicy='no-referrer';
 if(branding.logoUrl)logo.src=branding.logoUrl;else logo.removeAttribute('src');
 const support=$('company-support-link');const href=branding.supportUrl||(branding.supportEmail?'mailto:'+encodeURIComponent(branding.supportEmail):'');
 support.hidden=!href;if(href)support.href=href;else support.removeAttribute('href');
}
function resetCompanyControls(){
 companyRevision=0;permissionEmployees=[];policyVersions=[];policyBaseId=null;
 for(const id of ['company-settings-panel','company-permissions-panel','payroll-policies-panel'])$(id).hidden=true;
 for(const id of ['company-settings-status','company-permissions-status','payroll-policy-status','payroll-policy-history','payroll-policy-preview','company-permission-options','company-permission-employee'])$(id).replaceChildren();
 $('payroll-policy-preview').hidden=true;applyBranding();
}
async function loadCompany(){
 const account=me;
 for(const id of ['company-settings-panel','company-permissions-panel','payroll-policies-panel'])$(id).hidden=true;
 const result=await api('/company');if(me!==account)return;
 me.permissions=result.permissions;me.owner=result.owner;applyBranding(result.branding);
 $('company-settings-panel').hidden=!canCompany('manage_company_settings');
 $('company-permissions-panel').hidden=!canCompany('manage_permissions');
 $('payroll-policies-panel').hidden=!canCompany('manage_payroll_settings')&&!canCompany('approve_payroll_policy');
 $('payroll-policy-form').hidden=!canCompany('manage_payroll_settings');
}
async function loadCompanySettings(){
 const account=me;const {settings:s}=await api('/company/settings');if(me!==account)return;
 companyRevision=s.revision;
 for(const [id,value] of Object.entries({'company-display-name':s.display_name,'company-legal-name':s.legal_name,'company-color':s.brand_color,'company-logo-url':s.logo_url,'company-support-email':s.support_email,'company-support-url':s.support_url}))$(id).value=value;
 $('company-settings-status').textContent='Company settings are up to date.';
}
$('company-settings-details').addEventListener('toggle',()=>{if($('company-settings-details').open&&me)loadCompanySettings().catch(e=>note(e.message,'error'))});
$('company-settings-form').addEventListener('submit',async event=>{
 event.preventDefault();const button=event.target.querySelector('button'),account=me;if(button.disabled)return;button.disabled=true;
 const payload={displayName:$('company-display-name').value,legalName:$('company-legal-name').value,brandColor:$('company-color').value,logoUrl:$('company-logo-url').value,supportEmail:$('company-support-email').value,supportUrl:$('company-support-url').value,revision:companyRevision};
 try{const {settings}=await api('/company/settings',{method:'PUT',body:JSON.stringify(payload)});if(me!==account)return;companyRevision=settings.revision;await loadCompany();$('company-settings-status').textContent='Company settings saved.';note('Company settings saved.','success')}
 catch(error){if(me===account){$('company-settings-status').textContent=error.message==='SETTINGS_CHANGED_RELOAD'?'These settings changed elsewhere. Close and reopen Company settings to reload before saving.':userMessage(error.message);note(error.message,'error')}}finally{button.disabled=false}
});
function showPermissionEmployee(){
 const person=permissionEmployees.find(e=>e.id===$('company-permission-employee').value);
 const fieldset=$('company-permission-options');fieldset.replaceChildren();
 const legend=document.createElement('legend');legend.textContent='Permissions';fieldset.append(legend);
 for(const [permission,label] of Object.entries(permissionNames)){
  const item=document.createElement('label');item.className='check';
  const input=document.createElement('input');input.type='checkbox';input.value=permission;input.checked=person?.permissions.includes(permission)||false;
  input.disabled=Boolean(person?.owner)||(!me.owner&&(permission==='manage_permissions'||!canCompany(permission)));
  item.append(input,document.createTextNode(label));fieldset.append(item);
 }
 $('company-permissions-save').disabled=!person||Boolean(person.owner)||!person.active;
 $('company-permissions-status').textContent=person?.owner?'Owner permissions are fixed.':person&&!person.active?'Inactive employees cannot receive permissions.':'';
}
async function loadCompanyPermissions(){
 const account=me;const {employees}=await api('/company/permissions');if(me!==account)return;permissionEmployees=employees;
 fillOptions($('company-permission-employee'),employees,'display_name','Choose an employee');showPermissionEmployee();
}
$('company-permissions-details').addEventListener('toggle',()=>{if($('company-permissions-details').open&&me)loadCompanyPermissions().catch(e=>note(e.message,'error'))});
$('company-permission-employee').addEventListener('change',showPermissionEmployee);
$('company-permissions-form').addEventListener('submit',async event=>{
 event.preventDefault();const button=$('company-permissions-save'),person=permissionEmployees.find(e=>e.id===$('company-permission-employee').value),account=me;
 if(button.disabled||!person)return;button.disabled=true;
 const permissions=[...$('company-permission-options').querySelectorAll('input:checked')].map(input=>input.value);
 try{await api('/company/permissions',{method:'PUT',body:JSON.stringify({employeeId:person.id,permissions,revision:person.revision})});if(me!==account)return;await loadCompanyPermissions();$('company-permissions-status').textContent='Permissions saved.';note('Company permissions updated.','success')}
 catch(error){if(me===account){$('company-permissions-status').textContent=userMessage(error.message);note(error.message,'error')}}finally{if(me===account){const selected=permissionEmployees.find(e=>e.id===$('company-permission-employee').value);button.disabled=!selected||Boolean(selected.owner)||!selected.active}}
});
function populatePolicy(version){
 const p=version.policy;policyBaseId=version.id;
 const at=new Date();at.setMinutes(at.getMinutes()-at.getTimezoneOffset());
 const values={'policy-name':'','policy-effective-at':at.toISOString().slice(0,16),'policy-timezone':p.timeZone,'policy-frequency':p.payFrequency||'BIWEEKLY','policy-period-anchor':p.periodAnchor,'policy-payday-anchor':p.paydayAnchor,'policy-weekday':p.workweekStartDay,'policy-hour':p.workweekStartHour,'policy-overtime-hours':(p.weeklyOvertimeMinutes??2400)/60,'policy-overtime-multiplier':p.overtimeMultiplier??1.5,'policy-warning-hours':(p.warningMinutes??2100)/60,'policy-bank-calendar':p.bankHolidayCalendar,'policy-payday-adjustment':p.paydayAdjustment,'policy-holidays':(p.unpaidHolidays||[]).join(', ')};
 for(const [id,value] of Object.entries(values))$(id).value=value;
}
async function previewPolicy(version){
 const account=me;
 const x=await api('/company/payroll-policies/'+encodeURIComponent(version.id)+'/preview',{method:'POST',body:'{}'});if(me!==account)return;
 const panel=$('payroll-policy-preview');panel.hidden=false;panel.replaceChildren();
 for(const text of ['Calculation preview: v'+version.version+' · '+(version.status==='BASELINE'?'Current calculation settings':version.name),'This draft has not been applied. Calculations use sample hours and rates.',x.period.label+' · Scheduled payday: '+x.period.payday,'Example week: '+hoursLabel(x.example.workedMinutes)+' at $'+(x.example.hourlyCents/100).toFixed(2)+'/hr',hoursLabel(x.example.regularMinutes)+' regular · '+hoursLabel(x.example.overtimeMinutes)+' overtime · estimated gross $'+(x.example.estimatedGrossCents/100).toFixed(2),'Workweek boundaries ('+version.policy.timeZone+'): '+x.workweeks.map(w=>dateTime(w.workweekFrom,version.policy.timeZone)+' – '+dateTime(w.workweekTo,version.policy.timeZone)).join('; ')]){
  const paragraph=document.createElement('p');paragraph.textContent=text;panel.append(paragraph);
 }
}
async function loadPayrollPolicies(resetForm=true){
 const account=me;const {versions}=await api('/company/payroll-policies');if(me!==account)return;policyVersions=versions;
 const panel=$('payroll-policy-history');panel.replaceChildren();
 for(const version of versions){
  const row=document.createElement('div');row.className='policy-version';
  const title=document.createElement('strong');title.textContent='v'+version.version+' · '+(version.status==='BASELINE'?'Current calculation settings':version.name)+' · '+({BASELINE:'Not approved',DRAFT:'Draft',REVIEW:'Awaiting review'}[version.status]||version.status);
  const detail=document.createElement('p');detail.className='hint';detail.textContent=version.status==='BASELINE'?'Payroll settings need approval. No effective date has been approved.':'Proposed effective: '+dateTime(version.effectiveAt)+' · Unapproved';
  const buttons=document.createElement('div');buttons.className='policy-actions';
  const action=(label,handler)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',async()=>{b.disabled=true;try{await handler()}catch(e){if(me===account)note(e.message,'error')}finally{b.disabled=false}});buttons.append(b)};
  action('Preview',()=>previewPolicy(version));
  if(canCompany('manage_payroll_settings')){
   action('Copy to new draft',()=>{populatePolicy(version);$('policy-name').focus()});
   if(version.status==='DRAFT')action('Submit for review',async()=>{await api('/company/payroll-policies/'+encodeURIComponent(version.id)+'/submit',{method:'POST',body:'{}'});if(me!==account)return;await loadPayrollPolicies(false);$('payroll-policy-status').textContent='Submitted for review. Payroll approval is currently unavailable.'});
  }
  row.append(title,detail,buttons);panel.append(row);
 }
 if(resetForm&&versions.length)populatePolicy(versions[0]);
}
$('payroll-policies-details').addEventListener('toggle',()=>{if($('payroll-policies-details').open&&me)loadPayrollPolicies().catch(e=>note(e.message,'error'))});
$('payroll-policy-form').addEventListener('submit',async event=>{
 event.preventDefault();const button=event.target.querySelector('button'),account=me;if(button.disabled)return;button.disabled=true;
 const policy={approved:false,timeZone:$('policy-timezone').value,payFrequency:$('policy-frequency').value,periodAnchor:$('policy-period-anchor').value,paydayAnchor:$('policy-payday-anchor').value,workweekStartDay:Number($('policy-weekday').value),workweekStartHour:Number($('policy-hour').value),weeklyOvertimeMinutes:Number($('policy-overtime-hours').value)*60,overtimeMultiplier:Number($('policy-overtime-multiplier').value),warningMinutes:Number($('policy-warning-hours').value)*60,bankHolidayCalendar:$('policy-bank-calendar').value,paydayAdjustment:$('policy-payday-adjustment').value,unpaidHolidays:$('policy-holidays').value.split(',').map(v=>v.trim()).filter(Boolean)};
 try{const at=new Date($('policy-effective-at').value);if(!Number.isFinite(at.getTime()))throw Error('Choose a valid proposed effective date.');const {version}=await api('/company/payroll-policies',{method:'POST',body:JSON.stringify({name:$('policy-name').value,effectiveAt:at.toISOString(),basedOnId:policyBaseId,policy})});if(me!==account)return;await loadPayrollPolicies();$('payroll-policy-status').textContent='Saved v'+version.version+' as a draft. Your current timecard settings have not changed.';await previewPolicy(version)}
 catch(error){if(me===account){$('payroll-policy-status').textContent=userMessage(error.message);note(error.message,'error')}}finally{button.disabled=false}
});
tick();setInterval(tick,1000);refreshAccount();
