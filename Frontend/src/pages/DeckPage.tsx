import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { AuthToken } from '../services/auth';
import { cardName, loadCards, type CardCatalog } from '../services/cards';
import { loadDeck, saveDeck } from '../services/decks';
import { uiClick, uiError, uiOpen, uiToggle } from '../game/sfx';
import CardFace from '../components/CardFace';
import CardUsage from '../components/CardUsage';
import {cardDescription} from '../game/cardRules';
import { loadInventory } from '../services/hub';
import '../styles/deck.css';

interface DeckPageProps {
  token: AuthToken;
  onBack: () => void;
  api?: { cards: typeof loadCards; load: typeof loadDeck; save: typeof saveDeck; inventory?: typeof loadInventory };
}

type Status = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready' };

const DECK_PRESETS = [
  { name: '기동', ids: ['move_dash','move_jump','move_jump','attack_slash','attack_domino_ink','attack_lane_ink'] },
  { name: '타격', ids: ['move_dash','move_jump','attack_slash','attack_cross_strike','attack_arrow_pierce','attack_bomb'] },
];

const DEFAULT_API = { cards: loadCards, load: loadDeck, save: saveDeck, inventory: loadInventory };

export default function DeckPage({ token, onBack, api = DEFAULT_API }: DeckPageProps) {
  const [catalog, setCatalog] = useState<CardCatalog | null>(null);
  const [slots, setSlots] = useState<string[] | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [saveMessage, setSaveMessage] = useState('');
  const [reload, setReload] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState(0);
  const [replaceId, setReplaceId] = useState<string | null>(null);
  const slotsRef = useRef<HTMLDivElement>(null);
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null);
  const heldCard = useRef<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'MOVE' | 'ATTACK'>('ALL');
  const [query,setQuery]=useState('');
  const [savedSlots, setSavedSlots] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [inventory, setInventory] = useState<Record<string, number> | null>(null);

  useEffect(() => {
    let isCurrent = true;
    setStatus({ kind: 'loading' });
    setSaveMessage('');
    Promise.all([api.cards(), api.load(token), api.inventory?.(token) ?? Promise.resolve(null)])
      .then(([cards, deck, owned]) => {
        if (!isCurrent) return;
        setCatalog(cards);
        setInventory(owned?.cards ?? null);
        setSlots(deck);
        setSavedSlots(deck);
        setSelectedSlot(0);
        setPreviewId(null);
        setReplaceId(null);
        setStatus({ kind: 'ready' });
      })
      .catch((reason) => {
        if (!isCurrent) return;
        setStatus({ kind: 'error', message: reason instanceof Error ? reason.message : '덱을 불러오지 못했습니다.' });
      });
    return () => { isCurrent = false; };
  }, [token, reload]);

  function cancelHold() {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  }

  useEffect(() => {
    return cancelHold;
  }, []);

  function startHold(event: PointerEvent<HTMLButtonElement>, id: string) {
    if (event.button !== 0 || !event.isPrimary || saving) return;
    cancelHold();
    heldCard.current = null;
    hold.current = { x: event.clientX, y: event.clientY, timer: window.setTimeout(() => {
      hold.current = null;
      heldCard.current = id;
      setPreviewId(id);
      setReplaceId(id);
      uiOpen();
    }, 470) };
  }

  function finishHold() {
    cancelHold();
    if (!heldCard.current) return;
    // Wait until the browser dispatches the release click at its original position.
    window.setTimeout(() => {
      slotsRef.current?.scrollIntoView({ block: 'nearest' });
      slotsRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
    }, 100);
  }

  function canPlace(id: string, index: number) {
    return slots?.[index] !== id &&
      (inventory === null || (slots?.filter((value, slot) => value === id && slot !== index).length ?? 0) < (inventory[id] ?? 0));
  }

  function changeSlot(index: number, cardId: string) {
    if (!canPlace(cardId, index)) return;
    setReplaceId(null);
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

  const cardIds = catalog ? Object.keys(catalog).filter(id => inventory === null || (inventory[id] ?? 0) > 0) : [];
  const normalizedQuery = query.trim().toLowerCase();
  const visibleIds = cardIds.filter(id => (filter === 'ALL' || catalog?.[id].type === filter) &&
    `${cardName(id)} ${cardDescription(id)}`.toLowerCase().includes(normalizedQuery));
  const totalCost = slots && catalog ? slots.reduce((sum, id) => sum + (catalog[id]?.cost ?? 0), 0) : 0;
  const selectedId = previewId ?? slots?.[selectedSlot];
  const canEquip = selectedId && canPlace(selectedId, selectedSlot);
  const dirty = JSON.stringify(slots) !== JSON.stringify(savedSlots);

  return (
    <main className="deck-page" onKeyDown={event => { if (event.key === 'Escape') setReplaceId(null); }}>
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
          <div className="deck-scroll"><div className="deck-workspace">
            <div className="deck-collection">
            <section className="deck-current" aria-label="현재 덱">
              <div className="deck-section-head"><h2>내 덱</h2><span>{slots.length} / 6</span></div>
              <div className="deck-presets" aria-label="추천 덱">{DECK_PRESETS.map(({name,ids}, index)=>{
                const available=ids.every(id=>catalog[id]&&(!inventory||ids.filter(value=>value===id).length<=(inventory[id]??0)));
                return <button type="button" data-preset={index} key={name} disabled={!available||saving} onClick={()=>{setSlots([...ids]);setReplaceId(null);setPreviewId(null);setSaveMessage('');setSaveFailed(false);uiToggle();}}><i aria-hidden="true"/>{name}</button>;
              })}</div>
              {replaceId && <div className="deck-replace" role="status">
                <span>{cardName(replaceId)} 카드로 교체할 슬롯을 선택하세요.</span>
                <button type="button" onClick={() => setReplaceId(null)}>취소</button>
              </div>}
              <div className="deck-slots" ref={slotsRef} role="radiogroup" aria-label="편집할 덱 슬롯">
                {slots.map((id, index) => <button key={index} className={`deck-slot${index === selectedSlot ? ' is-selected' : ''}`}
                  type="button" role="radio" aria-checked={index === selectedSlot} aria-label={`덱 ${index + 1}번 카드 ${cardName(id)}`}
                  tabIndex={index === selectedSlot ? 0 : -1} disabled={saving}
                  aria-disabled={!!replaceId && !canPlace(replaceId, index)}
                  onClick={() => {
                    if (replaceId) {
                      if (canPlace(replaceId, index)) {
                        changeSlot(index, replaceId);
                        setSelectedSlot(index);
                      }
                      return;
                    }
                    uiToggle();
                    setSelectedSlot(index);
                    setPreviewId(null);
                  }}
                  onKeyDown={event => {
                    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[event.key];
                    if (step === undefined) return;
                    event.preventDefault();
                    const next = (index + step + slots.length) % slots.length;
                    setSelectedSlot(next);
                    setPreviewId(null);
                    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
                  }}>
                  <span className="deck-slot-index">{index + 1}</span><CardFace id={id} card={catalog[id]} />
                </button>)}
              </div>
              <p className="deck-summary">합계 코스트 <b>{totalCost}</b></p>
            </section>
            <section className="deck-library" aria-label="카드 목록">
              <div className="deck-section-head"><h2>보유 카드</h2><span>{cardIds.length}</span></div>
              <input className="deck-search" type="search" aria-label="카드 검색" placeholder="이름·범위·효과 검색" value={query} onChange={event=>setQuery(event.target.value)}/>
              <div className="deck-filters" aria-label="카드 종류">
                {(['ALL', 'MOVE', 'ATTACK'] as const).map(type => <button type="button" key={type} aria-pressed={filter === type} onClick={() => { uiToggle(); setFilter(type); }}>{type === 'ALL' ? '전체' : type === 'MOVE' ? '이동' : '공격'}</button>)}
              </div>
              <p className="deck-gesture-hint">보유 카드를 길게 누른 뒤 교체할 슬롯을 선택하세요.</p>
              <div className="deck-library-grid">
                {visibleIds.map(id => <button type="button" key={id} className="deck-library-card"
                  aria-label={cardName(id)} aria-pressed={selectedId === id}
                  onPointerDown={event => startHold(event, id)}
                  onPointerUp={finishHold} onPointerLeave={cancelHold} onPointerCancel={cancelHold}
                  onPointerMove={event => {
                    const start = hold.current;
                    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) cancelHold();
                  }}
                  onContextMenu={event => event.preventDefault()}
                  onClick={() => {
                    if (heldCard.current === id) { heldCard.current = null; return; }
                    uiToggle();
                    setReplaceId(null);
                    setPreviewId(id);
                  }}>
                  <CardFace id={id} card={catalog[id]} />
                  {inventory && <span className="deck-owned">덱 {slots.filter(cid => cid === id).length} / 보유 {inventory[id]}</span>}
                </button>)}
                {visibleIds.length === 0 && <p className="deck-empty">조건에 맞는 보유 카드가 없습니다.</p>}
              </div>
            </section>
            </div>
            <aside className="deck-detail tx-depth" style={{ '--tx-depth': 1.6 } as CSSProperties} aria-label="선택한 카드 상세">
              {selectedId && <div key={`${selectedSlot}-${selectedId}`} className="deck-detail-card"><CardFace id={selectedId} card={catalog[selectedId]} /></div>}
              <h2>{selectedId ? cardName(selectedId) : '카드 선택'}</h2>
              <p>{selectedId ? cardDescription(selectedId) : '카드를 선택하세요.'}</p>
              {selectedId && <CardUsage id={selectedId} />}
              <span className="deck-slot-status">선택한 슬롯 {selectedSlot + 1}</span>
              <button type="button" className="deck-equip" disabled={saving || !canEquip} onClick={() => selectedId && changeSlot(selectedSlot, selectedId)}>선택 슬롯에 넣기</button>
            </aside>
          </div>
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
