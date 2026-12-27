import type { ReactNode, CSSProperties } from 'react';
import type { User } from '../types';

export const panel:CSSProperties={background:'#fff',border:'1px solid #e8edf4',borderRadius:18,padding:22,boxShadow:'0 8px 30px #1c35520a'};
export const field:CSSProperties={width:'100%',padding:'12px 14px',border:'1px solid #dbe3ed',borderRadius:10,font:'inherit',marginTop:6,boxSizing:'border-box'};
export const btn:CSSProperties={border:0,borderRadius:10,padding:'11px 16px',background:'#3157d5',color:'#fff',fontWeight:700,cursor:'pointer'};
export const muted:CSSProperties={color:'#718096',fontSize:13};

export function Shell({children,title,subtitle,logout,user}:{children:ReactNode;title:string;subtitle:string;logout:()=>void;user:User}) {
  return <div style={{minHeight:'100vh',background:'#f5f7fb',color:'#18243a',fontFamily:'Inter,system-ui,sans-serif'}}>
    <header style={{background:'#fff',borderBottom:'1px solid #e8edf4',padding:'16px clamp(18px,5vw,64px)',display:'flex',justifyContent:'space-between',alignItems:'center',gap:12}}>
      <div><b style={{fontSize:20}}>EthioPrep <span style={{color:'#3157d5'}}>AI</span></b><div style={muted}>LEARN WITH PURPOSE · ETHIOPIA</div></div>
      <div style={{display:'flex',alignItems:'center',gap:14}}><span style={muted}>{user.name} · {user.role}</span><button onClick={logout} style={{...btn,background:'#eef2ff',color:'#3157d5'}}>Sign out</button></div>
    </header>
    <main style={{maxWidth:1100,margin:'auto',padding:'34px 20px'}}><div style={{marginBottom:24}}><div style={{...muted,letterSpacing:1}}>{subtitle}</div><h1 style={{fontSize:30,margin:'7px 0'}}>{title}</h1></div>{children}</main>
  </div>;
}
