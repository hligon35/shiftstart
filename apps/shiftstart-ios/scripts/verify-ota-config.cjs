const { expo } = require('../app.config.js');
const project = require('../project.config.json');

if (!expo.extra.clockUrl) {
  console.error('Set EXPO_PUBLIC_CLOCK_URL to the protected Time Clock HTTPS origin before publishing an update.');
  process.exitCode = 1;
}
if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(expo.extra.eas?.projectId||'')){
 console.error('Set EAS_PROJECT_ID to the UUID of an independently provisioned Shift Start project.');
 process.exitCode=1;
}
if(!project.distributionEnabled||process.env.SHIFTSTART_INFRASTRUCTURE_READY!=='true'){
 console.error('Distribution is blocked until independent Shift Start infrastructure is configured and SHIFTSTART_INFRASTRUCTURE_READY=true.');
 process.exitCode=1;
}
