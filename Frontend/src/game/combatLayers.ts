import type { Graphics } from 'pixi.js';

const MOTIFS = ['ring', 'slash', 'spark', 'drop', 'diamond', 'cross', 'shard', 'bar', 'arc', 'spray'] as const;
const MOTIONS = [
  { duration: .23, travel: 24, gravity: 0, count: 5 },
  { duration: .35, travel: 36, gravity: 0, count: 8 },
  { duration: .46, travel: 32, gravity: 24, count: 9 },
  { duration: .56, travel: 44, gravity: 34, count: 10 },
  { duration: .7, travel: 54, gravity: 48, count: 12 },
] as const;

export const COMBAT_EFFECTS = MOTIFS.flatMap(motif => MOTIONS.map(motion => ({ motif, ...motion })));
export interface CombatCue { id: number; x: number; y: number; color: string; key: string; hit: boolean; ring?: boolean }
export interface CombatLayer { cue: CombatCue; effect: number; age: number; delay: number }

export function combatLayers(cue: CombatCue): CombatLayer[] {
  if (cue.ring) return [{ cue, effect: 0, age: 0, delay: 0 }];
  let hash = 0;
  for (const char of cue.key) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  const base = hash % COMBAT_EFFECTS.length;
  return [base, (base + 17) % 50, cue.hit ? (base + 33) % 50 : (base + 29) % 50]
    .map((effect, i) => ({ cue, effect, age: 0, delay: i * .045 }));
}

export function drawCombatLayers(graphics: Graphics, layers: CombatLayer[], delta: number, tileSize: number, reduced: boolean) {
  graphics.clear();
  return layers.filter(layer => {
    layer.age += delta;
    const { cue, delay } = layer;
    const effect = COMBAT_EFFECTS[layer.effect];
    const time = layer.age - delay;
    const duration = reduced ? .18 : cue.ring ? .47 : effect.duration;
    if (time < 0) return true;
    if (time >= duration) return false;
    const progress = time / duration;
    const alpha = (1 - progress) * (cue.hit ? 1 : .72);
    const cx = (cue.x + .5) * tileSize, cy = (cue.y + .55) * tileSize;
    if (cue.ring) {
      graphics.circle(cx, cy, reduced ? 28 : 12 + 56 * (1 - (1 - progress) ** 2))
        .stroke({ color: '#ffffff', alpha: .98 * (1 - progress), width: 5 - progress * 3 });
      return true;
    }
    if (reduced || effect.motif === 'ring') {
      graphics.circle(cx, cy, reduced ? 16 : 8 + progress * effect.travel)
        .stroke({ color: cue.color, alpha, width: 3 });
      return true;
    }
    if (effect.motif === 'arc') {
      graphics.arc(cx, cy, 8 + progress * effect.travel, progress * 2, progress * 2 + Math.PI * 1.5)
        .stroke({ color: cue.color, alpha, width: 3 });
      return true;
    }
    const distance = effect.travel * (1 - (1 - progress) ** 2);
    for (let i = 0; i < effect.count; i++) {
      const angle = (i / effect.count) * Math.PI * 2 + (cue.id % 9) * .4;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const size = (cue.hit ? 5 : 3.5) * (1 - progress * .7);
      const x = cx + dx * distance * (1 - i % 3 * .15);
      const y = cy + dy * distance + effect.gravity * progress ** 2 * .5;
      switch (effect.motif) {
        case 'slash':
        case 'bar':
          graphics.moveTo(x - dx * size, y - dy * size).lineTo(x + dx * size * 2, y + dy * size * 2)
            .stroke({ color: cue.color, alpha, width: effect.motif === 'slash' ? 2.7 : 1.4 });
          break;
        case 'spark':
        case 'cross':
          graphics.moveTo(x - size, y).lineTo(x + size, y).moveTo(x, y - size).lineTo(x, y + size)
            .stroke({ color: effect.motif === 'spark' ? '#fff6da' : cue.color, alpha, width: 1.6 });
          break;
        case 'diamond':
          graphics.poly([x, y - size, x + size, y, x, y + size, x - size, y]).fill({ color: cue.color, alpha });
          break;
        case 'shard':
          graphics.poly([x, y - size, x + size, y + size, x - size * .6, y + size * .3]).fill({ color: cue.color, alpha });
          break;
        case 'drop':
          graphics.ellipse(x, y, size * .5, size).fill({ color: cue.color, alpha });
          break;
        case 'spray':
          graphics.circle(x, y, size * .75).circle(x + size * 1.8, y - size, size * .3).fill({ color: cue.color, alpha });
          break;
      }
    }
    return true;
  });
}
