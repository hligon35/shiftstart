import React from 'react';
import {View,Text,ActivityIndicator,StyleSheet,Linking,Pressable,AppState} from 'react-native';
import {StatusBar} from 'expo-status-bar';
import Constants from 'expo-constants';
import {WebView} from 'react-native-webview';
import {SafeAreaProvider,SafeAreaView,initialWindowMetrics} from 'react-native-safe-area-context';
import {httpsOrigin,isAllowedNavigation} from './navigation';

const statusBackground='#10253c';
const url=Constants.expoConfig?.extra?.clockUrl;
const loginOrigins=Constants.expoConfig?.extra?.clockLoginOrigins??[];
const configured=typeof url==='string'&&url.startsWith('https://');
export default function App(){
 const [error,setError]=React.useState('');
 const [loading,setLoading]=React.useState(true);
 const [reload,setReload]=React.useState(0);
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
  const timer=setTimeout(()=>setError('Time Clock is taking longer than expected to load. Check your connection and try again.'),25000);
  return ()=>clearTimeout(timer);
 },[loading,error,reload]);
 const retry=()=>{setError('');setLoading(true);setReload(x=>x+1)};
 return <SafeAreaProvider initialMetrics={initialWindowMetrics}>
  <SafeAreaView edges={['top','bottom']} style={styles.statusArea}>
   <StatusBar style="light" hidden={false}/>
   <View style={styles.screen}>
  {!configured?
   <View style={styles.center}>
    <Text style={styles.heading}>Time Clock is not available yet</Text>
    <Text style={styles.text}>Ask your administrator to finish setting up your company's Time Clock.</Text>
   </View>:
  error?
   <View style={styles.center}>
    <Text style={styles.heading}>Unable to load Time Clock</Text>
    <Text style={styles.text}>{error}</Text>
    <Pressable style={styles.button} onPress={retry}><Text style={styles.buttonText}>Retry</Text></Pressable>
    <Pressable style={styles.outlineButton} onPress={()=>Linking.openURL(url).catch(()=>{})}><Text style={styles.outlineText}>Open in Safari</Text></Pressable>
   </View>:
   <View style={styles.webContainer}>
    {loading?<View style={styles.loading}><ActivityIndicator color="#0d9488"/><Text style={styles.detail}>Connecting to Time Clock…</Text></View>:null}
    <WebView key={reload} ref={ref} source={{uri:url}} style={styles.webView}
     originWhitelist={['https://*']} javaScriptEnabled domStorageEnabled
     sharedCookiesEnabled thirdPartyCookiesEnabled={false}
     geolocationEnabled
     onLoadStart={()=>setLoading(true)}
     onLoadEnd={()=>setLoading(false)}
     onContentProcessDidTerminate={()=>{setLoading(true);ref.current?.reload()}}
     onShouldStartLoadWithRequest={request=>{
       if(isAllowedNavigation(request.url,url,loginOrigins))return true;
       const target=httpsOrigin(request.url);
       if(request.isTopFrame!==false&&target){
        setError('This sign-in page is not available in the app. Contact your administrator or try signing in through Safari.');
       }
       return false;
     }}
     onError={()=>setError('We could not connect to Time Clock. Check your internet connection and try again.')}
     onHttpError={({nativeEvent})=>{
       const code=nativeEvent.statusCode;
       if(httpsOrigin(nativeEvent.url)===url&&code>=400)setError('Time Clock is temporarily unavailable. Please try again.');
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
 webContainer:{flex:1},webView:{flex:1,backgroundColor:'#eef2f5'},
 loading:{position:'absolute',top:20,left:0,right:0,alignItems:'center',zIndex:1},
 center:{flex:1,alignItems:'center',justifyContent:'center',padding:24},
 heading:{fontWeight:'700',fontSize:22,color:'#10253c',marginBottom:12,textAlign:'center'},
 text:{fontSize:14,lineHeight:22,textAlign:'center',color:'#52677c',marginBottom:12},
 detail:{fontSize:12,color:'#6b7280',marginTop:8,textAlign:'center'},
 button:{backgroundColor:'#0d7573',paddingVertical:12,paddingHorizontal:32,borderRadius:9,marginTop:20},
 buttonText:{color:'#ffffff',fontWeight:'700'},
 outlineButton:{paddingVertical:12,paddingHorizontal:18,borderRadius:9,borderWidth:1,borderColor:'#0d7573',marginTop:10},
 outlineText:{color:'#0d7573',fontWeight:'700'}
});
