import type { RoomSnapshot, RoomStatus } from '../types/game';
import {CARD_RULES,allowsMoveLanding} from './cardRules';
import { COLORS, parseMap, type Color, type GameState, type Phase, type Player, type Point, type TileMap } from './model';

const PHASES: Record<RoomStatus, Phase> = { READY: 'ready', PLAYING: 'playing', DEATHMATCH: 'deathmatch', FINISHED: 'finished' };
const DIRECTIONS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export const MOVE_STEPS = 1;
export const ATTACK_RANGE: Record<string, number> = { attack_slash: 1, attack_bomb: 3, ...Object.fromEntries(Object.entries(CARD_RULES).filter(([, row])=>row.type==='ATTACK').map(([id,row])=>[id,row.range])) };
export const BLUE_WAVES = 'ultimate_01';
export const RED_LANDING = 'ultimate_02';
export const GREEN_SHIELD = 'ultimate_03';
export const YELLOW_BOMB = 'ultimate_04';

export type UltimateShape = 'rays8' | 'circle' | 'beam' | 'bomb_all';
export const CARDINAL_DIRECTIONS = ['N', 'E', 'S', 'W'] as const;
export type CardinalDirection = typeof CARDINAL_DIRECTIONS[number];
const DIRECTION_VECTORS: Record<CardinalDirection, [number, number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };

export interface UltimateRule {
  shape: UltimateShape;
  radius?: number;
  stunSeconds?: number;
  damage?: number;
  fallSeconds?: number;
  fuseSeconds?: number;
}

// 백엔드 app/ultimates.py의 ULTIMATES와 동일한 규칙을 유지해야 한다 (프리뷰 전용 복제본).
export const ULTIMATES: Record<string, UltimateRule> = {
  [BLUE_WAVES]: { shape: 'rays8', radius: 5 },
  [RED_LANDING]: { shape: 'circle', radius: 3 },
  [GREEN_SHIELD]: { shape: 'beam', stunSeconds: 6.5 },
  [YELLOW_BOMB]: { shape: 'bomb_all', damage: 2, fallSeconds: 2, fuseSeconds: 3 },
};

export function directionFromPoint(origin: Point, point: Point): CardinalDirection {
  const dx = point.x - origin.x, dy = point.y - origin.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'E' : 'W';
  return dy >= 0 ? 'S' : 'N';
}

function raysArea(map: TileMap, origin: Point, radius: number): Point[] {
  const area: Point[] = [];
  for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
    if (dx === 0 && dy === 0) continue;
    for (let step = 1; step <= radius; step++) {
      const x = origin.x + dx * step, y = origin.y + dy * step;
      if (x < 0 || y < 0 || x >= map.width || y >= map.height) break;
      area.push({ x, y });
    }
  }
  return area;
}

function circleArea(map: TileMap, origin: Point, radius: number): Point[] {
  const area: Point[] = [];
  for (let y = Math.max(0, origin.y - radius); y <= Math.min(map.height - 1, origin.y + radius); y++) {
    for (let x = Math.max(0, origin.x - radius); x <= Math.min(map.width - 1, origin.x + radius); x++) {
      if ((x - origin.x) ** 2 + (y - origin.y) ** 2 <= radius * radius) area.push({ x, y });
    }
  }
  return area;
}

export function beamArea(map: TileMap, origin: Point, direction: CardinalDirection): Point[] {
  const [dx, dy] = DIRECTION_VECTORS[direction];
  const area: Point[] = [];
  let x = origin.x, y = origin.y;
  for (;;) {
    x += dx; y += dy;
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) break;
    area.push({ x, y });
  }
  return area;
}

export function toGameState(room: RoomSnapshot, selfId: number, now = Date.now()): GameState {
  const map = parseMap({ map_id: room.mapId, name: room.mapId, width: room.map.width, height: room.map.height, tiles: room.map.tiles });
  const players = room.players.map((player, queueOrder): Player => {
    if (!Object.hasOwn(COLORS, player.color)) throw new Error('플레이어 색상이 올바르지 않습니다.');
    const isSelf = player.userId === selfId;
    return {
      id: player.userId,
      name: player.isBot ? `AI ${player.characterName ?? player.characterId}` : player.characterName ?? `플레이어 ${player.userId}`,
      level: 1,
      character: player.characterId,
      color: player.color as Color,
      position: { x: player.position[0], y: player.position[1] },
      spawn: { x: player.spawn[0], y: player.spawn[1] },
      alive: player.alive,
      connected: player.connected,
      respawnMs: respawnMs(player.respawnAt, now),
      hp: player.hp,
      maxHp: player.maxHp,
      knockedOut: player.knockedOut,
      respawnAt: player.respawnAt,
      stunned: player.stunned,
      stunMs: respawnMs(player.stunnedUntil, now),
      stunnedUntil: player.stunnedUntil,
      ultimateId: player.ultimateId,
      ultimateName: player.ultimateName,
      deck: [],
      hand: isSelf ? [...room.myHand] : [],
      cost: isSelf ? room.myCost : 0,
      tiles: player.tileCount,
      painted: 0,
      kills: 0,
      cardsUsed: 0,
      costUsed: 0,
      queueOrder,
    };
  });
  if (!players.some((player) => player.id === selfId)) throw new Error('내 플레이어 정보를 찾을 수 없습니다.');
  return {
    phase: PHASES[room.status],
    roomId: room.roomId,
    map,
    players,
    selfId,
    owners: room.tileOwners,
    remainingMs: room.remainingSeconds * 1000,
    readyMs: room.readyRemainingSeconds * 1000,
    queueMs: 0,
    receivedAt: now,
    nextCard: room.myNextCard,
    maxCost: room.maxCost,
    colorizer: room.colorizer,
    colorizers: room.colorizers,
    ultimateUsed: room.myUltimateUsed,
    ultimateCharge: room.myUltimateCharge,
    authoritative: true,
    inputReady: true,
    pendingBombs: room.pendingBombs.map(bomb => ({ userId: bomb.userId, positions: bomb.positions.map(([x, y]) => ({ x, y })), detonateAt: bomb.detonateAt })),
  };
}

