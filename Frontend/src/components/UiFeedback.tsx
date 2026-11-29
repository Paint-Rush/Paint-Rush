import {sfxSequence,uiClick,uiClose,uiError,uiOpen,uiToggle} from '../game/sfx';
import { useEffect } from 'react';

/** Visual and audio feedback. Never intercepts input or changes gameplay state. */
export default function UiFeedback() {
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const animations = new Set<Animation>();
    const animate = (element: Element, frames: Keyframe[], duration: number) => {
      if (preference.matches || document.documentElement.dataset.motion === 'reduced' || document.hidden) return;
      const animation = element.animate(frames, { duration, easing: 'cubic-bezier(.16,1,.3,1)' });
      animations.add(animation);
      animation.finished.then(() => animations.delete(animation), () => animations.delete(animation));
    };
    const beforeClick = new WeakMap<Event, number>();
    const capture = (event: Event) => beforeClick.set(event,sfxSequence());
    const click = (event: MouseEvent) => {
      const button = (event.target as Element | null)?.closest<HTMLElement>('button,[role="button"],input[type="button"],input[type="submit"]');
      if (!button || (button instanceof HTMLButtonElement && button.disabled)) return;
      if(sfxSequence()===beforeClick.get(event)){
        const label=(button.getAttribute('aria-label')??button.textContent??'').trim();
        if(button.getAttribute('aria-disabled')==='true')uiError();
        else if (/닫기|취소|뒤로|로비로|로그아웃|처음으로|^←|HOME/i.test(label)) uiClose();
        else if (button.matches('[aria-pressed],[role="radio"],[role="tab"],.deck-slot,.deck-library-card,.deck-presets button')) uiToggle();
        else if (button.matches('[type="submit"]') || /확정|저장|시작|로그인|구매|입장|재접속|다시 시도/.test(label)) uiOpen();
        else uiClick();
      }
      animate(button, [{ filter: 'brightness(1.6)' }, { filter: 'brightness(1)' }], 260);
    };
    const values = new WeakMap<Element, string>();
    const selector = '.lobby-coin,.battle-cost b,.coverage-labels span,.match-ready-count,.match-reward-line strong,.match-rank-change';
    const sample = () => document.querySelectorAll(selector).forEach(element => {
      const value = element.textContent ?? '';
      if (values.has(element) && values.get(element) !== value) {
        animate(element, [{ opacity: .5, filter: 'brightness(1.8)' }, { opacity: 1, filter: 'brightness(1)' }], 330);
      }
      values.set(element, value);
    });
    const observer = new MutationObserver(sample);
    observer.observe(document.getElementById('root') ?? document.body, { childList: true, characterData: true, subtree: true });
    sample();
    const stop = () => { if (document.hidden || preference.matches || document.documentElement.dataset.motion === 'reduced') { animations.forEach(animation => animation.cancel()); animations.clear(); } };
    const change=(event:Event)=>{if(event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement&&event.target.type==='checkbox')uiToggle();};
    document.addEventListener('change',change);
    document.addEventListener('click', capture, true);
    window.addEventListener('click', click);
    document.addEventListener('visibilitychange', stop);
    preference.addEventListener('change', stop);
    window.addEventListener('paint-rush-preferences', stop);
    return () => {
      observer.disconnect();
      document.removeEventListener('change',change);
      document.removeEventListener('click', capture, true);
      window.removeEventListener('click', click);
      document.removeEventListener('visibilitychange', stop);
      preference.removeEventListener('change', stop);
      window.removeEventListener('paint-rush-preferences', stop);
      animations.forEach(animation => animation.cancel());
    };
  }, []);
  return null;
}
