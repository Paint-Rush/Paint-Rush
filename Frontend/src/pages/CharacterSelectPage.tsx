import type { QueueMode } from '../types/game';
import UltimateDetails from '../components/UltimateDetails';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { AuthToken } from '../services/auth';
import { findCharacter, loadCharacterSelection, type PlayableCharacter } from '../services/characters';
import { CHARACTER_ILLUSTRATIONS } from '../assets/characters';
import { uiClick, uiOpen, uiToggle } from '../game/sfx';
import '../styles/character-select.css';

const COLOR_CLASS: Record<string, string> = {
  character_01: 'is-blue',
  character_02: 'is-red',
  character_03: 'is-green',
  character_04: 'is-yellow',
};

interface CharacterSelectPageProps {
  token: AuthToken;
  confirmedCharacterId: string | null;
  onHome: () => void;
  onPlay: (characterId: string, mode: QueueMode) => void;
  onSolo?: (characterId: string) => Promise<void>;
}

export default function CharacterSelectPage({ token, confirmedCharacterId, onHome, onPlay, onSolo }: CharacterSelectPageProps) {
  const [characters, setCharacters] = useState<PlayableCharacter[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const [soloPending, setSoloPending] = useState(false);
  const [soloError, setSoloError] = useState('');
  const [error, setError] = useState('');
  const [reloadCount, setReloadCount] = useState(0);
  const isLeaving = useRef(false);
  const isPlaying = useRef(false);

  useEffect(() => {
    let isCurrent = true;
    setCharacters(null);
    setError('');
    loadCharacterSelection(token)
      .then((result) => {
        if (!isCurrent) return;
        setCharacters(result.characters);
        setSelectedId(findCharacter(result.characters, confirmedCharacterId)?.characterId ?? result.initialCharacterId);
      })
      .catch((reason) => { if (isCurrent) setError(reason instanceof Error ? reason.message : '캐릭터 목록을 불러오지 못했습니다.'); });
    return () => { isCurrent = false; };
  }, [token, reloadCount]);

  const selected = characters ? findCharacter(characters, selectedId) : null;
  const isConfirmed = confirmedCharacterId !== null;
  const canPlay = selected !== null && !isConfirmed;
  const illustration = selected ? CHARACTER_ILLUSTRATIONS[selected.characterId] : undefined;
  const colorClass = selected ? COLOR_CLASS[selected.characterId] ?? '' : '';

  useEffect(() => {
    for (const color of Object.values(COLOR_CLASS)) {
      const image = new Image();
      image.src = `art/character-select/${color.slice(3)}.png`;
    }
  }, []);

  function choose(characterId: string) {
    if (soloPending || isConfirmed || !characters || !findCharacter(characters, characterId)) return;
    if (characterId === selectedId) return;
    uiToggle();
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced';
    setLeavingId(reduce ? null : selectedId);
    setSelectedId(characterId);
  }

  function play(mode: QueueMode) {
    if (!selected || isConfirmed || isPlaying.current || isLeaving.current) return;
    isPlaying.current = true;
    uiOpen();
    onPlay(selected.characterId, mode);
  }

  async function playSolo() {
    if (!selected || !onSolo || isPlaying.current || isLeaving.current) return;
    isPlaying.current = true;
    setSoloPending(true);
    setSoloError('');
    uiOpen();
    try { await onSolo(selected.characterId); }
    catch (reason) {
      setSoloError(reason instanceof Error ? reason.message : '솔로전에 입장하지 못했습니다.');
      isPlaying.current = false;
      setSoloPending(false);
    }
  }

  function goHome() {
    if (isLeaving.current || soloPending) return;
    isLeaving.current = true;
    uiClick();
    onHome();
  }

  const notice = isConfirmed
    ? `${findCharacter(characters ?? [], confirmedCharacterId)?.name ?? confirmedCharacterId} 선택 완료`
    : characters && characters.length === 0 ? '선택할 수 있는 캐릭터가 없습니다.' : '';

  return (
    <main className={`character-page ${colorClass}`} onPointerMove={event => {
      if (event.pointerType === 'touch') return;
      const bounds = event.currentTarget.getBoundingClientRect();
      event.currentTarget.style.setProperty('--char-x', `${(event.clientX / bounds.width - .5) * 30}px`);
      event.currentTarget.style.setProperty('--char-y', `${(event.clientY / bounds.height - .5) * 22}px`);
    }} onPointerLeave={event => {
      event.currentTarget.style.removeProperty('--char-x');
      event.currentTarget.style.removeProperty('--char-y');
    }}>
      {[leavingId, selectedId].map(id => {
        const color = id && COLOR_CLASS[id];
        if (!color) return null;
        return (
          <div className={`char-environment ${id === leavingId ? 'is-leaving' : 'is-arriving'}`} key={id} aria-hidden="true"
            onAnimationEnd={event => {
              if (event.target === event.currentTarget && id === leavingId) setLeavingId(null);
            }}>
            <img src={`art/character-select/${color.slice(3)}.png`} alt="" className="char-landscape" />
            <div className="char-atmosphere" />
            <div className="char-geometry"><i/><i/><i/><i/><i/><i/></div>
          </div>
        );
      })}

      <header className="char-topbar">
        <button className="char-back" type="button" disabled={soloPending} onClick={goHome}>← HOME</button>
      </header>

      <div className="char-stage tx-depth" style={{ '--tx-depth': 1.7 } as CSSProperties}>
        {leavingId && CHARACTER_ILLUSTRATIONS[leavingId] && (
          <img key={leavingId} className="char-portrait is-leaving" src={CHARACTER_ILLUSTRATIONS[leavingId]} alt="" aria-hidden="true" />
        )}
        {error ? (
          <div className="char-message" role="alert">
            <span className="char-error" title={error}>{error}</span>
            <button className="char-retry" type="button" onClick={() => setReloadCount(reloadCount + 1)}>다시 시도</button>
          </div>
        ) : selected ? (
          illustration ? (
            <img key={selected.characterId} className="char-portrait" src={illustration} alt={selected.name} />
          ) : (
            <div key={selected.characterId} className="char-placeholder">
              <strong>{selected.name}</strong>
            </div>
          )
        ) : (
          <span className="char-loading" role="status">{characters ? '선택 가능한 캐릭터 없음' : '캐릭터 목록 불러오는 중…'}</span>
        )}
      </div>

      {selected && (
        <section className="char-info" aria-live="polite">
          <span className="char-name" title={selected.name}>{selected.name}</span>
          <span className={`char-state ${isConfirmed ? 'is-locked' : ''}`}>{isConfirmed ? '확정됨' : '선택 중'}</span>
        </section>
      )}

      {selected && (
        <section className="char-ultimate" aria-live="polite">
          <span className="char-ultimate-label">궁극기</span>
          <strong className="char-ultimate-name" title={selected.ultimateName}>{selected.ultimateName}</strong><UltimateDetails id={selected.ultimateId}/>
        </section>
      )}

      <footer className="char-footer tx-depth" style={{ '--tx-depth': 1.9 } as CSSProperties}>
        <div className="char-roster" role="radiogroup" aria-label="캐릭터 선택">
          {(characters ?? []).map((character) => (
            <button
              key={character.characterId}
              className={`char-chip ${COLOR_CLASS[character.characterId] ?? ''} ${character.characterId === selectedId ? 'is-selected' : ''}`}
              type="button"
              role="radio"
              aria-checked={character.characterId === selectedId}
              aria-label={character.name}
              disabled={isConfirmed}
              onClick={() => choose(character.characterId)}
            >
              {CHARACTER_ILLUSTRATIONS[character.characterId] && (
                <span className="char-profile-art" style={{ backgroundImage: "url(art/character-select/portraits.png)" }} aria-hidden="true" />
              )}
            </button>
          ))}
        </div>
        <div className="char-play-modes">
          {onSolo && <button className="char-solo" type="button" onClick={playSolo} disabled={!canPlay || soloPending}>
            {soloPending ? 'AI 준비 중…' : '솔로 플레이'}
          </button>}
          <button className="char-confirm" type="button" onClick={() => play('casual')} disabled={!canPlay || soloPending}>2인 일반전</button>
          <button className="char-confirm" type="button" onClick={() => play('ranked')} disabled={!canPlay || soloPending}>4인 랭크전</button>
        </div>
      </footer>

      <p className="char-notice" role="status">{soloError || notice}</p>
    </main>
  );
}
