import {Graphics} from 'pixi.js';

type Point = {x:number;y:number};
export interface PaintBurst extends Point {
  color:string;
  character:string;
  targets:Point[];
  age:number;
  seed:number;
}

const TAU=Math.PI*2;
const INK: Readonly<Record<string,string>> = {
  character_01:'#43dfff',
  character_02:'#ff513f',
  character_03:'#9aff72',
  character_04:'#ffd65a',
};

/** Use the authoritative cast center and affected tiles, while keeping hit logic on the server. */
export function drawPaintBursts(g:Graphics,bursts:PaintBurst[],reduced:boolean) {
  g.clear();
  for(const b of bursts){
    const {x,y}=b;
    const t=Math.min(1,b.age/(reduced?.4:1.6));
    const fade=1-t;
    const ease=1-fade**3;
    const color=INK[b.character]??b.color;
    if(reduced){
      g.circle(x,y,38).stroke({color,width:4,alpha:fade*.8});
      continue;
    }
    switch(b.character){
      case 'character_01': {
        const rays=new Map<number,number>();
        for(const point of b.targets){
          const distance=Math.hypot(point.x-x,point.y-y);
          if(!distance)continue;
          const angle=Math.atan2(point.y-y,point.x-x);
          rays.set(angle,Math.max(distance,rays.get(angle)??0));
        }
        if(!rays.size)for(let i=0;i<8;i++)rays.set(i*TAU/8,144);
        for(const [angle,distance] of rays){
          const c=Math.cos(angle),s=Math.sin(angle),reach=distance*ease;
          g.moveTo(x,y).quadraticCurveTo(x+c*reach*.5-s*24*fade,y+s*reach*.5+c*24*fade,x+c*reach,y+s*reach)
            .stroke({color,width:2+15*fade,alpha:fade*.8});
          for(let i=0;i<4;i++){
            const along=reach*(.58+i*.13),offset=14*Math.sin(i+t*8)*fade;
            g.circle(x+c*along-s*offset,y+s*along+c*offset,(6-i)*fade)
              .fill({color:i%2?'#e9fcff':color,alpha:fade});
          }
        }
        g.circle(x,y,12+ease*53).stroke({color:'#e9fcff',width:3,alpha:fade*.8});
        break;
      }
      case 'character_02': {
        const reach=22+148*ease;
        for(let i=0;i<3;i++)g.circle(x,y,reach*(1-i*.27))
          .stroke({color:i===1?'#fff2b0':color,width:2+fade*(8-i*2),alpha:fade*.82});
        for(let i=0;i<18;i++){
          const a=i*TAU/18+b.seed*.13,c=Math.cos(a),s=Math.sin(a),r=reach*(.66+i%4*.12);
          g.moveTo(x+c*r*.36,y+s*r*.36).lineTo(x+c*r*.63-s*9,y+s*r*.63+c*9)
            .lineTo(x+c*r,y+s*r).stroke({color:i%3?'#ff9e53':'#fff2b0',width:1+3*fade,alpha:fade});
        }
        break;
      }
      case 'character_03': {
        const tip=b.targets.reduce((far,point)=>
          Math.hypot(point.x-x,point.y-y)>Math.hypot(far.x-x,far.y-y)?point:far,{x,y});
        const dx=tip.x-x,dy=tip.y-y;
        if(dx||dy){
          g.moveTo(x,y).lineTo(x+dx*ease,y+dy*ease).stroke({color,width:12+23*fade,alpha:fade*.5});
          g.moveTo(x,y).lineTo(x+dx*ease,y+dy*ease).stroke({color:'#eaffc7',width:3,alpha:fade});
          for(const point of b.targets){
            if(Math.hypot(point.x-x,point.y-y)>Math.hypot(dx,dy)*ease)continue;
            g.roundRect(point.x-18,point.y-18,36,36,5).stroke({color,width:2,alpha:fade*.7});
          }
        }
        const r=25+30*ease;
        g.poly([x,y-r,x+r*.8,y-r*.52,x+r*.65,y+r*.47,x,y+r,x-r*.65,y+r*.47,x-r*.8,y-r*.52])
          .fill({color,alpha:fade*.13}).stroke({color:'#eaffc7',width:4,alpha:fade});
        break;
      }
      case 'character_04': {
        const targets=b.targets.length?b.targets:[b];
        for(const point of targets){
          const px=x+(point.x-x)*ease,py=y+(point.y-y)*ease;
          const r=7+33*ease;
          g.circle(px,py,r).stroke({color,width:2,alpha:fade});
          for(let i=0;i<6;i++){
            const a=i*TAU/6+t*.8;
            g.ellipse(px+Math.cos(a)*r,py+Math.sin(a)*r,8*fade,5*fade)
              .fill({color:i%2?'#fff3c9':color,alpha:fade});
          }
          g.poly([px,py-11,px+8,py,px,py+11,px-8,py]).fill({color:'#fff3c9',alpha:fade});
        }
        break;
      }
      default:
        g.circle(x,y,18+105*ease).stroke({color,width:4,alpha:fade});
    }
  }
}

export function drawCombatHearts(g:Graphics,x:number,y:number,hp:number,maxHp:number,alpha:number){
  const n=Math.min(8,maxHp),width=n*12+12;
  g.roundRect(x-width/2,y-8,width,20,6).fill({color:'#102633',alpha:alpha*.92})
    .stroke({color:'#fff4d7',width:1,alpha:alpha*.65});
  for(let i=0;i<n;i++){
    const hx=x-n*6+i*12+6,hy=y;
    g.moveTo(hx,hy+7).bezierCurveTo(hx-10,hy+1,hx-5,hy-7,hx,hy-2)
      .bezierCurveTo(hx+5,hy-7,hx+10,hy+1,hx,hy+7).closePath()
      .fill({color:i<hp?'#ff687b':'#536878',alpha})
      .stroke({color:i<hp?'#ffe0ce':'#a2b5bf',width:.7,alpha});
  }
}
