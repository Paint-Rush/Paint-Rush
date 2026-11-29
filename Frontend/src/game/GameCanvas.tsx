import { combatLayers, drawCombatLayers, type CombatCue, type CombatLayer } from './combatLayers';
import { ColorizerActor, COLORIZER_INK } from './colorizerActor';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Application, Container, Graphics, Point as PixiPoint, Sprite, Text, Texture, Assets } from 'pixi.js';
import { Camera } from './camera';
import {loadSpriteAtlases,spriteFrame,teamSpriteFrame,animationFrame,type SpriteAction,type ActorAnimation} from './spriteAtlas';
import {drawPaintBursts,drawCombatHearts,type PaintBurst} from './combatEffects';
import { COLORS, type GameState, type Point } from './model';
import type { DamagePopup } from './BattleScene';

// 64x64 픽셀 아바타. 기존 16x16 배열을 4배 업스케일한 뒤 눈·가슴 장식·부츠 분할선을 추가했다.
// N=윤곽선, C/R=팀 색상(런타임에 치환), S=피부톤, D=부츠. '.'은 투명.
const AVATAR_ROWS = [
  '................NNNNNNNNNNNNNNNNNNNNNNNN........................', '................NNNNNNNNNNNNNNNNNNNNNNNN........................', '................NNNNNNNNNNNNNNNNNNNNNNNN........................', '................NNNNNNNNNNNNNNNNNNNNNNNN........................',
  '............NNNNCCCCCCCCCCCCCCCCCCCCCCCCNNNN....................', '............NNNNCCCCCCCCCCCCCCCCCCCCCCCCNNNN....................', '............NNNNCCCCNNCCCCCCCCCCCCCCCCCCNNNN....................', '............NNNNCCCCNNCCCCCCCCCCCCCCCCCCNNNN....................',
  '........NNNNCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCNNNN................', '........NNNNCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCNNNN................', '........NNNNCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCNNNN................', '........NNNNCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCNNNN................',
  '........NNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNN................', '........NNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNN................', '........NNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNN................', '........NNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNN................',
  '............NNNNSSSSSSSSSSSSSSSSSSSSSSSSNNNN....................', '............NNNNSSSSSSSSSSSSSSSSSSSSSSSSNNNN....................', '............NNNNSSSSSSSSSSSSSSSSSSSSSSSSNNNN....................', '............NNNNSSSSSSSSSSSSSSSSSSSSSSSSNNNN....................',
  '............NNNNSSSSNNNNSSSSSSSSNNNNSSSSNNNN....................', '............NNNNSSSSNNNNSSSSSSSSNNNNSSSSNNNN....................', '............NNNNSSSSNNNNSSSSSSSSNNNNSSSSNNNN....................', '............NNNNSSSSNNNNSSSSSSSSNNNNSSSSNNNN....................',
  '................SSSSSSSSSSSSSSSSSSSSSSSS........................', '................SSSSSSSSSSSSSSSSSSSSSSSS........................', '................SSSSSSSSSSSSSSSSSSSSSSSS........................', '................SSSSSSSSSSSSSSSSSSSSSSSS........................',
  '....................NNNNNNNNNNNNNNNN................RRRRRRRR....', '....................NNNNNNNNNNNNNNNN................RRRRRRRR....', '....................NNNNNNNNNNNNNNNN................RRRRRRRR....', '....................NNNNNNNNNNNNNNNN................RRRRRRRR....',
  '........NNNNNNNNCCCCCCCCCCCCCCCCCCCCCCCCNNNNNNNN....RRRRRRRR....', '........NNNNNNNNCCCCCCCCCCCCCCCCCCCCCCCCNNNNNNNN....RRRRRRRR....', '........NNNNNNNNCCCCCCCCCCSSCCCCCCCCCCCCNNNNNNNN....RRRRRRRR....', '........NNNNNNNNCCCCCCCCCSCCSCCCCCCCCCCCNNNNNNNN....RRRRRRRR....',
  '........NNNNSSSSCCCCCCCCCSCCSCCCCCCCCCCCSSSSNNNNRRRRRRRRRRRR....', '........NNNNSSSSCCCCCCCCCCSSCCCCCCCCCCCCSSSSNNNNRRRRRRRRRRRR....', '........NNNNSSSSCCCCCCCCCCCCCCCCCCCCCCCCSSSSNNNNRRRRRRRRRRRR....', '........NNNNSSSSCCCCCCCCCCCCCCCCCCCCCCCCSSSSNNNNRRRRRRRRRRRR....',
  '........NNNNSSSSCCCCCCCCCCCCCCCCCCCCCCCCSSSSNNNN....NNNN........', '........NNNNSSSSCCCCCCCCCCCCCCCCCCCCCCCCSSSSNNNN....NNNN........', '........NNNNSSSSCCCCCCCCCCCCCCCCCCCCCCCCSSSSNNNN....NNNN........', '........NNNNSSSSCCCCCCCCCCCCCCCCCCCCCCCCSSSSNNNN....NNNN........',
  '............NNNNCCCCCCCCCCCCCCCCCCCCCCCCNNNN........NNNN........', '............NNNNCCCCCCCCCCCCCCCCCCCCCCCCNNNN........NNNN........', '............NNNNCCCCCCCCCCCCCCCCCCCCCCCCNNNN........NNNN........', '............NNNNCCCCCCCCCCCCCCCCCCCCCCCCNNNN........NNNN........',
  '................NNNNNNNNNNNNNNNNNNNNNNNN............NNNN........', '................NNNNNNNNNNNNNNNNNNNNNNNN............NNNN........', '................NNNNNNNNNNNNNNNNNNNNNNNN............NNNN........', '................NNNNNNNNNNNNNNNNNNNNNNNN............NNNN........',
  '................NNNNDDDDDDDDDDDDDDDDNNNN........................', '................NNNNDDDDDDDDDDDDDDDDNNNN........................', '................NNNNDDDDDDDDDDDDDDDDNNNN........................', '................NNNNDDDDDDDDDDDDDDDDNNNN........................',
  '................NNNNDDDDDDDDDDDDDDDDNNNN........................', '................NNNNDDDDDDDDDDDDDDDDNNNN........................', '................NNNNDDDDDDDDDDDDDDDDNNNN........................', '................NNNNDDDDDDDDDDDDDDDDNNNN........................',
  '............NNNNNNNNNNNN........NNNNNNNNNNNN....................', '............NNNNNNNNNNNN........NNNNNNNNNNNN....................', '............NNNNNNNNNNNN........NNNNNNNNNNNN....................', '............NNNNNNNNNNNN........NNNNNNNNNNNN....................',
];
const AVATAR_SIZE = 64;
const avatarTextures = new Map<string, Texture>();

