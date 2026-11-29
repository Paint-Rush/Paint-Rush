import { Graphics, Sprite, type Texture } from 'pixi.js';
import type { GameState } from './model';
import { animationFrame, colorizerFrame, type SpriteAction } from './spriteAtlas';

export const COLORIZER_INK = '#41464b';

export class ColorizerActor {
  readonly body = new Sprite();
  readonly ink = new Graphics();
  private current: NonNullable<GameState['colorizer']> | null = null;
  private age = 0;
  private x = 0;
  private y = 0;
  private face = 1;
  private walk = 0;
  private hurt = 0;
  private attack = 0;
  private wake = 0;
  private defeat = 0;

  constructor(private tile: number, private fallback: () => Texture) {
    this.body.anchor.set(.5, .86);
    this.body.visible = false;
  }

  draw(npc: GameState['colorizer'], players: GameState['players'], delta: number, reduced: boolean) {
    const previous = this.current;
    this.ink.clear();
    if (npc && !previous) {
      this.age = 0;
      this.x = (npc.x + .5) * this.tile;
      this.y = (npc.y + .5) * this.tile;
      this.face = 1;
      this.walk = this.hurt = this.attack = this.wake = this.defeat = 0;
    }
    if (!npc && previous) {
      this.defeat = reduced ? 0 : .62;
      const appearance = previous.appearance ?? 'character_01';
      this.body.texture = colorizerFrame(appearance, animationFrame('knockout', 0)) ?? this.body.texture;
      this.body.label = `colorizer:${appearance}:defeat`;
    }
    this.current = npc ?? null;
    if (!npc) {
      this.defeat = Math.max(0, this.defeat - delta);
      this.body.visible = this.defeat > 0;
      if (!this.body.visible) return;
      this.body.alpha = this.defeat / .62;
      this.body.scale.y *= Math.exp(-delta * 1.5);
      this.ripple(1 - this.defeat / .62);
      return;
    }

    this.age += delta;
    const tx = (npc.x + .5) * this.tile, ty = (npc.y + .5) * this.tile;
    if (previous && (npc.x !== previous.x || npc.y !== previous.y)) {
      if (npc.x !== previous.x) this.face = npc.x > previous.x ? 1 : -1;
      this.walk = .43;
    }
    if (previous && npc.hp < previous.hp) this.hurt = .26;
    if (previous?.invincible && !npc.invincible) this.wake = .65;
    const target = players.find(player => player.id === npc.attackTargetId);
    if (npc.attackSequence !== undefined && npc.attackSequence !== previous?.attackSequence && target) {
      this.attack = .32;
      if (target.position.x !== npc.x) this.face = target.position.x > npc.x ? 1 : -1;
    }
    const easing = reduced ? 1 : 1 - Math.exp(-delta * 14);
    this.x += (tx - this.x) * easing;
    this.y += (ty - this.y) * easing;
    const action: SpriteAction = this.hurt > 0 ? 'hurt' : this.attack > 0 ? 'attack' :
      this.wake > 0 ? 'ultimate' : this.age < .44 ? 'respawn' : this.walk > 0 ? 'walk' : 'idle';
    const elapsed = action === 'hurt' ? .26 - this.hurt : action === 'attack' ? .32 - this.attack :
      action === 'ultimate' ? .65 - this.wake : this.age;
    const appearance = npc.appearance ?? 'character_01';
    this.body.texture = colorizerFrame(appearance, animationFrame(action, elapsed * 1000, reduced)) ?? this.fallback();
    this.body.label = `colorizer:${appearance}:${action}`;
    this.body.visible = true;
    this.body.width = this.body.height = 62;
    this.body.scale.x = Math.abs(this.body.scale.x) * this.face;
    const lunge = this.attack > 0 && target && !reduced ? Math.sin(Math.PI * (1 - this.attack / .32)) * 10 : 0;
    const angle = target ? Math.atan2(target.position.y - npc.y, target.position.x - npc.x) : 0;
    this.body.position.set(this.x + Math.cos(angle) * lunge, this.y + 14 + Math.sin(angle) * lunge);
    this.body.zIndex = this.y + .1;
    this.body.alpha = reduced ? 1 : Math.min(1, .24 + this.age * 3.6);
    this.body.tint = this.hurt > .12 && !reduced ? 0xc0c0c0 : 0xffffff;

    this.ink.ellipse(this.x, this.y + 15, 19, 6).fill({ color: 0x060606, alpha: .59 });
    this.ink.ellipse(this.x, this.y + 13, 22, 9).stroke({ color: npc.invincible ? 0xe9e9e9 : 0x222222, width: 2, alpha: .9 });
    if (!reduced && (npc.invincible || this.wake > 0 || this.attack > 0)) {
      this.ripple(this.wake > 0 ? 1 - this.wake / .65 : this.attack > 0 ? 1 - this.attack / .32 : (this.age % .9) / .9);
    }
    for (let i = 0; i < npc.maxHp; i++) {
      this.ink.roundRect(this.x - npc.maxHp * 4 + i * 8, this.y - 44, 6, 4, 1)
        .fill(i < npc.hp ? 0xe4e4e4 : 0x393939).stroke({ color: 0x202020, width: 1 });
    }
    this.walk = Math.max(0, this.walk - delta);
    this.hurt = Math.max(0, this.hurt - delta);
    this.attack = Math.max(0, this.attack - delta);
    this.wake = Math.max(0, this.wake - delta);
  }

  private ripple(progress: number) {
    this.ink.ellipse(this.x, this.y + 13, 19 + progress * 24, 8 + progress * 12)
      .stroke({ color: 0x181818, width: 3, alpha: (1 - progress) * .72 });
    for (let index = 0; index < 6; index++) {
      const angle = index * Math.PI / 3 + .29;
      this.ink.rect(this.x + Math.cos(angle) * (19 + progress * 26),
        this.y + 13 + Math.sin(angle) * (9 + progress * 14) - Math.sin(progress * Math.PI) * 10,
        3, 3).fill({ color: 0x252525, alpha: 1 - progress });
    }
  }
}
