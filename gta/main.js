'use strict';

const $ = id => document.getElementById(id);
const $$ = query => [...document.querySelectorAll(query)];
const text = (id, value) => {
  const el = $(id);
  if (el.textContent !== String(value)) el.textContent = value;
};
const money = n => '$' + n.toLocaleString('en-US');
const saveKey = 'neon-district:melbourne-survey:1';
const settingsKey = 'neon-district:settings:1';
function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function store(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Private browsing: keep playing in memory. */ }
}

class Input {
  constructor(app) {
    this.app = app;
    this.keys = new Set();
    this.holds = new Map();
    this.stick = { x: 0, y: 0 };
    window.addEventListener('keydown', e => this.keydown(e));
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.clear());
    $('game').addEventListener('pointerdown', e => {
      if (!app.playing || e.button !== 0) return;
      const { view, game } = app;
      const x = view.left + e.clientX * view.width / innerWidth;
      const y = view.top + e.clientY * view.height / innerHeight;
      if (!game.car && game.nearby && game.touches(game.nearby, x, y + 8, 4)) game.interact();
      else game.action(Math.atan2(y - game.player.y + 12, x - game.player.x));
    });
    const stick = $('stick');
    const drag = e => {
      if (e.pointerId !== this.stick.id) return;
      const rect = stick.getBoundingClientRect();
      const x = e.clientX - rect.left - rect.width / 2, y = e.clientY - rect.top - rect.height / 2;
      const size = rect.width * 0.31, len = Math.max(size, Math.hypot(x, y));
      this.stick.x = x / len; this.stick.y = y / len;
      stick.firstElementChild.style.transform = `translate(${x / len * size}px,${y / len * size}px)`;
    };
    stick.onpointerdown = e => {
      if (this.stick.id !== undefined) return;
      stick.setPointerCapture(e.pointerId);
      this.stick.id = e.pointerId;
      drag(e);
    };
    stick.onpointermove = drag;
    stick.onlostpointercapture = e => { if (this.stick.id === e.pointerId) this.resetStick(); };
    for (const button of $$('#touch button')) {
      const key = button.dataset.key;
      button.onpointerdown = e => {
        e.preventDefault();
        button.setPointerCapture(e.pointerId);
        this.holds.set(e.pointerId, key);
        button.classList.add('held');
        if (key === 'brake' && !app.game.car) app.game.action();
      };
      button.onlostpointercapture = e => {
        this.holds.delete(e.pointerId);
        button.classList.remove('held');
      };
    }
  }

  resetStick() {
    this.stick = { x: 0, y: 0 };
    $('stick').firstElementChild.style.transform = '';
  }

  clear() {
    this.keys.clear(); this.holds.clear(); this.resetStick();
    for (const b of $$('#touch .held')) b.classList.remove('held');
  }

  values() {
    const touched = [...this.holds.values()];
    const held = (key, ...codes) => touched.includes(key) || codes.some(code => this.keys.has(code));
    const x = Number(held('right', 'KeyD', 'ArrowRight')) - Number(held('left', 'KeyA', 'ArrowLeft'));
    const y = Number(held('down', 'KeyS', 'ArrowDown')) - Number(held('up', 'KeyW', 'ArrowUp'));
    return { x: x || this.stick.x, y: y || this.stick.y, boost: held('boost', 'ShiftLeft', 'ShiftRight'), brake: held('brake', 'Space') };
  }

  keydown(e) {
    const { app } = this, { code } = e;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (code === 'Escape') {
      e.preventDefault();
      if (!e.repeat) app.back();
      return;
    }
    if (!app.playing) {
      if ((app.menu === 'city-map' && code === 'KeyM') || (app.menu === 'paused' && code === 'KeyP') ||
          (app.menu === 'garage' && code === 'KeyF')) {
        if (!e.repeat) app.back();
        return;
      }
      if (code === 'ArrowUp' || code === 'ArrowDown') {
        e.preventDefault();
        const choices = $$(app.menu ? `#${app.menu} button` : '#title button').filter(b => !b.hidden && !b.disabled);
        if (!choices.length) return;
        const i = choices.indexOf(document.activeElement);
        const next = code === 'ArrowUp' ? Math.max(0, i) - 1 : i + 1;
        choices[(next + choices.length) % choices.length].focus();
        app.sound.play('menu');
      }
      if (!app.menu && (code === 'Enter' || code === 'Space') && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        if (!e.repeat) $('start').click();
      }
      return;
    }
    if (['ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'Space'].includes(code)) e.preventDefault();
    this.keys.add(code);
    if (e.repeat) return;
    switch (code) {
      case 'KeyP': app.open('paused'); break;
      case 'KeyM': app.open('city-map'); break;
      case 'KeyF': app.service(); break;
      case 'KeyE': app.game.interact(); break;
      case 'Space': if (!app.game.car) app.game.action(); break;
      case 'KeyH': if (app.game.car) app.game.action(); break;
    }
  }
}

class App {
  constructor() {
    this.settings = { music: 35, effects: 70, muted: false, shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, touch: 'auto', ...read(settingsKey) };
    this.sound = new Sound(this.settings);
    this.input = new Input(this);
    this.menu = null;
    this.stack = [];
    this.game = null;
    this.saved = read(saveKey);
    this.sky = new Skyline($('coast'), $('sky'));
    this.city = new City();
    this.view = null;
    this.pending = false;
    this.last = this.accumulator = this.lastSave = this.lastSky = 0;
    this.bindButtons();
    this.applySettings();
    this.title();
    this.images = Object.fromEntries($$('[data-art]').map(i => [i.dataset.art, i]));
    this.assets = Promise.all(Object.values(this.images).map(i => i.decode().catch(() => delete this.images[i.dataset.art])));
    for (let i = 0; i < 5; i++) $('stars').insertAdjacentHTML('beforeend', '<svg><use href="#star"/></svg>');
    this.stars = $$('#stars svg');
    window.addEventListener('pagehide', () => this.save());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (this.playing) this.open('paused');
        this.save();
        this.sound.ctx?.suspend().catch(() => {});
      } else if (this.sound.ctx) this.sound.unlock();
      this.last = 0;
    });
    window.addEventListener('resize', () => {
      if (!this.game) return;
      this.view.draw(this.game, 0, false);
    });
    requestAnimationFrame(t => this.loop(t));
  }

  get playing() { return !!this.game && !this.menu; }

  bindButtons() {
    document.addEventListener('pointerdown', () => this.sound.unlock(), { capture: true });
    document.addEventListener('keydown', () => this.sound.unlock(), { capture: true });
    document.addEventListener('click', e => {
      const button = e.target.closest('button');
      if (!button || button.disabled) return;
      if (button.dataset.panel) this.open(button.dataset.panel);
      if (button.hasAttribute('data-back')) this.back();
      if (button.closest('#title,#overlay,#tools')) this.sound.play('select');
      if (this.playing) button.blur();
    });
    $('start').onclick = () => this.start(this.saved);
    $('reset').onclick = () => this.start(null);
    $('quit').onclick = () => { this.save(); this.title(); };
    $('overlay').onclick = e => { if (e.target === $('overlay')) this.back(); };
    $('close').onclick = () => this.back();
    $('resume').onclick = () => this.back();
    $('pause-button').onclick = () => this.open('paused');
    $('restart').onclick = () => {
      this.game.respawn(); this.view.snap(); this.save(); this.closeAll();
    };
    $('action').onclick = () => this.game.interact();
    $('service').onclick = () => this.service();
    $('radar-button').onclick = () => this.open('city-map');
    $('clear-pin').onclick = () => { this.game.waypoint = null; this.map(); };
    $('map').onclick = e => {
      const rect = $('map').getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width * this.city.width;
      const y = (e.clientY - rect.top) / rect.height * this.city.height;
      this.game.waypoint = this.city.blocked(x, y, 5) ? this.city.snapToStreet({ x, y }) : { x, y };
      this.sound.play('ding');
      this.map();
    };
    $('audio').onclick = () => { this.settings.muted = !this.settings.muted; this.applySettings(); };
    $('shake').onclick = () => { this.settings.shake = !this.settings.shake; this.applySettings(); };
    $('touch-mode').onclick = () => {
      this.settings.touch = { auto: 'on', on: 'off', off: 'auto' }[this.settings.touch];
      this.applySettings();
    };
    const coarse = matchMedia('(pointer: coarse)');
    coarse.addEventListener('change', () => this.applySettings());
    for (const key of ['music', 'effects']) $(key).oninput = () => {
      this.settings[key] = Number($(key).value);
      this.settings.muted = false;
      this.applySettings();
    };
    $('effects').onchange = () => this.sound.play('ding');
    $('fullscreen').hidden = !document.fullscreenEnabled;
    $('fullscreen').onclick = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        text('system-note', 'Fullscreen blocked by browser');
        $('system-note').hidden = false;
        setTimeout(() => { $('system-note').hidden = true; }, 2200);
      }
    };
    document.addEventListener('fullscreenchange', () => {
      const full = !!document.fullscreenElement;
      $('fullscreen').querySelector('use').setAttribute('href', full ? '#shrink' : '#expand');
      $('fullscreen').setAttribute('aria-label', full ? 'Exit fullscreen' : 'Enter fullscreen');
    });
  }

  applySettings() {
    const s = this.settings;
    const touch = s.touch === 'on' || (s.touch === 'auto' && matchMedia('(pointer: coarse)').matches);
    $('shell').classList.toggle('touch', touch);
    $('audio').querySelector('use').setAttribute('href', s.muted ? '#silent' : '#sound');
    $('audio').title = s.muted ? 'Unmute sound' : 'Mute sound';
    $('audio').setAttribute('aria-label', $('audio').title);
    $('audio').setAttribute('aria-pressed', s.muted);
    text('shake', s.shake ? 'On' : 'Off'); text('touch-mode', s.touch);
    for (const key of ['music', 'effects']) {
      $(key).value = s[key];
      $(key).nextElementSibling.value = s[key];
    }
    this.sound.volume();
    store(settingsKey, this.settings);
  }

  save() {
    if (!this.game || this.game.recovery) return;
    this.saved = this.game.save();
    store(saveKey, this.saved);
    this.game.dirty = false;
    this.lastSave = this.game.time;
  }

  title() {
    this.game = null;
    this.closeAll();
    this.playLayout(false);
    const canResume = this.saved?.version === 1;
    text('play-text', canResume ? 'Continue' : 'Start game');
    $('new-game').hidden = !canResume;
    document.querySelector('.title-layout').classList.toggle('resume', canResume);
    this.lastSky = -100;
  }

  playLayout(started) {
    $('title').hidden = started;
    $('shell').classList.toggle('playing', started);
    for (const id of ['game', 'hud', 'shade', 'clock', 'pause-button']) $(id).hidden = !started;
  }

  async start(save) {
    if (this.pending) return;
    this.pending = true;
    await this.assets;
    if (!this.view) this.view = new GameView(this.city, this.images, $('game'), $('radar'), $('map'));
    this.game = new Game(this.city, save);
    this.view.snap();
    this.playLayout(true);
    this.last = this.accumulator = this.lastSave = 0;
    this.closeAll();
    this.hud();
    this.view.draw(this.game, 0, false);
    this.save();
    this.pending = false;
  }

  open(name) {
    if (this.menu === name || (!this.menu && this.game?.recovery && name !== 'paused')) return;
    if (this.menu) this.stack.push(this.menu);
    this.menu = name;
    this.panel();
  }

  back() {
    if (!this.menu) { if (this.playing) this.open('paused'); return; }
    this.menu = this.stack.pop() || null;
    this.panel();
  }

  closeAll() {
    this.menu = null;
    this.stack.length = 0;
    this.panel();
  }

  panel() {
    this.input.clear();
    this.accumulator = 0;
    document.activeElement.blur();
    for (const id of ['title', 'tools', 'hud']) $(id).inert = !!this.menu;
    $('overlay').hidden = !this.menu;
    if (!this.menu) return;
    this.save();
    for (const page of $$('#panel [data-name]')) page.hidden = page.id !== this.menu;
    $('panel').dataset.page = this.menu;
    text('panel-title', $(this.menu).dataset.name);
    if (this.menu === 'city-map') this.map();
    if (this.menu === 'garage') this.shop();
    $('panel').scrollTop = 0;
  }

  map() {
    const g = this.game;
    this.view.atlas.draw(g, true);
    text('location', g.waypoint ? `Pin: ${this.city.streetName(g.waypoint)}` : `${this.city.district(g.player)} · ${this.city.streetName(g.player)}`);
    text('job-progress', `Jobs   ${Math.min(g.job, g.story.length)} / ${g.story.length}`);
    text('jumps', `Jumps ${g.stunts.size}/${g.city.ramps.length}`);
    text('postcards', `Postcards ${g.postcards.size}/${g.city.landmarks.length}`);
    const items = g.pickups.filter(p => p.kind === 'cash');
    text('stashes', `Cash   ${items.filter(p => p.wait).length}/${items.length}`);
    $('clear-pin').hidden = !g.waypoint;
    $('pin-tip').hidden = !!g.waypoint;
  }

  service() {
    if (this.game.service?.kind === 'garage') this.open('garage');
    else this.game.visit();
  }

  shop() {
    const g = this.game;
    const s = new Pixels($('preview').querySelector('canvas'));
    s.ctx.clearRect(0, 0, 72, 48);
    this.view.actors.car(s, { ...g.car, a: -0.3 }, 35, 30);
    $('preview').querySelector('span').textContent = CAR[g.car.model].name;
    $('preview').querySelector('strong').textContent = money(g.player.money);
    $('offers').replaceChildren();
    for (const item of g.offers()) {
      const b = document.createElement('button'), price = document.createElement('span');
      b.className = 'btn'; b.textContent = item.label;
      price.textContent = item.done ? (item.key === 'repair' ? 'Full' : 'Owned') : money(item.cost);
      b.disabled = item.done || item.cost > g.player.money;
      b.append(price);
      b.onclick = () => { if (g.buy(item.key)) { this.shop(); this.save(); } };
      $('offers').append(b);
    }
  }

  hud() {
    const g = this.game, p = g.player, c = g.car, goal = g.goal;
    const touch = $('shell').classList.contains('touch');
    if ($('shell').classList.toggle('driving', !!c) && this.input.stick.id !== undefined) this.input.resetStick();
    text('cash', money(p.money)); text('hp', p.hp);
    $('health').style.width = `${p.hp}%`;
    this.stars.forEach((s, i) => s.classList.toggle('lit', g.heat > i));
    $('stars').setAttribute('aria-label', `Wanted level ${g.heat} of 5`);
    $('hud').classList.toggle('wanted', g.heat > 0);
    $('chase').hidden = !g.heat;
    if (g.heat) {
      text('chase-text', g.caught ? 'Arrest' : g.haul ? 'Haul $850' : 'Heat');
      $('cool').style.width = `${g.caught ? 100 * g.caught : g.cool * 10}%`;
    }
    $('shade').style.setProperty('--damage', g.flash);
    text('district', this.city.streetName(p));
    const format = v => String(Math.floor(v)).padStart(2, '0');
    $('clock').querySelector('span').textContent = `${format(g.minutes / 60)}:${format(g.minutes % 60)}${g.weather > 0.3 ? ' · RAIN' : ''}`;
    $('clock').querySelector('use').setAttribute('href', g.night > 0.5 ? '#moon' : '#sun');
    text('mission', g.sideJob ? g.sideJob.title : g.fare ? 'Taxi fare' : g.mission.title);
    const d = goal.point && distance(p, goal.point);
    const objective = goal.foot && c && d < 90 ? 'Get out at the marker' : goal.text;
    text('objective', objective);
    const timer = g.sideJob?.time || g.fare?.time || g.timer;
    text('distance', timer > 0 ? `${Math.ceil(timer)}s` : d > 10 ? `${Math.round(d / 5)} m` : '');
    $('speed').hidden = !c;
    if (c) {
      text('model', CAR[c.model].name); text('km', Math.round(Math.abs(c.speed) * 0.72));
      $('bodywork').style.width = `${c.hp}%`; $('boost').style.width = `${g.boost * 100}%`;
    }
    const nearby = c || g.nearby;
    $('action').hidden = !nearby || !!g.jump || !!g.recovery || (c && !touch && Math.abs(c.speed) > 35 && !g.atGarage);
    const service = g.service;
    $('service').hidden = !service;
    if (service) text('service-text', service.label);
    if (nearby) text('action-text', c ? (CAR[c.model].twoWheels ? 'Dismount' : 'Get out') : `${nearby.rider === 'npc' ? 'Hijack' : CAR[nearby.model].twoWheels ? 'Ride' : 'Enter'} ${CAR[nearby.model].name}`);
    $('message').hidden = !g.message;
    if (g.message) {
      $('message').className = `plate ${g.message.color}`;
      text('message', g.message.text);
    }
    $('knockout').hidden = !g.recovery;
    if (g.recovery) {
      text('reason', g.recovery.reason);
      text('fine', `Back to Southbank   −${money(g.recovery.cost)}`);
    }
  }

  loop(now) {
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.1) : 0;
    this.last = now;
    if (this.playing) {
      this.accumulator += dt;
      const input = this.input.values();
      while (this.accumulator >= 1 / 60) {
        this.game.tick(input);
        this.accumulator -= 1 / 60;
      }
      if (this.game.dirty || this.game.time - this.lastSave > 5) this.save();
      this.view.draw(this.game, dt, this.settings.shake);
      this.hud();
    } else if (!this.game && now - this.lastSky > 1000 / 24 && $('sky').naturalWidth) {
      this.sky.draw(now / 1000);
      this.lastSky = now;
    }
    this.sound.update(this.game, this.playing);
    requestAnimationFrame(t => this.loop(t));
  }
}

const app = new App();
