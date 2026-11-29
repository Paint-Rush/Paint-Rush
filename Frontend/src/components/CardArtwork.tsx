import {cardName} from '../services/cards';
import {CARD_RULES} from '../game/cardRules';
export default function CardArtwork({id,cost}:{id:string;cost?:number}){
 const rule=CARD_RULES[id],move=id.startsWith('move_');
 const color = move ? '#005bc9' : '#ac1c35';
 const edge = move ? '#008eff' : '#f43747';
 const paper = move ? '#def4ff' : '#fff0e4';
 const points=rule?.offsets??(id==='attack_bomb'?[[-1,-1],[0,-1],[1,-1],[-1,0],[0,0],[1,0],[-1,1],[0,1],[1,1]]:id==='attack_slash'?[[0,0]]:id==='move_jump'?[[0,-2],[0,0],[0,2]]:[[0,-1],[0,0],[0,1]]);
 const pattern = Array.from(id).reduce((hash, char) => (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0, 0);
 const movementIcon = ({
  any:'M33 75h32m-8-8 8 8-8 8M50 57v36m-7-8 7 8 7-8',
  axis:'M30 75h39m-9-9 9 9-9 9M39 66l-9 9 9 9',
  diagonal:'M36 89l28-28m-11 0h11v11M36 78v11h11',
  bend:'M34 88V65h30m-9-9 9 9-9 9',
  edge:'M31 86l18-25 18 25M61 86h6v-7',
  outer:'M31 80c6-24 29-24 37-4m-10-3 10 3 3-10M33 87h25',
 } as Record<string,string>)[rule?.shape??''];
 const range = rule?.range ?? (id === 'attack_bomb' ? 3 : id === 'move_jump' ? 2 : 1);
 const sides = 3 + pattern % 6;
 const dial = Array.from({length: sides}, (_, index) => {
  const angle = index * Math.PI * 2 / sides + (pattern % 8) * Math.PI / 16;
  return `${50 + Math.cos(angle) * 33},${75 + Math.sin(angle) * 34}`;
 }).join(' ');
 const width = 4.4 + ((pattern >>> 8) % 4) * .45;
 const name=cardName(id),kind=move?'MOVE':'ATTACK';
 const value=cost??rule?.cost??({move_dash:2,move_jump:3,attack_slash:2,attack_bomb:7}[id]??2);
 return <svg className="card-composite" viewBox="0 0 100 150" preserveAspectRatio="none" aria-hidden="true" style={{color}}>
  <rect x="1.5" y="1.5" width="97" height="147" rx="5" fill={paper} stroke={edge} strokeWidth="3"/>
  <path d={move ? 'M2 2h34L18 11v9L2 35Zm96 146H64l18-9v-9l16-15Z' : 'M2 2h37L29 10l-9 1-3 13L2 39zm96 146H61l10-8 9-1 3-13 15-15Z'} fill={edge} />
  <path d={move ? 'M4 55l6-8v28l-6 9zm92 40-6 8V75l6-9z' : 'M4 47l7 6-7 13 6 8-6 13zm92 56-7-6 7-13-6-8 6-13z'} fill={edge} />
  <rect x="6" y="6" width="88" height="138" rx="2" fill="none" stroke="currentColor" strokeWidth="1.2"/>
  <path d="M9 26V9h17M74 9h17v17M91 124v17H74M26 141H9v-17" fill="none" stroke="currentColor" strokeWidth="2"/>
  <text x="50" y="20" textAnchor="middle" fill="#183d48" fontSize={name.length>11?7:9} fontWeight="700">{name}</text>
  <g transform="translate(100 150) rotate(180)"><text x="50" y="20" textAnchor="middle" fill="#183d48" fontSize={name.length>11?7:9} fontWeight="700">{name}</text></g>
  <text x="12" y="35" fill="currentColor" fontSize="11" fontWeight="700">{value}</text>
  <g transform="translate(100 150) rotate(180)"><text x="12" y="35" fill="currentColor" fontSize="11" fontWeight="700">{value}</text></g>
  <polygon points={dial} fill="none" stroke="currentColor" strokeWidth=".8"/>
  <polygon points={dial} transform="rotate(180 50 75)" fill="none" stroke="currentColor" strokeOpacity=".44" strokeWidth=".65"/>
  {Array.from({length:range}, (_, index) => <path key={index} d={`M11 ${48+index*5}h5M84 ${102-index*5}h5`} stroke="currentColor"/>) }
  <circle cx="50" cy="75" r="30" fill="none" stroke="currentColor" strokeWidth=".6" strokeDasharray="1 3"/>
  <path d="M26 49l7-7 7 7-7 7Zm34 52 7-7 7 7-7 7ZM26 101l7-7 7 7-7 7Zm34-52 7-7 7 7-7 7Z" fill="none" stroke="currentColor" strokeWidth=".8"/>
  <path d="M14 75h10m52 0h10M50 32v7m0 72v7" stroke="currentColor" strokeWidth="1.2"/>
  {movementIcon ? <path d={movementIcon} stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none"/> : points.map(([x,y],i)=><rect key={i} x={50-width/2+x*7} y={75-width/2+y*7} width={width} height={width} rx={pattern % 3 * .6} fill="currentColor" opacity={x===0&&y===0?1:.8}/>) }
  <path d="M18 46h8M22 42v8M74 104h8M78 100v8" stroke="currentColor" strokeWidth="1"/>
  <g transform="translate(100 150) rotate(180)"><text x="50" y="124" textAnchor="middle" fontSize="5.5" letterSpacing="1" fill="currentColor">{kind} · {move ? range : rule?.damage??1}</text></g>
  <text x="50" y="124" textAnchor="middle" fontSize="5.5" letterSpacing="1" fill="currentColor">{kind} · {move ? range : rule?.damage??1}</text>
 </svg>;
}
