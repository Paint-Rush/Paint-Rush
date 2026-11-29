import type { CombatCue } from './combatLayers';
import { COLORIZER_INK } from './colorizerActor';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { GameCanvas, type CanvasControls, type CanvasView } from './GameCanvas';
import { COLORS, formatTime, type GameState, type Point } from './model';
import { attackTargets, bombArea, bombHits, directionFromPoint, gameShortcut, hearts, isUltimate, moveTargets, movePreviewPath, nextSelection, respawnMs, slashBlocked,
  ultimateArea as areaOfUltimate, ultimateCenter, ultimateChanges, ultimateRule, ultimateTargets, unpaintable, type CardinalDirection, type Selection } from './roomView';
import { cardName, type CardCatalog, type CardType } from '../services/cards';
import * as sfx from './sfx';
import combatArtwork from '../assets/figma/combat-storyboard.png';
import type {ActorAnimation} from './spriteAtlas';
import CardArtwork from '../components/CardArtwork';
import {CARD_RULES,cardArea,cardDescription,moveRange,movePaintPoints} from './cardRules';
import './game.css';
import './battle.css';

export interface DamagePopup { id: number; x: number; y: number; amount: number }

interface Props {
  state: GameState; cards: CardCatalog | null; pending: boolean; disconnected: boolean; remainingMs: number;
  onUseCard(index: number, target?: Point): void; onUseUltimate(target?: Point, direction?: CardinalDirection): void; onReconnect(): void;
  cameraRef?: RefObject<CanvasControls | null>;
  flashIds?: ReadonlySet<number>; popups?: DamagePopup[]; actorAnimations?: ActorAnimation[]; combatCues?: CombatCue[]; killCredit?: {id: number; charge: number; npc: boolean} | null;
}
const ICONS: Record<CardType, string> = { MOVE: '→', ATTACK: '✸' };

