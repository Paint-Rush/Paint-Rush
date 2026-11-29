import catalog from './cardCatalog.json';
import type {Point,TileMap} from './model';
interface CardRule {
 card_id:string;
 type:'MOVE'|'ATTACK';
 range:number;
 cost:number;
 name:string;
 description:string;
 shape?:string;
 method?:'walk'|'direct'|'leap';
 paint?:string;
 offsets?:number[][];
 damage?:number;
}
export const CARD_RULES:Record<string,CardRule>=Object.fromEntries(
 (catalog as CardRule[]).map(row=>[row.card_id,row]),
);
export function moveRange(id?:string) {
 return id === 'move_jump' ? 2 : id ? CARD_RULES[id]?.range ?? 1 : 1;
}
export function allowsMoveLanding(id:string|undefined, dx:number, dy:number) {
 dx=Math.abs(dx);dy=Math.abs(dy);
 const distance=dx+dy, range=moveRange(id);
 if (!distance || distance>range) return false;
 switch(id ? CARD_RULES[id]?.shape : undefined) {
  case 'axis': return dx===0||dy===0;
  case 'diagonal': return dx===dy;
  case 'bend': return dx>0&&dy>0;
  case 'edge': return distance===range;
  case 'outer': return distance>=Math.max(2,range-1);
  default: return true;
 }
}

export function cardArea(map:TileMap,origin:Point,target:Point,id:string):Point[]{
 const rule=CARD_RULES[id];if(!rule?.offsets)return [target];
 const dx=target.x-origin.x,dy=target.y-origin.y;
 const turns=Math.abs(dx)>=Math.abs(dy)?(dx>=0?0:2):(dy>=0?1:3);
 return rule.offsets.map(([a,b])=>{let x=a,y=b;for(let i=0;i<turns;i++)[x,y]=[-y,x];return{x:target.x+x,y:target.y+y};}).filter(p=>p.x>=0&&p.y>=0&&p.x<map.width&&p.y<map.height);
}
export function cardDescription(id:string){return CARD_RULES[id]?.description??({move_dash:'인접한 타일로 1칸 이동·경로 채색',move_jump:'최단 경로를 따라 최대 2칸 이동·경로 채색',attack_slash:'인접 1칸 채색·피해 1',attack_bomb:'거리 3 이내 3×3 범위 채색·피해 1'}[id]??'');}


export function movePaintPoints(id:string, origin:Point, path:Point[]):Point[] {
 const target=path.at(-1);
 if(!target)return [];
 const mode=CARD_RULES[id]?.paint;
 let points=path;
 if(mode==='landing')points=[target];
 if(mode==='departure')points=[origin];
 if(mode==='ends')points=[origin,target];
 if(mode==='even')points=[...path.filter((_,i)=>i%2===1),target];
 if(mode==='origin'||mode==='stamp'){
  const {x,y}=mode==='origin'?origin:target;
  points=[target,{x,y},{x:x+1,y},{x:x-1,y},{x,y:y+1},{x,y:y-1}];
 }
 return [...new Map(points.map(point=>[`${point.x},${point.y}`,point])).values()];
}
