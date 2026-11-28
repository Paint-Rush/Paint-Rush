import { useEffect, useState, type CSSProperties } from 'react';
import type { AuthToken } from '../services/auth';
import { cardName, loadCards, type CardCatalog } from '../services/cards';
import { loadDeck, saveDeck } from '../services/decks';
import { uiClick, uiError, uiOpen, uiToggle } from '../game/sfx';
import CardFace from '../components/CardFace';
import '../styles/deck.css';

interface DeckPageProps {
  token: AuthToken;
  onBack: () => void;
  api?: { cards: typeof loadCards; load: typeof loadDeck; save: typeof saveDeck };
}

type Status = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready' };

const DEFAULT_API = { cards: loadCards, load: loadDeck, save: saveDeck };

export default function DeckPage({ token, onBack, api = DEFAULT_API }: DeckPageProps) {
  const [catalog, setCatalog] = useState<CardCatalog | null>(null);
  const [slots, setSlots] = useState<string[] | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [saveMessage, setSaveMessage] = useState('');
  const [reload, setReload] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState(0);
  const [filter, setFilter] = useState<'ALL' | 'MOVE' | 'ATTACK'>('ALL');
  const [savedSlots, setSavedSlots] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    setStatus({ kind: 'loading' });
    setSaveMessage('');
    Promise.all([api.cards(), api.load(token)])
      .then(([cards, deck]) => {
        if (!isCurrent) return;
        setCatalog(cards);
        setSlots(deck);
        setSavedSlots(deck);
        setSelectedSlot(0);
        setStatus({ kind: 'ready' });
      })
      .catch((reason) => {
        if (!isCurrent) return;
        setStatus({ kind: 'error', message: reason instanceof Error ? reason.message : '덱을 불러오지 못했습니다.' });
      });
    return () => { isCurrent = false; };
  }, [token, reload]);

  function changeSlot(index: number, cardId: string) {
    uiToggle();
    setSlots((current) => current ? current.map((value, i) => i === index ? cardId : value) : current);
    setSaveMessage('');
    setSaveFailed(false);
  }

  async function handleSave() {
    if (!slots || saving) return;
    setSaving(true);
    setSaveFailed(false);
    uiClick();
    setSaveMessage('저장 중…');
    try {
      const saved = await api.save(token, slots);
      setSlots(saved);
      setSavedSlots(saved);
      setSaveMessage('저장했습니다.');
      uiOpen();
    } catch (reason) {
      setSaveFailed(true);
      setSaveMessage(reason instanceof Error ? reason.message : '덱을 저장하지 못했습니다.');
      uiError();
    } finally {
      setSaving(false);
    }
  }

  const cardIds = catalog ? Object.keys(catalog) : [];
  const totalCost = slots && catalog ? slots.reduce((sum, id) => sum + (catalog[id]?.cost ?? 0), 0) : 0;
  const selectedId = slots?.[selectedSlot];
  const dirty = JSON.stringify(slots) !== JSON.stringify(savedSlots);

  return (
    <main className="deck-page">
      <header className="deck-header">
        <h1>DECK</h1>
        <button className="deck-back" type="button" onClick={() => { uiClick(); onBack(); }}>◀ 로비로</button>
      </header>
      {status.kind === 'loading' && <p className="deck-state">덱을 불러오는 중…</p>}
      {status.kind === 'error' && (
        <p className="deck-state deck-error">
          {status.message} <button type="button" onClick={() => setReload((value) => value + 1)}>다시 시도</button>
        </p>
      )}
      {status.kind === 'ready' && slots && catalog && (
        <>
          <div className="deck-workspace">
            <aside className="deck-detail tx-depth" style={{ '--tx-depth': 1.6 } as CSSProperties} aria-label="선택한 카드 상세">
              {selectedId && <div key={`${selectedSlot}-${selectedId}`} className="deck-detail-card"><CardFace id={selectedId} card={catalog[selectedId]} /></div>}
              <h2>{selectedId ? cardName(selectedId) : '카드 선택'}</h2>
              <p>{selectedId && catalog[selectedId]?.type === 'ATTACK' ? '범위 안의 적과 타일을 공격합니다.' : '목표 위치로 이동하며 타일을 채색합니다.'}</p>
              <span className="deck-slot-status">선택한 슬롯 {selectedSlot + 1}</span>
            </aside>
            <section className="deck-current" aria-label="현재 덱">
              <div className="deck-section-head"><h2>내 덱</h2><span>{slots.length} / 6</span></div>
              <div className="deck-slots" role="radiogroup" aria-label="편집할 덱 슬롯">
                {slots.map((id, index) => <button key={index} className={`deck-slot${index === selectedSlot ? ' is-selected' : ''}`}
                  type="button" role="radio" aria-checked={index === selectedSlot} aria-label={`덱 ${index + 1}번 카드 ${cardName(id)}`}
                  tabIndex={index === selectedSlot ? 0 : -1} disabled={saving}
                  onClick={() => { uiToggle(); setSelectedSlot(index); }}
                  onKeyDown={event => {
                    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[event.key];
                    if (step === undefined) return;
                    event.preventDefault();
                    const next = (index + step + slots.length) % slots.length;
                    setSelectedSlot(next);
                    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
                  }}>
                  <span className="deck-slot-index">{index + 1}</span><CardFace id={id} card={catalog[id]} />
                </button>)}
              </div>
              <p className="deck-summary">합계 코스트 <b>{totalCost}</b></p>
            </section>
            <section className="deck-library" aria-label="카드 목록">
              <div className="deck-section-head"><h2>카드 목록</h2><span>{cardIds.length}</span></div>
              <div className="deck-filters" aria-label="카드 종류">
                {(['ALL', 'MOVE', 'ATTACK'] as const).map(type => <button type="button" key={type} aria-pressed={filter === type} onClick={() => { uiToggle(); setFilter(type); }}>{type === 'ALL' ? '전체' : type === 'MOVE' ? '이동' : '공격'}</button>)}
              </div>
              <div className="deck-library-grid">
                {cardIds.filter(id => filter === 'ALL' || catalog[id].type === filter).map(id => <button type="button" key={id}
                  className="deck-library-card" aria-label={`${cardName(id)} 넣기`} disabled={saving}
                  onClick={() => changeSlot(selectedSlot, id)}><CardFace id={id} card={catalog[id]} /></button>)}
              </div>
            </section>
          </div>
          <div className="deck-actions">
            <span className="deck-dirty" role="status">{dirty && !saveMessage ? '저장되지 않은 변경사항' : ''}</span>
            <button className="deck-save" type="button" onClick={handleSave} disabled={saving || !dirty}>{saving ? '저장 중…' : '덱 저장'}</button>
            <p className={`deck-save-message${saveFailed ? ' is-error' : ''}`} role={saveFailed ? 'alert' : 'status'}>{saveMessage}</p>
          </div>
        </>
      )}
    </main>
  );
}
