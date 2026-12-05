/**
 * Procedural audio: every sound and note is synthesised with WebAudio.
 *
 * Music is a small generative score: a drone bed, a plucked harp arpeggio in a
 * minor mode, sparse percussion and a mournful horn that answers every few
 * bars. Each area picks a mode/tempo to set its mood.
 */
type MusicTrack = "tavern" | "town" | "temple" | "harbor" | "marsh" | "gate" | "hollow" | "menu" | "battle" | "victory";

interface TrackDef {
  root: number;
  scale: number[];
  tempo: number;
  drone: boolean;
  pluck: "harp" | "lute" | "bell" | "dark";
  percussion: number;
  horn: boolean;
}

const SCALES: Record<string, number[]> = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
};

const TRACKS: Record<MusicTrack, TrackDef> = {
  menu: { root: 55, scale: SCALES.minor, tempo: 46, drone: true, pluck: "harp", percussion: 0, horn: true },
  tavern: { root: 62, scale: SCALES.dorian, tempo: 78, drone: false, pluck: "lute", percussion: 35, horn: false },
  town: { root: 57, scale: SCALES.aeolian, tempo: 60, drone: true, pluck: "harp", percussion: 12, horn: true },
  temple: { root: 50, scale: SCALES.phrygian, tempo: 44, drone: true, pluck: "bell", percussion: 0, horn: true },
  harbor: { root: 53, scale: SCALES.aeolian, tempo: 52, drone: true, pluck: "dark", percussion: 8, horn: true },
  marsh: { root: 48, scale: SCALES.phrygian, tempo: 50, drone: true, pluck: "dark", percussion: 18, horn: false },
  gate: { root: 46, scale: SCALES.phrygian, tempo: 40, drone: true, pluck: "dark", percussion: 24, horn: true },
  hollow: { root: 42, scale: SCALES.phrygian, tempo: 36, drone: true, pluck: "dark", percussion: 10, horn: false },
  battle: { root: 55, scale: SCALES.minor, tempo: 132, drone: true, pluck: "dark", percussion: 85, horn: true },
  victory: { root: 60, scale: SCALES.major, tempo: 96, drone: false, pluck: "harp", percussion: 20, horn: true },
};

