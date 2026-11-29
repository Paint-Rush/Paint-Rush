import {useEffect,useRef,useState} from 'react';
import type {AuthToken} from '../services/auth';
import {closePractice,devEnabled,openDevPreview,openPractice,type PracticeScenario} from '../services/devtools';
import { MAP_NAMES } from '../game/mapNames';
import '../styles/devtools.css';
const previews = [
 ['매칭 대기','waiting'], ['매칭 성사','ready'], ['연결 오류','waiting&scenario=error'],
 ['우승 결과','result'], ['패배 결과','result&scenario=loss'],
 ['전투·궁극기','game&scenario=combat'], ['기절·부활 표시','game&scenario=edge-knockout'],
 ['데스매치','game&scenario=deathmatch'], ['10초 카운트','game&scenario=countdown'],
 ['코스트 부족','game&scenario=low-cost'], ['연결 끊김','game&scenario=disconnected'],
 ['카드 처리 대기','game&scenario=pending'],
] as const;

export type DeveloperMode='lobby'|'queue'|'practice';
function choice(key:string, options:string[]) {try{const value=sessionStorage.getItem(`paint-rush-dev-${key}`);return value&&options.includes(value)?value:options[0];}catch{return options[0];}}
export default function DeveloperTools({token,onEnter,inRoom}:{token:AuthToken|null;onEnter:(token:AuthToken,mode:DeveloperMode,characterId:string)=>void;inRoom:boolean}){
 const [authorizedToken,setAuthorizedToken]=useState<AuthToken|null>(null),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[character,setCharacter]=useState(()=>choice('character',['character_01','character_02','character_03','character_04'])),[map,setMap]=useState(()=>choice('map',Object.keys(MAP_NAMES)));
 const lock=useRef(false);
 useEffect(()=>{try{sessionStorage.setItem('paint-rush-dev-character',character);sessionStorage.setItem('paint-rush-dev-map',map);}catch{}},[character,map]);
 useEffect(()=>{
  let active=true;
  setOpen(false);
  void devEnabled(token).then(allowed=>{if(active)setAuthorizedToken(allowed?token:null);});
  return()=>{active=false;};
 },[token]);
 async function enter(mode:DeveloperMode,colorizerTest=false,scenario:PracticeScenario='default'){
  if(!token||token!==authorizedToken||lock.current)return;
  lock.current=true;setBusy(true);setError('');
  try{
   if(mode==='practice')await openPractice(token,character,map,colorizerTest,scenario);
   onEnter(token,mode,character);setOpen(false);
  }catch(e){setError((e as Error).message||'개발 서버 연결을 확인해 주세요.');}
  finally{lock.current=false;setBusy(false);}
 }
 async function leave(){
  if(!token||token!==authorizedToken||lock.current)return;
  lock.current=true;setBusy(true);setError('');
  try{await closePractice(token);onEnter(token,'lobby',character);setOpen(false);}
  catch(e){setError((e as Error).message);}
  finally{lock.current=false;setBusy(false);}
 }
 if(!token||token!==authorizedToken)return null;
 return <aside className="developer-tools" aria-label="개발 도구">
  {open&&<section className="developer-panel" id="developer-panel" aria-labelledby="developer-title"><header><h2 id="developer-title">개발용 빠른 접속</h2><button type="button" aria-label="개발 도구 닫기" onClick={()=>setOpen(false)}>×</button></header>
   <p>표적 3명이 있는 연습방은 대기 없이 열립니다. 랭크·보상은 기록되지 않습니다.</p>
   <label>캐릭터<select value={character} disabled={busy} onChange={e=>setCharacter(e.target.value)}>{['블루','레드','그린','옐로'].map((name,i)=><option key={name} value={`character_0${i+1}`}>{name}</option>)}</select></label>
   <label>연습 맵<select value={map} disabled={busy} onChange={e=>setMap(e.target.value)}>{Object.entries(MAP_NAMES).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
   <button className="developer-primary" type="button" disabled={busy} onClick={()=>enter('practice')}>{busy?'준비 중…':inRoom?'연습 다시 시작':'인게임 바로 열기'}</button>
   <button type="button" disabled={busy} onClick={()=>enter('practice',true)}>컬러리스 즉시 테스트</button>
   <div className="developer-actions">
     <button type="button" disabled={busy} onClick={()=>enter('practice',false,'ultimate')}>궁극기 즉시 사용</button>
     <button type="button" disabled={busy} onClick={()=>enter('practice',false,'countdown')}>종료 15초 전 시작</button>
   </div>
   <div className="developer-actions"><button type="button" disabled={busy||inRoom} onClick={()=>enter('queue')}>빠른 매칭</button></div>
   <small>빠른 매칭은 실제 플레이어 대기열을 사용합니다.</small>
   <details><summary>화면 및 시스템 미리보기</summary>
    <div className="developer-preview-links">
     {previews.map(([label, route])=><button type="button" key={route} onClick={()=>{if(!openDevPreview(route,token))setError('미리보기 창을 열지 못했습니다.');}}>{label}</button>)}
    </div>
   </details>
   {inRoom&&<button type="button" disabled={busy} onClick={leave}>연습 종료 · 로비로</button>}
   {error&&<p role="alert" className="developer-error">{error}</p>}
  </section>}
  {!open&&error&&<p role="alert" className="developer-error">{error}</p>}
  <button className="developer-launch" type="button" aria-expanded={open} aria-controls="developer-panel" onClick={()=>setOpen(v=>!v)}>개발 도구 {open?'−':'+'}</button>
 </aside>;
}