export default function BattleScene({ state, cards, pending, disconnected, remainingMs, onUseCard, onUseUltimate, onReconnect, cameraRef, flashIds, popups, actorAnimations, combatCues, killCredit }: Props) {
  const self = state.players.find(player => player.id === state.selfId)!;
  const [selected, setSelected] = useState<Point | null>(null);
  const [viewport, setViewport] = useState<CanvasView>({ zoom: 1, scale: 1, centerX: state.map.width / 2, centerY: state.map.height / 2,
    x: 0, y: 0, width: state.map.width, height: state.map.height });
  const [active, setActive] = useState<{ index: number; id: string } | null>(null);
  const [aim, setAim] = useState<Point | null>(null);
  const [targetError, setTargetError] = useState('');
  const [ultimateOn, setUltimateOn] = useState(false);
  const localCamera = useRef<CanvasControls>(null), camera = cameraRef ?? localCamera;
  const [overview,setOverview]=useState(false);
  const [ultimateMoment,setUltimateMoment]=useState<{sequence:number;name:string;color:string}|null>(null);
  const lastUltimate=useRef(0);
  const ultimateTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  useEffect(()=>()=>{if(ultimateTimer.current)clearTimeout(ultimateTimer.current);},[]);
  useEffect(()=>{
    const event=actorAnimations?.filter(e=>e.action==='ultimate'&&e.sequence>lastUltimate.current).at(-1);
    if(!event)return;
    lastUltimate.current=event.sequence;
    const caster=state.players.find(p=>p.id===event.userId);
    if(!caster)return;
    setUltimateMoment({sequence:event.sequence,name:caster.ultimateName??'궁극기',color:COLORS[caster.color]});
    if(ultimateTimer.current)clearTimeout(ultimateTimer.current);
    ultimateTimer.current=setTimeout(()=>setUltimateMoment(null),1600);
  },[actorAnimations]);
  const [minimap,setMinimap]=useState(()=>{try{return localStorage.getItem('paint-rush-minimap')!=='off';}catch{return true;}});
  function toggleMinimap(){setMinimap(value=>{try{localStorage.setItem('paint-rush-minimap',value?'off':'on');}catch{}return !value;});}
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.code==='KeyM'&&!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!(e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable="true"],.developer-tools,dialog'))){e.preventDefault();toggleMinimap();}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[]);
  const knocked = !!self.knockedOut;
  const stunned = !!self.stunned;
  const lowHealth = self.alive && self.hp === 1;
  const hit = flashIds?.has(self.id);
  const npcCount = state.colorizers?.length ?? (state.colorizer ? 1 : 0);
  const finalSeconds = Math.ceil(remainingMs / 1000);
  const ended = remainingMs <= 0 || state.phase === 'finished';
  const [clock, setClock] = useState(() => Date.now());
  const disabled = pending || disconnected || state.inputReady === false || remainingMs <= 0 || !self.alive || knocked || stunned
    || (state.phase !== 'playing' && state.phase !== 'deathmatch');
  const ultimateId = self.ultimateId ?? null;
  const ultimateReady = !disabled && isUltimate(ultimateId) && (state.ultimateCharge!==undefined?state.ultimateCharge>=100:!state.ultimateUsed);
  const aiming = ultimateOn && ultimateReady;
  const ultimateStatus = knocked?'기절':stunned?'스턴':state.ultimateCharge!==undefined?`${state.ultimateCharge}%${ultimateReady?' · 준비 완료':' · 충전 중'}`:state.ultimateUsed ? '사용 완료' : ultimateReady ? '사용 가능' : !isUltimate(ultimateId) ? '정보 없음' : '사용 불가';
  const ultimateRange = useMemo(() => aiming ? ultimateTargets(state.map, self.position, ultimateId) : [],
    [aiming, ultimateId, self.position.x, self.position.y, state.map]);
  const ultimateShape = ultimateRule(ultimateId)?.shape;
  const ultimateFocus = aiming ? ultimateCenter(state.map, self.position, ultimateId, aim) : null;
  const ultimateArea = useMemo(() => aiming ? areaOfUltimate(state.map, self.position, ultimateId, ultimateFocus) : [],
    [aiming, self.position.x, self.position.y, state.map, ultimateId, ultimateFocus?.x, ultimateFocus?.y]);
  const ultimateImpact = aiming ? ultimateChanges(state.map, state.owners, ultimateArea, self.id, ultimateId) : [];
  const bombTiles = useMemo(() => (state.pendingBombs ?? []).flatMap(bomb => bomb.positions), [state.pendingBombs]);
  const ultimateInvalid = !aiming ? [] : aim && !ultimateFocus ? [aim] : unpaintable(state.map, ultimateArea);
  const respawnSeconds = Math.ceil(respawnMs(self.respawnAt, clock) / 1000);
  const stunSeconds = Math.ceil((self.stunnedUntil == null ? self.stunMs ?? 0 : respawnMs(self.stunnedUntil, clock)) / 1000);
  const bombTime = Math.min(...(state.pendingBombs ?? []).map(bomb => bomb.detonateAt));
  const bombSeconds = Number.isFinite(bombTime) ? Math.max(0, Math.ceil((bombTime - clock) / 1000)) : null;
  const bombUnderfoot = bombTiles.some(tile => tile.x === self.position.x && tile.y === self.position.y);
  const total = state.map.width * state.map.height;
  const npcTiles = state.owners.reduce((sum,row)=>sum+row.filter(owner=>owner===-1).length,0);
  const occupied = state.players.reduce((sum, player) => sum + player.tiles, npcTiles);
  const getCard = (id: string | null | undefined) => id ? cards?.[id] : undefined;
  const isMove = (id: string | undefined) => getCard(id)?.type === 'MOVE';
  const isAttack = (id: string | undefined) => getCard(id)?.type === 'ATTACK';
  const next = getCard(state.nextCard);
  const activeId = active && self.hand[active.index] === active.id ? active.id : undefined;
  const targets = useMemo(() => moveTargets(state.map, self.position,moveRange(activeId),activeId), [activeId,self.position.x, self.position.y, state.map]);
  const strikes = useMemo(() => activeId && isAttack(activeId) ? attackTargets(state.map, self.position, activeId) : [],
    [activeId, self.position.x, self.position.y, state.map, cards]);
  const usable = (id: string) => {
    const card = getCard(id);
    return !disabled && !!card && self.cost >= card.cost
      && (card.type === 'MOVE' ? moveTargets(state.map,self.position,moveRange(id),id).length > 0 : attackTargets(state.map, self.position, id).length > 0);
  };
  const cardReason = (id: string) => {
    const card = getCard(id);
    if (disconnected) return '서버 연결 복구 후 사용 가능';
    if (ended) return '경기가 종료됐습니다';
    if (pending) return '이전 사용 결과 확인 중';
    if (knocked || !self.alive) return '부활 후 사용 가능';
    if (stunned) return '스턴 해제 후 사용 가능';
    if (!card) return '카드 정보를 불러오는 중';
    if (self.cost < card.cost) return `코스트 ${card.cost-self.cost} 부족`;
    if (!usable(id)) return '지금 사용할 수 있는 대상이 없습니다';
    return `${cardName(id)} · 코스트 ${card.cost}`;
  };
  const preview = !activeId || disabled ? [] : isMove(activeId) ? targets : strikes;
  const aimValid = !!aim && preview.some(tile => tile.x === aim.x && tile.y === aim.y);
  const path = useMemo(() => {
    if (!activeId || disabled || !aim || !aimValid) return [];
    if (activeId.startsWith('move_')) return movePreviewPath(state.map, self.position, aim, moveRange(activeId),activeId);
    return activeId === 'attack_bomb' ? bombArea(state.map, aim) : CARD_RULES[activeId]?cardArea(state.map,self.position,aim,activeId):[aim];
  }, [activeId, disabled, aim, aimValid, state.map, self.position.x, self.position.y]);
  const paintedPath = activeId && isMove(activeId)
    ? movePaintPoints(activeId,self.position,path).filter(({x,y})=>
        x>=0 && y>=0 && x<state.map.width && y<state.map.height
        && state.map.legend[String(state.map.tiles[y][x])].name==='NORMAL'
        && (CARD_RULES[activeId]?.paint!=='neutral' || state.owners[y][x]===null))
    : path;
  const invalid = useMemo(() => {
    if (!activeId || disabled || !isAttack(activeId)) return [];
    const blocked = activeId === 'attack_slash' ? slashBlocked(state.map, self.position) : unpaintable(state.map, path);
    return aim && !aimValid && !blocked.some(tile => tile.x === aim.x && tile.y === aim.y) ? [...blocked, aim] : blocked;
  }, [activeId, disabled, aim, aimValid, state.map, self.position.x, self.position.y, cards, path]);
  const impact = activeId === 'attack_bomb' && !disabled ? bombHits(state.map, state.owners, path, self.id) : [];
  const clearCard = () => { setActive(null); setUltimateOn(false); setAim(null); setTargetError(''); };
  useEffect(() => {
    if (disabled || !activeId) { setActive(null); setAim(null); setTargetError(''); }
  }, [disabled, activeId]);
  useEffect(() => {
    if (!ultimateReady) setUltimateOn(false);
  }, [ultimateReady]);
  useEffect(() => {
    if ((!knocked && !stunned && !Number.isFinite(bombTime)) || ended) return;
    setClock(Date.now());
    const timer = setInterval(() => setClock(Date.now()), 250);
    return () => clearInterval(timer);
  }, [knocked, stunned, ended, self.respawnAt, self.stunnedUntil, bombTime]);
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => { if (event.key === 'Escape') clearCard(); };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, []);
  function previewCard(index: number, id: string) {
    if (!usable(id)) return;
    setActive({ index, id }); setAim(null); setTargetError('');
  }
  const keys = useRef({ toggleCard, toggleUltimate, useAt, fireUltimate, hand: self.hand, hasCard: !!activeId, aiming });
  keys.current = { toggleCard, toggleUltimate, useAt, fireUltimate, hand: self.hand, hasCard: !!activeId, aiming };
  useEffect(() => {
    const editable = (event: KeyboardEvent) => event.target instanceof Element && !!event.target.closest('input, textarea, select, [contenteditable="true"]');
    const press = (event: KeyboardEvent) => {
      const focusedButton = event.target instanceof Element ? event.target.closest('button') : null;
      const shortcut = gameShortcut(event, editable(event) || (event.key === 'Enter' && !!focusedButton && !focusedButton.matches('.server-hand-card[aria-pressed=true], .battle-ultimate[aria-pressed=true]')));
      if (!shortcut || shortcut.type === 'recenter') return;
      const { toggleCard: toggle, toggleUltimate: toggleSpecial, useAt: use, fireUltimate: fire, hand, hasCard, aiming: special } = keys.current;
      if (shortcut.type === 'ultimate') {
        toggleSpecial();
        return;
      }
      if (shortcut.type === 'select') {
        if (hand[shortcut.index] !== undefined) toggle(shortcut.index, hand[shortcut.index]);
        return;
      }
      event.preventDefault();
      if (special) {
        fire(camera.current?.pointer() ?? null);
        return;
      }
      const point = hasCard ? camera.current?.pointer() : null;
      if (point) use(point);
    };
    window.addEventListener('keydown', press);
    return () => { window.removeEventListener('keydown', press); };
  }, []);
  const selection: Selection = aiming ? 'ultimate' : activeId && active ? active : null;
  function applySelection(next: Selection) {
    if (next === 'ultimate') { setActive(null); setUltimateOn(true); setAim(null); setTargetError(''); }
    else if (next) { setUltimateOn(false); previewCard(next.index, next.id); }
    else clearCard();
  }
  function toggleCard(index: number, id: string) {
    sfx.uiToggle();
    applySelection(nextSelection(selection, { index, id }, ultimateReady));
  }
  function toggleUltimate() {
    if (!aiming && !ultimateReady) return;
    sfx.uiToggle();
    applySelection(nextSelection(selection, 'ultimate', ultimateReady));
  }
  function fireUltimate(point: Point | null) {
    if (!aiming) return;
    if (ultimateShape !== 'beam') { onUseUltimate(); clearCard(); return; }
    const center = ultimateCenter(state.map, self.position, ultimateId, point);
    if (!center) { sfx.uiError(); setTargetError(point ? '방패가 지나가는 방향의 타일을 선택하세요.' : '방향을 고를 타일에 마우스를 올린 뒤 Enter를 누르세요.'); return; }
    onUseUltimate(center, directionFromPoint(self.position, center));
    clearCard();
  }
  function useAt(point: Point) {
    if (aiming) { fireUltimate(point); return; }
    setSelected(point);
    if (!activeId || !active || !usable(activeId)) return;
    if (isAttack(activeId)) {
      if (!strikes.some(tile => tile.x === point.x && tile.y === point.y)) { sfx.uiError(); setTargetError('공격할 수 없는 타일입니다.'); return; }
    } else if (!isMove(activeId) || !preview.some(tile => tile.x === point.x && tile.y === point.y)) { sfx.uiError(); setTargetError('표시된 타일을 선택하세요.'); return; }
    onUseCard(active.index, point);
    clearCard();
  }

  return <main className={`ingame-board battle-scene${state.phase === "deathmatch" ? " is-deathmatch" : ""}`} aria-label="인게임">
    <img className="battle-artwork" src={combatArtwork} alt="" />
    {!ended && !disconnected && finalSeconds <= 10 && (
      <div className="battle-final-count" aria-hidden="true"><b key={finalSeconds}>{finalSeconds}</b></div>
    )}
    <header className={`battle-timer${remainingMs<=30000?' is-urgent':''}`}>{state.phase === 'deathmatch' && <span>데스매치</span>}<strong className={state.phase === 'deathmatch' ? 'deathmatch-time' : ''} aria-label={`남은 시간 ${formatTime(remainingMs)}`}>{formatTime(remainingMs)}</strong></header>
    {state.phase==="deathmatch"&&<div className="deathmatch-edge" aria-hidden="true"/>}
    <section className={`ingame-map-panel battle-map${knocked && !ended ? ' is-knocked-out' : ''}${lowHealth ? ' is-low-health' : ''}${hit ? ' is-hit' : ''}`} aria-label="게임 맵">
      <GameCanvas ref={camera} onOverview={setOverview} blueprint state={state} selected={selected} onSelect={useAt} onCancel={clearCard}
        onHover={point => setAim(previous => previous?.x === point?.x && previous?.y === point?.y ? previous : point)}
        onViewChange={setViewport} previewTiles={aiming ? (ultimateShape === 'beam' ? ultimateRange : ultimateArea) : preview}
        previewPath={aiming ? ultimateArea : path} invalidTiles={aiming ? ultimateInvalid : invalid} impactTiles={aiming ? ultimateImpact : activeId && isMove(activeId) ? paintedPath : impact} bombTiles={bombTiles} previewMode={activeId && isMove(activeId) ? 'move' : aiming ? 'ultimate' : 'attack'}
        flashIds={flashIds} popups={popups} actorAnimations={actorAnimations} combatCues={combatCues} />
      {hit && <div className="battle-hit-edge" aria-hidden="true" />}
      {killCredit && <div key={killCredit.id} className="battle-kill-credit" role="status">
        <strong>{killCredit.npc ? '컬러리서 처치' : '플레이어 처치'} · 궁극기 +30%</strong>
        <span>{killCredit.charge}%{killCredit.charge >= 100 ? ' · 준비 완료' : ''}</span>
      </div>}
      <div className="battle-player-info"><span>{self.name} · <b data-testid="player-position">{self.position.x}, {self.position.y}</b></span>{selected && <span>목적지 {selected.x}, {selected.y}</span>}</div>
      {activeId && !disabled && <div className="battle-card-hint" data-card-type={getCard(activeId)?.type} role="status">
        <strong>{cardName(activeId)}</strong>
        <span>{targetError || (CARD_RULES[activeId] ? cardDescription(activeId) : isMove(activeId) ? '표시된 타일로 이동 · 클릭 또는 Enter 사용' : activeId === 'attack_bomb' ? `내 위치에서 3칸 이내의 중심 타일을 클릭 · 최대 ${impact.length}칸 채색 · 피해 1 · Esc·우클릭 취소` : '상하좌우 인접 NORMAL 타일을 클릭 · Esc·우클릭 취소')}</span>
        <small>{isMove(activeId) ? '파란색: 이동 경로' : '빗금: 사용 범위 · X: 채색 불가'}</small>
      </div>}
      {aiming && <div className="battle-card-hint" role="status">
        <strong>{self.ultimateName ?? ultimateId}</strong>
        <span>{targetError || (
          ultimateShape === 'rays8' ? `내 위치 중심 8방향 5칸 · NORMAL 타일 ${ultimateImpact.length}칸 채색 · 좌클릭·Enter 사용 · 4·Esc·우클릭 취소`
          : ultimateShape === 'circle' ? `내 위치 중심 반지름 3 원 · NORMAL 타일 ${ultimateImpact.length}칸 채색 · 좌클릭·Enter 사용 · 4·Esc·우클릭 취소`
          : ultimateShape === 'bomb_all' ? `모든 플레이어 위치에 폭탄 투하 · 5초 후 폭발, 피해 2 · 좌클릭·Enter 사용 · 4·Esc·우클릭 취소`
          : `방패를 쏠 방향(동서남북)의 타일을 클릭 · 맞은 적 6.5초 스턴 · 4·Esc·우클릭 취소`
        )}</span>
        <small>점선·빗금: 궁극기 범위 · 파란 테두리: 변경 대상 · X: 칠할 수 없는 타일</small>
      </div>}
      {ultimateMoment&&<div key={ultimateMoment.sequence} className="ultimate-moment" role="status" style={{'--burst-color':ultimateMoment.color} as React.CSSProperties}>
        <div className="ultimate-moment-frame"><i/><i/><i/><i/></div><div className="ultimate-moment-title"><span>궁극기 발동</span><strong>{ultimateMoment.name}</strong></div>
      </div>}
      <nav className="battle-camera-tools" aria-label="전장 보기">
        <button type="button" aria-pressed={overview} onClick={e=>{camera.current?.overview(!overview);e.currentTarget.blur();}}>{overview?'추적 화면':'전체 맵'} <kbd>Space</kbd></button>
        <button type="button" aria-pressed={minimap} aria-label={minimap?'미니맵 끄기':'미니맵 켜기'} onClick={toggleMinimap}>미니맵 <kbd>M</kbd></button>
      </nav>
      <div className="battle-camera-help"><output aria-label="카메라 모드">{overview?'전체 전장':'자동 추적'}</output></div>
      {minimap && <aside className="battle-minimap" aria-label="미니맵">
        <div className="minimap-heading"><span>전장 현황{npcCount > 0 ? ` · 컬러리서 ${npcCount}` : ''}</span><button type="button" aria-label="미니맵 닫기" onClick={toggleMinimap}>×</button></div>
        <svg viewBox={`0 0 ${state.map.width} ${state.map.height}`} role="img" aria-label="팀 점령 영역과 현재 카메라 범위">
          {state.map.tiles.flatMap((row, y) => row.map((tile, x) => {
            const owner = state.players.find(player => player.id === state.owners[y][x]);
            return <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={state.owners[y][x]===-1?COLORIZER_INK:owner ? COLORS[owner.color] : state.map.legend[String(tile)].color} />;
          }))}
          {state.players.filter(player => player.alive || player.knockedOut).map(player => <circle key={player.id} cx={player.position.x + 0.5} cy={player.position.y + 0.5} r={player.id === self.id ? 0.4 : 0.3} fill={COLORS[player.color]} stroke="#fff" strokeWidth={0.2} opacity={player.knockedOut ? 0.45 : 1} />)}
          {(state.colorizers ?? (state.colorizer ? [state.colorizer] : [])).map(npc =>
            <path key={npc.id ?? 1} d={`M${npc.x+.5} ${npc.y+.05}l.45 .45-.45 .45-.45-.45Z`}
              fill={COLORIZER_INK} stroke={npc.invincible ? '#f7db85' : '#fff'} strokeWidth={.14} />) }
          <rect className="minimap-viewport" x={viewport.x} y={viewport.y} width={viewport.width} height={viewport.height} fill="#ffffff25" stroke="#fff" strokeWidth={4} vectorEffect="non-scaling-stroke" />
          <rect x={viewport.x} y={viewport.y} width={viewport.width} height={viewport.height} fill="none" stroke="#333" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        </svg>
      </aside>}
      <div className="battle-hp" aria-label="플레이어 HP">{state.players.map((player, index) => {
        const hp = hearts(player.hp, player.maxHp);
        return <span key={player.id} className={[
          player.knockedOut ? 'knocked' : player.stunned ? 'stunned' : '',
          player.alive && player.hp === 1 ? 'critical' : '',
          flashIds?.has(player.id) ? 'is-hit' : '',
        ].filter(Boolean).join(' ')} data-testid={`hp-${player.id}`}>
          <i style={{ backgroundColor: COLORS[player.color] }}>{index+1}</i>{player.id === self.id ? '나' : player.name}
          <b aria-label={hp ? `HP ${player.hp} / ${player.maxHp}` : 'HP 확인 중'}>{hp ?? '—'}</b>
          {player.alive && player.hp === 1 && !player.stunned && <em>위험</em>}
          {player.knockedOut && <em>기절</em>}
          {!player.knockedOut && player.stunned && <em>스턴</em>}
        </span>;
      })}</div>
      {knocked && !ended && <div className="battle-knockout" role="status"><strong>기절</strong><span>부활까지 {respawnSeconds}초</span></div>}
      {!knocked && stunned && !ended && <div className="knockout-banner stun-banner" role="status"><strong>스턴!</strong><span>해제까지 {stunSeconds}초</span></div>}
      {bombTiles.length > 0 && !ended && !knocked && <div className="knockout-banner bomb-banner" role="status"><strong>{bombUnderfoot ? '현재 위치에 폭탄' : '폭탄 경고'}</strong><span>{bombSeconds !== null ? `${bombSeconds}초 후 폭발` : `${bombTiles.length}칸에 낙하 중`}</span></div>}
      {!self.alive && !knocked && <div className="death-overlay" role="status"><h2>리스폰 대기</h2>{self.respawnMs > 0 && <strong>{Math.ceil(self.respawnMs / 1000)}</strong>}</div>}
      {disconnected && <div className="connection-overlay" role="alert"><h2>서버 연결 확인</h2><p>카드 사용이 중지됐습니다.</p><button onClick={onReconnect}>재접속</button></div>}
      {remainingMs === 0 && <div className="ingame-end-marker" role="status">경기 종료 · 카드 사용 중지</div>}
    </section>
    <section className={`battle-cost${self.cost === (state.maxCost ?? 10) ? ' is-full' : ''}`} aria-label="현재 코스트">
      <div className="hand-heading"><span>코스트</span><strong><b>{self.cost}</b> / {state.maxCost ?? 10}</strong>
        {activeId && <small className="battle-cost-preview">사용 후 {Math.max(0,self.cost-(getCard(activeId)?.cost??0))}</small>}
      </div>
      <div className="ingame-cost-pips" role="meter" aria-label="코스트" aria-valuemin={0} aria-valuemax={state.maxCost ?? 10} aria-valuenow={self.cost}>{Array.from({ length: state.maxCost ?? 10 }, (_, i) => <i key={i} className={`${i < self.cost ? 'filled' : ''}${activeId && i < self.cost && i >= self.cost - (getCard(activeId)?.cost ?? 0) ? ' will-spend' : ''}`} />)}</div>

    </section>
    <aside className="next-card"><span>다음 카드</span><div data-card-type={next?.type}><b>{next ? ICONS[next.type] : '?'}</b><strong>{state.nextCard ? cardName(state.nextCard) : '없음'}</strong><small aria-label={`필요 코스트 ${next?.cost ?? '확인 중'}`}>{next?.cost ?? '—'}</small>{next && <span className="next-type">{next.type === 'MOVE' ? '이동' : '공격'}</span>}</div></aside>
    <section className="server-hand battle-hand" aria-label="현재 손패">
      <div className="server-hand-cards">{self.hand.map((id, index) => {
        const card = getCard(id), cost = card?.cost ?? null;
        const available = usable(id);
        const isActive = activeId === id && active?.index === index;
        return <button key={`${index}-${id}`} data-card={id} data-card-type={card?.type} data-blocked={cost !== null && self.cost < cost ? 'cost' : undefined} className={`server-hand-card${available ? ' usable' : ''}${isActive ? ' active-card' : ''}`} aria-label={`${index + 1}번 손패 ${cardName(id)} 사용`} aria-description={`필요 코스트 ${cost ?? '확인 중'}`} aria-pressed={isActive} disabled={!available} title={cardReason(id)} onClick={() => toggleCard(index, id)}>
          {isActive && <span className="card-selected-label" aria-hidden="true">선택됨</span>}
          <small>{card?.type === 'MOVE' ? '이동' : card?.type === 'ATTACK' ? '공격' : '정보 없음'}</small>
          <span className="hand-cost-badge" aria-hidden="true">{cost ?? '—'}</span>
          <strong>{cardName(id)}</strong><span className="hand-card-art"><CardArtwork id={id} cost={cost??undefined}/></span>
          <em><kbd>{index + 1}</kbd></em>
        </button>;
      })}
        <button type="button" className={`battle-ultimate${ultimateReady ? ' ready' : ''}${aiming ? ' active-ultimate' : ''}`} aria-label={`궁극기 ${self.ultimateName ?? '없음'} ${ultimateStatus}`} aria-pressed={aiming} disabled={!ultimateReady} title={`4 · ${ultimateStatus}`} onClick={toggleUltimate}>
          {aiming && <span className="card-selected-label" aria-hidden="true">선택됨</span>}
          <small>궁극기</small><span className="ultimate-mark" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M16 2 29 16 16 30 3 16Z M16 8 23 16 16 24 9 16Z"/></svg></span>
          <strong>{self.ultimateName ?? '—'}</strong>
          <span className="ultimate-status">{ultimateStatus}</span>
          {state.ultimateCharge!==undefined&&<span className="ultimate-charge-bar" role="meter" aria-label="궁극기 충전" aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.ultimateCharge}><i style={{width:`${state.ultimateCharge}%`}}/></span>}
          <em><kbd>4</kbd></em>
        </button>
      </div>
      {pending && <p role="status" className="card-pending">사용 결과 확인 중…</p>}
    </section>
    <section className="battle-coverage" aria-label="타일 채색 비율">
      <div className="coverage-labels">{state.players.map((player,index) => <span key={player.id} style={{ color: COLORS[player.color] }} data-team={index+1} title={`${player.name}: ${player.tiles} / ${total}칸`}>{(player.tiles / total * 100).toFixed(1)}%</span>)}</div>
      <div className="coverage-bar" aria-label={`전체 ${total}칸 중 ${occupied}칸 채색`}>{state.players.map(player => <i key={player.id} style={{ width: `${player.tiles / total * 100}%`, backgroundColor: COLORS[player.color] }} />)}<i className="colorizer-coverage" title={`컬러리스 ${npcTiles}칸`} style={{width:`${npcTiles/total*100}%`,background:COLORIZER_INK}}/><i className="unpainted" style={{ width: `${(total - occupied) / total * 100}%` }} /></div>
      <p>내 영역 {self.tiles}칸 · {(self.tiles / total * 100).toFixed(1)}%</p>
    </section>
  </main>;
}
