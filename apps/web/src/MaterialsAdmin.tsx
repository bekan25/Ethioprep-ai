import { useEffect, useState } from 'react';
import { api } from './api';

type SubjectOption = { id: string; name: string };
type ChapterOption = { id: string; name: string };
type Material = { id: string; title: string; description: string; file_url: string; file_name: string; mime_type: string; file_size: number; is_published: boolean; subject_name: string; chapter_name?: string | null };
const card: React.CSSProperties = { background:'#fff', border:'1px solid #e8edf4', borderRadius:18, padding:22, boxShadow:'0 8px 30px #1c35520a' };
const input: React.CSSProperties = { width:'100%', padding:'12px 14px', border:'1px solid #dbe3ed', borderRadius:10, font:'inherit', marginTop:8, boxSizing:'border-box' };
const action: React.CSSProperties = { border:0, borderRadius:10, padding:'10px 14px', background:'#3157d5', color:'#fff', fontWeight:700, cursor:'pointer' };
const accepted = '.pdf,.docx,.pptx,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,image/jpeg,image/png,image/webp';

export default function MaterialsAdmin({token,subjects}:{token:string;subjects:SubjectOption[]}) {
  const [title,setTitle]=useState(''), [description,setDescription]=useState(''), [subjectId,setSubjectId]=useState(subjects[0]?.id||''), [chapterId,setChapterId]=useState(''), [chapters,setChapters]=useState<ChapterOption[]>([]), [file,setFile]=useState<File|null>(null), [fileInputKey,setFileInputKey]=useState(0), [items,setItems]=useState<Material[]>([]), [busy,setBusy]=useState(false), [message,setMessage]=useState('');
  async function load(){try{const data=await api<{materials:Material[]}>('/materials',{},token);setItems(data.materials);}catch(e){setMessage(e instanceof Error?e.message:'Could not load materials.');}}
  useEffect(()=>{load();},[]);
  useEffect(()=>{
    let active=true;
    setChapterId('');
    if(!subjectId){setChapters([]);return;}
    api<{chapters:ChapterOption[]}>('/admin/subjects/'+subjectId+'/chapters',{},token)
      .then(data=>{if(active)setChapters(data.chapters);})
      .catch(e=>{if(active)setMessage(e instanceof Error?e.message:'Could not load chapters.');});
    return()=>{active=false;};
  },[subjectId,token]);
  function chooseFile(next:File|null){
    if(next && next.size>10*1024*1024){setFile(null);setFileInputKey(v=>v+1);setMessage('File is too large. Please choose a file smaller than 10 MB.');return;}
    setFile(next);setMessage('');
  }
  async function upload(){
    if(!file||!title.trim()||!subjectId)return;
    setBusy(true);setMessage('');
    try {
      const signed=await api<{apiKey:string;timestamp:number;folder:string;publicId:string;signature:string;uploadUrl:string}>('/materials/upload-signature',{method:'POST',body:JSON.stringify({fileName:file.name,mimeType:file.type,fileSize:file.size})},token);
      const form=new FormData();
      form.append('file',file); form.append('api_key',signed.apiKey); form.append('timestamp',String(signed.timestamp)); form.append('folder',signed.folder); form.append('public_id',signed.publicId); form.append('signature',signed.signature);
      const uploaded=await fetch(signed.uploadUrl,{method:'POST',body:form});
      const asset=await uploaded.json();
      if(!uploaded.ok)throw new Error(asset.error?.message||'Cloudinary upload failed.');
      await api('/materials',{method:'POST',body:JSON.stringify({title:title.trim(),description:description.trim(),subjectId,chapterId:chapterId||null,fileUrl:asset.secure_url,publicId:asset.public_id,fileName:file.name,mimeType:file.type,fileSize:file.size})},token);
      setTitle('');setDescription('');setChapterId('');setFile(null);setFileInputKey(v=>v+1);setMessage('Upload successful. Your document is saved as a draft. Publish it below when it is ready for students.');await load();
    } catch(e){setMessage(e instanceof Error?e.message:'Upload failed.');}
    finally{setBusy(false);}
  }
  async function publish(item:Material){try{await api('/materials/'+item.id+'/publish',{method:'PATCH',body:JSON.stringify({published:!item.is_published})},token);setMessage('Publication status updated.');await load();}catch(e){setMessage(e instanceof Error?e.message:'Could not update publication.');}}
  async function remove(item:Material){if(!window.confirm('Remove this material record? The Cloudinary file may remain in your account.'))return;try{await api('/materials/'+item.id,{method:'DELETE'},token);setMessage('Material record deleted.');await load();}catch(e){setMessage(e instanceof Error?e.message:'Could not delete material.');}}
  return <section style={{...card,marginTop:18}}>
    <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap',alignItems:'center'}}><div><h2 style={{margin:'0 0 5px'}}>Upload study document</h2><p style={{color:'#718096',fontSize:13,margin:0}}>Add textbooks, chapter notes, worksheets and presentations for Grade 12 students.</p></div><span style={{fontSize:12,color:'#087443',fontWeight:700}}>Cloudinary · Neon</span></div>
    {message&&<p role="status" style={{fontSize:13,color:message.toLowerCase().includes('successful')||message.toLowerCase().includes('updated')||message.toLowerCase().includes('deleted')?'#087443':'#b42318'}}>{message}</p>}
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:12,marginTop:14}}>
      <label>Document title<input required value={title} onChange={e=>setTitle(e.target.value)} maxLength={180} placeholder="e.g. Grade 12 Mathematics — Student Textbook" style={input}/></label>
      <label>Subject<select required value={subjectId} onChange={e=>setSubjectId(e.target.value)} style={input}><option value="">Select subject</option>{subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>Chapter (optional)<select value={chapterId} onChange={e=>setChapterId(e.target.value)} disabled={!subjectId||chapters.length===0} style={input}><option value="">General / no chapter</option>{chapters.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label style={{gridColumn:'1/-1'}}>Description<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={1500} placeholder="Briefly describe this document and what students can learn from it." style={{...input,minHeight:82}}/></label>
      <label style={{gridColumn:'1/-1'}}>Choose document<input key={fileInputKey} required type="file" accept={accepted} onChange={e=>chooseFile(e.target.files?.[0]||null)} style={input}/><small style={{display:'block',color:'#718096',marginTop:6}}>PDF, DOCX, PPTX, JPG, PNG or WEBP · Maximum 10 MB.</small>{file&&<small style={{display:'block',color:'#3157d5',marginTop:6}}>Selected: {file.name} · {(file.size/1024/1024).toFixed(2)} MB</small>}</label>
    </div>
    <button type="button" disabled={busy||!file||!title.trim()||!subjectId} onClick={upload} style={{...action,marginTop:14,opacity:busy||!file||!title.trim()||!subjectId?0.65:1}}>{busy?'Uploading document…':'Upload document'}</button>
    <h3 style={{marginTop:26}}>Document library ({items.length})</h3>
    {items.length===0?<p style={{color:'#718096',fontSize:13}}>No documents uploaded yet.</p>:items.map(item=><div key={item.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,padding:'13px 0',borderTop:'1px solid #edf0f5',flexWrap:'wrap'}}>
      <div style={{minWidth:180,flex:1}}><b>{item.title}</b><div style={{fontSize:12,color:'#718096'}}>{item.subject_name}{item.chapter_name?' · '+item.chapter_name:''} · {item.file_name} · {(Number(item.file_size)/1024/1024).toFixed(2)} MB</div></div>
      <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}><span style={{fontSize:12,color:item.is_published?'#087443':'#9a6700'}}>{item.is_published?'Published':'Draft'}</span><a href={item.file_url} target="_blank" rel="noreferrer" style={{fontSize:12}}>Preview</a><button onClick={()=>publish(item)} style={{...action,padding:'7px 10px',fontSize:12}}>{item.is_published?'Unpublish':'Publish'}</button><button onClick={()=>remove(item)} style={{...action,padding:'7px 10px',fontSize:12,background:'#b42318'}}>Delete</button></div>
    </div>)}
  </section>;
}
