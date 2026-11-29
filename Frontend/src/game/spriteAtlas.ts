import {Texture} from 'pixi.js';
export type SpriteAction='idle'|'walk'|'attack'|'ultimate'|'hurt'|'knockout'|'respawn';
export const SPRITE_SIZE=64;
export const SPRITE_ANIMATIONS:Record<SpriteAction,{frames:number[];ms:number;loop:boolean}>={
 idle:{frames:[0,1],ms:650,loop:true},walk:{frames:[2,3,4,5],ms:95,loop:true},attack:{frames:[6,7],ms:140,loop:false},ultimate:{frames:[8,9],ms:320,loop:false},hurt:{frames:[10,11],ms:130,loop:false},knockout:{frames:[12,13],ms:500,loop:true},respawn:{frames:[14,15],ms:220,loop:false}
};
export function animationFrame(action:SpriteAction,elapsedMs:number,reduced=false){const a=SPRITE_ANIMATIONS[action];if(reduced)return a.frames[0];const i=Math.max(0,Math.floor(elapsedMs/a.ms));return a.frames[a.loop?i%a.frames.length:Math.min(i,a.frames.length-1)];}
const NAMES:Record<string,string>={character_01:'blue',character_02:'red',character_03:'green',character_04:'yellow'};
const atlases=new Map<string,Texture[]>();let pending:Promise<void>|undefined;
export function spriteFrame(character:string,frame:number){return atlases.get(character)?.[frame];}
export function loadSpriteAtlases(){return pending??=Promise.all(Object.entries(NAMES).map(async([id,name])=>{const image=new Image();image.src=`art/sprites/atlases/${name}.png`;await image.decode();const frames=Array.from({length:16},(_,i)=>{const c=document.createElement('canvas');c.width=c.height=SPRITE_SIZE;const g=c.getContext('2d')!;g.imageSmoothingEnabled=false;g.drawImage(image,(i%4)*64,Math.floor(i/4)*64,64,64,0,0,64,64);const t=Texture.from(c);t.source.scaleMode='nearest';return t;});atlases.set(id,frames);})).then(()=>undefined);}
export interface ActorAnimation {sequence:number;userId:number;action:'attack'|'ultimate'|'hurt'|'respawn'; origin?: readonly [number,number]; area?: readonly (readonly [number,number])[]}

const colorizerTextures = new Map<Texture, Texture>();

export function colorizerFrame(character: string, frame: number) {
  const original = spriteFrame(character, frame);
  if (!original) return;
  const cached = colorizerTextures.get(original);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SPRITE_SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(original.source.resource as HTMLCanvasElement, 0, 0);
  const pixels = ctx.getImageData(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  for (let i = 0; i < pixels.data.length; i += 4) {
    if (!pixels.data[i + 3]) continue;
    const luminance = (pixels.data[i] * .2126 + pixels.data[i + 1] * .7152 + pixels.data[i + 2] * .0722) / 255;
    const x = (i / 4) % SPRITE_SIZE, y = Math.floor(i / (4 * SPRITE_SIZE));
    const stain = Math.max(0, Math.min(1, (y - 29 + Math.sin(x * .55) * 7) / 24));
    // Preserve readable silver highlights while ink climbs the hem and equipment.
    const shade = Math.round(10 + luminance ** 1.65 * (stain * -92 + 169));
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = shade;
  }
  const source = pixels.data.slice();
  for (let y = 0; y < SPRITE_SIZE - 1; y++) for (let x = 0; x < SPRITE_SIZE - 1; x++) {
    const i = (y * SPRITE_SIZE + x) * 4;
    if (source[i + 3] || !(source[i + 7] > 190 || source[i + SPRITE_SIZE * 4 + 3] > 190)) continue;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = 152;
    pixels.data[i + 3] = 150;
  }
  ctx.putImageData(pixels, 0, 0);
  const texture = Texture.from(canvas);
  texture.source.scaleMode = 'nearest';
  colorizerTextures.set(original, texture);
  return texture;
}

const painterHues = { character_01: 214, character_02: 2, character_03: 83, character_04: 46 } as const;
const teamHues = { BLUE: 214, RED: 2, GREEN: 112, YELLOW: 48 } as const;
const teamFrames = new Map<string, Texture>();

export function teamSpriteFrame(character: string, frame: number, team: keyof typeof teamHues) {
  const base = spriteFrame(character, frame);
  const originalHue = painterHues[character as keyof typeof painterHues];
  if (!base || originalHue === undefined) return base;
  const key = `${character}:${frame}:${team}`;
  const cached = teamFrames.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SPRITE_SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(base.source.resource as HTMLCanvasElement, 0, 0);
  const pixels = ctx.getImageData(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const max = Math.max(r, g, b), min = Math.min(r, g, b), chroma = max - min;
    if (chroma < 27 || chroma / max < .36) continue;
    const hue = (360 + 60 * (max === r ? (g - b) / chroma :
      max === g ? 2 + (b - r) / chroma : 4 + (r - g) / chroma)) % 360;
    if (Math.abs((hue - originalHue + 540) % 360 - 180) > 42 || (r > 190 && g > 125 && b > 85 && hue < 36)) continue;
    const channel = (offset: number) => {
      const k = (offset + teamHues[team] / 60) % 6;
      return Math.round(max - chroma * Math.max(0, Math.min(k, 4 - k, 1)));
    };
    data[i] = channel(5);
    data[i + 1] = channel(3);
    data[i + 2] = channel(1);
  }
  ctx.putImageData(pixels, 0, 0);
  const texture = Texture.from(canvas);
  texture.source.scaleMode = 'nearest';
  teamFrames.set(key, texture);
  return texture;
}
