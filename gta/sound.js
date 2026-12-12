'use strict';

// Original four-channel synth loop and arcade effects, all generated locally.
// The AudioContext is only created by a player gesture; silence is a valid fallback.
class Sound {
  constructor(settings) {
    this.settings = settings;
    this.beat = 0;
    this.next = 0;
    this.step = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    if (!window.AudioContext) return;
    try {
      const ctx = this.ctx = new AudioContext();
      this.music = ctx.createGain(); this.sfx = ctx.createGain();
      this.music.connect(ctx.destination); this.sfx.connect(ctx.destination);
      this.volume();
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      this.noise = buffer;
      this.motor = this.continuous('sawtooth', 265);
      this.siren = this.continuous('sine', 1050);
      this.tires = this.continuous('noise', 1450);
    } catch { this.ctx = null; }
  }

  volume() {
    if (!this.ctx) return;
    const { muted, music, effects } = this.settings;
    const time = this.ctx.currentTime;
    this.music.gain.setTargetAtTime(muted ? 0 : music / 100, time, 0.02);
    this.sfx.gain.setTargetAtTime(muted ? 0 : effects / 100, time, 0.02);
  }

  source(type, hz) {
    if (type === 'noise') {
      const node = this.ctx.createBufferSource(); node.buffer = this.noise; node.loop = true;
      return node;
    }
    const node = this.ctx.createOscillator(); node.type = type; node.frequency.value = hz;
    return node;
  }

  continuous(type, cutoff) {
    const filter = this.ctx.createBiquadFilter(), gain = this.ctx.createGain();
    filter.frequency.value = cutoff;
    gain.gain.value = 0;
    const osc = this.source(type, 80);
    osc.connect(filter).connect(gain).connect(this.sfx);
    osc.start();
    return (hz, volume) => {
      const time = this.ctx.currentTime;
      if (osc.frequency) osc.frequency.setTargetAtTime(hz, time, 0.04);
      gain.gain.setTargetAtTime(volume, time, 0.05);
    };
  }

  tone(type, hz, duration, level, at, bus, end) {
    const osc = this.source(type, hz);
    const gain = this.ctx.createGain();
    if (end) osc.frequency.exponentialRampToValueAtTime(end, at + duration);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(level, at + Math.min(0.017, duration / 4));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain).connect(bus);
    osc.start(at); osc.stop(at + duration + 0.01);
  }

  play(sound) {
    if (!this.ctx || this.settings.muted) return;
    const time = this.ctx.currentTime;
    const note = (hz, type = 'triangle', length = 0.18, level = 0.17, wait = 0, end) =>
      this.tone(type, hz, length, level, time + wait, this.sfx, end);
    switch (sound) {
      case 'menu': note(588, 'square', 0.08, 0.05); break;
      case 'select': note(440); note(660, 'triangle', 0.2, 0.18, 0.055); break;
      case 'enter': note(140, 'triangle', 0.26, 0.4, 0, 40); note(66, 'sawtooth', 0.3, 0.08, 0.1, 153); break;
      case 'exit': note(100, 'triangle', 0.22, 0.34, 0, 48); break;
      case 'bell': note(1318, 'sine', 0.2, 0.15); note(1760, 'sine', 0.22, 0.12, 0.07); break;
      case 'horn': note(308, 'sawtooth', 0.43, 0.1); note(370, 'square', 0.39, 0.06); break;
      case 'crash': note(0, 'noise', 0.35, 0.22); note(131, 'triangle', 0.38, 0.6, 0, 32); break;
      case 'jump': note(116, 'triangle', 0.55, 0.27, 0, 980); break;
      case 'swing': note(0, 'noise', 0.14, 0.07); break;
      case 'hit': note(0, 'noise', 0.14, 0.17); note(108, 'sine', 0.22, 0.35, 0, 42); break;
      case 'cash': note(988); note(1318, 'triangle', 0.35, 0.18, 0.08); break;
      case 'ding': note(880); note(1108, 'sine', 0.32, 0.12, 0.07); break;
      case 'error': note(311, 'square', 0.52, 0.09, 0, 78); break;
      case 'complete':
        [330, 440, 554, 659, 880].forEach((n, i) => note(n, 'triangle', 0.57, 0.26, i * 0.08));
        break;
    }
  }

  score(t, beat) {
    const i = beat % 16;
    const root = [45, 41, 48, 43, 45, 41, 48, 40][Math.floor(beat / 16) % 8];
    const chord = [0, root === 45 || root === 40 ? 3 : 4, 7, 14];
    const note = (semitones, length, volume, type = 'triangle') => {
      this.tone(type, 440 * 2 ** ((root + semitones - 69) / 12), length, volume, t, this.music);
    };
    if (i % 4 === 0) this.tone('sine', 129, 0.3, 0.35, t, this.music, 42);
    if (i % 8 === 4) this.tone('noise', 0, 0.21, 0.075, t, this.music);
    if (i % 2 === 0) this.tone('noise', 0, 0.06, 0.026, t, this.music);
    if ([0, 3, 6, 8, 10, 14].includes(i)) note(i === 14 ? -5 : -12, 0.46, 0.32);
    if (i === 0 || i === 10) for (const pitch of chord) note(pitch + 12, 1.18, 0.07);
    if (i % 2 || i === 8) note(chord[[0, 2, 1, 2, 3, 2, 1, 2][i >> 1]] + 24, 0.3, 0.024, 'square');
  }

  update(game, playing) {
    if (game) for (const name of game.sounds.splice(0)) this.play(name);
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime, c = playing && game?.car;
    this.motor(c ? 38 + Math.abs(c.speed) * 0.45 : 40, c && c.model !== 'bicycle' ? (c.model === 'motorcycle' ? 0.08 : 0.11) : 0);
    this.tires(0, c?.drift ? 0.1 : c?.boosting ? 0.065 : 0);
    this.siren(705 + 165 * Math.sin(t * 5.6), playing && game?.heat ? 0.03 : 0);
    if (playing && !c && game.player.walking && t > this.step) {
      this.tone('noise', 0, 0.075, 0.027, t, this.sfx);
      this.step = t + 0.18;
    }
    if (this.settings.muted || !this.settings.music || (game && !playing)) return;
    this.next = Math.max(t, this.next);
    while (this.next < t + 0.1) {
      this.score(this.next, this.beat++);
      this.next += 60 / ((game?.heat ? 127 : 104) * 4);
    }
  }
}
