/**
 * Zero-asset arcade audio: everything is synthesised with the Web Audio API.
 * Punchy CPS1-flavoured hits, sword swooshes, coins, and a small chiptune loop.
 */

type Sfx =
  | 'swing'
  | 'hit'
  | 'hitHeavy'
  | 'crash'
  | 'jump'
  | 'dash'
  | 'pickup'
  | 'throw'
  | 'death'
  | 'go'
  | 'coin'
  | 'start'
  | 'select'
  | 'roar'
  | 'arrow'
  | 'crate'
  | 'fanfare';

export class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private muted = false;
  private musicOn = false;
  private musicTimer: number | null = null;
  private step = 0;
  private nextNoteTime = 0;
  private bpm = 148;
  private pattern: 'field' | 'battle' | 'boss' | 'none' = 'none';

  private ensure(): AudioContext | null {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.4;
      this.musicGain.connect(this.master);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => undefined);
    return this.ctx;
  }

  public unlock(): void {
    this.ensure();
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.55;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private noiseBuffer(ctx: AudioContext, dur: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  private noise(dur: number, gainV: number, freq: number, type: BiquadFilterType = 'bandpass'): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, dur);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainV, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(now);
    src.stop(now + dur);
  }

  private tone(
    freq: number,
    dur: number,
    gainV: number,
    type: OscillatorType = 'square',
    freqEnd?: number,
    delay = 0
  ): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainV, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public play(sfx: Sfx): void {
    if (this.muted) return;
    switch (sfx) {
      case 'swing':
        this.noise(0.1, 0.16, 1800);
        this.tone(520, 0.08, 0.05, 'triangle', 180);
        break;
      case 'hit':
        this.tone(220, 0.09, 0.2, 'square', 70);
        this.noise(0.07, 0.22, 1400);
        break;
      case 'hitHeavy':
        this.tone(150, 0.2, 0.28, 'sawtooth', 45);
        this.noise(0.16, 0.28, 900);
        break;
      case 'crash':
        this.noise(0.35, 0.3, 600, 'lowpass');
        this.tone(90, 0.3, 0.2, 'sawtooth', 30);
        break;
      case 'jump':
        this.tone(240, 0.12, 0.09, 'square', 520);
        break;
      case 'dash':
        this.noise(0.16, 0.14, 2200, 'highpass');
        break;
      case 'pickup':
        this.tone(660, 0.07, 0.12, 'square');
        this.tone(880, 0.09, 0.12, 'square', undefined, 0.07);
        this.tone(1320, 0.12, 0.1, 'square', undefined, 0.14);
        break;
      case 'throw':
        this.tone(180, 0.18, 0.16, 'sawtooth', 420);
        this.noise(0.18, 0.14, 1200);
        break;
      case 'death':
        this.tone(300, 0.5, 0.16, 'sawtooth', 60);
        this.noise(0.4, 0.16, 500);
        break;
      case 'go':
        this.tone(880, 0.09, 0.12, 'square');
        this.tone(1174, 0.12, 0.12, 'square', undefined, 0.1);
        break;
      case 'coin':
        this.tone(988, 0.06, 0.14, 'square');
        this.tone(1319, 0.22, 0.12, 'square', undefined, 0.06);
        break;
      case 'start':
        this.tone(523, 0.1, 0.12, 'square');
        this.tone(659, 0.1, 0.12, 'square', undefined, 0.1);
        this.tone(784, 0.1, 0.12, 'square', undefined, 0.2);
        this.tone(1046, 0.22, 0.12, 'square', undefined, 0.3);
        break;
      case 'select':
        this.tone(740, 0.05, 0.1, 'square');
        break;
      case 'roar':
        this.tone(110, 0.5, 0.22, 'sawtooth', 70);
        this.noise(0.5, 0.18, 400, 'lowpass');
        break;
      case 'arrow':
        this.tone(900, 0.12, 0.08, 'triangle', 300);
        break;
      case 'crate':
        this.noise(0.2, 0.24, 900);
        this.tone(120, 0.12, 0.12, 'square', 60);
        break;
      case 'fanfare':
        [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
          this.tone(f, 0.16, 0.12, 'square', undefined, i * 0.12)
        );
        break;
    }
  }

  /* ---------------- simple looping chiptune ---------------- */

  public startMusic(pattern: 'field' | 'battle' | 'boss'): void {
    if (this.musicOn && this.pattern === pattern) return;
    this.stopMusic();
    const ctx = this.ensure();
    if (!ctx) return;
    this.musicOn = true;
    this.pattern = pattern;
    this.step = 0;
    this.bpm = pattern === 'boss' ? 168 : pattern === 'battle' ? 152 : 138;
    this.nextNoteTime = ctx.currentTime + 0.1;
    const tick = () => {
      if (!this.musicOn || !this.ctx || !this.musicGain) return;
      const spb = 60 / this.bpm / 2; // eighth notes
      while (this.nextNoteTime < this.ctx.currentTime + 0.25) {
        this.scheduleStep(this.step, this.nextNoteTime);
        this.step = (this.step + 1) % 32;
        this.nextNoteTime += spb;
      }
      this.musicTimer = window.setTimeout(tick, 60);
    };
    tick();
  }

  public stopMusic(): void {
    this.musicOn = false;
    this.pattern = 'none';
    if (this.musicTimer !== null) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public setMusicVolume(v: number): void {
    if (this.musicGain) this.musicGain.gain.value = v;
  }

  private scheduleStep(step: number, when: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    const boss = this.pattern === 'boss' || this.pattern === 'battle';
    const root = boss ? 0 : 0;
    const bassSeq = boss ? [0, 0, 0, 3, 0, 0, 5, 3] : [0, 0, 7, 0, 5, 5, 3, 3];
    const leadSeq = boss ? [12, 15, 18, 22, 18, 15, 12, 10] : [12, 15, 19, 15, 12, 10, 12, 7];
    const bar = Math.floor(step / 8) % 8;
    const beat = step % 8;
    const baseFreq = (semis: number) => 110 * Math.pow(2, (semis + root) / 12);

    // bass every other step
    if (beat % 2 === 0) {
      const f = baseFreq(bassSeq[bar] - 12);
      this.musicTone(f, when, 0.14, 'square', 0.22, 0.1);
    }
    // lead melody
    if (beat % 2 === 1 || bar % 2 === 1) {
      const f = baseFreq(leadSeq[(bar + beat) % 8]);
      this.musicTone(f, when + 0.01, 0.06, 'triangle', 0.14, 0.08);
    }
    // drums
    if (beat === 0 || beat === 4) {
      this.musicNoise(when, 0.09, 160, 0.12);
      this.musicTone(60, when, 0.14, 'sine', 0.12, 0.03);
    } else if (beat === 2 || beat === 6) {
      this.musicNoise(when, 0.05, 3200, 0.06, 'highpass');
    }
  }

  private musicTone(freq: number, when: number, gainV: number, type: OscillatorType, dur: number, attack = 0.01): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(gainV, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(g).connect(this.musicGain);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  private musicNoise(when: number, gainV: number, freq: number, dur: number, type: BiquadFilterType = 'bandpass'): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, dur);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainV, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(filter).connect(g).connect(this.musicGain);
    src.start(when);
    src.stop(when + dur);
  }
}
