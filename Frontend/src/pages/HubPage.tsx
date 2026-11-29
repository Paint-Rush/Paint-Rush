import { MAP_NAMES } from '../game/mapNames';
import ProfilePhoto from '../components/ProfilePhoto';
import {useEffect,useRef,useState,type CSSProperties} from 'react';
import type {AuthToken} from '../services/auth';
import {hubRequest,loadInventory,loadShop,purchaseCard,type HubSection,type Profile,type PlayerStats,type MatchHistory,type ShopItem,type Receipt} from '../services/hub';
import {loadCards,cardName,type CardCatalog} from '../services/cards';
import {loadCharacters,type PlayableCharacter} from '../services/characters';
import {loadLobbyWallet} from '../services/account';
import {CHARACTER_ILLUSTRATIONS} from '../assets/characters';
import {getSfxVolume,setSfxVolume,uiClick,uiOpen,uiPurchase} from '../game/sfx';
import {readPreferences,savePreferences} from '../services/preferences';
import CardFace from '../components/CardFace';
import CardUsage from '../components/CardUsage';
import {cardDescription} from '../game/cardRules';
import '../styles/hub.css';
const TITLES:Record<HubSection,string>={shop:'카드 상점',profile:'프로필',history:'경기 기록',settings:'설정',help:'플레이 가이드'};