export function respawnMs(respawnAt: number | null | undefined, now: number): number {
  return respawnAt === null || respawnAt === undefined ? 0 : Math.max(0, respawnAt - now);
}

export function hearts(hp: number | null | undefined, maxHp: number | null | undefined): string | null {
  if (hp === null || hp === undefined || maxHp === null || maxHp === undefined) return null;
  const filled = Math.max(0, Math.min(hp, maxHp));
  return Array.from({ length: maxHp }, (_, index) => index < filled ? '♥' : '♡').join(' ');
}

export function moveTargets(map: TileMap, origin: Point, steps = MOVE_STEPS, cardId?:string): Point[] {
  const walkable = ({ x, y }: Point) => x >= 0 && y >= 0 && x < map.width && y < map.height && map.legend[String(map.tiles[y][x])].walkable;
  const method=cardId && CARD_RULES[cardId]?.method;
  if(method==='direct'||method==='leap'){
    const targets:Point[]=[];
    for(let y=Math.max(0,origin.y-steps);y<=Math.min(map.height-1,origin.y+steps);y++){
      for(let x=Math.max(0,origin.x-steps);x<=Math.min(map.width-1,origin.x+steps);x++){
        if(movePreviewPath(map,origin,{x,y},steps,cardId).length)targets.push({x,y});
      }
    }
    return targets;
  }
  const seen = new Set([`${origin.x},${origin.y}`]);
  const targets: Point[] = [];
  let frontier = [origin];
  for (let step = 0; step < steps; step++) {
    const next: Point[] = [];
    for (const point of frontier) for (const [dx, dy] of DIRECTIONS) {
      const target = { x: point.x + dx, y: point.y + dy };
      const key = `${target.x},${target.y}`;
      if (seen.has(key) || !walkable(target)) continue;
      seen.add(key);
      if(!cardId || allowsMoveLanding(cardId,target.x-origin.x,target.y-origin.y))targets.push(target);
      next.push(target);
    }
    frontier = next;
  }
  return targets;
}

export function movePreviewPath(map: TileMap, origin: Point, target: Point, steps: number, cardId?:string): Point[] {
  if(cardId && !allowsMoveLanding(cardId,target.x-origin.x,target.y-origin.y))return [];
  const method=cardId && CARD_RULES[cardId]?.method;
  if(method==='direct'||method==='leap'){
    const walkable=({x,y}:Point)=>x>=0&&y>=0&&x<map.width&&y<map.height
      && map.legend[String(map.tiles[y][x])].walkable;
    if(!walkable(target))return [];
    if(method==='leap')return [target];
    const dx=target.x-origin.x,dy=target.y-origin.y,count=Math.max(Math.abs(dx),Math.abs(dy));
    const points=Array.from({length:count},(_,i)=>({x:origin.x+dx/count*(i+1),y:origin.y+dy/count*(i+1)}));
    return points.every(walkable)?points:[];
  }
  const key = (p: Point) => `${p.x},${p.y}`;
  const seen = new Set([key(origin)]);
  const queue = [{point:origin, path:[] as Point[]}];
  for(let index=0;index<queue.length;index++){
    const {point,path}=queue[index];
    if(point.x===target.x && point.y===target.y)return path;
    if(path.length===steps)continue;
    for(const next of moveTargets(map,point,1)){
      if(seen.has(key(next)))continue;
      seen.add(key(next));
      queue.push({point:next,path:[...path,next]});
    }
  }
  return [];
}

export function attackTargets(map: TileMap, origin: Point, cardId: string): Point[] {
  const range = ATTACK_RANGE[cardId];
  if (range === undefined) return [];
  const targets: Point[] = [];
  for (let y = Math.max(0, origin.y - range); y <= Math.min(map.height - 1, origin.y + range); y++) {
    for (let x = Math.max(0, origin.x - range); x <= Math.min(map.width - 1, origin.x + range); x++) {
      const distance = Math.abs(x - origin.x) + Math.abs(y - origin.y);
      if (cardId === 'attack_slash' ? distance === 1 && map.legend[String(map.tiles[y][x])].name === 'NORMAL' : distance <= range) targets.push({ x, y });
    }
  }
  return targets;
}

