import {useEffect,useState} from 'react';

export default function ProfilePhoto({token,editable=false}:{token:string;editable?:boolean}) {
  const [photo,setPhoto]=useState<Blob|null>(null);
  const [url,setUrl]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const headers={Authorization:`Bearer ${token}`};
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/users/me/profile/avatar',{headers,signal:controller.signal})
      .then(response=>response.ok&&response.headers.get('content-type')?.startsWith('image/')?response.blob():null)
      .then(blob=>{if(!controller.signal.aborted)setPhoto(blob);}).catch(()=>{});
    return ()=>controller.abort();
  },[token]);
  useEffect(()=>{
    if(!photo){setUrl('');return;}
    const next=URL.createObjectURL(photo);
    setUrl(next);
    return ()=>URL.revokeObjectURL(next);
  },[photo]);
  async function upload(file:File) {
    setError('');
    if(file.size>2_000_000){setError('사진은 2MB까지 올릴 수 있습니다.');return;}
    setBusy(true);
    try {
      const response=await fetch('/users/me/profile/avatar',{method:'PUT',headers,body:file});
      if(!response.ok)throw new Error((await response.json()).detail);
      const saved=await fetch('/users/me/profile/avatar',{headers});
      if(!saved.ok)throw new Error('저장한 사진을 불러오지 못했습니다.');
      setPhoto(await saved.blob());
    } catch(error) {
      setError(error instanceof Error?error.message:'사진을 저장하지 못했습니다.');
    } finally {setBusy(false);}
  }
  if(!editable&&!url)return null;
  return <div className="profile-photo">
    {url&&<img src={url} alt="내 프로필 사진"/>}
    {editable&&<label>{busy?'사진 저장 중…':'프로필 사진 변경'}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(file)void upload(file);}}/></label>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}
