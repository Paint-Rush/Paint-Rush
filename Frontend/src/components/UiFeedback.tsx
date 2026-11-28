import { useEffect } from 'react';

/** Visual feedback only. Never intercepts input or changes gameplay state. */
export default function UiFeedback() {
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const animations = new Set<Animation>();
    const animate = (element: Element, frames: Keyframe[], duration: number) => {
      if (preference.matches || document.hidden) return;
      const animation = element.animate(frames, { duration, easing: 'cubic-bezier(.16,1,.3,1)' });
      animations.add(animation);
      animation.finished.then(() => animations.delete(animation), () => animations.delete(animation));
    };
    const click = (event: MouseEvent) => {
      const button = (event.target as Element | null)?.closest<HTMLButtonElement>('button');
      if (!button || button.disabled) return;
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
    const stop = () => { if (document.hidden || preference.matches) { animations.forEach(animation => animation.cancel()); animations.clear(); } };
    document.addEventListener('click', click);
    document.addEventListener('visibilitychange', stop);
    preference.addEventListener('change', stop);
    return () => {
      observer.disconnect();
      document.removeEventListener('click', click);
      document.removeEventListener('visibilitychange', stop);
      preference.removeEventListener('change', stop);
      animations.forEach(animation => animation.cancel());
    };
  }, []);
  return null;
}
