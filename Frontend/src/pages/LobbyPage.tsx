import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { AuthToken } from '../services/auth';
import { levelProgress, loadLobbyAccount, loadLobbyWallet, type LobbyAccount } from '../services/account';
import { loadMyRank, type MyRank } from '../services/rank';
import { RankSummary } from '../components/RankWidgets';
import { getSfxVolume, setSfxVolume as persistSfxVolume, uiClick, uiOpen, uiToggle } from '../game/sfx';
import '../styles/lobby.css';

interface LobbyPageProps {
  token: AuthToken;
  onGame: () => void;
  onLogout: () => void;
  onRanking?: () => void;
  onDeck?: () => void;
  loadRank?: (token: AuthToken) => Promise<MyRank>;
  loadWallet?: (token: AuthToken) => Promise<number>;
}

export default function LobbyPage({ token, onGame, onLogout, onRanking, onDeck, loadRank = loadMyRank, loadWallet = loadLobbyWallet }: LobbyPageProps) {
  const [account, setAccount] = useState<LobbyAccount | null>(null);
  const [gold, setGold] = useState<number | null>(null);
  const [goldError, setGoldError] = useState('');
  const [goldReload, setGoldReload] = useState(0);
  const [rank, setRank] = useState<MyRank | null>(null);
  const [rankError, setRankError] = useState('');
  const [rankReload, setRankReload] = useState(0);
  const [error, setError] = useState('');
  const [reloadCount, setReloadCount] = useState(0);
  const [isSettingOpen, setIsSettingOpen] = useState(false);
  const [sfxVolume, setSfxVolumeState] = useState(() => getSfxVolume());
  const sfxInput = useRef<HTMLInputElement>(null);

  function changeSfxVolume(value: number) {
    setSfxVolumeState(value);
    persistSfxVolume(value);
  }

  useEffect(() => {
    let isCurrent = true;
    setAccount(null);
    setError('');
    loadLobbyAccount(token)
      .then((result) => { if (isCurrent) setAccount(result); })
      .catch((reason) => { if (isCurrent) setError(reason instanceof Error ? reason.message : '계정 정보를 불러오지 못했습니다.'); });
    return () => { isCurrent = false; };
  }, [token, reloadCount]);

  useEffect(() => {
    let isCurrent = true;
    setGold(null);
    setGoldError('');
    loadWallet(token)
      .then((result) => { if (isCurrent) setGold(result); })
      .catch((reason) => { if (isCurrent) setGoldError(reason instanceof Error ? reason.message : '골드 정보를 불러오지 못했습니다.'); });
    return () => { isCurrent = false; };
  }, [token, goldReload]);

  useEffect(() => {
    let isCurrent = true;
    setRank(null);
    setRankError('');
    loadRank(token)
      .then((result) => { if (isCurrent) setRank(result); })
      .catch((reason) => { if (isCurrent) setRankError(reason instanceof Error ? reason.message : '랭크 정보를 불러오지 못했습니다.'); });
    return () => { isCurrent = false; };
  }, [token, rankReload]);

  useEffect(() => {
    if (isSettingOpen) sfxInput.current?.focus();
  }, [isSettingOpen]);

  const progress = account ? levelProgress(account.level, account.totalExperience) : null;

  return (
    <main className="lobby-page">
      <div className="lobby-alley" aria-hidden="true">
        {['wall', 'floor-base', 'floor-detail', 'objects-left', 'objects-right'].map((layer, index) => (
          <img key={layer} className={`lobby-art-layer lobby-layer-${layer}`} data-layer={layer}
            src={`art/lobby-alley/${layer}.png`} alt="" draggable={false} style={{ zIndex: index }} />
        ))}
        <div className="lobby-alley-light" />
      </div>
      <h1 className="lobby-sr-only">Paint Rush</h1>

      <header className="lobby-topbar">
        <div className="lobby-identity" role="status">
          {account ? (
            <>
              <span className="lobby-level-chip">Lv.{account.level}</span>
              <div className="lobby-identity-text">
                <span className="lobby-name" title={account.displayName}>{account.displayName}</span>
                {progress && (
                  <span className="lobby-level-track" role="progressbar" aria-label="경험치 진행도" aria-valuemin={0} aria-valuemax={progress.needed} aria-valuenow={progress.current}>
                    <i style={{ width: `${progress.percent}%` }} />
                  </span>
                )}
              </div>
            </>
          ) : error ? (
            <>
              <span className="lobby-error" title={error}>{error}</span>
              <button className="lobby-retry" type="button" onClick={() => setReloadCount(reloadCount + 1)}>다시 시도</button>
            </>
          ) : (
            <span className="lobby-loading">불러오는 중…</span>
          )}
        </div>

        <div className="lobby-stats">
          <span className="lobby-coin" aria-label="보유 골드">
            {gold !== null ? gold.toLocaleString('ko-KR') : goldError ? (
              <button className="lobby-retry" type="button" title={goldError} onClick={() => setGoldReload(goldReload + 1)}>다시 시도</button>
            ) : '…'}
          </span>
          <button className="lobby-icon-button" type="button" aria-label="설정" onClick={() => { uiClick(); setIsSettingOpen(true); }}>⚙</button>
          <button className="lobby-icon-button" type="button" aria-label="로그아웃" onClick={() => { uiToggle(); onLogout(); }}>⏻</button>
        </div>
      </header>

      <section className="lobby-rank" aria-label="내 랭크">
        {rank ? <RankSummary rank={rank} compact /> : rankError ? (
          <p className="lobby-rank-state">
            <span className="lobby-error" title={rankError}>{rankError}</span>
            <button className="lobby-retry" type="button" onClick={() => setRankReload(rankReload + 1)}>다시 시도</button>
          </p>
        ) : <p className="lobby-rank-state"><span className="lobby-loading">랭크 불러오는 중…</span></p>}
        {onRanking && <button className="lobby-rank-open" type="button" onClick={() => { uiOpen(); onRanking(); }}>랭킹 보기 ▶</button>}
      </section>

      <nav className="lobby-menu tx-depth" style={{ '--tx-depth': 1.8 } as CSSProperties} aria-label="로비 메뉴">
        <button className="lobby-menu-button is-primary" type="button" onClick={() => { uiClick(); onGame(); }}><span>GAME</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 4 8 8-8 8" /></svg></button>
        {onDeck && <button className="lobby-menu-button" type="button" onClick={() => { uiClick(); onDeck(); }}>DECK</button>}
      </nav>

      {isSettingOpen && <aside className="lobby-setting is-open">
        <div className="lobby-setting-head">
          <strong>설정</strong>
          <button className="lobby-setting-close" type="button" aria-label="설정 닫기" onClick={() => setIsSettingOpen(false)}>×</button>
        </div>
        <label className="lobby-slider">
          <span>효과음</span>
          <input
            ref={sfxInput} type="range" min={0} max={100} value={sfxVolume}
            onChange={(event) => changeSfxVolume(Number(event.target.value))}
            onMouseUp={() => uiClick()}
          />
        </label>
      </aside>}
    </main>
  );
}
