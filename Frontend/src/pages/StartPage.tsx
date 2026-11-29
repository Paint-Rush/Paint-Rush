import { useEffect, useRef, useState, type CSSProperties } from 'react';
import * as sfx from '../game/sfx';
import LiquidPaintFrame from './LiquidPaintFrame';
import '../styles/start.css';

// Background planes, then four independently animated character cutouts.
const PLANES = [
  { id: 'sky', src: 'background.png', weight: 0.32, duration: 22, drift: 0.95 },
  { id: 'city', src: 'background.png', weight: 0.65, duration: 18, drift: 0.85 },
  { id: 'arena', src: 'background.png', weight: 1.25, duration: 16, drift: 0.75 },
  { id: 'lens-upper', src: '../main-screen-v4.png', weight: 1.9, duration: 12, drift: 1.2 },
  { id: 'lens-lower', src: '../main-screen-v4.png', weight: 2.8, duration: 10, drift: 1.5 },
] as const;
const CHARACTERS = [
  { id: 'yellow', weight: 1.05, duration: 5.8, drift: 2.15, tilt: 1.1 },
  { id: 'green', weight: 1.45, duration: 7.1, drift: 1.1, tilt: 0.65 },
  { id: 'red', weight: 2.15, duration: 6.4, drift: 1.55, tilt: 0.85 },
  { id: 'blue', weight: 2.65, duration: 5.3, drift: 1.8, tilt: 1 },
] as const;

function motionStyle(weight: number, duration: number, drift: number, index: number, tilt = 0): CSSProperties {
  return { '--depth': weight, '--duration': `${duration}s`, '--drift': `${drift}%`,
    '--delay': `${-index * 1.7}s`, '--tilt': `${tilt}deg` } as CSSProperties;
}

export default function StartPage({ onStart }: { onStart: () => void }) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const [layersFailed, setLayersFailed] = useState(false);
  const [layersReady, setLayersReady] = useState(false);
  const loadedLayers = useRef(new Set<string>());
  const markLoaded = (id: string) => {
    loadedLayers.current.add(id);
    if (loadedLayers.current.size === PLANES.length + CHARACTERS.length) setLayersReady(true);
  };

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };
    let frame = 0;
    let previous = 0;
    const requestTick = () => {
      if (!frame && !preference.matches && document.documentElement.dataset.motion !== 'reduced' && !document.hidden) {
        previous = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };
    const reset = () => { target.x = 0; target.y = 0; requestTick(); };
    const pointer = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      target.x = Math.max(-1, Math.min(1, event.clientX / innerWidth * 2 - 1));
      target.y = Math.max(-1, Math.min(1, event.clientY / innerHeight * 2 - 1));
      requestTick();
    };
    const tick = (now: number) => {
      frame = 0;
      const easing = 1 - Math.exp(-Math.min(now - previous, 50) / 130);
      previous = now;
      current.x += (target.x - current.x) * easing;
      current.y += (target.y - current.y) * easing;
      scene.style.setProperty('--pointer-x', `${(current.x * 1.15).toFixed(4)}%`);
      scene.style.setProperty('--pointer-y', `${(current.y * 0.85).toFixed(4)}%`);
      if (Math.abs(target.x - current.x) + Math.abs(target.y - current.y) > 0.001) {
        frame = requestAnimationFrame(tick);
      }
    };
    const sync = () => {
      scene.dataset.suspended = String(document.hidden);
      cancelAnimationFrame(frame);
      frame = 0;
      target.x = target.y = 0;
      scene.style.setProperty('--pointer-x', '0%');
      scene.style.setProperty('--pointer-y', '0%');
      current.x = current.y = 0;
    };
    window.addEventListener('pointermove', pointer, { passive: true });
    document.documentElement.addEventListener('pointerleave', reset);
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', sync);
    preference.addEventListener('change', sync);
    window.addEventListener('paint-rush-preferences', sync);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', pointer);
      document.documentElement.removeEventListener('pointerleave', reset);
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', sync);
      preference.removeEventListener('change', sync);
      window.removeEventListener('paint-rush-preferences', sync);
    };
  }, []);

  function start() {
    sfx.unlockAudio();
    sfx.gameStart();
    onStart();
  }

  return (
    <main className={`start-page${layersFailed ? ' has-layer-error' : ''}${layersReady ? ' is-layers-ready' : ''}`} aria-label="Paint Rush 시작 화면">
      <div className="start-scene" ref={sceneRef}>
        <img className="start-artwork" src="art/main-screen-v4.png" alt="" draggable={false} />
        <div className="start-living-art" aria-hidden="true">
          {PLANES.map((layer, index) => (
            <div key={layer.id} className={`start-depth-plane plane-${layer.id}`} data-depth={layer.weight}
              style={motionStyle(layer.weight, layer.duration, layer.drift, index)}>
              <img className="start-plane-image" src={`art/start-layers/${layer.src}`} alt="" draggable={false} onLoad={() => markLoaded(layer.id)} onError={() => setLayersFailed(true)} />
            </div>
          ))}
          <div className="start-twilight" />
          {CHARACTERS.map((character, index) => (
            <div key={character.id} className={`start-character character-${character.id}`} data-depth={character.weight}
              style={motionStyle(character.weight, character.duration, character.drift, index + 7, character.tilt)}>
              <img className="start-character-image" src={`art/start-layers/${character.id}.png`} alt="" draggable={false} onLoad={() => markLoaded(character.id)} onError={() => setLayersFailed(true)} />
            </div>
          ))}
        </div>
      </div>
      <LiquidPaintFrame />
      <h1 className="start-title tx-depth" style={{ '--tx-depth': 1.3 } as CSSProperties}>
        <img className="start-logo" src="art/paint-rush-logo-v2.png" alt="Paint Rush" draggable={false} />
      </h1>
      <div className="start-action tx-depth" style={{ '--tx-depth': 1.8 } as CSSProperties}>
        <button className="start-button" type="button" onClick={start}>
          <span>START</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
        </button>
      </div>
    </main>
  );
}
