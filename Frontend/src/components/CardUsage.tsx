import { CARD_RULES, cardDescription, moveRange, allowsMoveLanding, movePaintPoints } from '../game/cardRules';
import { ATTACK_RANGE } from '../game/roomView';

export default function CardUsage({ id }: { id: string }) {
  const moving = id.startsWith('move_');
  const range = moving ? moveRange(id) : (ATTACK_RANGE[id] ?? 1);
  const rule = CARD_RULES[id];
  const offsets = rule?.offsets ?? (id === 'attack_bomb'
    ? Array.from({ length: 9 }, (_, i) => [i % 3 - 1, Math.floor(i / 3) - 1])
    : [[0, 0]]);
  const landingX = rule?.shape === 'diagonal' ? range / 2 : rule?.shape === 'bend' ? range - 1 : range;
  const landingY = moving ? range - landingX : 0;
  const samplePath = rule?.method === 'leap' ? [{x:landingX,y:landingY}]
    : rule?.method === 'direct' && rule?.shape === 'diagonal'
      ? Array.from({length:landingX},(_,i)=>({x:i+1,y:i+1}))
      : Array.from({length:range},(_,i)=>({x:Math.min(i+1,landingX),y:Math.max(0,i+1-landingX)}));
  const painted = new Set(moving
    ? movePaintPoints(id,{x:0,y:0},samplePath).map(({x,y})=>`${x},${y}` )
    : offsets.map(([x, y]) => `${range + x},${y}`));
  const tiles = [
    ...Array.from(painted, key => key.split(',').map(Number)),
    [-range, -range], [range, range],
  ];
  const minX = Math.min(...tiles.map(([x]) => x));
  const maxX = Math.max(...tiles.map(([x]) => x));
  const minY = Math.min(...tiles.map(([, y]) => y));
  const maxY = Math.max(...tiles.map(([, y]) => y));
  const width = maxX - minX + 1;
  const height = maxY - minY + 1;
  return <figure className="card-usage">
    <svg viewBox={`0 0 ${width * 20} ${height * 20}`} role="img" aria-label={cardDescription(id)}>
      {Array.from({ length: width * height }, (_, index) => {
        const x = minX + index % width, y = minY + Math.floor(index / width);
        const distance = Math.abs(x) + Math.abs(y);
        const inRange = moving ? allowsMoveLanding(id,x,y) : distance <= range && (id !== 'attack_slash' || distance > 0);
        const tileClass = painted.has(`${x},${y}`) ? 'is-painted' : inRange ? 'is-range' : 'is-outside';
        return <rect key={index} className={tileClass} x={(x - minX) * 20 + 1} y={(y - minY) * 20 + 1} width="18" height="18" rx="1" />;
      })}
      <circle className="usage-origin" cx={-minX * 20 + 10} cy={-minY * 20 + 10} r="4" />
      <circle className="usage-target" cx={(landingX - minX) * 20 + 10} cy={(landingY - minY) * 20 + 10} r="6" />
    </svg>
    <figcaption>
      <span><i className="usage-origin" />내 위치</span>
      <span><i className="is-range" />{moving ? '이동 가능' : '조준 가능'}</span>
      <span><i className="is-painted" />{moving ? '이동·채색 예시' : '공격·채색 예시'}</span>
      <span><i className="usage-target" />선택한 칸</span>
    </figcaption>
  </figure>;
}
