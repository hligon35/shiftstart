const project=require('./project.config.json');
const raw=process.env.EXPO_PUBLIC_CLOCK_URL??project.clockUrl??'';
let url=null;
try {
 const parsed=new URL(raw);
 if(parsed.protocol==='https:'&&!parsed.username&&!parsed.password&&parsed.pathname==='/'&&!parsed.search&&!parsed.hash)url=parsed.origin;
} catch {}
if(raw&&!url)throw new Error('EXPO_PUBLIC_CLOCK_URL must be an exact HTTPS origin without credentials, path, query or fragment.');
const loginOrigins=(process.env.EXPO_PUBLIC_CLOCK_LOGIN_ORIGINS??project.clockLoginOrigins.join(',')).split(',').map(value=>value.trim()).filter(Boolean).map(value=>{
 const parsed=new URL(value);
 if(parsed.protocol!=='https:'||parsed.origin!==value.replace(/\/$/,''))throw new Error('Clock login origins must be exact HTTPS origins.');
 return parsed.origin;
});
const projectId=process.env.EAS_PROJECT_ID??project.projectId;
if(projectId&&!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(projectId))throw new Error('EAS_PROJECT_ID must be an independent project UUID.');
module.exports={
 expo:{
   name:'Shift Start',
   slug:'shiftstart',
   owner:project.owner,
   scheme:'shiftstart',
   version:'0.1.0',
   
   orientation:'portrait',
   userInterfaceStyle:'automatic',
   ios:{
     bundleIdentifier:process.env.SHIFTSTART_IOS_BUNDLE_ID||'com.alphazonelabs.shiftstart',
     supportsTablet:true,
     
     infoPlist:{
       NSLocationWhenInUseUsageDescription:'Shift Start uses your location only when you submit a punch to verify the assigned worksite.',
       NSAppTransportSecurity:{NSAllowsArbitraryLoads:false}
     }
   },
   plugins:[],
   runtimeVersion:{policy:'appVersion'},
   updates:{enabled:Boolean(projectId)&&project.distributionEnabled,url:projectId?'https://u.expo.dev/'+projectId:undefined},
   extra:{
     clockUrl:url,
     clockLoginOrigins:loginOrigins,
     eas:projectId?{projectId}:undefined,
     previewOnly:true
   }
 }
};

