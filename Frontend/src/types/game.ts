import type { RankSettlementState } from '../services/rank';
import type { RewardSettlementState } from '../services/reward';

export type RoomStatus = 'READY' | 'PLAYING' | 'DEATHMATCH' | 'FINISHED';

export type QueueMode = 'casual' | 'ranked';

export type MatchPhase =
  | 'idle'
  | 'connecting'
  | 'authenticating'
  | 'joining'
  | 'waiting'
  | 'cancelling'
  | 'cancelled'
  | 'matched'
  | 'ready'
  | 'started'
  | 'finished'
  | 'error';

export type Point = [number, number];

export interface MatchPlayer {
  userId: number;
  color: string;
  spawn: Point;
  characterId: string;
  characterName: string | null;
  isBot?: boolean;
  ultimateId: string | null;
  ultimateName: string | null;
}

export interface RoomPlayer extends MatchPlayer {
  position: Point;
  alive: boolean;
  connected: boolean;
  tileCount: number;
  hp: number | null;
  maxHp: number | null;
  knockedOut: boolean;
  respawnAt: number | null;
  stunned: boolean;
  stunnedUntil: number | null;
}

export interface PendingBomb {
  userId: number;
  positions: Point[];
  detonateAt: number;
}

export interface RoomSnapshot {
  roomId: string;
  status: RoomStatus;
  mapId: string;
  map: { width: number; height: number; tiles: unknown[][] };
  players: RoomPlayer[];
  myCost: number;
  myHand: string[];
  myNextCard: string | null;
  colorizer?: RoomColorizer | null;
  colorizers?: RoomColorizer[];
  isSolo?: boolean;
  myUltimateUsed: boolean;
  myUltimateCharge?: number;
  tileOwners: (number | null)[][];
  startedAt: string | null;
  readyRemainingSeconds: number;
  remainingSeconds: number;
  maxCost: number;
  pendingBombs: PendingBomb[];
}

export interface GameResultRow {
  userId: number;
  rank: number;
  isWinner: boolean;
  paintedTiles: number | null;
  totalPainted: number | null;
  kills: number | null;
  deaths: number | null;
  cardsUsed: number | null;
  costUsed: number | null;
}

export interface GameResult {
  roomId: string | null;
  winnerId: number;
  winnerName?: string;
  results: GameResultRow[];
}

export interface MatchError {
  code: string;
  message: string;
}

export interface MatchSession {
  phase: MatchPhase;
  connected: boolean;
  userId: number | null;
  characterId: string | null;
  queue: { waiting: number; matchSize: number } | null;
  roomId: string | null;
  mapId: string | null;
  players: MatchPlayer[];
  readySeconds: number | null;
  remainingSeconds: number | null;
  durationSeconds: number | null;
  syncedAt: number | null;
  room: RoomSnapshot | null;
  result: GameResult | null;
  rankSettlement: RankSettlementState | null;
  rewardSettlement: RewardSettlementState | null;
  error: MatchError | null;
  warning: string | null;
}

export interface ServerMessage {
  type: string;
  [key: string]: unknown;
}

export interface RoomColorizer {id?:number;x:number;y:number;hp:number;maxHp:number;invincible:boolean;appearance?:string;attackSequence?:number;attackTargetId?:number}
