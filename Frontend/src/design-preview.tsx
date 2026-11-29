import {CARD_RULES} from './game/cardRules';
/* Isolated visual review entry. Never imported by the production App. */
import { createRoot } from 'react-dom/client';
import StartPage from './pages/StartPage';
import UiFeedback from './components/UiFeedback';
import AuthPage from './pages/AuthPage';
import LobbyPage from './pages/LobbyPage';
import CharacterSelectPage from './pages/CharacterSelectPage';
import MatchmakingPage from './pages/MatchmakingPage';
import ResultPage from './pages/ResultPage';
import DeckPage from './pages/DeckPage';
import RankingPage, { type RankingApi } from './pages/RankingPage';
import BattleScene from './game/BattleScene';
import { initialSession, readRoomState } from './services/gameSocket';
import { toGameState } from './game/roomView';
import type { CardCatalog } from './services/cards';
import './styles/styles.css';
import './styles/art-direction.css';
import './styles/modern-ui.css';
import './styles/battle-v2.css';
import './styles/battle-juice.css';
import './styles/menu-upgrade.css';
import { devEnabled, previewToken } from './services/devtools';

if (!(await devEnabled(previewToken()))) {
  document.getElementById('root')!.textContent = '개발 미리보기를 열려면 허용된 계정으로 로그인해 주세요.';
  throw new Error('Development preview requires an authorized account.');
}