export function selectCard(active: { index: number; id: string } | null, index: number, id: string) {
  return active?.index === index && active.id === id ? null : { index, id };
}

export function slashBlocked(map: TileMap, origin: Point): Point[] {
  return DIRECTIONS.map(([dx, dy]) => ({ x: origin.x + dx, y: origin.y + dy }))
    .filter(({ x, y }) => x >= 0 && y >= 0 && x < map.width && y < map.height && map.legend[String(map.tiles[y][x])].name !== 'NORMAL');
}

export function bombArea(map: TileMap, center: Point, radius = 1): Point[] {
  const area: Point[] = [];
  for (let y = center.y - radius; y <= center.y + radius; y++) {
    for (let x = center.x - radius; x <= center.x + radius; x++) if (x >= 0 && y >= 0 && x < map.width && y < map.height) area.push({ x, y });
  }
  return area;
}

export function bombHits(map: TileMap, owners: (number | null)[][], area: Point[], selfId: number): Point[] {
  return area.filter(({ x, y }) => map.legend[String(map.tiles[y][x])].name === 'NORMAL' && owners[y][x] !== selfId);
}

export function ultimateRule(id: string | null | undefined): UltimateRule | null {
  return typeof id === 'string' && Object.hasOwn(ULTIMATES, id) ? ULTIMATES[id] : null;
}

export function isUltimate(id: string | null | undefined): boolean {
  return ultimateRule(id) !== null;
}

export function ultimateTargets(map: TileMap, origin: Point, ultimateId: string | null | undefined): Point[] {
  const rule = ultimateRule(ultimateId);
  if (!rule) return [];
  if (rule.shape !== 'beam') return [origin];
  // 그린 God's shield: 4방향 빔 전체를 클릭 가능 영역으로 보여준다 (실제 사용 방향은 클릭 지점에서 역산).
  return CARDINAL_DIRECTIONS.flatMap(direction => beamArea(map, origin, direction));
}

export function ultimateCenter(map: TileMap, origin: Point, ultimateId: string | null | undefined, point: Point | null): Point | null {
  const rule = ultimateRule(ultimateId);
  if (!rule) return null;
  if (rule.shape !== 'beam') return origin;
  if (!point) return null;
  return ultimateTargets(map, origin, ultimateId).some(tile => tile.x === point.x && tile.y === point.y) ? point : null;
}

export function ultimateArea(map: TileMap, origin: Point, ultimateId: string | null | undefined, aimPoint: Point | null = null): Point[] {
  const rule = ultimateRule(ultimateId);
  if (!rule) return [];
  if (rule.shape === 'rays8') return raysArea(map, origin, rule.radius ?? 0);
  if (rule.shape === 'circle') return circleArea(map, origin, rule.radius ?? 0);
  if (rule.shape === 'beam') return aimPoint ? beamArea(map, origin, directionFromPoint(origin, aimPoint)) : [];
  return []; // bomb_all: 서버가 전원 위치를 계산한다. 캐스터 클라이언트는 자기 위치만 임팩트 표시로 보여준다.
}

export function ultimateChanges(map: TileMap, owners: (number | null)[][], area: Point[], selfId: number, ultimateId: string | null | undefined): Point[] {
  const rule = ultimateRule(ultimateId);
  if (!rule) return [];
  if (rule.shape === 'beam' || rule.shape === 'bomb_all') return area; // 채색이 아니라 스턴/피해이므로 전체를 영향 범위로 표시
  return area.filter(({ x, y }) => map.legend[String(map.tiles[y][x])].name === 'NORMAL' && owners[y][x] !== selfId);
}

export function unpaintable(map: TileMap, area: Point[]): Point[] {
  return area.filter(({ x, y }) => map.legend[String(map.tiles[y][x])].name !== 'NORMAL');
}

export type Selection = { index: number; id: string } | 'ultimate' | null;

export function nextSelection(current: Selection, input: { index: number; id: string } | 'ultimate', ultimateReady: boolean): Selection {
  if (input === 'ultimate') return current === 'ultimate' ? null : ultimateReady ? 'ultimate' : current;
  return selectCard(current === 'ultimate' ? null : current, input.index, input.id);
}

export type GameShortcut = { type: 'select'; index: number } | { type: 'use' } | { type: 'recenter' } | { type: 'ultimate' } | null;

export function gameShortcut(event: { key: string; code: string; repeat: boolean; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean }, editable: boolean): GameShortcut {
  if (editable || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return null;
  if (event.code === 'Enter' || event.code === 'NumpadEnter') return { type: 'use' };
  if (event.code === 'KeyR') return { type: 'recenter' };
  if (event.key === '4') return { type: 'ultimate' };
  const index = ['1', '2', '3'].indexOf(event.key);
  return index >= 0 ? { type: 'select', index } : null;
}
