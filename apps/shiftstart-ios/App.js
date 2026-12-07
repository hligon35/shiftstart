import React from 'react';
import {View,Text,ActivityIndicator,StyleSheet,Linking,Pressable,AppState} from 'react-native';
import {StatusBar} from 'expo-status-bar';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import {WebView} from 'react-native-webview';
import {SafeAreaProvider,SafeAreaView,initialWindowMetrics} from 'react-native-safe-area-context';

const statusBackground='#10253c';
const url=Constants.expoConfig?.extra?.clockUrl;
const loginOrigins=Constants.expoConfig?.extra?.clockLoginOrigins??[];
const configured=typeof url==='string'&&url.startsWith('https://');
function httpsUrl(target){
 // Parse only the authority. React Native's URL implementation can treat
 // query text containing an email address as URL credentials.
 const authority=/^https:\/\/([a-z0-9.-]+(?::[0-9]+)?)(?:[/?#]|$)/i.exec(target)?.[1];
 if(!authority)return null;
 try{
  return new URL('https://'+authority.toLowerCase()+'/');
 }catch{}
 return null;
}
export default function App(){
 const [error,setError]=React.useState('');
 const [loading,setLoading]=React.useState(true);
 const [reload,setReload]=React.useState(0);
 const [lastOrigin,setLastOrigin]=React.useState(url||'');
 const [showUpdate,setShowUpdate]=React.useState(false);
 const ref=React.useRef(null);
 const appState=React.useRef(AppState.currentState);
 const activeAgain=React.useCallback(()=>{
  // Keep the authenticated WebView and its cookies; refresh only page data.
  ref.current?.injectJavaScript("window.dispatchEvent(new Event('shiftstart-resume'));true;");
 },[]);
 React.useEffect(()=>{
  const subscription=AppState.addEventListener('change',next=>{
   const previous=appState.current;
   appState.current=next;
   if((previous==='inactive'||previous==='background')&&next==='active'&&configured&&!error)activeAgain();
  });
  return ()=>subscription.remove();
 },[activeAgain,error]);
 React.useEffect(()=>{
  if(!configured||!loading||error)return;
  const timer=setTimeout(()=>setError('The preview did not finish loading. Check the URL in Safari, Cloudflare deployment and Access login.'),25000);
  return ()=>clearTimeout(timer);
 },[loading,error,reload]);
 const retry=()=>{setError('');setLoading(true);setReload(x=>x+1)};
 return <SafeAreaProvider initialMetrics={initialWindowMetrics}>
  <SafeAreaView edges={['top']} style={styles.statusArea}>
   <StatusBar style="light" hidden={false}/>
   <View style={styles.screen}>
  <View style={styles.banner}>
   <Text style={styles.bannerText}>SHIFT START · PREVIEW / NON-PAYROLL</Text>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:showUpdate}} onPress={()=>setShowUpdate(value=>!value)}>
    <Text style={styles.updateLink}>Update info</Text>
   </Pressable>
   {showUpdate?<Text selectable style={styles.bannerText}>
    {url||'Worker origin missing'}{'\n'}
    Channel {Updates.channel??'unavailable'} · Runtime {Updates.runtimeVersion??'unavailable'}{'\n'}
    {Updates.isEnabled?(Updates.isEmbeddedLaunch?'Embedded bundle':Updates.updateId??'Update ID unavailable'):'Expo Updates disabled'}
   </Text>:null}
  </View>
  {!configured?
   <View style={styles.center}>
    <Text style={styles.heading}>Preview URL not configured</Text>
    <Text style={styles.text}>Set EXPO_PUBLIC_CLOCK_URL to your deployed and protected HTTPS Time Clock URL for the EAS preview build, then rebuild or publish a compatible update.</Text>
   </View>:
  error?
   <View style={styles.center}>
    <Text style={styles.heading}>Unable to load Time Clock</Text>
    <Text style={styles.text}>{error}</Text>
    <Text style={styles.detail}>Configured origin: {url}</Text>
    <Text style={styles.detail}>Last loaded origin: {lastOrigin}</Text>
    <Pressable style={styles.button} onPress={retry}><Text style={styles.buttonText}>Retry</Text></Pressable>
    <Pressable style={styles.outlineButton} onPress={()=>Linking.openURL(url).catch(()=>{})}><Text style={styles.outlineText}>Open preview in Safari</Text></Pressable>
    <Text style={styles.note}>No payroll punches are sent from this testing app.</Text>
   </View>:
   <View style={styles.webContainer}>
    {loading?<View style={styles.loading}><ActivityIndicator color="#0d9488"/><Text style={styles.detail}>Connecting to protected preview…</Text></View>:null}
    <WebView key={reload} ref={ref} source={{uri:url}} style={styles.webView}
     originWhitelist={['https://*']} javaScriptEnabled domStorageEnabled
     sharedCookiesEnabled thirdPartyCookiesEnabled={false}
     geolocationEnabled
     onLoadStart={({nativeEvent})=>{setLastOrigin(httpsUrl(nativeEvent.url)?.origin??url);setLoading(true)}}
     onLoadEnd={()=>setLoading(false)}
     onContentProcessDidTerminate={()=>{setLoading(true);ref.current?.reload()}}
     onShouldStartLoadWithRequest={request=>{
       if(request.url==='about:blank')return true;
       const target=httpsUrl(request.url);
       if(target&&(target.origin===url||target.hostname.endsWith('.cloudflareaccess.com')||loginOrigins.includes(target.origin)))return true;
       if(request.isTopFrame!==false&&target){
        setLastOrigin(target.origin);
        setError('This sign-in origin is blocked in the app. Ask your administrator to verify the login configuration for '+target.origin+'.');
       }
       return false;
     }}
     onError={({nativeEvent})=>setError(nativeEvent.description||'Network connection failed')}
     onHttpError={({nativeEvent})=>{
       const code=nativeEvent.statusCode;
       if(httpsUrl(nativeEvent.url)?.origin===url&&code>=400)setError('The preview server returned HTTP '+code+'.');
     }}
    />
   </View>}
   </View>
  </SafeAreaView>
 </SafeAreaProvider>;
}
const styles=StyleSheet.create({
 statusArea:{flex:1,backgroundColor:statusBackground},
 screen:{flex:1,backgroundColor:'#eef2f5'},
 banner:{backgroundColor:statusBackground,padding:9,alignItems:'center'},
 bannerText:{color:'#ffffff',fontWeight:'700',fontSize:11,letterSpacing:0.5},
 updateLink:{color:'#bde6e5',fontSize:12,paddingVertical:4},
 webContainer:{flex:1},webView:{flex:1,backgroundColor:'#eef2f5'},
 loading:{position:'absolute',top:20,left:0,right:0,alignItems:'center',zIndex:1},
 center:{flex:1,alignItems:'center',justifyContent:'center',padding:24},
 heading:{fontWeight:'700',fontSize:22,color:'#10253c',marginBottom:12,textAlign:'center'},
 text:{fontSize:14,lineHeight:22,textAlign:'center',color:'#52677c',marginBottom:12},
 detail:{fontSize:12,color:'#6b7280',marginTop:8,textAlign:'center'},
 note:{fontSize:11,color:'#64748b',marginTop:22,textAlign:'center'},
 button:{backgroundColor:'#0d7573',paddingVertical:12,paddingHorizontal:32,borderRadius:9,marginTop:20},
 buttonText:{color:'#ffffff',fontWeight:'700'},
 outlineButton:{paddingVertical:12,paddingHorizontal:18,borderRadius:9,borderWidth:1,borderColor:'#0d7573',marginTop:10},
 outlineText:{color:'#0d7573',fontWeight:'700'}
});
