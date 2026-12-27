import { useEffect, useState } from 'react';
import { api } from './api';

type SubjectOption = { id: string; name: string };
type Material = { id: string; title: string; description: string; file_url: string; file_name: string; mime_type: string; file_size: number; is_published: boolean; subject_name: string; chapter_name?: string | null };
const card: React.CSSProperties = { background:'#fff', border:'1px solid #e8edf4', borderRadius:18, padding:22, boxShadow:'0 8px 30px #1c35520a' };
const input: React.CSSProperties = { width:'100%', padding:'12px 14px', border:'1px solid #dbe3ed', borderRadius:10, font:'inherit', marginTop:8, boxSizing:'border-box' };
const action: React.CSSProperties = { border:0, borderRadius:10, padding:'10px 14px', background:'#3157d5', color:'#fff', fontWeight:700, cursor:'pointer' };

export default function MaterialsAdmin({token,subjects}:{token:string;subjects:SubjectOption[]}) {
  const [title,setTitle]=useState(''), [description,setDescription]=useState(''), [subjectId,setSubjectId]=useState(subjects[0]?.id||''), [file,setFile]=useState<File|null>(null), [items,setItems]=useState<Material[]>([]), [busy,setBusy]=useState(false), [message,setMessage]=useState('');
  async function load(){try{const data=await api<{materials:Material[]}>('/materials',{},token);setItems(data.materials);}catch(e){setMessage(e instanceof Error?e.message:'Could not load materials.');}}
  useEffect(()=>{load();},[]);
  async function upload(){
    if(!file||!title.trim()||!subjectId)return;
    setBusy(true);setMessage('');
    try {
      const signed=await api<{cloudName:string;apiKey:string;timestamp:number;folder:string;publicId:string;resourceType:'raw'|'image';signature:string;uploadUrl:string}>('/materials/upload-signature',{method:'POST',body:JSON.stringify({fileName:file.name,mimeType:file.type,fileSize:file.size})},token);
      const form=new FormData();
      form.append('file',file); form.append('api_key',signed.apiKey); form.append('timestamp',String(signed.timestamp)); form.append('folder',signed.folder); form.append('public_id',signed.publicId); form.append('signature',signed.signature);
      const uploaded=await fetch(signed.uploadUrl,{method:'POST',body:form});
      const asset=await uploaded.json();
      if(!uploaded.ok)throw new Error(asset.error?.message||'Cloudinary upload failed.');
      await api('/materials',{method:'POST',body:JSON.stringify({title,description,subjectId,fileUrl:asset.secure_url,publicId:asset.public_id,fileName:file.name,mimeType:file.type,fileSize:file.size})},token);
      setTitle('');setDescription('');setFile(null);setMessage('Upload successful. Material is saved as a draft until you publish it.');await load();
    } catch(e){setMessage(e instanceof Error?e.message:'Upload failed.');}
    finally{setBusy(false);}
  }
  async function publish(item:Material){try{await api('/materials/'+item.id+'/publish',{method:'PATCH',body:JSON.stringify({published:!item.is_published})},token);await load();}catch(e){setMessage(e instanceof Error?e.message:'Could not update publication.');}}
  async function remove(item:Material){if(!window.confirm('Remove this material record? The Cloudinary file may remain in your account.'))return;try{await api('/materials/'+item.id,{method:'DELETE'},token);await load();}catch(e){setMessage(e instanceof Error?e.message:'Could not delete material.');}}
  return <section style={{...card,marginTop:18}}>
    <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap',alignItems:'center'}}><div><h2 style={{margin:'0 0 5px'}}>Study Materials</h2><p style={{color:'#718096',fontSize:13,margin:0}}>Upload textbooks, notes and presentations for Grade 12 students.</p></div><span style={{fontSize:12,color:'#087443',fontWeight:700}}>Cloudinary · Neon</span></div>
    {message&&<p role="status" style={{fontSize:13,color:message.toLowerCase().includes('successful')?'#087443':'#b42318'}}>{message}</p>}
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:12,marginTop:14}}>
      <label>Material title<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={180} placeholder="e.g. Grade 12 Mathematics Textbook" style={input}/></label>
      <label>Subject<select value={subjectId} onChange={e=>setSubjectId(e.target.value)} style={input}><option value="">Select subject</option>{subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label style={{gridColumn:'1/-1'}}>Description<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={1500} placeholder="What will students learn from this material?" style={{...input,minHeight:72}}/></label>
      <label style={{gridColumn:'1/-1'}}>Choose file<input type="file" accept=".pdf,.docx,.pptx,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files?.[0]||null)} style={input}/><small style={{display:'block',color:'#718096',marginTop:5}}>PDF, DOCX, PPTX, JPG, PNG or WEBP · Maximum 10 MB.</small></label>
    </div>
    <button disabled={busy||!file||!title.trim()||!subjectId} onClick={upload} style={{...action,marginTop:14,opacity:busy||!file||!title.trim()||!subjectId?0.65:1}}>{busy?'Uploading…':'Upload material'}</button>
    <h3 style={{marginTop:26}}>Uploaded materials ({items.length})</h3>
    {items.length===0?<p style={{color:'#718096',fontSize:13}}>No materials uploaded yet.</p>:items.map(item=><div key={item.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,padding:'13px 0',borderTop:'1px solid #edf0f5',flexWrap:'wrap'}}>
      <div style={{minWidth:180,flex:1}}><b>{item.title}</b><div style={{fontSize:12,color:'#718096'}}>{item.subject_name} · {item.file_name} · {(Number(item.file_size)/1024/1024).toFixed(2)} MB</div></div>
      <div style={{display:'flex',gap:8,alignItems:'center'}}><span style={{fontSize:12,color:item.is_published?'#087443':'#9a6700'}}>{item.is_published?'Published':'Draft'}</span><a href={item.file_url} target="_blank" rel="noreferrer" style={{fontSize:12}}>Preview</a><button onClick={()=>publish(item)} style={{...action,padding:'7px 10px',fontSize:12}}>{item.is_published?'Unpublish':'Publish'}</button><button onClick={()=>remove(item)} style={{...action,padding:'7px 10px',fontSize:12,background:'#b42318'}}>Delete</button></div>
    </div>)}
  </section>;
}
