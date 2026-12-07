/**
 * 程序化音效：用 WebAudio 合成短促的方波/噪声，不依赖任何音频素材。
 * 浏览器在首次用户交互前不允许播放，这里全部 try/catch 兜底。
 */
let ctx: AudioContext | null = null;
let enabled = true;

type Ctor = typeof AudioContext;

function audioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (ctx) return ctx;
  const w = window as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor };
  const AC = w.AudioContext ?? w.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch {
    ctx = null;
  }
  return ctx;
}

export function setSfxEnabled(on: boolean): void {
  enabled = on;
}

export function isSfxEnabled(): boolean {
  return enabled;
}

interface ToneOptions {
  freq: number;
  /** 秒 */
  duration: number;
  type?: OscillatorType;
  gain?: number;
  slideTo?: number;
}

function tone({ freq, duration, type = 'square', gain = 0.05, slideTo }: ToneOptions): void {
  const ac = audioCtx();
  if (!ac) return;
  try {
    if (ac.state === 'suspended') void ac.resume();
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo !== undefined) {
      osc.frequency.linearRampToValueAtTime(slideTo, ac.currentTime + duration);
    }
    amp.gain.setValueAtTime(gain, ac.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);
    osc.connect(amp).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + duration);
  } catch {
    /* 静默失败：音效不是必需品 */
  }
}

const SOUNDS = {
  click: () => tone({ freq: 660, duration: 0.05, gain: 0.03 }),
  ok: () => {
    tone({ freq: 880, duration: 0.06, gain: 0.035 });
    setTimeout(() => tone({ freq: 1320, duration: 0.08, gain: 0.03 }), 60);
  },
  error: () => tone({ freq: 220, duration: 0.16, type: 'sawtooth', gain: 0.045, slideTo: 120 }),
  hit: () => {
    tone({ freq: 320, duration: 0.08, type: 'square', gain: 0.05, slideTo: 90 });
  },
  march: () => tone({ freq: 440, duration: 0.18, type: 'triangle', gain: 0.05, slideTo: 660 }),
  capture: () => {
    tone({ freq: 523, duration: 0.1, gain: 0.04 });
    setTimeout(() => tone({ freq: 659, duration: 0.1, gain: 0.04 }), 100);
    setTimeout(() => tone({ freq: 784, duration: 0.16, gain: 0.04 }), 200);
  },
  defeat: () => {
    tone({ freq: 392, duration: 0.18, type: 'triangle', gain: 0.05, slideTo: 196 });
  },
  /** 军师建言 / 攻城锤 / 单挑鼓点：原版类似的短促提示音 [推定] */
  drum: () => {
    tone({ freq: 120, duration: 0.09, type: 'sine', gain: 0.06, slideTo: 80 });
    setTimeout(() => tone({ freq: 100, duration: 0.1, type: 'sine', gain: 0.05 }), 100);
  },
  gong: () => {
    tone({ freq: 294, duration: 0.5, type: 'triangle', gain: 0.045, slideTo: 262 });
  },
  coin: () => {
    tone({ freq: 1046, duration: 0.05, gain: 0.03 });
    setTimeout(() => tone({ freq: 1568, duration: 0.07, gain: 0.025 }), 50);
  },
  /** 光标移动：一格短促的「哔」 */
  cursor: () => tone({ freq: 1240, duration: 0.03, gain: 0.025 }),
  /** 确认：两级菜单选完 / 下达指令 */
  confirm: () => {
    tone({ freq: 988, duration: 0.04, gain: 0.035 });
    setTimeout(() => tone({ freq: 1245, duration: 0.05, gain: 0.03 }), 45);
  },
  /** 回退（Esc / 返回上一级） */
  cancel: () => tone({ freq: 494, duration: 0.06, type: 'triangle', gain: 0.035, slideTo: 330 }),
  /** 打字机逐行吐字的细碎声 */
  type: () => tone({ freq: 1600, duration: 0.012, gain: 0.012 }),
  /** 人物特写登场：上行琶音 */
  spotlight: () => {
    [523, 659, 784, 1046].forEach((f, i) =>
      setTimeout(() => tone({ freq: f, duration: 0.09, gain: 0.035 }), i * 70),
    );
  },
} as const;

export type SfxName = keyof typeof SOUNDS;

export function playSfx(name: SfxName): void {
  if (!enabled) return;
  SOUNDS[name]();
}