export default function HubPage({section,token,onBack,onDeck}:{section:HubSection;token:AuthToken;onBack:()=>void;onDeck:()=>void}) {
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[reload,setReload]=useState(0);
 const [profile,setProfile]=useState<Profile|null>(null),[stats,setStats]=useState<PlayerStats|null>(null),[characters,setCharacters]=useState<PlayableCharacter[]>([]);
 const [name,setName]=useState(''),[character,setCharacter]=useState('');
 const [history,setHistory]=useState<MatchHistory|null>(null),[page,setPage]=useState(0);
 const [items,setItems]=useState<ShopItem[]>([]),[cards,setCards]=useState<CardCatalog|null>(null),[owned,setOwned]=useState<Record<string,number>>({}),[gold,setGold]=useState<number|null>(null);
 const [selected,setSelected]=useState<ShopItem|null>(null),[buying,setBuying]=useState(false),[volume,setVolume]=useState(getSfxVolume),[preferences,setPreferences]=useState(readPreferences);
 const [activeCard, setActiveCard] = useState<string | null>(null);
 const [receipt, setReceipt] = useState<Receipt | null>(null);
 const focusedItem = items.find(item => item.card_id === activeCard) ?? items[0];
 const [fullscreen,setFullscreen]=useState(!!document.fullscreenElement);
 const requestKey=useRef<string|null>(null),buyLock=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{const onChange=()=>setFullscreen(!!document.fullscreenElement);document.addEventListener('fullscreenchange',onChange);return()=>document.removeEventListener('fullscreenchange',onChange);},[]);
 useEffect(()=>{
  let active=true;setBusy(true);setError('');setMessage('');
  async function load(){
   if(section==='profile'){const [p,s,c]=await Promise.all([hubRequest<Profile>('/users/me/profile',token),hubRequest<PlayerStats>('/users/me/stats',token),loadCharacters()]);if(active){setProfile(p);setName(p.display_name);setCharacter(p.preferred_character_id);setStats(s);setCharacters(c);}}
   if(section==='history'){const h=await hubRequest<MatchHistory>(`/users/me/matches?limit=10&offset=${page*10}`,token);if(active)setHistory(h);}
   if(section==='shop'){const [s,c,i,g]=await Promise.all([loadShop(token),loadCards(),loadInventory(token),loadLobbyWallet(token)]);if(active){setItems(s.items);setCards(c);setOwned(i.cards);setGold(g);}}
  }
  load().catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};
 },[section,token,page,reload]);
 async function saveProfile(){if(!name.trim()||busy)return;setBusy(true);setError('');try{const p=await hubRequest<Profile>('/users/me/profile',token,{method:'PATCH',body:JSON.stringify({display_name:name.trim(),preferred_character_id:character})});if(mounted.current){setProfile(p);setMessage('프로필을 저장했습니다.');uiOpen();}}catch(e){if(mounted.current)setError((e as Error).message);}finally{if(mounted.current)setBusy(false);}}
 async function buy() {
  if (!selected || buyLock.current) return;
  buyLock.current = true;
  setBuying(true);
  setError('');
  requestKey.current ??= crypto.randomUUID();
  try {
   const result = await purchaseCard(token, selected.card_id, requestKey.current);
   requestKey.current = null;
   if (mounted.current) {
    setGold(result.gold_after);
    setOwned(previous => ({ ...previous, [result.card_id]: result.quantity }));
    setSelected(null);
    setReceipt(result);
    uiPurchase();
   }
  } catch (reason) {
   if (mounted.current) setError((reason as Error).message);
  } finally {
   buyLock.current = false;
   if (mounted.current) setBuying(false);
  }
 }
 function changePreferences(p:typeof preferences){setPreferences(p);savePreferences(p);}
 return <main className={`hub-page${section === 'shop' ? ' is-shop' : ''}`}>
  <header className="hub-header tx-depth" style={{'--tx-depth':1.7} as CSSProperties}><div><h1>{TITLES[section]}</h1></div>
    {section === 'shop' && <strong className="hub-gold" aria-label="보유 골드">{gold?.toLocaleString('ko-KR') ?? '—'} <small>GOLD</small></strong>}
    <button type="button" onClick={()=>{uiClick();onBack();}}>← 로비로</button></header>
  {message&&<p role="status" className="hub-message">{message}</p>}
  {error&&<div className="hub-error" role="alert">{error}{!selected&&<button type="button" onClick={()=>setReload(v=>v+1)}>다시 불러오기</button>}</div>}
  {busy&&!profile&&!history&&items.length===0?<p role="status">불러오는 중…</p>:<>
   {section === 'shop' && focusedItem && <div className="hub-shop">
    <section className="hub-products" aria-label="판매 카드">
     {items.map(item => <button type="button" key={item.card_id} className="hub-product"
      aria-label={cardName(item.card_id)} aria-pressed={item.card_id === focusedItem.card_id}
      onClick={() => { uiClick(); setActiveCard(item.card_id); }}>
      <CardFace id={item.card_id} card={cards?.[item.card_id]} />
      <span>{item.price.toLocaleString('ko-KR')} G</span>
     </button>)}
    </section>
    <aside className="hub-panel hub-shop-info" aria-label="선택한 카드 상세">
     <div key={focusedItem.card_id} className="hub-shop-detail">
      <h2>{cardName(focusedItem.card_id)}</h2>
      <p>{cardDescription(focusedItem.card_id)}</p>
      <CardUsage id={focusedItem.card_id}/>
      <span className="hub-muted">보유 {owned[focusedItem.card_id] ?? 0} / {focusedItem.max_owned}</span>
      <button className="hub-primary" type="button"
       disabled={gold === null || gold < focusedItem.price || (owned[focusedItem.card_id] ?? 0) >= focusedItem.max_owned || busy}
       onClick={() => { requestKey.current = null; setError(''); setSelected(focusedItem); }}>
       {(owned[focusedItem.card_id] ?? 0) >= focusedItem.max_owned ? '최대 보유' : gold !== null && gold < focusedItem.price ? '골드 부족' : `${focusedItem.price} G · 1장 구매`}
      </button>
     </div>
     <button type="button" onClick={onDeck}>덱 편집하기</button>
    </aside>
   </div>}
   {section==='profile'&&profile&&<div className="hub-profile">
    <section className="hub-panel hub-profile-editor tx-depth" style={{'--tx-depth':1.5} as CSSProperties}><h2>내 페인터</h2><ProfilePhoto token={token.access_token} editable/><label>닉네임<input value={name} maxLength={20} onChange={e=>setName(e.target.value)} disabled={busy}/></label><span className="hub-muted">계정 {profile.username}</span><h3>선호 캐릭터</h3><div className="hub-character-options">{characters.map(c=><button key={c.characterId} type="button" aria-label={c.name} aria-pressed={character===c.characterId} onClick={()=>setCharacter(c.characterId)} disabled={busy}><img src={CHARACTER_ILLUSTRATIONS[c.characterId]} alt=""/><span>{c.name}</span></button>)}</div><button className="hub-primary" type="button" disabled={busy||!name.trim()||(name.trim()===profile.display_name&&character===profile.preferred_character_id)} onClick={saveProfile}>{busy?'저장 중…':'프로필 저장'}</button></section>
    {stats&&<section className="hub-panel hub-stats"><h2>4인 경기 통계</h2><dl>{[['플레이',stats.total_matches],['승리',stats.wins],['승률',`${stats.win_rate}%`],['처치',stats.total_kills],['사망',stats.total_deaths],['누적 채색',stats.total_painted]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v.toLocaleString('ko-KR')}</dd></div>)}</dl></section>}
   </div>}
   {section==='history'&&history&&<section className="hub-panel hub-history"><div className="hub-section-head"><h2>최근 경기</h2><span>총 {history.total}회</span></div>{history.matches.length===0?<p className="hub-empty">아직 완료한 경기가 없습니다. 첫 경기를 시작해 보세요.</p>:<ol>{history.matches.map(m=><li key={m.match_id}><strong>{m.placement}위</strong><div><b>{MAP_NAMES[m.map_id]??m.map_id}</b><time dateTime={m.ended_at}>{new Date(m.ended_at).toLocaleString('ko-KR')}</time></div><span>{m.painted_tiles}칸</span><span>{m.kills} 처치 / {m.deaths} 사망</span></li>)}</ol>}<nav aria-label="경기 기록 페이지"><button type="button" disabled={page===0||busy} onClick={()=>setPage(v=>v-1)}>이전</button><span>{page+1} / {Math.max(1,Math.ceil(history.total/10))}</span><button type="button" disabled={(page+1)*10>=history.total||busy} onClick={()=>setPage(v=>v+1)}>다음</button></nav></section>}
   {section==='settings'&&<div className="hub-settings"><section className="hub-panel"><h2>오디오</h2><label className="hub-range"><span>효과음 <output>{volume}%</output></span><input aria-label="효과음 음량" type="range" min="0" max="100" value={volume} onChange={e=>{const v=Number(e.target.value);setVolume(v);setSfxVolume(v);}} onPointerUp={()=>uiClick()}/></label><button type="button" onClick={()=>{const v=volume?0:70;setVolume(v);setSfxVolume(v);}}>{volume?'음소거':'음소거 해제'}</button><button type="button" onClick={()=>uiClick()}>효과음 미리 듣기</button></section><section className="hub-panel"><h2>화면과 접근성</h2><label>UI 크기<select value={preferences.scale} onChange={e=>changePreferences({...preferences,scale:Number(e.target.value)})}><option value="100">기본</option><option value="110">크게 · 기본값</option><option value="120">더 크게</option></select></label><label>화면 움직임<select value={preferences.motion} onChange={e=>changePreferences({...preferences,motion:e.target.value as 'system'|'reduced'})}><option value="system">시스템 설정 따르기</option><option value="reduced">움직임 줄이기</option></select></label>{document.fullscreenEnabled&&<button type="button" onClick={async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{setError('이 브라우저에서는 전체화면으로 전환하지 못했습니다.');}}}>{fullscreen?'전체화면 종료':'전체화면'}</button>}<button type="button" onClick={()=>{changePreferences({scale:110,motion:'system'});setVolume(70);setSfxVolume(70);setMessage('기본 설정으로 복원했습니다.');}}>설정 초기화</button></section></div>}
   {section==='help'&&<section className="hub-panel hub-guide"><h2>색으로 영역을 넓히세요</h2><p>이동과 공격 카드로 타일을 채색하고, 종료 시 가장 많은 영역을 점령하세요.</p><dl>{[['1 · 2 · 3','손패 선택 / 다시 누르면 해제'],['Enter · 좌클릭','가리킨 타일에 선택한 카드 또는 궁극기 사용'],['Space','누르는 동안 전체 맵 보기'],['4','궁극기 선택 / 다시 누르면 해제'],['R','내 캐릭터로 카메라 복귀'],['Esc · 우클릭','선택 취소']].map(([k,v])=><div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}</dl><p>카드의 코스트와 표시된 사용 범위를 확인하세요. HP가 0이 되면 잠시 후 스폰 위치에서 부활합니다.</p></section>}
  </>}
  {receipt && <PurchaseComplete receipt={receipt} onClose={() => setReceipt(null)} />}
  {selected&&<PurchaseDialog item={selected} owned={owned[selected.card_id]??0} buying={buying} error={error} onCancel={()=>{if(!buying){setSelected(null);setError('');requestKey.current=null;}}} onBuy={buy}/>}
 </main>;
}
function PurchaseDialog({item,owned,buying,error,onCancel,onBuy}:{item:ShopItem;owned:number;buying:boolean;error:string;onCancel:()=>void;onBuy:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{ref.current?.showModal();return()=>ref.current?.close();},[]);
 return <dialog className="hub-purchase-dialog" ref={ref} aria-labelledby="purchase-title" onCancel={e=>{e.preventDefault();onCancel();}}><h2 id="purchase-title">{cardName(item.card_id)} 1장 구매</h2><p>{item.price} GOLD를 사용합니다.</p><p>보유 {owned}장 → {owned+1}장</p>{error&&<p role="alert">{error}</p>}<div><button type="button" disabled={buying} onClick={onCancel} autoFocus>취소</button><button type="button" disabled={buying} onClick={onBuy}>{buying?'구매 중…':error?'같은 구매 다시 확인':'구매 확정'}</button></div></dialog>;
}

function PurchaseComplete({receipt, onClose}: {receipt: Receipt; onClose: () => void}) {
 const ref = useRef<HTMLDialogElement>(null);
 useEffect(() => {
  const dialog = ref.current;
  dialog?.showModal();
  return () => dialog?.close();
 }, []);
 return <dialog className="hub-purchase-dialog hub-purchase-complete" ref={ref}
  aria-labelledby="purchase-complete-title" onCancel={event => { event.preventDefault(); onClose(); }}>
  <h2 id="purchase-complete-title">구매 완료</h2>
  <p>{cardName(receipt.card_id)} 1장 추가 · 총 {receipt.quantity}장 보유</p>
  <p>남은 골드 {receipt.gold_after.toLocaleString('ko-KR')} G</p>
  <div><button type="button" onClick={onClose} autoFocus>확인</button></div>
 </dialog>;
}
