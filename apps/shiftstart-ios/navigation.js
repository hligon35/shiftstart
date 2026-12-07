// Parse only the authority: sign-in query text can contain an email address.
function httpsOrigin(target){
 if(typeof target!=='string')return null;
 const authority=/^https:\/\/([a-z0-9.-]+(?::[0-9]+)?)(?:[/?#]|$)/i.exec(target)?.[1];
 if(!authority)return null;
 try{return new URL('https://'+authority.toLowerCase()+'/').origin}catch{return null}
}
function isAllowedNavigation(target,clockOrigin,loginOrigins=[]){
 if(target==='about:blank')return true;
 const origin=httpsOrigin(target);
 return Boolean(origin&&(origin===clockOrigin||loginOrigins.includes(origin)));
}
module.exports={httpsOrigin,isAllowedNavigation};
