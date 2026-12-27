import { useEffect, useState } from 'react';
import { api } from './api';
type Material={id:string;title:string;description:string;file_url:string;file_name:string;mime_type:string;file_size:number;subject_name:string;chapter_name?:string|null};
export default function MaterialsStudent({token}:{token:string}){
 const [items,setItems]=useState<Material[]>([]),[error,setError]=useState('');
 useEffect(()=>{api<{materials:Material[]}>('/materials',{},token).then(data=>setItems(data.materials)).catch(e=>setError(e instanceof Error?e.message:'Could not load study materials.'));},[token]);
 return <section style={{background:'#fff',border:'1px solid #e8edf4',borderRadius:18,padding:22,marginTop:18,boxShadow:'0 8px 30px #1c35520a'}}>
  <div style={{display:'flex',justifyContent:'space-between',gap:10,alignItems:'center',flexWrap:'wrap'}}><div><h2 style={{margin:'0 0 5px'}}>Study materials</h2><p style={{margin:0,color:'#718096',fontSize:13}}>Textbooks, notes and presentations published by your teachers.</p></div><span style={{fontSize:12,color:'#3157d5',fontWeight:700}}>{items.length} available</span></div>
  {error&&<p style={{color:'#b42318',fontSize:13}}>{error}</p>}
  {!error&&!items.length&&<p style={{color:'#718096',fontSize:13,marginTop:18}}>No materials have been published yet. Please check again later.</p>}
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))',gap:12,marginTop:16}}>
   {items.map(item=><article key={item.id} style={{border:'1px solid #e8edf4',borderRadius:12,padding:14}}>
    <b>{item.title}</b><div style={{fontSize:12,color:'#718096',marginTop:5}}>{item.subject_name}{item.chapter_name?' · '+item.chapter_name:''}</div>
    {item.description&&<p style={{fontSize:13,color:'#53627a'}}>{item.description}</p>}
    <div style={{fontSize:11,color:'#718096',marginBottom:10}}>{item.file_name} · {(Number(item.file_size)/1024/1024).toFixed(2)} MB</div>
    <a href={item.file_url} target="_blank" rel="noreferrer" style={{display:'inline-block',background:'#3157d5',color:'#fff',padding:'8px 12px',borderRadius:8,textDecoration:'none',fontSize:12,fontWeight:700}}>Read / Download</a>
   </article>)}
  </div>
 </section>;
}