export class AudioEngine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  musicBus: GainNode | null = null;
  sfxBus: GainNode | null = null;
  private currentTrack: MusicTrack | null = null;
  private nextNoteAt = 0;
  private step = 0;
  private timer = 0;
  private noiseBuffer: AudioBuffer | null = null;
  musicVolume = 0.5;
  sfxVolume = 0.7;
  enabled = true;
  private lastSfx = 0;

  init(): void {
    if (this.ctx) return;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = this.musicVolume * 0.55;
    this.musicBus.connect(this.master);
    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.sfxVolume;
    this.sfxBus.connect(this.master);
    this.noiseBuffer = this.makeNoise(2);
    this.timer = window.setInterval(() => this.schedule(), 90);
  }

  resume(): void {
    this.init();
    void this.ctx?.resume();
  }

  setMusicVolume(v: number): void {
    this.musicVolume = v;
    if (this.musicBus) this.musicBus.gain.value = v * 0.55;
  }

  setSfxVolume(v: number): void {
    this.sfxVolume = v;
    if (this.sfxBus) this.sfxBus.gain.value = v;
  }

  private makeNoise(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /* ------------------------------------------------------------------ music */

  playMusic(track: MusicTrack): void {
    if (!this.ctx) return;
    if (this.currentTrack === track) return;
    this.currentTrack = track;
    this.step = 0;
    this.nextNoteAt = this.ctx.currentTime + 0.1;
  }

  stopMusic(): void {
    this.currentTrack = null;
  }

  private schedule(): void {
    if (!this.ctx || !this.musicBus || !this.currentTrack || !this.enabled) return;
    if (this.ctx.state !== "running") return;
    const track = TRACKS[this.currentTrack];
    const beat = 60 / track.tempo;
    while (this.nextNoteAt < this.ctx.currentTime + 0.4) {
      this.playStep(track, this.step, this.nextNoteAt, beat);
      const pattern = this.step % 16;
      this.nextNoteAt += pattern === 15 ? beat * 2 : beat * (pattern % 4 === 3 ? 1.5 : 1);
      this.step++;
    }
  }

  private playStep(track: TrackDef, step: number, when: number, _beat: number): void {
    const scale = track.scale;
    const n = step % 16;
    // drone every bar
    if (track.drone && n === 0) {
      this.tone(midi(track.root - 12), when, 3.6, "sine", 0.15, this.musicBus!, 0.01, 1.6);
      this.tone(midi(track.root - 5), when, 3.6, "triangle", 0.06, this.musicBus!, 0.4, 1.2);
    }
    // melodic pluck on a wandering pentatonic path
    if (n % 2 === 0 || track.pluck === "dark") {
      const degree = [0, 2, 4, 3, 5, 4, 2, 1][Math.floor(step / 2) % 8];
      const octave = track.pluck === "dark" && step % 32 > 20 ? -12 : 0;
      const note = midi(track.root + scale[degree % scale.length] + octave + 12);
      const gain = track.pluck === "bell" ? 0.11 : track.pluck === "lute" ? 0.09 : 0.08;
      this.pluck(note, when, track.pluck, gain);
      if (step % 16 === 5) this.pluck(midi(track.root + scale[(degree + 2) % scale.length] + 12), when + 0.12, track.pluck, gain * 0.7);
    }
    // horn call
    if (track.horn && step % 32 === 24) {
      const note = midi(track.root + scale[2] + 12);
      this.tone(note, when, 2.2, "sawtooth", 0.045, this.musicBus!, 0.35, 0.9, 260);
      this.tone(note * 1.005, when, 2.2, "sawtooth", 0.03, this.musicBus!, 0.35, 0.9, 300);
    }
    // percussion
    if (track.percussion > 0 && n % 4 === 0 && Math.random() < track.percussion / 100) {
      this.drum(when, n === 0 ? 1 : 0.5);
    }
    if (track.percussion > 60 && n % 8 === 4) this.snare(when);
  }

  private midiFreq(n: number): number {
    return 440 * Math.pow(2, (n - 69) / 12);
  }

  private pluck(note: number, when: number, kind: "harp" | "lute" | "bell" | "dark", gain: number): void {
    const ctx = this.ctx!;
    const freq = this.midiFreq(note);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = kind === "bell" || kind === "harp" ? "triangle" : kind === "lute" ? "sawtooth" : "sine";
    osc.frequency.value = freq;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(kind === "bell" ? 4200 : 2600, when);
    filter.frequency.exponentialRampToValueAtTime(600, when + 0.9);
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, when + (kind === "bell" ? 2.4 : 1.1));
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus!);
    osc.start(when);
    osc.stop(when + 2.6);
  }

  private tone(freq: number, when: number, dur: number, type: OscillatorType, gain: number, bus: AudioNode, attack: number, release: number, detune = 0): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = detune;
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(gain, when + attack);
    g.gain.setValueAtTime(gain, when + Math.max(attack, dur - release));
    g.gain.linearRampToValueAtTime(0.0001, when + dur);
    osc.connect(g);
    g.connect(bus);
    osc.start(when);
    osc.stop(when + dur + 0.05);
  }

  private drum(when: number, strength: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(120, when);
    osc.frequency.exponentialRampToValueAtTime(42, when + 0.22);
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(0.12 * strength, when + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.42);
    osc.connect(g);
    g.connect(this.musicBus!);
    osc.start(when);
    osc.stop(when + 0.45);
  }

  private snare(when: number): void {
    const ctx = this.ctx!;
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const g = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1400;
    g.gain.setValueAtTime(0.07, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus!);
    src.start(when);
    src.stop(when + 0.2);
  }

  /* -------------------------------------------------------------------- sfx */

  private noiseBurst(duration: number, freq: number, q: number, gain: number, type: BiquadFilterType = "bandpass"): void {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer || !this.sfxBus) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    const now = ctx.currentTime;
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxBus);
    src.start(now);
    src.stop(now + duration);
  }

  private blip(freqs: number[], duration: number, gain: number, type: OscillatorType = "square", slideTo?: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f, now + i * 0.02);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + i * 0.02 + duration);
      g.gain.setValueAtTime(0, now + i * 0.02);
      g.gain.linearRampToValueAtTime(gain, now + i * 0.02 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.02 + duration);
      osc.connect(g);
      g.connect(this.sfxBus!);
      osc.start(now + i * 0.02);
      osc.stop(now + i * 0.02 + duration + 0.02);
    });
  }

  play(id: string): void {
    if (!this.ctx || !this.enabled || this.ctx.state !== "running") return;
    // throttle identical rapid-fire sounds
    const now = performance.now();
    if (now - this.lastSfx < 22) return;
    this.lastSfx = now;
    switch (id) {
      case "hit":
        this.noiseBurst(0.12, 1800, 0.7, 0.35);
        break;
      case "miss":
        this.noiseBurst(0.16, 900, 1.2, 0.16);
        break;
      case "crit":
        this.noiseBurst(0.2, 2600, 0.6, 0.4);
        this.blip([220], 0.18, 0.15, "triangle", 90);
        break;
      case "death":
        this.noiseBurst(0.4, 420, 0.8, 0.28, "lowpass");
        this.blip([180], 0.4, 0.12, "sawtooth", 60);
        break;
      case "death_party":
        this.blip([300, 240, 180], 0.5, 0.14, "sawtooth", 90);
        break;
      case "save":
        this.blip([880, 1320], 0.18, 0.1, "triangle");
        break;
      case "cast":
        this.noiseBurst(0.5, 2400, 2, 0.14);
        this.blip([440, 660, 880, 1320], 0.5, 0.06, "sine", 1760);
        break;
      case "potion":
        this.blip([520, 700, 880], 0.14, 0.09, "sine");
        break;
      case "coin":
        this.blip([1200, 1600, 2100], 0.09, 0.07, "square");
        break;
      case "equip":
        this.noiseBurst(0.1, 3200, 3, 0.2);
        break;
      case "order_move":
        this.blip([300], 0.06, 0.03, "triangle");
        break;
      case "order_attack":
        this.blip([260, 200], 0.08, 0.09, "square");
        break;
      case "order_talk":
        this.blip([500, 620], 0.08, 0.05, "sine");
        break;
      case "order_interact":
        this.blip([400, 480], 0.07, 0.05, "triangle");
        break;
      case "select":
        this.blip([620], 0.05, 0.04, "triangle");
        break;
      case "dialogue":
        this.blip([330, 392], 0.12, 0.05, "sine");
        break;
      case "dialogue_advance":
        this.blip([600], 0.04, 0.02, "sine");
        break;
      case "panel":
        this.noiseBurst(0.18, 700, 1.2, 0.10, "lowpass");
        break;
      case "page":
        this.noiseBurst(0.14, 2200, 2, 0.08);
        break;
      case "pause":
        this.blip([440, 330], 0.1, 0.07, "sine");
        break;
      case "unpause":
        this.blip([330, 440], 0.1, 0.07, "sine");
        break;
      case "rest":
        this.blip([392, 523, 659, 784], 0.6, 0.05, "sine");
        break;
      case "door":
        this.noiseBurst(0.5, 240, 0.6, 0.30, "lowpass");
        break;
      case "error":
        this.blip([180, 150], 0.14, 0.08, "square");
        break;
      case "hurt":
        this.blip([240, 180], 0.12, 0.1, "sawtooth");
        break;
      default:
        break;
    }
  }

  /** Stop scheduling and close the context (page teardown). */
  dispose(): void {
    window.clearInterval(this.timer);
    this.stopMusic();
    void this.ctx?.close();
    this.ctx = null;
  }
}

function midi(n: number): number {
  return 440 * Math.pow(2, (n - 69) / 12);
}

export const audio = new AudioEngine();
