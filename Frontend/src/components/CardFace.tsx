import { cardName, type ServerCard } from '../services/cards';
import CardArtwork from './CardArtwork';

const SHAPES: Record<string, string> = {
  move_dash: 'M8 32h44M36 16l16 16-16 16M9 19h17M9 45h17',
  move_jump: 'M12 45V31a20 20 0 0 1 40 0v14M40 33l12 12 10-12M8 54h18',
  attack_slash: 'm15 49 34-34M18 15l31 34M9 34l8-3M34 9l-3 8M47 47l8 8',
  attack_bomb: 'M46 18a20 20 0 1 1-14-6M34 12l7-7 10 2M48 16l8-4M53 24h8',
};

export function CardGlyph({ id }: { id: string }) {
  return <svg className="ui-card-symbol" viewBox="0 0 64 64" aria-hidden="true"><path d={SHAPES[id] ?? SHAPES.move_dash} /></svg>;
}

export default function CardFace({ id, card }: { id: string; card?: ServerCard }) {
  return <span className={`ui-card-face is-${!card ? 'unknown' : card.type === 'ATTACK' ? 'attack' : 'move'}`}>
    <span className="ui-card-top"><span>{!card ? '정보 없음' : card.type === 'ATTACK' ? '공격' : '이동'}</span><b aria-label={card ? `코스트 ${card.cost}` : '코스트 정보 없음'}>{card?.cost ?? '—'}</b></span>
    <CardArtwork id={id} cost={card?.cost}/>
    <strong className="ui-card-name">{cardName(id)}</strong>
  </span>;
}
