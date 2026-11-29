import { Component, createRef, type ReactNode } from 'react';
import { screenTransition as playTransitionSfx } from '../game/sfx';
import '../styles/screen-transition.css';

interface Props { screenKey: string; depth: number; children: ReactNode }
const LOBBY_CONTROLS = '.lobby-identity, .lobby-coin, .lobby-icon-button, .lobby-menu-button, .lobby-rank';
const EASE = 'cubic-bezier(.22,.72,.18,1)';

/** Capture presentation only: outgoing pages never remount or repeat network effects. */
export default class ScreenTransition extends Component<Props> {
  private live = createRef<HTMLDivElement>();
  private ghost: HTMLElement | null = null;
  private animations: Animation[] = [];
  private revision = 0;
  private scrollPositions: { node: HTMLElement; top: number; left: number }[] = [];
  private media: MediaQueryList | null = null;
  private stopIfNeeded = () => { if (document.hidden || this.media?.matches || document.documentElement.dataset.motion === 'reduced') this.finish(); };

  componentDidMount() {
    this.media = matchMedia('(prefers-reduced-motion: reduce)');
    this.media.addEventListener('change', this.stopIfNeeded);
    document.addEventListener('visibilitychange', this.stopIfNeeded);
    window.addEventListener('paint-rush-preferences', this.stopIfNeeded);
  }
  componentWillUnmount() {
    this.finish();
    this.media?.removeEventListener('change', this.stopIfNeeded);
    document.removeEventListener('visibilitychange', this.stopIfNeeded);
    window.removeEventListener('paint-rush-preferences', this.stopIfNeeded);
  }
  private reduced() { return document.hidden || this.media?.matches || document.documentElement.dataset.motion === 'reduced'; }
  private finish = () => {
    this.revision++;
    this.animations.forEach(a => a.cancel()); this.animations = [];
    this.ghost?.remove(); this.ghost = null;
    this.scrollPositions = [];
    if (this.live.current) this.live.current.inert = false;
  };
  getSnapshotBeforeUpdate(previous: Props): HTMLElement | null {
    if (previous.screenKey === this.props.screenKey) return null;
    this.finish();
    const live = this.live.current;
    if (!live || this.reduced()) return null;
    const clone = live.cloneNode(true) as HTMLElement;
    // Pixi/WebGL canvases need their last frame copied before the old page unmounts.
    const originals = live.querySelectorAll('canvas');
    clone.querySelectorAll('canvas').forEach((canvas, i) => { try { canvas.getContext('2d')?.drawImage(originals[i], 0, 0); } catch { /* The page still fades if a browser forbids canvas readback. */ } });
    const oldNodes = [live, ...live.querySelectorAll<HTMLElement>('*')];
    [clone, ...clone.querySelectorAll<HTMLElement>('*')].forEach((node, i) => {
      if (oldNodes[i].scrollTop || oldNodes[i].scrollLeft) this.scrollPositions.push({node,top:oldNodes[i].scrollTop,left:oldNodes[i].scrollLeft});
      node.removeAttribute('id'); node.removeAttribute('autofocus');
      if (node instanceof HTMLInputElement && oldNodes[i] instanceof HTMLInputElement) { node.value = (oldNodes[i] as HTMLInputElement).value; node.checked = (oldNodes[i] as HTMLInputElement).checked; }
    });
    clone.className = 'screen-snapshot'; clone.setAttribute('aria-hidden','true'); clone.inert = true;
    return clone;
  }
  componentDidUpdate(previous: Props, _state: unknown, snapshot: HTMLElement | null) {
    if (previous.screenKey === this.props.screenKey) return;
    if (!snapshot || !this.live.current || this.reduced()) return;
    const enteringLobby = this.props.screenKey === 'lobby';
    const live = this.live.current, direction = previous.screenKey === 'game' && this.props.screenKey === 'result' ? 1 : this.props.depth >= previous.depth ? -1 : 1;
    const revision = this.revision;
    this.ghost = snapshot; document.body.append(snapshot);
    this.scrollPositions.forEach(({node,top,left})=>{node.scrollTop=top;node.scrollLeft=left;});
    live.inert = true;
    playTransitionSfx(direction < 0 ? 'forward' : 'back');
    const animate = (node: HTMLElement, exit: boolean, weight: number) => {
      const opacity = Number(getComputedStyle(node).opacity);
      const distance = Math.min(innerHeight * .34, 210) * weight;
      const duration = exit ? Math.max(210, 570 - weight * 170) : 580;
      const frames = exit
        ? [{ translate:'0 0', opacity }, { translate:`0 ${direction * distance}px`, opacity:0 }]
        : [{ translate:`0 ${-direction * distance}px`, opacity:0 }, { translate:'0 0', opacity }];
      const a=node.animate(frames,{duration,delay:exit?0:45+weight*24,easing:EASE,fill:'both'});
      this.animations.push(a); return a;
    };
    animate(snapshot,true,.24); const end = animate(live,false,.24);
    for (const [root, exit] of [[snapshot,true],[live,false]] as const) {
      root.querySelectorAll<HTMLElement>('.tx-depth').forEach(node => {
        if (node.parentElement?.closest('.tx-depth')) return;
        if (!exit && enteringLobby && (node.matches(LOBBY_CONTROLS) || node.querySelector(LOBBY_CONTROLS))) return;
        const weight = Math.max(.1,Math.min(2,Number(getComputedStyle(node).getPropertyValue('--tx-depth'))||1));
        animate(node,exit,weight);
      });
    }
    if (enteringLobby) {
      const controls = live.querySelectorAll<HTMLElement>(LOBBY_CONTROLS);
      controls.forEach((node, index) => {
        const shift = node.matches('.lobby-menu-button') ? 32 : 20;
        const animation = node.animate([
          { translate: `0 ${-direction * shift}px`, opacity: 0 },
          { translate: '0 0', opacity: 1 },
        ], { duration: 410, delay: 215 + index * 30, easing: EASE, fill: 'both' });
        this.animations.push(animation);
      });
    }
    // Give every weighted element time to land; cancel fill effects afterwards to restore fixed/hover layouts.
    Promise.all(this.animations.map(a=>a.finished.catch(()=>undefined))).then(()=>{
      if(this.revision===revision) {
        this.finish();
        live.focus({preventScroll:true});
      }
    });
    end.finished.catch(()=>undefined);
  }
  render() {
    return <div className="screen-transition"><div ref={this.live} className="screen-layer" tabIndex={-1} key={this.props.screenKey} data-screen={this.props.screenKey}>{this.props.children}</div></div>;
  }
}