function avatarTexture(color: string): Texture {
  const cached = avatarTextures.get(color);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE; canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext('2d')!;
  const palette: Record<string, string> = { N: '#19283e', C: color, S: '#f6d7b1', D: '#33415c', R: color };
  AVATAR_ROWS.forEach((row, sy) => [...row].forEach((pixel, sx) => {
    const fill = palette[pixel];
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(sx, sy, 1, 1); }
  }));
  const texture = Texture.from(canvas);
  avatarTextures.set(color, texture);
  return texture;
}

export interface CanvasControls {
  overview(active?: boolean): void;
  follow(): void; pan(x: number, y: number): void; zoom(value: number): void;
  lookAt(point: Point): void;
  effect(kind: 'shake' | 'warp' | 'impact'): void;
  pointer(): Point | null;
}
export interface CanvasView { zoom: number; scale: number; centerX: number; centerY: number; x: number; y: number; width: number; height: number }
interface Props {
  state: GameState; selected: Point | null; onSelect(point: Point): void; onFollow?(value: boolean): void;
  onViewChange?(view: CanvasView): void; onOverview?(active: boolean): void;
  onHover?(point: Point | null): void; blueprint?: boolean; previewTiles?: readonly Point[]; previewPath?: readonly Point[];
  previewMode?: 'move' | 'attack' | 'ultimate';
  invalidTiles?: readonly Point[]; impactTiles?: readonly Point[]; bombTiles?: readonly Point[]; onCancel?(): void;
  flashIds?: ReadonlySet<number>; popups?: readonly DamagePopup[]; actorAnimations?: readonly ActorAnimation[]; combatCues?: readonly CombatCue[];
}
const TILE = 48;
const POPUP_DURATION = 0.9;

