import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { GameSocket } from '../services/gameSocket';
import { ResultExit, type ResultExitState } from '../services/resultExit';
import type { GameResultRow, MatchPlayer, MatchSession } from '../types/game';
import { matchRankState } from '../services/rank';
import { celebrationMatch, claimCelebration, matchRewardState } from '../services/reward';
import { MatchRankPanel } from '../components/RankWidgets';
import { MatchRewardPanel } from '../components/RewardWidgets';
import * as sfx from '../game/sfx';
import '../styles/result.css';
import { COLORS, type Color } from '../game/model';

const COLOR_NAMES: Record<string, string> = { RED: '빨강', BLUE: '파랑', GREEN: '초록', YELLOW: '노랑' };
const STATS: { key: keyof GameResultRow; label: string }[] = [
  { key: 'totalPainted', label: '누적 채색' },
  { key: 'cardsUsed', label: '카드' },
  { key: 'costUsed', label: '코스트' },
  { key: 'kills', label: '처치' },
  { key: 'deaths', label: '사망' },
];

interface ResultPageProps {
  session: MatchSession;
  socket: Pick<GameSocket, 'onEvent' | 'leaveRoom' | 'retry'> & Partial<Pick<GameSocket, 'sync'>>;
  onLeft: () => void;
}

function playerName(player: MatchPlayer | undefined, userId: number) {
  if (player?.isBot) return `AI ${player.characterName ?? player.characterId}`;
  return player ? player.characterName ?? player.characterId : `플레이어 ${userId}`;
}

function Silhouette() {
  return (
    <svg viewBox="0 0 120 150" aria-hidden="true">
      <circle cx="60" cy="44" r="26" />
      <path d="M14 150 C16 106 34 86 60 86 C86 86 104 106 106 150" />
    </svg>
  );
}

function ResultAvatar({ player }: { player?: MatchPlayer }) {
  const index = ['character_01', 'character_02', 'character_03', 'character_04'].indexOf(player?.characterId ?? '');
  if (index < 0) return <Silhouette />;
  return <span className="result-profile-art" aria-hidden="true" style={{
    backgroundImage: 'url(art/character-select/portraits.png)',
    backgroundPosition: `${index % 2 * 100}% ${Math.floor(index / 2) * 100}%`,
  }} />;
}

