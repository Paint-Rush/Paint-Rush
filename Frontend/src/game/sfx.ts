// 합성 효과음 모듈. 외부 음원 파일을 쓰지 않고 Web Audio API 오실레이터/노이즈로 직접 생성한다.
// 같은 소리가 반복돼도 피로하지 않도록 피치·볼륨을 매번 살짝 무작위로 흔든다.
// 이벤트 ↔ 효과음 매핑표는 CHANGES.md 참고.

const VOLUME_KEY = 'paint-rush-sfx-volume';

function readVolume(): number {
  try {
    const raw = window.localStorage.getItem(VOLUME_KEY);
    const value = raw === null ? 70 : Number(raw);
    return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 70;
  } catch {
    return 70;
  }
}

export function getSfxVolume(): number {
  return readVolume();
}

export function setSfxVolume(value: number): void {
  try {
    window.localStorage.setItem(VOLUME_KEY, String(Math.max(0, Math.min(100, Math.round(value)))));
  } catch {
    // 브라우저가 저장을 막아도(프라이빗 모드 등) 소리 자체는 계속 재생되게 둔다.
  }
}

let ctx: AudioContext | null = null;
let output: GainNode | null = null;
let soundSequence = 0;
export function sfxSequence(): number { return soundSequence; }
let noiseBuffer: AudioBuffer | null = null;

function audioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) {
    ctx = new Ctor();
    output = ctx.createGain();
    output.gain.value = 1.65;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 4;
    limiter.ratio.value = 10;
    limiter.attack.value = .004;
    limiter.release.value = .13;
    output.connect(limiter).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

/** 첫 사용자 제스처(클릭 등)에서 호출해 브라우저의 오디오 자동재생 제한을 풀어둔다. */
export function unlockAudio(): void {
  audioContext();
}

function jitter(base: number, spread: number): number {
  return base * (1 + (Math.random() * 2 - 1) * spread);
}

interface ToneSpec {
  freq: number;
  duration: number;
  type?: OscillatorType;
  peak?: number;
  glideTo?: number;
  delay?: number;
}

function tone({ freq, duration, type = 'square', peak = 0.18, glideTo, delay = 0 }: ToneSpec): void {
  const context = audioContext();
  if (!context || readVolume() <= 0) return;
  soundSequence++;
  const start = context.currentTime + delay;
  const osc = context.createOscillator();
  osc.type = type;
  const f = jitter(freq, 0.03);
  osc.frequency.setValueAtTime(f, start);
  if (glideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, glideTo), start + duration);
  const gain = context.createGain();
  const amount = jitter(peak, 0.12) * (readVolume() / 100);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, amount), start + Math.min(0.02, duration / 4));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(output ?? context.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function ensureNoiseBuffer(context: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === context.sampleRate) return noiseBuffer;
  const length = context.sampleRate * 1;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  noiseBuffer = buffer;
  return buffer;
}

function noiseBurst(duration: number, peak = 0.2, filterFreq = 1200, delay = 0): void {
  const context = audioContext();
  if (!context || readVolume() <= 0) return;
  soundSequence++;
  const start = context.currentTime + delay;
  const source = context.createBufferSource();
  source.buffer = ensureNoiseBuffer(context);
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = jitter(filterFreq, 0.15);
  const gain = context.createGain();
  const amount = jitter(peak, 0.15) * (readVolume() / 100);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, amount), start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(output ?? context.destination);
  source.start(start);
  source.stop(start + duration + 0.02);
}

function arpeggio(freqs: number[], step: number, type: OscillatorType = 'square', peak = 0.16): void {
  freqs.forEach((freq, index) => tone({ freq, duration: step * 1.4, type, peak, delay: index * step }));
}

/** 대역폭을 가진 노이즈로 만드는 부드러운 스와시/휘파람 소리. 화면 전환처럼 공간이 움직이는 느낌에 쓴다. */
function whoosh(duration: number, peak: number, freqFrom: number, freqTo: number, delay = 0): void {
  const context = audioContext();
  if (!context || readVolume() <= 0) return;
  soundSequence++;
  const start = context.currentTime + delay;
  const source = context.createBufferSource();
  source.buffer = ensureNoiseBuffer(context);
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(jitter(freqFrom, 0.08), start);
  filter.frequency.exponentialRampToValueAtTime(Math.max(60, jitter(freqTo, 0.08)), start + duration);
  const gain = context.createGain();
  const amount = jitter(peak, 0.1) * (readVolume() / 100);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, amount), start + duration * 0.4);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(output ?? context.destination);
  source.start(start);
  source.stop(start + duration + 0.02);
}