const noop = () => {};
const token = { access_token: 'visual-preview-only', token_type: 'bearer' as const };
const players = ['BLUE', 'RED', 'GREEN', 'YELLOW'].map((color, i) => ({ user_id: i + 1, color, spawn: [i % 2 * 19, Math.floor(i / 2) * 19], position: [4 + i * 3, 5 + i * 2], alive: true, connected: true, hp: 3, max_hp: 3, knocked_out: false, respawn_remaining_seconds: 0, tile_count: 25, character_id: `character_0${i + 1}`, character_name: `PAINTER ${i + 1}`, ultimate_id: `ultimate_0${i + 1}`, ultimate_name: i % 2 ? 'COLOR STEAL' : 'COLOR BURST' }));
const owners = Array.from({ length: 20 }, (_, y) => Array.from({ length: 20 }, (_, x) => x < 5 && y < 5 ? 1 : x > 14 && y < 5 ? 2 : x < 5 && y > 14 ? 3 : x > 14 && y > 14 ? 4 : null));
const room = readRoomState({ type: 'room_state', room_id: 'preview-room', map_id: 'default', status: 'PLAYING', map: { width: 20, height: 20, tiles: Array.from({ length: 20 }, () => Array(20).fill('NORMAL')) }, players, my_cost: 8, max_cost: 10, my_hand: ['move_dash', 'attack_slash', 'attack_bomb'], my_next_card: 'move_jump', my_ultimate_used: false, tile_owners: owners, started_at: null, ready_remaining_seconds: 7, remaining_seconds: 240 });
const session = { ...initialSession(), connected: true, userId: 1, roomId: room.roomId, players: room.players, room, phase: 'ready' as const, readySeconds: 7, syncedAt: Date.now() };
const data: Record<string, unknown> = {
  '/characters': { characters: players.map(p => ({ ...p, name: p.character_name })) },
  '/users/me/profile': { display_name: 'SNUWMAN', preferred_character_id: 'character_01' },
  '/users/me/level': { level: 3, total_experience: 380 },
  '/users/me/wallet': { gold: 1280 },
};
window.fetch = async (input) => Response.json(data[String(input)] ?? { user_id: 1, total_rp: 350, tier: 'SILVER', division: 1, next_tier: 'SILVER', next_division: 2, rp_to_next: 50, ranking_position: null });
const cards: CardCatalog = Object.fromEntries(['move_dash','move_jump','attack_slash','attack_bomb'].map((id,i) => [id, { cardId:id, type:i<2?'MOVE':'ATTACK', cost:[2,3,2,7][i] }]));
for(const rule of Object.values(CARD_RULES))cards[rule.card_id]={cardId:rule.card_id,type:rule.type,cost:rule.cost};
const previewDeck = ['move_dash','move_jump','attack_slash','attack_bomb','attack_cross_ink','attack_lane_strike'];
const deckApi = {
  cards: async () => cards,
  inventory: async () => ({cards: Object.fromEntries(Object.keys(cards).slice(0,24).concat(previewDeck).map(id => [id,2]))}),
  load: async () => JSON.parse(localStorage.getItem('paint-rush-preview-deck') ?? JSON.stringify(previewDeck)) as string[],
  save: async (_token: unknown, ids: string[]) => {
    if (new URLSearchParams(location.search).has('saveError')) throw new Error('덱을 저장하지 못했습니다. 다시 시도해 주세요.');
    localStorage.setItem('paint-rush-preview-deck', JSON.stringify(ids));
    return [...ids];
  },
};
const previewRanking = { total: 4, rankings: players.map((p,i) => ({ position:i+1,userId:p.user_id,username:`preview${i+1}`,displayName:['RED','BLUE','GREEN','YELLOW'][i],totalRp:2400-i*180,tier:'MASTER' as const })) };
const rankingApi: RankingApi = {
  myRank: async () => ({ userId:1,totalRp:2400,tier:'MASTER',division:null,nextTier:'CHALLENGER',nextDivision:null,rpToNext:null,rankingPosition:1 }),
  ranking: async () => previewRanking, challengers: async () => ({total:0,rankings:[]}), history: async () => [],
};
const socket = { onEvent: () => noop, leaveRoom: () => true, retry: () => true };
const params = new URLSearchParams(location.search);
const page = params.get('screen') ?? 'start';
const scenario = params.get('scenario');
let view;
switch (page) {
  case 'auth': view = <AuthPage onLogin={noop} onBack={noop} />; break;
  case 'lobby': view = <LobbyPage onHub={noop} token={token} onGame={noop} onDeck={noop} onRanking={noop} onLogout={noop} />; break;
  case 'deck': view = <DeckPage token={token} onBack={noop} api={deckApi} />; break;
  case 'ranking': view = <RankingPage token={token} onBack={noop} api={rankingApi} />; break;
  case 'character': view = <CharacterSelectPage token={token} confirmedCharacterId={null} onHome={noop} onPlay={noop} />; break;
  case 'waiting': view = <MatchmakingPage session={{...session,phase:scenario==='error'?'error':'waiting',error:scenario==='error'?{code:'disconnected',message:'연결이 끊겼습니다.'}:null,roomId:null,room:null,queue:{waiting:2,matchSize:4}}} onCancel={noop} onRetry={noop} onBack={noop} onLeaveRoom={noop} />; break;
  case 'ready': view = <MatchmakingPage session={session} now={session.syncedAt} onCancel={noop} onRetry={noop} onBack={noop} onLeaveRoom={noop} />; break;
  case 'game': {
    const sample=toGameState(room,1),scenario=new URLSearchParams(location.search).get('scenario');
    sample.players.forEach((p,i)=>p.character=`character_0${i+1}`);
    if(scenario==='deathmatch')sample.phase='deathmatch';
    if(scenario==='low-cost')sample.players[0].cost=1;
    if(scenario==='edge-knockout')sample.players[0].position={x:19,y:19};
    if(scenario==='knockout'||scenario==='edge-knockout'){sample.players[0].knockedOut=true;sample.players[0].hp=0;sample.players[0].respawnAt=Date.now()+10000;}
    if(scenario==='combat')sample.players.forEach((p,i)=>{p.position={x:8+i%2*2,y:8+Math.floor(i/2)*2};p.hp=i===1?1:3;});
    view = <div className="game-app"><BattleScene state={sample} cards={cards} combatCues={scenario==='combat'?[{id:1,x:10,y:8,color:'#f1f4ed',key:'damage',hit:true}]:undefined} actorAnimations={scenario==='combat'?[{sequence:1,userId:1,action:'attack'},{sequence:2,userId:2,action:'hurt'},{sequence:3,userId:1,action:'ultimate'}]:undefined} pending={scenario==='pending'} disconnected={scenario==='disconnected'} remainingMs={scenario==='countdown'?10000:scenario==='urgent'?20000:240000} onUseCard={noop} onUseUltimate={noop} onReconnect={noop} /></div>;break;
  }
  case 'result': { const winner = scenario==='loss'?2:1; view = <ResultPage session={{...session,phase:'finished',result:{roomId:room.roomId,winnerId:winner,results:[...players].sort((a,b)=>Number(b.user_id===winner)-Number(a.user_id===winner)).map((p,i)=>({userId:p.user_id,rank:i+1,isWinner:i===0,paintedTiles:100-i*20,totalPainted:200-i*20,kills:3-i,deaths:i,cardsUsed:20,costUsed:45}))}}} socket={socket} onLeft={noop} />; break; }
  default: view = <StartPage onStart={noop} />;
}
createRoot(document.getElementById('root')!).render(<><UiFeedback />{view}<nav style={{position:'fixed',bottom:4,left:4,zIndex:100,fontSize:11,background:'#fff9ebdd',padding:5,borderRadius:6}} aria-label="디자인 검수 화면">{['start','auth','lobby','deck','ranking','character','waiting','ready','game','result'].map(name=><a style={{margin:5}} key={name} href={`?screen=${name}`}>{name}</a>)}</nav></>);