export default function ResultPage({ session, socket, onLeft }: ResultPageProps) {
  const [exit, setExit] = useState<ResultExitState>({ leaving: false, message: '' });
  const [celebrating, setCelebrating] = useState<string | null>(null);
  const [shownWinner, setShownWinner] = useState<string | null>(null);
  const [retryAvailable, setRetryAvailable] = useState(false);
  const [notice, setNotice] = useState('');
  const flow = useRef<ResultExit | null>(null);
  const left = useRef(onLeft);
  left.current = onLeft;

  useEffect(() => {
    const current = new ResultExit(socket, setExit, () => left.current());
    flow.current = current;
    return () => {
      current.dispose();
      if (flow.current === current) flow.current = null;
    };
  }, [socket]);

  useEffect(() => {
    if (!session.connected) flow.current?.disconnected();
  }, [session.connected]);

  function leave() {
    sfx.uiOpen();
    setNotice('');
    flow.current?.leave();
  }

  function reconnect() {
    sfx.uiClick();
    flow.current?.clearMessage();
    setNotice(socket.retry() ? '' : '지금은 다시 연결할 수 없습니다.');
  }

  const result = session.result && session.result.roomId === session.roomId ? session.result : null;
  const resultId = result?.roomId ?? null;
  useEffect(() => {
    if (!resultId) return;
    const timer = window.setTimeout(() => setShownWinner(resultId), 3200);
    const settlementTimer = window.setTimeout(() => setRetryAvailable(true), 4500);
    return () => { window.clearTimeout(timer); window.clearTimeout(settlementTimer); };
  }, [resultId]);
  const rankState = result ? matchRankState(session.rankSettlement, result.roomId) : null;
  const rewardState = result ? matchRewardState(session.rewardSettlement, result.roomId) : null;
  const celebrationId = celebrationMatch(rewardState);

  useEffect(() => {
    if (celebrationId && claimCelebration(celebrationId)) setCelebrating(celebrationId);
  }, [celebrationId]);
  const players = new Map<number, MatchPlayer>((session.room?.players ?? session.players).map((player) => [player.userId, player]));
  const rows = result ? [...result.results].sort((a, b) => a.rank - b.rank) : null;
  const mine = rows?.find((row) => row.userId === session.userId) ?? null;
  const winner = result ? players.get(result.winnerId) : undefined;
  const winnerName = result ? (result.winnerName ?? playerName(winner, result.winnerId)) : '';
  const announcing = Boolean(resultId && shownWinner !== resultId);
  const ink = winner ? COLORS[winner.color as Color] : '#d7b86e';
  const retrySettlement = Boolean(socket.sync && session.connected && (
    rankState?.status === 'error' || rewardState?.status === 'error' ||
    retryAvailable && (rankState?.status === 'pending' || rewardState?.status === 'pending')
  ));
  const winnerRow = rows?.find((row) => row.userId === result?.winnerId) ?? null;
  const tied = rows !== null && rows.length > 1 && rows[0].paintedTiles !== null && rows[0].paintedTiles === rows[1].paintedTiles;
  const outcome = !rows ? '결과 집계 중' : mine ? (mine.isWinner ? 'WIN' : 'LOSE') : '경기 종료';
  const lost = !session.connected || session.phase === 'error';
  const reconnecting = session.phase === 'connecting' || session.phase === 'authenticating';

  const soundPlayedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!result || soundPlayedFor.current === result.roomId) return;
    soundPlayedFor.current = result.roomId;
    if (outcome === 'WIN') sfx.victory(); else if (outcome === 'LOSE') sfx.defeat();
  }, [result, outcome]);
  const entries = rows ?? [...players.values()].map((player) => ({ userId: player.userId }));
  const message = exit.message || notice || (session.error?.message ?? (lost && !reconnecting ? '게임 서버 연결이 끊겼습니다. 다시 연결하면 결과를 복원합니다.' : ''));

  return (
    <main className={`result-page players-${entries.length}`} data-reveal={announcing ? 'announcing' : resultId ? 'revealed' : undefined} style={{ '--winner-ink': ink } as CSSProperties}>
      {announcing && <section className="result-announcement" role="status" aria-label={`우승자 ${winnerName}`}>
        <div className="result-paint" aria-hidden="true"><i/><i/><i/><i/></div>
        <div className="result-announcement-title"><span>우승자</span><strong>{winnerName}</strong></div>
      </section>}
      <div className="result-stage" inert={announcing}>
        <div className="result-ink result-ink-a" aria-hidden="true" />
        <div className="result-ink result-ink-b" aria-hidden="true" />
        <div className="result-paint" aria-hidden="true"><i/><i/><i/><i/></div>

        <header className="result-head tx-depth" style={{ '--tx-depth': 1.6 } as CSSProperties} aria-live="polite">
          <h1 className={`result-outcome is-${outcome === 'WIN' ? 'win' : outcome === 'LOSE' ? 'lose' : 'pending'}`} role="status">{outcome}</h1>
          <p className="result-sub">
            {rows
              ? `${mine ? `내 순위 ${mine.rank}위 · ` : ''}승자 ${winnerName}${tied ? ' · 점령 타일 동점, 서버 판정 우선순위 적용' : ''}`
              : '결과 집계 중…'}
          </p>
        </header>

        <section className="result-board" aria-label="경기 결과">
          <ol className="result-ranks" aria-label="참가자 순위">
            {entries.map((entry) => {
              const row = rows ? entry as GameResultRow : null;
              const player = players.get(entry.userId);
              const isMe = entry.userId === session.userId;
              const color = player?.color.toLowerCase() ?? 'none';
              return (
                <li key={entry.userId} className={`result-row${isMe ? ' is-me' : ''}${row?.isWinner ? ' is-winner' : ''}`} data-user={entry.userId}>
                  <span className={`result-avatar is-${color}`}><ResultAvatar player={player} /></span>
                  <div className="result-bar">
                    <strong className="result-rank">{row ? `${row.rank}위` : '…'}</strong>
                    <span className="result-who">
                      <b title={playerName(player, entry.userId)}>{playerName(player, entry.userId)}</b>
                      <small>
                        {player ? `${COLOR_NAMES[player.color] ?? player.color} · ` : ''}{player?.isBot ? 'AI' : `플레이어 #${entry.userId}`}{isMe ? ' (나)' : ''}
                      </small>
                    </span>
                    {row ? (
                      <span className="result-stats">
                        {STATS.filter(({ key }) => row[key] !== null).map(({ key, label }) => (
                          <span key={key}>{label} <b>{row[key] as number}</b></span>
                        ))}
                      </span>
                    ) : <span className="result-stats is-pending">집계 중</span>}
                    <span className="result-tiles">
                      <span>{row && row.paintedTiles !== null ? <><b>{row.paintedTiles}</b>칸</> : '-'}</span>
                      <small>최종 점령</small>
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>

          <aside className="result-winner" aria-label="우승자">
            <svg className="result-crown" viewBox="0 0 80 60" aria-hidden="true">
              <path d="M8 56 L4 24 L24 40 L40 18 L56 40 L76 24 L72 56 Z" />
              <path d="M28 12 L24 4 M52 12 L56 4 M40 10 L40 1" />
            </svg>
            <h2>우승자</h2>
            <figure className={`result-portrait is-${winner?.color.toLowerCase() ?? 'none'}`}>
              {result ? <ResultAvatar player={winner} /> : <span className="result-wait">?</span>}
            </figure>
            <p className="result-winner-name">
              {result ? (
                <>
                  <b title={winnerName}>{winnerName}</b>
                  <small>{winner?.isBot ? 'AI' : `플레이어 #${result.winnerId}`}{result.winnerId === session.userId ? ' (나)' : ''}{winnerRow?.paintedTiles != null ? ` · ${winnerRow.paintedTiles}칸` : ''}</small>
                </>
              ) : <small>결과 집계 중…</small>}
            </p>
          </aside>
        </section>

        {rankState ? <MatchRankPanel state={rankState} /> : null}
        {rewardState ? <MatchRewardPanel state={rewardState} celebrate={celebrating !== null && celebrating === celebrationId} /> : null}

        <footer className="result-foot">
          <div className="result-actions">
            {retrySettlement && <button type="button" className="result-button" onClick={() => socket.sync?.()}>정산 다시 확인</button>}
            {lost && session.error?.code !== 'session_replaced' ? (
              <button type="button" className="result-button" onClick={reconnect} disabled={reconnecting}>{reconnecting ? '다시 연결 중…' : '다시 연결'}</button>
            ) : null}
            <button type="button" className="result-button is-back" onClick={leave} disabled={exit.leaving || !result || lost}>
              <span aria-hidden="true">◀</span> {exit.leaving ? '경기 정리 중…' : '로비로 돌아가기'}
            </button>
          </div>
          <p className={message ? 'result-message is-error' : 'result-message'} role={message ? 'alert' : undefined}>
            {message || (result ? '로비로 돌아가면 최신 골드가 반영됩니다.' : '결과가 확정되면 로비로 돌아갈 수 있습니다.')}
          </p>
        </footer>
      </div>
    </main>
  );
}