// ---- UI: 기계음·아케이드풍 대신 부드러운 사인파 톤 위주의 모던 웹 상호작용 사운드 ----
export const uiHover = () => tone({ freq: 880, duration: 0.045, type: 'sine', peak: 0.03 });
export const uiClick = () => { noiseBurst(0.025, 0.05, 3400); tone({ freq: 660, duration: 0.05, type: 'sine', peak: 0.065, glideTo: 580 }); };
export const uiToggle = () => tone({ freq: 520, duration: 0.09, type: 'sine', peak: 0.07, glideTo: 660 });
export const uiError = () => tone({ freq: 320, duration: 0.15, type: 'triangle', peak: 0.09, glideTo: 220 });
export const uiOpen = () => { tone({ freq: 500, duration: 0.12, type: 'sine', peak: 0.055, glideTo: 640 }); tone({ freq: 640, duration: 0.14, type: 'sine', peak: 0.04, glideTo: 760, delay: 0.03 }); };
export const uiClose = () => tone({ freq: 580, duration: 0.11, type: 'sine', peak: 0.05, glideTo: 400 });

/** 화면전환 전용: 짧고 부드러운 공기 스와시. forward는 올라가는 전환, back은 내려가는 전환. */
export const screenTransition = (direction: 'forward' | 'back' = 'forward') =>
  whoosh(0.24, 0.07, direction === 'forward' ? 520 : 820, direction === 'forward' ? 1500 : 360);

// ---- 로비/매칭 ----
export const matchFound = () => arpeggio([392, 494, 587, 784], 0.07, 'square', 0.14);
export const gameStart = () => arpeggio([262, 330, 392, 523], 0.08, 'square', 0.16);

// ---- 카드/전투 ----
export const cardMove = () => tone({ freq: 300, duration: 0.09, type: 'triangle', peak: 0.13, glideTo: 520 });
export const cardAttack = () => tone({ freq: 220, duration: 0.11, type: 'sawtooth', peak: 0.15, glideTo: 90 });
export const cardUltimate = () => { arpeggio([220, 330, 440, 660], 0.06, 'sawtooth', 0.16); noiseBurst(0.3, 0.1, 2200, 0.22); };
export const attackHit = () => { noiseBurst(0.12, 0.22, 2600); tone({ freq: 140, duration: 0.09, type: 'square', peak: 0.1 }); };
export const tilePainted = () => tone({ freq: 660, duration: 0.04, type: 'sine', peak: 0.035 });
export const playerDamaged = () => tone({ freq: 260, duration: 0.16, type: 'sawtooth', peak: 0.16, glideTo: 130 });
export const playerKnockedOut = () => { tone({ freq: 220, duration: 0.4, type: 'sawtooth', peak: 0.18, glideTo: 55 }); noiseBurst(0.35, 0.12, 900, 0.05); };
export const playerRespawned = () => arpeggio([330, 440, 587], 0.06, 'triangle', 0.12);
export const stunApplied = () => { tone({ freq: 500, duration: 0.25, type: 'sine', peak: 0.12, glideTo: 460 }); tone({ freq: 505, duration: 0.25, type: 'sine', peak: 0.1, delay: 0.03 }); };
export const bombArmed = () => { tone({ freq: 880, duration: 0.05, type: 'square', peak: 0.1 }); tone({ freq: 880, duration: 0.05, type: 'square', peak: 0.1, delay: 0.12 }); };
export const bombExploded = () => { noiseBurst(0.4, 0.26, 1400); tone({ freq: 90, duration: 0.3, type: 'sine', peak: 0.16 }); };

// ---- 결과 ----
export const victory = () => arpeggio([392, 494, 587, 784, 988], 0.1, 'square', 0.18);
export const defeat = () => arpeggio([392, 330, 262, 196], 0.14, 'sawtooth', 0.14);

export const uiPurchase = () => {
  tone({ freq: 523, duration: .16, type: 'sine', peak: .08 });
  tone({ freq: 659, duration: .19, type: 'sine', peak: .07, delay: .08 });
  tone({ freq: 1047, duration: .3, type: 'sine', peak: .065, delay: .16 });
};

export const finalCount = (seconds: number) =>
  tone({ freq: seconds <= 3 ? 930 : 680, duration: .11, type: 'triangle', peak: .14, glideTo: seconds <= 3 ? 690 : 540 });

export function combatImpact(incoming: boolean) {
  noiseBurst(.12, incoming ? .26 : .19, incoming ? 1200 : 2900);
  tone({ freq: incoming ? 165 : 220, duration: .15, type: 'triangle', peak: .22, glideTo: 80 });
  tone({ freq: incoming ? 410 : 710, duration: .07, type: 'sine', peak: .13, delay: .026 });
}

export function ultimateCredit() {
  tone({ freq: 440, duration: .14, type: 'triangle', peak: .13, glideTo: 625 });
  tone({ freq: 810, duration: .18, type: 'sine', peak: .12, delay: .09 });
}
