import { useEffect, useState } from 'react';
import { api, setAccessToken } from './api';
import AuthPage, { type AuthMode } from './pages/AuthPage';
import AdminPage from './pages/AdminPage';
import StudentPage from './pages/StudentPage';
import { clearOfflineProfile, getOfflineProfile, verifyOfflineProfile, saveOfflineProfile } from './offline';
import type { User } from './types';

export default function AuthApp(){
 const [user,setUser]=useState<User|null>(null),[token,setToken]=useState(''),[mode,setMode]=useState<AuthMode>(()=>new URLSearchParams(window.location.search).has('resetToken')?'reset':'login'),[resetToken,setResetToken]=useState(()=>new URLSearchParams(window.location.search).get('resetToken')||''),[name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{
  let active=true;
  async function restoreSession(){
    if(localStorage.getItem('ethioprep_logout_pending')==='1'){
      try{await api('/auth/logout',{method:'POST'});localStorage.removeItem('ethioprep_logout_pending');}catch{return;}
      return;
    }
    const legacyToken=sessionStorage.getItem('ethioprep_token');
    if(legacyToken){
      try{
        const upgraded=await api<{token:string;user:User}>('/auth/upgrade',{},legacyToken);
        sessionStorage.removeItem('ethioprep_token');
        sessionStorage.removeItem('ethioprep_user');
        setAccessToken(upgraded.token);
        
        if(active){setToken(upgraded.token);setUser(upgraded.user);}
        return;
      }catch{
        sessionStorage.removeItem('ethioprep_token');
        sessionStorage.removeItem('ethioprep_user');
      }
    }
    try{
      const restored=await api<{token:string;user:User}>('/auth/refresh',{method:'POST'});
      setAccessToken(restored.token);
      
      if(active){setToken(restored.token);setUser(restored.user);}
    }catch{
      // A failed refresh may mean no network, a suspended API, or an expired
      // server session. A cached student can still unlock local-only study packs.
      const cached=await getOfflineProfile().catch(()=>null);
      if(active&&cached){setMode('offline');setEmail(cached.email);}
    }
  }
  restoreSession();
  return()=>{active=false;};
},[]);
 async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{
  if(mode==='offline'){
    const cached=await verifyOfflineProfile(email,password);
    if(!cached){setError('The offline sign-in details are incorrect or the offline session has expired.');return;}
    setUser(cached);setToken('');setPassword('');return;
  }
  if(mode==='forgot'){
    const data=await api<{message:string}>('/auth/password-reset/request',{method:'POST',body:JSON.stringify({email})});
    setError(data.message);return;
  }
  if(mode==='reset'){
    const data=await api<{message:string}>('/auth/password-reset/confirm',{method:'POST',body:JSON.stringify({token:resetToken,password})});
    setPassword('');setResetToken('');setMode('login');window.history.replaceState({},'',window.location.pathname);setError(data.message);return;
  }
  const data=await api<{token:string;user:User}>('/auth/'+mode,{method:'POST',body:JSON.stringify(mode==='register'?{name,email,password}:{email,password})});
  setAccessToken(data.token);
  if(data.user.role==='student')await saveOfflineProfile({id:data.user.id,name:data.user.name,email:data.user.email,role:'student'},password).catch(()=>undefined);
  setToken(data.token);setUser(data.user);setPassword('');
}catch(err){setError(err instanceof Error?err.message:'Unable to continue.');}finally{setBusy(false);}}
 function logout(){localStorage.setItem('ethioprep_logout_pending','1');if(typeof navigator==='undefined'||navigator.onLine)api('/auth/logout',{method:'POST'}).then(()=>localStorage.removeItem('ethioprep_logout_pending')).catch(()=>undefined);setAccessToken('');clearOfflineProfile().catch(()=>undefined);setToken('');setUser(null);}
 if(!user)return <AuthPage mode={mode} setMode={setMode} name={name} setName={setName} email={email} setEmail={setEmail} password={password} setPassword={setPassword} error={error} busy={busy} onSubmit={submit}/>;
 return user.role==='admin'?<AdminPage user={user} token={token} logout={logout}/>:<StudentPage user={user} token={token} logout={logout}/>;
}
