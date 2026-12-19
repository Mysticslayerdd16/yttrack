const el=id=>document.getElementById(id);
async function request(type){
 el('error').textContent='';
 el('signin').disabled=true;el('signout').disabled=true;
 try{
  const result=await chrome.runtime.sendMessage({type});
  if(!result||result.error)throw new Error(result?.error||'Extension service unavailable');
  el('account-status').textContent=result.configured?(result.account||'Not signed in'):'Development project not configured';
  el('pending').textContent=result.pending?result.pending+' plays pending synchronization':'';
  el('last-title').textContent=result.last?.title||'Nothing yet';
  el('last-channel').textContent=result.last?.channel||'';
  el('signin').hidden=Boolean(result.account);el('signout').hidden=!result.account;
  el('dashboard').href=result.dashboard;el('signin').disabled=!result.configured;
 }catch(e){el('error').textContent=e.message;el('signin').disabled=false;}
 finally{el('signout').disabled=false;}
}
el('signin').addEventListener('click',()=>request('SIGN_IN'));
el('signout').addEventListener('click',()=>request('SIGN_OUT'));
request('STATUS');
