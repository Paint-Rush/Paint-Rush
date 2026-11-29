import type { CombatCue } from '../game/combatLayers';
import { COLORS, type Color } from '../game/model';
import type {ActorAnimation} from '../game/spriteAtlas';
import { useEffect, useMemo, useRef, useState } from 'react';
import BattleScene, { type DamagePopup } from '../game/BattleScene';
import type { CanvasControls } from '../game/GameCanvas';
import type { Point } from '../game/model';
import { toGameState, type CardinalDirection } from '../game/roomView';
import * as sfx from '../game/sfx';
import { loadCards, type CardCatalog } from '../services/cards';
import type { GameSocket } from '../services/gameSocket';
import type { MatchSession } from '../types/game';

const CARD_TIMEOUT = 5000;
const FLASH_MS = 380;
const POPUP_MS = 900;

interface GamePageProps {
  session: MatchSession;
  socket: Pick<GameSocket, 'onEvent' | 'playCard' | 'castUltimate' | 'sync' | 'retry' | 'leaveRoom'>;
  onExit: () => void;
  onSoloExit?: () => Promise<void>;
  initialCards?: CardCatalog | null;
}

export default function GamePage({ session, socket, onExit, onSoloExit, initialCards = null }: GamePageProps) {
  const [cards, setCards] = useState<CardCatalog | null>(initialCards);
  const [leavingSolo, setLeavingSolo] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const camera = useRef<CanvasControls>(null);
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userId = useRef(session.userId);
  userId.current = session.userId;
  const roomRef = useRef(session.room);
  roomRef.current = session.room;
  const [actorAnimations,setActorAnimations]=useState<ActorAnimation[]>([]);
  const animationSeq=useRef(0);
  const [flashIds, setFlashIds] = useState<ReadonlySet<number>>(new Set());
  const [popups, setPopups] = useState<DamagePopup[]>([]);
  const popupSeq = useRef(0);
  const flashTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const [combatCues, setCombatCues] = useState<CombatCue[]>([]);
  const cueId = useRef(0);
  const lastCount = useRef(0);
  const [killCredit, setKillCredit] = useState<{ id: number; charge: number; npc: boolean } | null>(null);
  useEffect(() => {
    if (!killCredit) return;
    const timer = window.setTimeout(() => setKillCredit(null), 1350);
    return () => window.clearTimeout(timer);
  }, [killCredit]);
  const seconds = session.room?.remainingSeconds ?? 0;
  useEffect(() => {
    if (session.connected && session.phase === 'started' && seconds > 0 && seconds <= 10 && lastCount.current !== seconds) {
      lastCount.current = seconds;
      sfx.finalCount(seconds);
    }
  }, [session.connected, session.phase, seconds]);

  function addCombat(points: Point[], key: string, player: number, hit: boolean, ring = false) {
    const color = roomRef.current?.players.find(p => p.userId === player)?.color as Color | undefined;
    const added = points.map(({x,y}) => ({id: ++cueId.current, x, y, key, color: color ? COLORS[color] : '#e1e7e9', hit, ring}));
    setCombatCues(current => [...current, ...added].slice(-24));
  }

  useEffect(() => () => {
    for (const timer of flashTimers.current.values()) clearTimeout(timer);
    flashTimers.current.clear();
  }, []);

  function flash(playerId: number) {
    const previous = flashTimers.current.get(playerId);
    if (previous) clearTimeout(previous);
    setFlashIds((current) => new Set(current).add(playerId));
    flashTimers.current.set(playerId, setTimeout(() => {
      flashTimers.current.delete(playerId);
      setFlashIds((current) => { const next = new Set(current); next.delete(playerId); return next; });
    }, FLASH_MS));
  }

  function popDamage(playerId: number, amount: number) {
    const player = roomRef.current?.players.find((p) => p.userId === playerId);
    if (!player) return;
    const id = ++popupSeq.current;
    setPopups((current) => [...current, { id, x: player.position[0], y: player.position[1], amount }]);
    setTimeout(() => setPopups((current) => current.filter((item) => item.id !== id)), POPUP_MS);
  }

  const state = useMemo(() => {
    if (!session.room || session.userId === null) return null;
    try {
      return toGameState(session.room, session.userId);
    } catch {
      return null;
    }
  }, [session.room, session.userId]);

  function settle() {
    if (pendingTimer.current) clearTimeout(pendingTimer.current);
    pendingTimer.current = null;
    setPending(false);
  }

  useEffect(() => {
    if (cards) return;
    let current = true;
    loadCards()
      .then((catalog) => { if (current) setCards(catalog); })
      .catch((reason: unknown) => { if (current) setMessage(reason instanceof Error ? reason.message : '카드 목록을 불러오지 못했습니다.'); });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    socket.sync();
    const unsubscribe = socket.onEvent((event) => {
      if (event.type === 'hand_updated') {
        settle();
        socket.sync();
      } else if (event.type === 'ultimate_activated' && event.user_id === userId.current) {
        settle();
        socket.sync();
      } else if (event.type === 'error' && pendingTimer.current) {
        settle();
        setMessage(typeof event.message === 'string' ? event.message : '카드를 사용할 수 없습니다.');
        socket.sync();
      }

      // 게임필: 타격 플래시·데미지 숫자·카메라 셰이크·효과음. 서버 이벤트를 그대로 반응시킨다.
      const actorId=Number(event.user_id);
      const actorAction=event.type==='ultimate_activated'?'ultimate':event.type==='player_damaged'?'hurt':event.type==='player_respawned'?'respawn':event.type==='card_used'&&String(event.card_id).startsWith('attack_')?'attack':null;
      if(actorAction&&Number.isSafeInteger(actorId)) {
        const origin = actorAction === 'ultimate' && typeof event.target_x === 'number' && typeof event.target_y === 'number'
          ? [event.target_x, event.target_y] as const : undefined;
        const area = origin && Array.isArray(event.affected_tiles)
          ? event.affected_tiles.filter((point): point is [number, number] =>
              Array.isArray(point) && point.length === 2 && point.every(Number.isInteger))
          : undefined;
        const animation: ActorAnimation = {sequence:++animationSeq.current,userId:actorId,action:actorAction,origin,area};
        setActorAnimations(current=>[...current.slice(-15),animation]);
      }
      if ((event.type === 'player_knocked_out' || event.type === 'npc_defeated')
        && event.attacker_id === userId.current && Number.isInteger(event.attacker_ultimate_charge)) {
        setKillCredit({ id: ++cueId.current, charge: Number(event.attacker_ultimate_charge), npc: event.type === 'npc_defeated' });
        sfx.ultimateCredit();
      }
      switch (event.type) {
        case 'deathmatch_started': sfx.bombArmed(); break;
        case 'npc_spawned': sfx.matchFound(); break;
        case 'npc_activated': sfx.bombExploded(); break;
        case 'npc_damaged': {
          const room = roomRef.current;
          const npc = (room?.colorizers ?? (room?.colorizer ? [room.colorizer] : [])).find(npc => npc.id === (event.npc_id ?? 1));
          if (npc) addCombat([{x: npc.x, y: npc.y}], 'ink-hit', -1, true);
          sfx.attackHit();
          break;
        }
        case 'npc_defeated':
          if (Number.isInteger(event.x) && Number.isInteger(event.y)) {
            addCombat([{x: Number(event.x), y: Number(event.y)}], 'ink-defeat', -1, true);
          }
          sfx.gameStart();
          break;
        case 'card_used': {
          const card = typeof event.card_id === 'string' ? event.card_id : '';
          if (card.startsWith('move_')) sfx.cardMove(); else if (card.startsWith('attack_')) sfx.cardAttack();
          break;
        }
        case 'player_moved': {
          if (Number.isInteger(event.x) && Number.isInteger(event.y)) {
            addCombat([{x: Number(event.x), y: Number(event.y)}], 'move-confirm', actorId, false, true);
          }
          break;
        }
        case 'attack_resolved': {
          if (Number.isInteger(event.target_x) && Number.isInteger(event.target_y)) {
            addCombat([{x: Number(event.target_x), y: Number(event.target_y)}], 'attack-confirm', actorId, false, true);
          }
          if (Array.isArray(event.affected_tiles) && event.affected_tiles.length > 0) {
            const tiles = event.affected_tiles as unknown[];
            const step = Math.max(1, Math.ceil(tiles.length / 5));
            const points = tiles.filter((_, i) => i % step === 0)
              .filter((tile): tile is [number, number] => Array.isArray(tile) && Number.isInteger(tile[0]) && Number.isInteger(tile[1]))
              .map(([x,y]) => ({x,y}));
            addCombat(points, String(event.card_id), actorId, false);
            sfx.attackHit();
          }
          break;
        }
        case 'tiles_updated': {
          if (Array.isArray(event.tiles) && event.tiles.length > 0) sfx.tilePainted();
          break;
        }
        case 'player_damaged': {
          const playerId = Number(event.user_id);
          const newHp = Number(event.hp);
          const oldHp = roomRef.current?.players.find((p) => p.userId === playerId)?.hp ?? newHp;
          const amount = Math.max(1, oldHp - newHp);
          flash(playerId);
          popDamage(playerId, amount);
          const player = roomRef.current?.players.find(p => p.userId === playerId);
          if (player) addCombat([{x: player.position[0], y: player.position[1]}], `damage-${event.attacker_id}-${amount}`, Number(event.attacker_id), true);
          sfx.combatImpact(playerId === userId.current);
          camera.current?.effect(playerId === userId.current ? 'shake' : 'impact');
          break;
        }
        case 'player_knocked_out': {
          const victim = roomRef.current?.players.find(p => p.userId === actorId);
          if (victim) addCombat([{x: victim.position[0], y: victim.position[1]}], 'player-knockout', actorId, true);
          sfx.playerKnockedOut();
          camera.current?.effect('shake');
          break;
        }
        case 'player_respawned': {
          if (Number.isInteger(event.x) && Number.isInteger(event.y)) {
            addCombat([{x: Number(event.x), y: Number(event.y)}], 'respawn', actorId, false);
          }
          sfx.playerRespawned();
          break;
        }
        case 'player_stunned': {
          const victim = roomRef.current?.players.find(p => p.userId === actorId);
          if (victim) addCombat([{x: victim.position[0], y: victim.position[1]}], 'stunned', actorId, false);
          sfx.stunApplied();
          break;
        }
        case 'ultimate_activated': {
          const caster = roomRef.current?.players.find(p => p.userId === actorId);
          if (caster) addCombat([{x: caster.position[0], y: caster.position[1]}], String(event.ultimate_id), actorId, true);
          sfx.cardUltimate();
          camera.current?.effect('warp');
          break;
        }
        case 'ultimate_bomb_armed': {
          sfx.bombArmed();
          break;
        }
        case 'ultimate_bomb_exploded': {
          sfx.bombExploded();
          camera.current?.effect('impact');
          break;
        }
        default:
          break;
      }
    });
    return () => {
      unsubscribe();
      if (pendingTimer.current) clearTimeout(pendingTimer.current);
    };
  }, [socket]);

  function submitCard(index: number, target?: Point) {
    if (pending) return;
    if (!socket.playCard(index, target)) {
      setMessage('지금은 카드를 사용할 수 없습니다.');
      return;
    }
    wait('카드 처리 응답이 지연되고 있습니다. 서버 상태를 확인합니다.');
  }

  function submitUltimate(target?: Point, direction?: CardinalDirection) {
    if (pending || pendingTimer.current) return;
    if (!socket.castUltimate(target, direction)) {
      setMessage('지금은 궁극기를 사용할 수 없습니다.');
      return;
    }
    wait('궁극기 처리 응답이 지연되고 있습니다. 서버 상태를 확인합니다.');
  }

  function wait(delayed: string) {
    setMessage('');
    setPending(true);
    pendingTimer.current = setTimeout(() => {
      pendingTimer.current = null;
      setPending(false);
      setMessage(delayed);
      socket.sync();
    }, CARD_TIMEOUT);
  }

  function reconnect() {
    if (!socket.retry()) onExit();
  }

  const finished = session.phase === 'finished';
  const disconnected = !session.connected || session.phase === 'error';
  const remainingMs = finished ? 0 : (session.room?.remainingSeconds ?? 0) * 1000;

  return (
    <div className="game-app phase-playing">
      {onSoloExit && <button type="button" className="solo-exit" disabled={leavingSolo} onClick={async () => {
        setLeavingSolo(true);
        try { await onSoloExit(); }
        catch (error) { setMessage((error as Error).message); setLeavingSolo(false); }
      }}>{leavingSolo ? '종료 중…' : '솔로 종료'}</button>}
      {state ? (
        <BattleScene
          state={state}
          cards={cards}
          pending={pending}
          disconnected={disconnected}
          remainingMs={remainingMs}
          onUseCard={submitCard}
          onUseUltimate={submitUltimate}
          onReconnect={reconnect}
          cameraRef={camera}
          flashIds={flashIds}
          popups={popups}
          actorAnimations={actorAnimations}
          combatCues={combatCues}
          killCredit={killCredit}
        />
      ) : (
        <p className="game-notice" role="alert">게임 상태를 불러오는 중입니다.</p>
      )}
      {session.error ? (
        <div className="game-notice" role="alert">
          <span>{session.error.message}</span>
          <button type="button" onClick={onExit}>로비로</button>
        </div>
      ) : message ? (
        <div className="game-notice" role="status">
          <span>{message}</span>
          <button type="button" aria-label="안내 닫기" onClick={() => setMessage('')}>×</button>
        </div>
      ) : null}
    </div>
  );
}
