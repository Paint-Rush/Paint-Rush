import {useEffect,useRef} from 'react';
import {getSfxVolume} from '../game/sfx';

export default function SceneAudio({track,muffled=false}:{track:string;muffled?:boolean}) {
  const filterRef=useRef<BiquadFilterNode|null>(null);
  const muffledRef=useRef(muffled);
  muffledRef.current=muffled;

  useEffect(()=>{
    const filter=filterRef.current;
    if(filter)filter.frequency.setTargetAtTime(muffled?1100:20000,filter.context.currentTime,.18);
  },[muffled]);

  useEffect(()=>{
    const audio=new Audio(`audio/music/${track}.mp3`);
    audio.loop=track!=='result';
    const page=document.documentElement;
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    const reacts=track==='menu'||track==='matching'||track==='result';
    let context:AudioContext|undefined, analyser:AnalyserNode|undefined;
    let frame=0, baseline=0, previous=0, lastBeat=-Infinity, pulse=0, tickAt=0;
    const spectrum=new Uint8Array(512);
    function draw(now:number){
      const dt=Math.min(100,now-tickAt||16);
      tickAt=now;
      const active=reacts&&context?.state==='running'&&analyser&&!audio.paused&&!audio.ended
        &&!document.hidden&&!motion.matches&&page.dataset.motion!=='reduced'&&audio.volume>0;
      if(active&&analyser&&context){
        analyser.getByteFrequencyData(spectrum);
        const hz=context.sampleRate/analyser.fftSize;
        const lo=Math.ceil(45/hz),hi=Math.floor(210/hz);
        let bass=0;
        for(let i=lo;i<=hi;i++)bass+=spectrum[i];
        bass/=Math.max(1,hi-lo+1);
        // Keep an adaptive floor so the pulse follows bass attacks in the recorded track.
        baseline+=(bass-baseline)*(1-Math.exp(-dt/360));
        if(bass>Math.max(45,baseline+7)&&bass-previous>2.4&&now-lastBeat>235){
          pulse=Math.min(1,.48+(bass-baseline)/48);
          lastBeat=now;
        }
        previous=bass;
        pulse*=Math.exp(-dt/155);
        page.style.setProperty('--music-pulse',pulse.toFixed(3));
      }else{
        pulse=baseline=previous=0;
        page.style.removeProperty('--music-pulse');
      }
      frame=requestAnimationFrame(draw);
    }
    function unlock(){
      if(!context&&window.AudioContext){
        context=new AudioContext();
        const source=context.createMediaElementSource(audio);
        analyser=context.createAnalyser();
        analyser.fftSize=1024;
        analyser.smoothingTimeConstant=.25;
        const filter=context.createBiquadFilter();
        filter.type='lowpass';
        filter.frequency.value=muffledRef.current?1100:20000;
        filter.Q.value=.55;
        filterRef.current=filter;
        source.connect(analyser).connect(filter).connect(context.destination);
      }
      if(context?.state==='suspended')void context.resume().catch(()=>{});
      sync();
    }
    function sync(){
      audio.volume=.42*getSfxVolume()/100;
      if(document.hidden||audio.volume===0)audio.pause();
      else if(context?.state==='running'||!window.AudioContext){
        if(!audio.ended&&audio.paused)void audio.play().catch(()=>{});
      }
    }
    // After the first gesture, subsequent tracks can start without a second click.
    let interacted=false;
    try{interacted=sessionStorage.getItem('paint-rush-audio-unlocked')==='1';}catch{}
    const gesture=()=>{
      try{sessionStorage.setItem('paint-rush-audio-unlocked','1');}catch{}
      unlock();
    };
    if(interacted)unlock();
    window.addEventListener('pointerdown',gesture);
    window.addEventListener('keydown',gesture);
    document.addEventListener('visibilitychange',sync);
    const timer=window.setInterval(sync,250);
    if(reacts)frame=requestAnimationFrame(draw);
    return ()=>{
      clearInterval(timer);cancelAnimationFrame(frame);
      page.style.removeProperty('--music-pulse');
      audio.pause();audio.removeAttribute('src');audio.load();
      filterRef.current=null;
      if(context)void context.close().catch(()=>{});
      window.removeEventListener('pointerdown',gesture);
      window.removeEventListener('keydown',gesture);
      document.removeEventListener('visibilitychange',sync);
    };
  },[track]);
  return null;
}
