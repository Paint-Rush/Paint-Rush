import ProfilePhoto from '../components/ProfilePhoto';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { AuthToken } from '../services/auth';
import { levelProgress, loadLobbyAccount, loadLobbyWallet, type LobbyAccount } from '../services/account';
import { loadMyRank, type MyRank } from '../services/rank';
import { RankSummary } from '../components/RankWidgets';
import type { HubSection } from '../services/hub';
import { getSfxVolume, setSfxVolume as persistSfxVolume, uiClick, uiOpen, uiToggle } from '../game/sfx';
import '../styles/lobby.css';

interface LobbyPageProps {
  token: AuthToken;
  onGame: () => void;
  onLogout: () => void;
  onRanking?: () => void;
  onDeck?: () => void;
  onHub?: (section: HubSection) => void;
  loadRank?: (token: AuthToken) => Promise<MyRank>;
  loadWallet?: (token: AuthToken) => Promise<number>;
}

export default function LobbyPage({ token, onGame, onLogout, onRanking, onDeck, onHub, loadRank = loadMyRank, loadWallet = loadLobbyWallet }: LobbyPageProps) {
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
    <main className="lobby-page" onPointerMove={event=>{
      if(event.pointerType==='touch'||matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.motion==='reduced')return;
      const bounds=event.currentTarget.getBoundingClientRect();
      event.currentTarget.style.setProperty('--lobby-x',`${(event.clientX/bounds.width-.5)*10}px`);
      event.currentTarget.style.setProperty('--lobby-y',`${(event.clientY/bounds.height-.5)*6}px`);
    }} onPointerLeave={event=>{event.currentTarget.style.removeProperty('--lobby-x');event.currentTarget.style.removeProperty('--lobby-y');}}>
      <div className="lobby-alley" aria-hidden="true">
        {['wall', 'floor-base', 'floor-detail', 'objects-left', 'objects-right'].map((layer, index) => (
          <img key={layer} className={`lobby-art-layer lobby-layer-${layer} tx-depth`} data-layer={layer}
            src={`art/lobby-alley/${layer === 'wall' ? 'wall-v3' : layer}.png`} alt="" draggable={false} style={{ zIndex: index, '--tx-depth': [.15,.3,.4,.8,1][index] } as CSSProperties} />
        ))}
        <div className="lobby-alley-light" />
      </div>
      <h1 className="lobby-sr-only">Paint Rush</h1>

      <header className="lobby-topbar tx-depth" style={{ '--tx-depth': 1.4 } as CSSProperties}>
        <div className="lobby-account">
          <div className="lobby-identity" role="status">
            {account ? (
              <>
                <ProfilePhoto token={token.access_token}/><span className="lobby-level-chip">Lv.{account.level}</span>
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

          <span className="lobby-coin" aria-label="보유 골드">
            {gold !== null ? gold.toLocaleString('ko-KR') : goldError ? (
              <button className="lobby-retry" type="button" title={goldError} onClick={() => setGoldReload(goldReload + 1)}>다시 시도</button>
            ) : '…'}
          </span>
        </div>
        <div className="lobby-stats">
          {onHub && <>
            <button className="lobby-icon-button" type="button" aria-label="경기 기록" title="경기 기록" onClick={() => onHub('history')}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></svg>
            </button>
            <button className="lobby-icon-button" type="button" aria-label="플레이 가이드" title="플레이 가이드" onClick={() => onHub('help')}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.4 9a2.7 2.7 0 1 1 4.2 2.2c-1.2.8-1.6 1.3-1.6 2.3m0 3h.01"/></svg>
            </button>
          </>}
          <button className="lobby-icon-button" type="button" aria-label="설정" onClick={() => { uiClick(); if (onHub) onHub('settings'); else setIsSettingOpen(true); }}>⚙</button>
          <button className="lobby-icon-button" type="button" aria-label="로그아웃" onClick={() => { uiToggle(); onLogout(); }}>⏻</button>
        </div>
      </header>

      <section className="lobby-rank tx-depth" style={{ '--tx-depth': 1.1 } as CSSProperties} aria-label="내 랭크">
        {rank ? <RankSummary rank={rank} compact /> : rankError ? (
          <p className="lobby-rank-state">
            <span className="lobby-error" title={rankError}>{rankError}</span>
            <button className="lobby-retry" type="button" onClick={() => setRankReload(rankReload + 1)}>다시 시도</button>
          </p>
        ) : <p className="lobby-rank-state"><span className="lobby-loading">랭크 불러오는 중…</span></p>}
        {onRanking && <button className="lobby-rank-open" type="button" onClick={() => { uiOpen(); onRanking(); }}>랭킹 보기</button>}
      </section>

      <nav className="lobby-menu" aria-label="로비 메뉴">
        <button className="lobby-menu-button is-primary tx-depth" style={{ '--tx-depth': 1.9 } as CSSProperties} type="button" onClick={() => { uiClick(); onGame(); }}>GAME</button>
        {onDeck && <button className="lobby-menu-button tx-depth" style={{ '--tx-depth': 1.7 } as CSSProperties} type="button" onClick={() => { uiClick(); onDeck(); }}>DECK <small>덱 편집</small></button>}
        {onHub && <><button className="lobby-menu-button tx-depth" style={{ '--tx-depth': 1.6 } as CSSProperties} type="button" onClick={() => onHub('shop')}>SHOP <small>카드 상점</small></button><button className="lobby-menu-button tx-depth" style={{ '--tx-depth': 1.5 } as CSSProperties} type="button" onClick={() => onHub('profile')}>PROFILE <small>내 페인터</small></button></>}
      </nav>



      <div className="lobby-painter-stage" aria-hidden="true">
        <img className="lobby-resting-painters" src="art/lobby-alley/resting-painters-v2.png" alt="" draggable={false} />
      </div>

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
