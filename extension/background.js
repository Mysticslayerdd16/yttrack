/* MV3 service worker: auth tokens and all database writes stay in this trusted context. */
importScripts('config.js');
const config = globalThis.YTTRACK_CONFIG;
const blocked = config.supabaseUrl !== 'https://uxajpjxypltpqnleapis.supabase.co' || !config.publishableKey?.startsWith('sb_publishable_');
const storage = chrome.storage.local;
const ready = storage.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
const SESSION='v2_prod_session', QUEUE='v2_prod_pending', LAST='v2_prod_last';
let serial=Promise.resolve();
function serialized(fn){const p=serial.then(()=>ready).then(fn);serial=p.catch(()=>{});return p;}
async function get(key){return (await storage.get(key))[key];}
async function api(path,body,token){
 if(blocked) throw new Error('Production Supabase configuration is invalid.');
 const res=await fetch(config.supabaseUrl.replace(/\/$/,'')+path,{
  method:'POST',headers:{'Content-Type':'application/json',apikey:config.publishableKey,...(token?{Authorization:'Bearer '+token}:{})},
  body:JSON.stringify(body)
 });
 if(!res.ok){const e=new Error('Request failed ('+res.status+')');e.status=res.status;throw e;}
 return res.json();
}
function base64url(bytes){return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');}
async function signIn(){
 if(blocked) throw new Error('Production Supabase configuration is invalid.');
 const verifier=base64url(crypto.getRandomValues(new Uint8Array(48)));
 const challenge=base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
 const redirect=chrome.identity.getRedirectURL('oauth');
 const url=new URL(config.supabaseUrl+'/auth/v1/authorize');
 url.search=new URLSearchParams({provider:'google',redirect_to:redirect,code_challenge:challenge,code_challenge_method:'s256'}).toString();
 const result=await chrome.identity.launchWebAuthFlow({url:url.href,interactive:true});
 if(!result)throw new Error('Sign-in cancelled.');
 const target=new URL(result), expected=new URL(redirect);
 if(target.origin!==expected.origin || target.pathname!==expected.pathname) throw new Error('Unexpected sign-in redirect.');
 const code=target.searchParams.get('code');
 if(!code) throw new Error('No authorization code received.');
 const session=await api('/auth/v1/token?grant_type=pkce',{auth_code:code,code_verifier:verifier});
 if(!session.user?.id || !session.access_token || !session.refresh_token) throw new Error('Invalid account session.');
 await storage.set({[SESSION]:{...session,expires_at:session.expires_at||Math.floor(Date.now()/1000)+session.expires_in},[LAST]:null});
 await flush();
}
async function sessionForRequest(){
 let session=await get(SESSION);
 if(!session)return null;
 if(session.expires_at<=Date.now()/1000+60){
  try{
   const refreshed=await api('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh_token});
   if(refreshed.user?.id!==session.user.id)throw new Error('Account changed.');
   session={...refreshed,expires_at:refreshed.expires_at||Math.floor(Date.now()/1000)+refreshed.expires_in};
   await storage.set({[SESSION]:session});
  }catch(e){
   if(e.status===400||e.status===401)await storage.remove(SESSION);
   throw e;
  }
 }
 return session;
}
async function flush(){
 let session;
 try{session=await sessionForRequest();}catch{return;}
 if(!session)return;
 const queue=await get(QUEUE)||[];
 for(const item of queue.filter(x=>x.owner===session.user.id).slice(0,100)){
  try{
   await api('/rest/v1/rpc/v2_record_play',item.event,session.access_token);
   const next=(await get(QUEUE)||[]).filter(x=>x.owner!==item.owner||x.event.p_event_id!==item.event.p_event_id);
   await storage.set({[QUEUE]:next,[LAST]:{owner:item.owner,title:item.event.p_title,channel:item.event.p_channel}});
   await chrome.action.setBadgeText({text:''});
  }catch(e){
   // Never silently discard a failed write. Retries use the original event ID.
   if(e.status===401){await storage.set({[SESSION]:{...session,expires_at:0}});}
   await chrome.action.setBadgeText({text:'!'});break;
  }
 }
}
async function enqueue(event){
 const session=await get(SESSION);
 if(!session)return {accepted:false,reason:'Sign in first'};
 if(!event || !/^[A-Za-z0-9_-]{11}$/.test(event.p_video_id)||!event.p_event_id||!event.p_title) return {accepted:false,reason:'Invalid event'};
 const queue=await get(QUEUE)||[];
 if(!queue.some(x=>x.owner===session.user.id&&x.event.p_event_id===event.p_event_id)){
  if(queue.length>=5000)return {accepted:false,reason:'Pending queue is full'};
  queue.push({owner:session.user.id,event});
  await storage.set({[QUEUE]:queue});
 }
 // Durability first. The alarm flushes the queue if the worker is stopped.
 return {accepted:true};
}
async function signOut(){
 const session=await get(SESSION);
 if(session) {
  try{await api('/auth/v1/logout?scope=local',{},session.access_token);}catch{}
 }
 await storage.remove([SESSION,LAST]);
 await chrome.action.setBadgeText({text:''});
 // Undelivered events stay attached to their original account, never to a new account.
}
chrome.alarms.create('yttrack-flush',{periodInMinutes:1});
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='yttrack-flush')void serialized(flush).catch(()=>{});});
chrome.runtime.onMessage.addListener((msg,sender,sendResponse)=>{
 if(sender.id!==chrome.runtime.id)return false;
 if(msg.type==='PLAY_EVENT'){
  let host;
  try{host=new URL(sender.url).hostname;}catch{return false;}
  if(!['www.youtube.com','music.youtube.com'].includes(host))return false;
  serialized(()=>enqueue(msg.event)).then(result=>{
    sendResponse(result);if(result.accepted)void serialized(flush).catch(()=>{});
  },()=>sendResponse({accepted:false,reason:'Local storage unavailable'}));
  return true;
 }
 if(sender.url!==chrome.runtime.getURL('popup.html'))return false;
 serialized(async()=>{
  if(msg.type==='SIGN_IN')await signIn();
  else if(msg.type==='SIGN_OUT')await signOut();
  else if(msg.type!=='STATUS')throw new Error('Unknown operation');
  const s=await get(SESSION),last=await get(LAST),queue=await get(QUEUE)||[];
  return {configured:!blocked,account:s?.user?.email||null,pending:queue.filter(x=>x.owner===s?.user?.id).length,last:last?.owner===s?.user?.id?last:null,dashboard:config.dashboardUrl};
 }).then(result=>sendResponse(result),error=>sendResponse({error:error.message}));
 return true;
});
