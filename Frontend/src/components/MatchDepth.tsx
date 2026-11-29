import {useRef,useEffect} from 'react';

const layers = [0.15, 0.3, 0.48, 0.65, 0.85, 1.1, 1.4];
export default function MatchDepth() {
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const scene=ref.current?.closest<HTMLElement>('.match-art');
    if(!scene)return;
    const move=(event:PointerEvent)=>{
      const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.motion==='reduced';
      if(reduced||event.pointerType==='touch'){reset();return;}
      const rect=scene.getBoundingClientRect();
      scene.style.setProperty('--mx',`${((event.clientX-rect.left)/rect.width-.5)*30}px`);
      scene.style.setProperty('--my',`${((event.clientY-rect.top)/rect.height-.5)*24}px`);
    };
    const reset=()=>{scene.style.setProperty('--mx','0px');scene.style.setProperty('--my','0px');};
    scene.addEventListener('pointermove',move,{passive:true});
    scene.addEventListener('pointerleave',reset);
    return ()=>{scene.removeEventListener('pointermove',move);scene.removeEventListener('pointerleave',reset);reset();};
  },[]);
  return <div ref={ref} className="match-depth" aria-hidden="true">{layers.map((depth,index)=>
    <i key={depth} className={`match-depth-${index}`} style={{'--weight':depth} as React.CSSProperties}/>
  )}</div>;
}
