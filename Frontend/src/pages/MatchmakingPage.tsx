import MatchDepth from '../components/MatchDepth';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { MatchPhase, MatchPlayer, MatchSession } from '../types/game';
import { readySecondsLeft } from '../services/gameSocket';
import * as sfx from '../game/sfx';
import '../styles/matchmaking.css';
import { CHARACTER_ILLUSTRATIONS } from '../assets/characters';

function area(width: number, height: number) {
  return (x: number, y: number, w: number, h: number): CSSProperties => ({
    left: `${(x / width) * 100}%`,
    top: `${(y / height) * 100}%`,
    width: `${(w / width) * 100}%`,
    height: `${(h / height) * 100}%`,
  });
}

const waitingArea = area(1808, 1018);
const foundArea = area(1805, 1013);

const QUEUE_LABELS: Partial<Record<MatchPhase, string>> = {
  idle: '매칭 준비 중',
  connecting: '연결 중',
  authenticating: '로그인 확인 중',
  joining: '매칭 신청 중',
  waiting: '상대를 찾는 중',
  cancelling: '매칭 취소 확인 중',
  cancelled: '매칭이 취소되었습니다',
  error: '매칭을 진행할 수 없습니다',
};

const PLAYER_SLOTS = [
  { label: foundArea(578, 62, 262, 84) },
  { label: foundArea(916, 52, 250, 92) },
  { label: foundArea(470, 585, 240, 70), veil: [foundArea(0, 525, 712, 488), foundArea(712, 700, 190, 313)] },
  { label: foundArea(1100, 560, 230, 70), veil: [foundArea(1095, 525, 710, 488), foundArea(902, 700, 193, 313)] },
];

const COLOR_NAMES: Record<string, string> = { RED: '빨강', BLUE: '파랑', GREEN: '초록', YELLOW: '노랑' };

const ROOM_PHASES: MatchPhase[] = ['matched', 'ready', 'started', 'finished'];

interface MatchmakingPageProps {
  session: MatchSession;
  now?: number;
  onCancel: () => void;
  onRetry: () => void;
  onBack: () => void;
  onLeaveRoom: () => void;
}

function PlayerLabel({ player, isMe }: { player: MatchPlayer; isMe: boolean }) {
  return (
    <>
      <strong className="match-player-name" title={player.characterName ?? player.characterId}>{player.characterName ?? player.characterId}</strong>
      <span className="match-player-meta">
        <i className={`match-color is-${player.color.toLowerCase()}`} aria-hidden="true" />
        {COLOR_NAMES[player.color] ?? player.color} · 플레이어 #{player.userId}{isMe ? ' (나)' : ''}
      </span>
    </>
  );
}