export const GameCanvas = forwardRef<CanvasControls, Props>(function GameCanvas({ state, selected, onSelect, onFollow, onViewChange, onHover, blueprint = false, previewTiles = [], previewPath = [], previewMode = 'attack', invalidTiles = [], impactTiles = [], bombTiles = [], flashIds, popups, actorAnimations, combatCues, onCancel, onOverview }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef({ state, selected, onSelect, onFollow, onViewChange, onHover, blueprint, previewTiles, previewPath, previewMode, invalidTiles, impactTiles, bombTiles, flashIds, popups, actorAnimations, combatCues, onCancel, onOverview });
  latest.current = { state, selected, onSelect, onFollow, onViewChange, onHover, blueprint, previewTiles, previewPath, previewMode, invalidTiles, impactTiles, bombTiles, flashIds, popups, actorAnimations, combatCues, onCancel, onOverview };
  const camera = useRef(new Camera());
  const hovered = useRef<() => Point | null>(() => null);
  const [error, setError] = useState('');
  const overviewMode = useRef(false);
  const setOverview = (value: boolean) => { overviewMode.current = value; latest.current.onOverview?.(value); latest.current.onHover?.(null); };
  useImperativeHandle(ref, () => ({
    overview(active = true) { setOverview(active); },
    follow() { setOverview(false); latest.current.onFollow?.(true); },
    pan() { /* Automatic follow owns the camera. */ },
    zoom() { /* Zoom is derived from the viewport. */ },
    lookAt() { /* The minimap never disables character follow. */ },
    effect(kind) { camera.current.trigger(kind); },
    pointer() { return hovered.current(); },
  }), []);

  useEffect(() => {
    let cancelled = false;
    let cleanup = () => {};
    const app = new Application();
    async function start() {
      try {
        await app.init({ width: 800, height: 540, background: '#172f3c', antialias: false,
          resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true, preference: 'webgl' });
        if (cancelled) { app.destroy(true, { children: true }); return; }
        const element = host.current!;
        element.appendChild(app.canvas);
        app.canvas.setAttribute('aria-label', '타일 맵. 내 캐릭터 자동 추적. Space를 누르는 동안 전체 맵. 카드 선택 후 타일 클릭 또는 Enter로 사용.');
        app.canvas.setAttribute('role', 'img');
        app.canvas.tabIndex = 0;
        const world = new Container();
        const city=new Sprite();city.anchor.set(.5);
        void Assets.load('art/rooftop/city-roofs.png').then(texture=>{if(!cancelled){city.texture=texture;city.texture.source.scaleMode='nearest';}}).catch(()=>{app.canvas.dataset.cityError='true';});
        const roof=new Graphics();
        const tiles = new Graphics(), avatars = new Graphics(), avatarMarks = new Graphics(), highlight = new Graphics(), range = new Graphics(), actionFlash = new Graphics(), shock = new Graphics();
        const avatarSprites = new Container();
        const npcActors = new Map<number, ColorizerActor>();
        const npcInk = new Container();
        const spritePool = new Map<number, Sprite>();
        const actors = new Map<number,{x:number;y:number;tx:number;ty:number;walk:number;clock:number;action:SpriteAction;until:number;sequence:number;face:number;down:boolean}>();
        const feet = new Graphics(); avatarSprites.sortableChildren=true;
        const combatHearts=new Graphics(),paintEffects=new Graphics(), combatGraphics=new Graphics();
        let layers: CombatLayer[] = [];
        let lastCue = 0;
        const heartUntil=new Map<number,number>();
        let paintBursts:PaintBurst[]=[];
        void loadSpriteAtlases().then(()=>{previous=null;}).catch(()=>{app.canvas.dataset.spriteError='true';});
        const flashSprites = new Map<number, Sprite>();
        const popupLayer = new Container();
        const popupSprites = new Map<number, { text: Text; age: number }>();
        world.addChild(city,roof,tiles, range, actionFlash, avatars, feet, npcInk, paintEffects, avatarSprites, combatGraphics, avatarMarks, highlight, popupLayer,combatHearts);
        app.stage.addChild(world, shock);
        const resize = new ResizeObserver(() => {
          const bounds = element.getBoundingClientRect();
          if (bounds.width > 0 && bounds.height > 0) app.renderer.resize(bounds.width, bounds.height);
        });
        resize.observe(element);
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        let previous: GameState | null = null;
        let lastSelection: Point | null | undefined;
        let lastRange = '';
        let lastView = '';
        let actionId: number | undefined, actionMs = 0;
        app.ticker.add(ticker => {
          const { state: current, selected: selection, blueprint: isBlueprint, previewTiles: preview, previewPath: path, previewMode: mode, invalidTiles: blocked, impactTiles: impact, bombTiles: bombs, flashIds: flashing, popups: popupList } = latest.current;
          const self = current.players.find(p => p.id === current.selfId)!;
          const delta = Math.min(ticker.deltaMS / 1000, 0.1);

          // 타격 플래시: 맞은 플레이어의 아바타 위에 흰색 가산 합성 스프라이트를 잠깐 덧씌운다.
          for (const [id, sprite] of flashSprites) {
            if (!flashing?.has(id)) { avatarSprites.removeChild(sprite); sprite.destroy(); flashSprites.delete(id); }
          }
          if (flashing) for (const id of flashing) {
            const body = spritePool.get(id);
            if (!body) continue;
            let flashSprite = flashSprites.get(id);
            if (!flashSprite) {
              flashSprite = new Sprite(body.texture);
              flashSprite.anchor.set(0.5);
              flashSprite.blendMode = 'add';
              flashSprite.alpha = 0.6;
              avatarSprites.addChild(flashSprite);
              flashSprites.set(id, flashSprite);
            }
            flashSprite.anchor.copyFrom(body.anchor);
            flashSprite.texture = body.texture;
            flashSprite.width = body.width; flashSprite.height = body.height;
            flashSprite.position.copyFrom(body.position);
          }

          // 데미지 숫자 팝업: 떠오르며 사라진다.
          const popupIds = new Set((popupList ?? []).map(p => p.id));
          for (const [id, entry] of popupSprites) {
            if (!popupIds.has(id)) { popupLayer.removeChild(entry.text); entry.text.destroy(); popupSprites.delete(id); }
          }
          for (const popup of popupList ?? []) {
            let entry = popupSprites.get(popup.id);
            if (!entry) {
              const text = new Text({
                text: `-${popup.amount}`,
                style: { fill: '#ff4d4d', fontSize: 22, fontWeight: '900', stroke: { color: '#ffffff', width: 4 } },
              });
              text.anchor.set(0.5);
              text.position.set((popup.x + 0.5) * TILE, (popup.y + 0.3) * TILE);
              popupLayer.addChild(text);
              entry = { text, age: 0 };
              popupSprites.set(popup.id, entry);
            }
            entry.age += delta;
            const t = Math.min(1, entry.age / POPUP_DURATION);
            entry.text.position.y = (popup.y + 0.3) * TILE - t * 34;
            entry.text.alpha = 1 - t;
            if (t >= 1) { popupLayer.removeChild(entry.text); entry.text.destroy(); popupSprites.delete(popup.id); }
          }
          if (current.previewAction?.id !== actionId) { actionId = current.previewAction?.id; actionMs = 0.65; }
          else actionMs = Math.max(0, actionMs - delta);
          const reduced = motion.matches || document.documentElement.dataset.motion === 'reduced';
          const effect = camera.current.step(delta, reduced);
          const padding = Math.min(16, Math.min(app.screen.width, app.screen.height) * 0.04);
          const mapWidth = current.map.width * TILE, mapHeight = current.map.height * TILE;
          const cityScale=Math.max(mapWidth/(city.texture.width||1),mapHeight/(city.texture.height||1))*2.35;
          city.scale.set(cityScale);city.position.set(mapWidth/2,mapHeight/2);
          camera.current.configure(app.screen.width, app.screen.height, mapWidth, mapHeight, padding);
          camera.current.track({x:(self.position.x+.5)*TILE,y:(self.position.y+.5)*TILE},delta,overviewMode.current,reduced);
          const zoom = camera.current.scale * effect.scale;
          world.scale.set(zoom);
          world.skew.set(effect.skew, 0);
          const worldX = app.screen.width / 2 - camera.current.x * zoom;
          const worldY = app.screen.height / 2 - camera.current.y * zoom;
          world.position.set(worldX + effect.dx, worldY + effect.dy);
          const viewport = camera.current.viewport();
          const view: CanvasView = { zoom: camera.current.zoom, scale: camera.current.scale,
            centerX: camera.current.x / TILE, centerY: camera.current.y / TILE,
            x: viewport.x / TILE, y: viewport.y / TILE, width: viewport.width / TILE, height: viewport.height / TILE };
          app.canvas.dataset.overview = String(overviewMode.current);
          const viewKey = JSON.stringify([Math.round(view.centerX*20),Math.round(view.centerY*20),Math.round(view.scale*100),Math.round(view.width*20),Math.round(view.height*20)]);
          if (viewKey !== lastView) {
            lastView = viewKey;
            app.canvas.dataset.zoom = String(view.zoom); app.canvas.dataset.scale = String(view.scale);
            app.canvas.dataset.centerX = String(view.centerX); app.canvas.dataset.centerY = String(view.centerY);
            latest.current.onViewChange?.(view);
          }
          // A stationary pointer must keep targeting the tile now under it as the camera follows.
          const pointer = hovered.current();
          const pointerKey = pointer ? `${pointer.x},${pointer.y}` : '';
          if (pointerKey !== lastPointer) { lastPointer = pointerKey; latest.current.onHover?.(pointer); }
          if (current !== previous) {
            tiles.clear(); avatars.clear(); avatarMarks.clear();
            roof.clear().rect(-14,8,mapWidth+28,mapHeight+42).fill('#132a37')
              .rect(-10,-10,mapWidth+20,mapHeight+20).fill('#b4b8a6')
              .rect(-6,-6,mapWidth+12,mapHeight+12).stroke({color:'#d7c9a5',width:4});
            const seen = new Set<number>();
            for (let y = 0; y < current.map.height; y++) for (let x = 0; x < current.map.width; x++) {
              const definition = current.map.legend[String(current.map.tiles[y][x])];
              const owner = current.players.find(p => p.id === current.owners[y][x]);
              if (isBlueprint) tiles.rect(x * TILE, y * TILE, TILE, TILE)
                .fill(definition.walkable ? (definition.name === 'GLASS' ? '#9ebdba' : ((x+y)%2 ? '#b8c3b7' : '#c3cabd')) : '#687b83')
                .stroke({ color: '#6e8884', width: .8 });
              else tiles.roundRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2, 3).fill(owner ? COLORS[owner.color] : definition.walkable ? (definition.name === 'GLASS' ? '#b9d9d5' : ((x+y)%2 ? '#e2e8df' : '#e8ece4')) : '#687b83');
              if(current.owners[y][x]===-1){
                tiles.roundRect(x*TILE+3,y*TILE+3,42,42,8).fill(COLORIZER_INK);
              }
              if (!definition.walkable) {
                tiles.rect(x * TILE + 8, y * TILE + 8, TILE - 16, TILE - 16).fill('#334d59');
                tiles.rect(x*TILE+8,y*TILE+6,32,28).fill('#78948e').stroke({color:'#294b54',width:2});
                for(let v=0;v<4;v++)tiles.rect(x*TILE+13,y*TILE+11+v*5,22,2).fill('#34565c');
              }else if(owner){
                const px=x*TILE,py=y*TILE,c=COLORS[owner.color],seed=(x*17+y*31)%9;
                tiles.roundRect(px+3,py+3,42,42,7+seed%4).fill({color:c,alpha:.87});
                tiles.circle(px+5+seed,py+7,5).circle(px+38,py+34-seed,6).circle(px+9,py+40,4).fill({color:c,alpha:.9});
                tiles.ellipse(px+17+seed,py+12,9,2).fill({color:'#fff4d9',alpha:.16});
              }else if(definition.name==='GLASS'){
                tiles.rect(x*TILE+5,y*TILE+5,38,38).stroke({color:'#e8ebce',width:2});
                tiles.moveTo(x*TILE+6,y*TILE+32).lineTo(x*TILE+32,y*TILE+6).stroke({color:'#e8f1df',width:3,alpha:.45});
              }else if((x*13+y*7)%19===0){
                tiles.rect(x*TILE+14,y*TILE+17,20,14).fill('#82988d');
                for(let v=0;v<3;v++)tiles.rect(x*TILE+17+v*5,y*TILE+19,2,10).fill('#58736e');
              }
            }
            for (const p of current.players) {
              if (!p.alive && !p.knockedOut) continue;
              seen.add(p.id);
              const x = (p.position.x + 0.5) * TILE, y = (p.position.y + 0.5) * TILE;


              let body = spritePool.get(p.id);
              if (!body) { body = new Sprite(); body.anchor.set(0.5,0.86); avatarSprites.addChild(body); spritePool.set(p.id, body); }
              body.texture = avatarTexture(COLORS[p.color]);
              body.width = 54; body.height = 54;
              body.position.set(x, y + 14);
              body.alpha = p.knockedOut ? 0.55 : 1;
              if (!p.connected) avatars.circle(x, y - 28, 4).fill('#aaa');
              if (p.knockedOut) {
                avatarMarks.circle(x, y, 20).stroke({ color: COLORS[p.color], width: 2, alpha: .7 });
              } else if (p.stunned) {
                avatarMarks.circle(x, y, 21).stroke({ color: '#9fcf3f', width: 3, alpha: 0.9 });
              }
            }
            for (const [id, body] of spritePool) if (!seen.has(id)) { avatarSprites.removeChild(body); body.destroy(); spritePool.delete(id); }
            previous = current;
          }
          feet.clear();
          combatHearts.clear();
          const reduceSprites=motion.matches || document.documentElement.dataset.motion==='reduced';
          for (const cue of latest.current.combatCues ?? []) {
            if (cue.id <= lastCue) continue;
            lastCue = cue.id;
            layers.push(...combatLayers(cue));
          }
          layers = drawCombatLayers(combatGraphics, layers.slice(-48), delta, TILE, reduceSprites);
          app.canvas.dataset.combatLayers = String(layers.length);
          const npcs = current.colorizers ?? (current.colorizer ? [current.colorizer] : []);
          const present = new Map(npcs.map(npc => [npc.id ?? 1, npc]));
          for (const id of present.keys()) {
            if (npcActors.has(id)) continue;
            const actor = new ColorizerActor(TILE, () => avatarTexture('#454545'));
            npcActors.set(id, actor);
            avatarSprites.addChild(actor.body);
            npcInk.addChild(actor.ink);
          }
          const npcLabels = [];
          for (const [id, actor] of npcActors) {
            actor.draw(present.get(id), current.players, delta, reduceSprites);
            if (actor.body.visible) npcLabels.push(actor.body.label);
            else if (!present.has(id)) {
              actor.body.destroy();
              actor.ink.destroy();
              npcActors.delete(id);
            }
          }
          app.canvas.dataset.colorizer = npcLabels.join(',');
          for(const p of current.players){
            const body=spritePool.get(p.id);if(!body)continue;
            const tx=(p.position.x+.5)*TILE,ty=(p.position.y+.5)*TILE;
            let actor=actors.get(p.id);
            if(!actor){actor={x:tx,y:ty,tx,ty,walk:0,clock:0,action:'idle',until:0,sequence:0,face:1,down:false};actors.set(p.id,actor);}
            actor.clock+=delta;
            if(actor.tx!==tx||actor.ty!==ty){if(tx!==actor.tx)actor.face=tx>actor.tx?1:-1;actor.walk=actor.clock+.3;if(Math.hypot(tx-actor.tx,ty-actor.ty)>TILE*5){actor.x=tx;actor.y=ty;}actor.tx=tx;actor.ty=ty;}
            actor.x+=(tx-actor.x)*(reduceSprites?1:1-Math.exp(-delta*20));actor.y+=(ty-actor.y)*(reduceSprites?1:1-Math.exp(-delta*20));
            for(const e of latest.current.actorAnimations??[]){if(e.userId===p.id&&e.sequence>actor.sequence){
              actor.sequence=e.sequence;actor.action=e.action;actor.until=actor.clock+(e.action==='ultimate'?.7:e.action==='respawn'?.55:.3);
              if(e.action==='attack'||e.action==='hurt')heartUntil.set(p.id,actor.clock+2.6);
              if(e.action==='ultimate'){
                const x=e.origin ? (e.origin[0]+.5)*TILE : actor.x;
                const y=e.origin ? (e.origin[1]+.5)*TILE : actor.y;
                const targets=e.area?.map(([ax,ay])=>({x:(ax+.5)*TILE,y:(ay+.5)*TILE}))??[];
                paintBursts=[...paintBursts.slice(-7),{x,y,character:p.character,targets,color:COLORS[p.color],age:0,seed:e.sequence}];
              }
            }}
            if(p.knockedOut){actor.down=true;}
            else if(actor.down){actor.down=false;actor.action='respawn';actor.until=actor.clock+.55;}
            const action:SpriteAction=p.knockedOut?'knockout':actor.clock<actor.until?actor.action:actor.clock<actor.walk?'walk':'idle';
            const elapsed=action==='idle'||action==='walk'||action==='knockout'?actor.clock*1000:(actor.clock-actor.until+(action==='ultimate'?.7:action==='respawn'?.55:.3))*1000;
            const frame = animationFrame(action, elapsed, reduceSprites);
            const first = current.players.find(player => player.character === p.character);
            const texture = first && first.id !== p.id
              ? teamSpriteFrame(p.character, frame, p.color) : spriteFrame(p.character, frame);
            if(texture)body.texture=texture;
            body.width=54;body.height=54;body.scale.x=Math.abs(body.scale.x)*actor.face;body.position.set(actor.x,actor.y+14);body.zIndex=actor.y;
            body.alpha=p.knockedOut?.62:1;
            const flash=flashSprites.get(p.id);
            if(flash){flash.texture=body.texture;flash.anchor.copyFrom(body.anchor);flash.scale.copyFrom(body.scale);flash.position.copyFrom(body.position);flash.zIndex=body.zIndex+.1;}
            feet.ellipse(actor.x,actor.y+15,16,5).fill({color:0x091e2c,alpha:.32});
            feet.circle(actor.x,actor.y+10,p.id===current.selfId?19:16).stroke({color:COLORS[p.color],width:p.id===current.selfId?3:2,alpha:.9});
            if(p.id===current.selfId){feet.moveTo(actor.x-5,actor.y-47).lineTo(actor.x+5,actor.y-47).lineTo(actor.x,actor.y-41).closePath().fill(0xfff7d6);}
            for(let i=0;i<(p.maxHp??3);i++)feet.roundRect(actor.x-12+i*9,actor.y+23,7,3,1).fill(i<(p.hp??0)?COLORS[p.color]:0x344b56);
            body.label=`${p.character}:${action}`;
            const heartTime=(heartUntil.get(p.id)??0)-actor.clock;
            if(heartTime>0)drawCombatHearts(combatHearts,actor.x,Math.max(18,actor.y-50-(reduceSprites?0:Math.min(6,(2.6-heartTime)*8))),p.hp??0,p.maxHp??3,Math.min(1,heartTime/.4));
          }
          paintBursts=paintBursts.filter(b=>(b.age+=delta)<(reduceSprites?.4:1.6));
          drawPaintBursts(paintEffects,paintBursts,reduceSprites);
          app.canvas.dataset.paintBursts=String(paintBursts.length);
          app.canvas.dataset.combatHearts=String([...heartUntil].filter(([id,until])=>(actors.get(id)?.clock??Infinity)<until).length);
          for(const id of actors.keys())if(!spritePool.has(id))actors.delete(id);
          const rangeKey = JSON.stringify([mode, preview, path, blocked, impact, bombs, current.map.width, current.map.height]);
          if (rangeKey !== lastRange) {
            range.clear();
            const rangeTint = mode === 'move' ? '#065fa5' : mode === 'ultimate' ? '#a06400' : '#c91c3d';
            const pathKeys = new Set(path.map(point => `${point.x},${point.y}`));
            const all = new Map([...preview, ...path].map(point => [`${point.x},${point.y}`, point]));
            for (const [key, point] of all) {
              if (!Number.isInteger(point.x) || !Number.isInteger(point.y) || point.x < 0 || point.y < 0 || point.x >= current.map.width || point.y >= current.map.height) continue;
              const x = point.x * TILE + 4, y = point.y * TILE + 4, size = TILE - 8;
              const aimed = pathKeys.has(key);
              // A white backing, red hatch and dashed edge stay distinct from solid red ownership.
              range.rect(x, y, size, size).fill({ color: '#ffffff', alpha: aimed ? 0.85 : 0.62 })
                .stroke({ color: '#ffffff', width: 5 });
              for (let offset = 8; offset < size * 2; offset += 10) {
                range.moveTo(x + Math.max(0, offset - size), y + Math.min(size, offset))
                  .lineTo(x + Math.min(size, offset), y + Math.max(0, offset - size));
              }
              range.stroke({ color: rangeTint, width: aimed ? 2.4 : 1.4, alpha: aimed ? 0.9 : 0.55 });
              for (let offset = 0; offset < size; offset += 12) {
                const end = Math.min(size, offset + 7);
                range.moveTo(x + offset, y).lineTo(x + end, y).moveTo(x + offset, y + size).lineTo(x + end, y + size)
                  .moveTo(x, y + offset).lineTo(x, y + end).moveTo(x + size, y + offset).lineTo(x + size, y + end);
              }
              range.stroke({ color: rangeTint, width: aimed ? 3 : 2 });
            }
            if (mode === 'move' && path.length) {
              const center = ({x, y}: Point) => [(x + .5) * TILE, (y + .5) * TILE] as const;
              range.moveTo(...center(self.position));
              for (const point of path) range.lineTo(...center(point));
              range.stroke({ color: '#005aaa', width: 4, alpha: .95 });
              for (const point of path) range.circle(...center(point), 5).fill('#ffffff');
            }
            for (const point of blocked) {
              const x = point.x * TILE + 6, y = point.y * TILE + 6, size = TILE - 12;
              range.rect(x, y, size, size).fill({ color: '#3a3a3a', alpha: 0.28 });
              range.moveTo(x, y).lineTo(x + size, y + size).moveTo(x + size, y).lineTo(x, y + size).stroke({ color: '#3a3a3a', width: 3, alpha: 0.75 });
            }
            for (const point of impact) {
              const paintTint = mode === 'move' ? '#005aaa' : '#2b3bd1';
              range.rect(point.x * TILE + 3, point.y * TILE + 3, TILE - 6, TILE - 6).stroke({ color: paintTint, width: 4 });
              range.circle((point.x + 0.5) * TILE, (point.y + 0.5) * TILE, 6).fill({ color: paintTint, alpha: 0.85 });
            }
            for (const point of bombs) {
              const cx = (point.x + 0.5) * TILE, cy = (point.y + 0.5) * TILE;
              range.rect(point.x * TILE + 3, point.y * TILE + 3, TILE - 6, TILE - 6).stroke({ color: '#e8820c', width: 3, alpha: 0.9 });
              range.circle(cx, cy, 10).fill({ color: '#e8820c', alpha: 0.8 }).stroke({ color: '#5a3400', width: 2 });
              range.rect(cx - 2, cy - 7, 4, 7).fill('#5a3400');
              range.circle(cx, cy + 4, 2).fill('#5a3400');
            }
            lastRange = rangeKey;
          }
          actionFlash.clear();
          if (actionMs > 0 && current.previewAction) for (const point of current.previewAction.tiles) {
            actionFlash.rect(point.x * TILE + 2, point.y * TILE + 2, TILE - 4, TILE - 4)
              .stroke({ color: COLORS[self.color], width: 3, alpha: motion.matches ? 1 : actionMs / 0.65 });
          }
          if (selection !== lastSelection) {
            highlight.clear();
            if (selection) highlight.rect(selection.x * TILE + 2, selection.y * TILE + 2, TILE - 4, TILE - 4).stroke({ color: isBlueprint ? '#f48b17' : '#fff', width: 3 });
            lastSelection = selection;
          }
          shock.clear();
          if (camera.current.effectKind === 'impact' && camera.current.effect > 0 && !reduced) {
            const progress = 1 - camera.current.effect / 0.6;
            shock.circle(app.screen.width / 2, app.screen.height / 2, 20 + progress * 200)
              .stroke({ color: '#fff', width: 5 * (1 - progress), alpha: 1 - progress });
          }
        });
        let drag: { startX: number; startY: number; x: number; y: number; moved: boolean; id: number; pans: boolean } | null = null;
        const pointAt = (event: PointerEvent): Point | null => {
          const bounds = app.canvas.getBoundingClientRect();
          const local = world.toLocal(new PixiPoint((event.clientX - bounds.left) * app.screen.width / bounds.width,
            (event.clientY - bounds.top) * app.screen.height / bounds.height));
          const x = Math.floor(local.x / TILE), y = Math.floor(local.y / TILE), map = latest.current.state.map;
          return x >= 0 && x < map.width && y >= 0 && y < map.height ? { x, y } : null;
        };
        let last: PointerEvent | null = null;
        let lastPointer = '';
        hovered.current = () => last ? pointAt(last) : null;
        const down = (event: PointerEvent) => {
          if (event.button !== 0 && event.button !== 2) return;
          drag = { startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, moved: false, id: event.pointerId,
            pans: event.button === 2 || event.pointerType === 'touch' };
          app.canvas.setPointerCapture(event.pointerId);
        };
        const move = (event: PointerEvent) => {
          last = event;
          if (!drag) { latest.current.onHover?.(pointAt(event)); return; }
          if (drag.id !== event.pointerId) return;
          if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 5) drag.moved = true;
          drag.x = event.clientX; drag.y = event.clientY;
        };
        const up = (event: PointerEvent) => {
          if (!drag || drag.id !== event.pointerId) return;
          if (!drag.moved && event.button === 0) {
            const point = pointAt(event);
            if (point) latest.current.onSelect(point);
          } else if (!drag.moved && event.button === 2) latest.current.onCancel?.();
          if (app.canvas.hasPointerCapture(event.pointerId)) app.canvas.releasePointerCapture(event.pointerId);
          drag = null;
          app.canvas.classList.remove('camera-dragging');
        };
        const leave = () => latest.current.onHover?.(null);
        const exit = () => { last = null; leave(); };
        const cancel = () => { drag = null; app.canvas.classList.remove('camera-dragging'); leave(); };
        const contextMenu = (event: MouseEvent) => event.preventDefault();
        const editable = (event: KeyboardEvent) => event.target instanceof Element && !!event.target.closest('input,textarea,select,[contenteditable="true"],.developer-tools,dialog');
        const recenter = (event: KeyboardEvent) => {
          if (editable(event) || event.ctrlKey || event.altKey || event.metaKey) return;
          if (event.code === 'Space') {
            event.preventDefault();
            if (!event.repeat) setOverview(true);
          }
          if (event.code === 'KeyR' && !event.repeat) setOverview(false);
        };
        const releaseOverview = (event: KeyboardEvent) => { if (event.code === 'Space') setOverview(false); };
        const resetOverview = () => { setOverview(false); cancel(); };
        const visibility = () => { if (document.hidden) resetOverview(); };
        app.canvas.addEventListener('pointerdown', down);
        app.canvas.addEventListener('pointermove', move);
        app.canvas.addEventListener('pointerup', up);
        app.canvas.addEventListener('pointercancel', cancel);
        app.canvas.addEventListener('pointerleave', exit);

        app.canvas.addEventListener('contextmenu', contextMenu);
        window.addEventListener('keydown', recenter);
        window.addEventListener('keyup', releaseOverview);
        window.addEventListener('blur', resetOverview);
        document.addEventListener('visibilitychange', visibility);
        cleanup = () => {
          resize.disconnect();
          app.canvas.removeEventListener('pointerdown', down); app.canvas.removeEventListener('pointermove', move);
          app.canvas.removeEventListener('pointerup', up); app.canvas.removeEventListener('pointercancel', cancel);
          app.canvas.removeEventListener('pointerleave', exit);
          hovered.current = () => null;
          app.canvas.removeEventListener('contextmenu', contextMenu);
          window.removeEventListener('keydown', recenter);
          window.removeEventListener('keyup', releaseOverview);
          window.removeEventListener('blur', resetOverview);
          document.removeEventListener('visibilitychange', visibility);
          app.destroy(true, { children: true });
        };
      } catch {
        if (app.renderer) app.destroy(true, { children: true });
        if (!cancelled) setError('게임 화면을 그릴 수 없습니다. WebGL을 지원하는 브라우저에서 다시 열어 주세요.');
      }
    }
    void start();
    return () => { cancelled = true; cleanup(); };
  }, []);

  return <div className="arena-canvas" ref={host}>{error && <p role="alert" className="canvas-error">{error}</p>}</div>;
});
