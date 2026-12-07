/**
 * 程序化背景音乐：用五声音阶（宫商角徵羽）即兴循环，纯 WebAudio 合成，
 * 不含任何音频素材。默认关闭，玩家在顶栏点「乐」开启。
 */
import { setSfxEnabled } from './sfx';

let ctx: AudioContext | null = null;
let enabled = false;
let timer: ReturnType<typeof setInterval> | null = null;
let step = 0;

/** 五声音阶（D 宫）两个八度，索引取模循环 */
const SCALE = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];
/** 8 小节旋律骨架：音阶级数，-1 表示休止 */
const MELODY = [0, 2, 4, 2, 5, 4, 2, -1, 0, 3, 5, 3, 6, 5, 3, -1];
/** 激昂战斗曲：跳进更多、节奏更密（战场时切换） */
const BATTLE_MELODY = [0, 4, 2, 5, 4, 6, 5, 3, 0, 4, 7, 6, 5, 4, 2, 0];
/**
 * 曲目 [推定]：原版有内政曲与战斗曲两套 BGM。
 * 这里用两段五声音阶旋律 + 不同速度模拟，战斗 340ms、内政 480ms。
 */
export type MusicTrack = 'peace' | 'battle';
let track: MusicTrack = 'peace';

export function setMusicTrack(next: MusicTrack): void {
  if (track === next) return;
  track = next;
  if (timer !== null) {
    clearInterval(timer);
    timer = setInterval(tick, intervalFor(track));
  }
}

export function currentMusicTrack(): MusicTrack {
  return track;
}

function intervalFor(t: MusicTrack): number {
  return t === 'battle' ? 340 : 480;
}
/** 低音每四拍一次 */
const BASS = [0, 0, 3, 3];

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

function note(freq: number, duration: number, gain: number, type: OscillatorType): void {
  const ac = audioCtx();
  if (!ac) return;
  try {
    if (ac.state === 'suspended') void ac.resume();
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    amp.gain.setValueAtTime(0.0001, ac.currentTime);
    amp.gain.exponentialRampToValueAtTime(gain, ac.currentTime + 0.03);
    amp.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);
    osc.connect(amp).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + duration);
  } catch {
    /* 静默失败 */
  }
}

function tick(): void {
  const melody = track === 'battle' ? BATTLE_MELODY : MELODY;
  const idx = melody[step % melody.length]!;
  if (idx >= 0) {
    note(SCALE[idx % SCALE.length]!, track === 'battle' ? 0.26 : 0.42, 0.018, 'triangle');
    // 战斗曲加一层五度，听感更紧张
    if (track === 'battle' && step % 2 === 0) {
      note(SCALE[(idx + 2) % SCALE.length]! * 2, 0.2, 0.008, 'square');
    }
  }
  if (step % 4 === 0) {
    const b = BASS[(step / 4) % BASS.length]!;
    note(SCALE[b]! / 2, 0.9, 0.02, 'sine');
  }
  step += 1;
}

export function isMusicEnabled(): boolean {
  return enabled;
}

export function setMusicEnabled(on: boolean): void {
  enabled = on;
  if (on) {
    if (timer !== null) return;
    tick();
    timer = setInterval(tick, intervalFor(track));
  } else if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

export function toggleMusic(): boolean {
  setMusicEnabled(!enabled);
  return enabled;
}

/** 音效总开关与音乐共用一套「声音」开关：关闭音效时音乐也停 */
export function applySoundSwitch(sfxOn: boolean): void {
  setSfxEnabled(sfxOn);
  if (!sfxOn) setMusicEnabled(false);
}