export default function MatchmakingPage({ session, now, onCancel, onRetry, onBack, onLeaveRoom }: MatchmakingPageProps) {
  const [clock, setClock] = useState(() => now ?? Date.now());
  const { phase, error } = session;
  const inRoom = ROOM_PHASES.includes(phase) || (phase === 'error' && session.roomId !== null);

  useEffect(() => {
    if (now !== undefined || phase !== 'ready') return;
    const timer = window.setInterval(() => setClock(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [phase, now]);

  const readyLeft = readySecondsLeft(session, now ?? clock);
  const canRetry = phase === 'error' && error?.code !== 'auth_failed';
  const queueDetail = error?.message ?? (phase === 'waiting' && session.queue
    ? `대기열 ${session.queue.waiting}명 · ${session.queue.matchSize}명이 모이면 시작` : '');

  const previousPhase = useRef<MatchPhase | null>(null);
  useEffect(() => {
    if (previousPhase.current !== phase) {
      if (phase === 'matched' && previousPhase.current !== 'matched') sfx.matchFound();
      if (phase === 'started' && previousPhase.current !== 'started') sfx.gameStart();
      previousPhase.current = phase;
    }
  }, [phase]);

  if (!inRoom) {
    return (
      <main className="match-page is-waiting" style={{ '--art-ratio': 1808 / 1018, '--art-base': 1808 } as CSSProperties}>
        <div className="match-art">
          <img src="art/city-v1.png" alt="" width={1808} height={1018} />
          <MatchDepth/>
          <div className="match-ink match-ink-a" aria-hidden="true" />
          <div className="match-ink match-ink-b" aria-hidden="true" />
          <section className="match-card match-queue tx-depth" style={{ ...waitingArea(1086, 748, 520, 168), '--tx-depth': 1.6 } as CSSProperties} aria-live="polite">
            <p className="match-title" role="status">{QUEUE_LABELS[phase] ?? '매칭 준비 중'}</p>
            {['connecting','authenticating','joining','waiting','cancelling'].includes(phase) &&
              <progress className="match-loading" aria-label="매칭 진행 상태" />}
            {queueDetail && <p className={error ? 'match-detail is-error' : 'match-detail'}>{queueDetail}</p>}
            <div className="match-actions">
              {phase === 'waiting' || phase === 'cancelling' || phase === 'joining' ? (
                <button type="button" onClick={() => { sfx.uiToggle(); onCancel(); }} disabled={phase !== 'waiting'}>{phase === 'cancelling' ? '취소 중…' : '매칭 취소'}</button>
              ) : null}
              {canRetry ? <button type="button" onClick={() => { sfx.uiClick(); onRetry(); }}>다시 시도</button> : null}
              {phase === 'error' || phase === 'cancelled' || phase === 'idle' ? <button type="button" onClick={() => { sfx.uiClick(); onBack(); }}>캐릭터 선택으로</button> : null}
            </div>
          </section>
        </div>
      </main>
    );
  }

  const status = phase === 'error'
    ? { title: '연결 끊김', detail: error?.message ?? '' }
    : phase === 'finished'
      ? { title: '경기 종료', detail: '' }
      : phase === 'started'
        ? { title: '경기 시작!', detail: '' }
        : { title: '매칭 완료', detail: '' };

  return (
    <main className="match-page is-found" style={{ '--art-ratio': 1805 / 1013, '--art-base': 1805 } as CSSProperties}>
      <div className="match-art">
        <img src="art/city-v1.png" alt="" width={1805} height={1013} />
        <MatchDepth/>
          <div className="match-ink match-ink-a" aria-hidden="true" />
        <div className="match-ink match-ink-b" aria-hidden="true" />
        {PLAYER_SLOTS.map((slot, index) => {
          const player = session.players[index];
          if (!player) return slot.veil?.map((box, part) => <div key={`${index}-${part}`} className="match-veil" style={box} />) ?? null;
          return (
            <p key={player.userId} className={player.userId === session.userId ? 'match-player is-me tx-depth' : 'match-player tx-depth'} style={{ ...slot.label, '--tx-depth': 1.6 } as CSSProperties}>
              <img className="match-painter" src={CHARACTER_ILLUSTRATIONS[player.characterId]} alt="" /><PlayerLabel player={player} isMe={player.userId === session.userId} />
            </p>
          );
        })}
        <section className="match-ready" style={foundArea(566, 344, 180, 154)} aria-live="polite">
          <span className="match-ready-label">{phase === 'started' ? 'START' : phase === 'finished' ? 'END' : 'READY'}</span>
          <strong key={readyLeft ?? phase} className="match-ready-count" role="timer">
            {phase === 'started' ? 'GO' : phase === 'ready' || phase === 'matched' ? (readyLeft === null ? '…' : `${readyLeft}`) : '-'}
          </strong>
          <span className="match-ready-unit">{phase === 'ready' && readyLeft !== null ? '초 후 시작' : ''}</span>
        </section>
        <section className="match-card match-status" style={foundArea(600, 812, 606, 150)}>
          <p className="match-title" role="status">{status.title}</p>
          {status.detail && <p className={phase === 'error' ? 'match-detail is-error' : 'match-detail'}>{status.detail}</p>}
          <div className="match-actions">
            {canRetry ? <button type="button" onClick={onRetry}>다시 연결</button> : null}
            {phase === 'finished' ? <button type="button" onClick={onLeaveRoom}>경기 정리</button> : null}
            {phase === 'error' ? <button type="button" onClick={onBack}>캐릭터 선택으로</button> : null}
          </div>
        </section>
      </div>
    </main>
  );
}
