'use strict';

const YELLOW = '#ffda48';
const CYAN = '#49f9eb';

// Small reusable light stamps are much cheaper than blurring the whole scene.
class Lights {
  constructor() { this.stamps = new Map(); }

  glow(ctx, x, y, w, h, color, intensity) {
    if (intensity <= 0) return;
    if (!this.stamps.has(color)) {
      const s = Pixels.surface(96, 96);
      const g = s.ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
      g.addColorStop(0, color); g.addColorStop(0.45, `${color}78`); g.addColorStop(1, `${color}00`);
      s.box(0, 0, 96, 96, g);
      this.stamps.set(color, s.canvas);
    }
    ctx.globalAlpha = intensity;
    ctx.drawImage(this.stamps.get(color), Math.round(x - w), Math.round(y - h), w * 2, h * 2);
    ctx.globalAlpha = 1;
  }
}

class Skyline {
  constructor(canvas, image) {
    this.f = new Pixels(canvas);
    this.art = image;
    this.lights = new Lights();
    const rand = City.random(74);
    this.glints = Array.from({ length: 95 }, () => [rand() * 99 + 418, rand() * 15 + 214, rand() * 6]);
    this.dust = Array.from({ length: 42 }, () => [rand() * 680, rand() * 374, rand() * 7]);
  }

  draw(t) {
    const f = this.f, ctx = f.ctx;
    ctx.drawImage(this.art, 0, 0);
    // A few warm lights shimmer without painting old scenery onto the title art.
    ctx.globalCompositeOperation = 'lighter';
    this.lights.glow(ctx, 377, 254, 24, 14, '#ffbd70', 0.12 + Math.sin(t * 1.3) * 0.04);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

class GameView {
  constructor(city, images, canvas, radar, map) {
    this.city = city;
    this.scene = new Scenery(city, images);
    this.actors = new Actors();
    this.lights = new Lights();
    this.screen = new Pixels(canvas);
    this.atlas = new Atlas(city, radar, map);
    this.snap();
  }

  snap() { this.focus = null; }

  camera(g, dt, shake) {
    const canvas = this.screen.canvas, ratio = innerWidth / innerHeight;
    const zoom = g.car ? 1.15 : 1;
    const width = Math.round(clamp(Math.sqrt(172000 * ratio), 292, 910) * zoom);
    const height = Math.round(width / ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width; canvas.height = height;
      this.screen.ctx.imageSmoothingEnabled = false;
      this.width = width; this.height = height;
    }
    const p = g.player;
    if (!this.focus || distance(p, this.focus) > 390) this.focus = { x: p.x, y: p.y };
    const lead = g.car ? 0.4 : 0;
    const follow = 1 - Math.exp(-dt * (g.car ? 5.8 : 12));
    const tx = p.x + clamp(lead * (g.car?.vx || 0), -width * 0.19, width * 0.19);
    const ty = p.y + clamp(lead * (g.car?.vy || 0), -height * 0.21, height * 0.21);
    this.focus.x += (tx - this.focus.x) * follow;
    this.focus.y += (ty - this.focus.y) * follow;
    const jitter = () => shake && g.shake ? (Math.random() * 2 - 1) * g.shake : 0;
    this.left = Math.round(this.focus.x - width / 2 + jitter());
    this.top = Math.round(this.focus.y - height / 2 + jitter());
  }

  visible(obj, extra = 54) {
    return obj.x > this.left - extra && obj.x < this.left + this.width + extra &&
      obj.y > this.top - extra && obj.y < this.top + this.height + extra;
  }

  draw(g, dt, shake) {
    this.camera(g, dt, shake);
    const f = this.screen, ctx = f.ctx, p = g.player, goal = g.goal;
    const { left, top, width, height } = this;
    ctx.setTransform(1, 0, 0, 1, -left, -top);
    f.box(left, top, width, height, SEA);
    ctx.drawImage(this.scene.floor.canvas, left, top, width, height, left, top, width, height);
    this.water(g.time);
    this.ambient(g);
    if (g.car && (g.waypoint || goal.point)) this.guide(g, g.waypoint || goal.point);
    for (const track of g.tracks) {
      if (this.visible(track)) f.line(track.x, track.y, track.x + Math.cos(track.a) * 4, track.y + Math.sin(track.a) * 4, '#2219322b', 2);
    }
    for (const shop of this.city.garages) if (this.visible(shop)) {
      f.box(shop.x - 33, shop.y - 12, 66, 32, '#43dbda33');
      for (const side of [-1, 1]) {
        f.box(shop.x + side * 33, shop.y - 12, 1, 32, CYAN);
        f.box(shop.x + side * 33, shop.y + 20, -side * 10, 1, CYAN);
      }
      f.line(shop.x - 5, shop.y + 10, shop.x + 5, shop.y, '#c2fff6', 3);
      f.oval(shop.x + 6, shop.y - 1, 4, 3, '#c2fff6');
      f.box(shop.x + 7, shop.y - 4, 4, 3, '#9a839a');
    }
    for (const v of this.city.venues) {
      if (v.kind !== 'market' || g.scores.has(v.x) || g.haul === v.x || !this.visible(v)) continue;
      const y = v.y - Math.round(2 * Math.sin(g.time * 3));
      f.oval(v.x, y, 10, 10, INK); f.oval(v.x, y, 8, 8, '#df285e'); f.label('$', v.x, y - 5, '#fff0bd', 2);
    }
    if (goal.point && this.visible(goal.point)) {
      this.ring(goal.point, g.time, YELLOW, goal.take ? 29 : 36);
      if (goal.foot) {
        const { x, y } = goal.point;
        f.box(x - 3, y - 14, 7, 6, INK); f.box(x - 2, y - 13, 5, 4, YELLOW);
        f.box(x - 9, y - 11, 19, 13, INK); f.box(x - 8, y - 10, 17, 4, '#b77b4b');
        f.box(x - 8, y - 5, 17, 6, '#864557'); f.box(x - 1, y - 7, 3, 4, YELLOW);
      }
    }
    if (g.waypoint && this.visible(g.waypoint)) this.ring(g.waypoint, g.time, CYAN, 22);
    if (g.event && this.visible(g.event.point)) this.ring(g.event.point, g.time, '#8cfbff', 23);
    this.city.landmarks.forEach((landmark,i) => {
      if (g.postcards.has(i) || !this.visible(landmark)) return;
      const y=landmark.y-12+Math.sin(g.time*3+i)*2;
      f.box(landmark.x-7,y-5,14,10,INK); f.box(landmark.x-6,y-4,12,8,'#ffd58a');
      f.box(landmark.x-5,y-3,5,4,'#68b4c5'); f.box(landmark.x+1,y-2,4,1,'#a25766');
    });
    const cars = g.cars.filter(c => this.visible(c));
    const props = this.city.props.filter(o => this.visible(o, 90) && !g.broken.has(o));
    const people = g.traffic.people.filter(n => this.visible(n));
    const items = g.pickups.filter(i => i.wait <= 0 && this.visible(i));
    const trams = g.trams;
    const actors = [...props, ...people, ...cars, ...items, ...trams.filter(t => this.visible(t, 120))];
    if (g.event && this.visible(g.event.point)) actors.push({
      x:g.event.point.x+10, y:g.event.point.y-10, style:g.event.type+3, a:Math.PI/2, phase:g.time
    });
    if (goal.passenger) actors.push({ ...goal.point, style: g.fare.from, a: Math.PI / 2, phase: 0 });
    if (!g.car) actors.push(p);
    actors.sort((a, b) => a.y - b.y);
    for (const obj of actors) {
      if (obj === g.car && g.jump) f.oval(obj.x, obj.y, 21, 10, '#130d2755');
      else if (obj.model) this.actors.car(f, obj);
      else if (obj.kind === 'tram') this.tram(f, obj);
      else if (obj.kind === 'cash' || obj.kind === 'health') this.pickup(obj, g.time);
      else if (obj.kind) {
        // Fade a canopy or pole instead of letting it hide the player.
        if (obj.y >= p.y && obj.y < p.y + 90 && Math.abs(obj.x - p.x) < 38) ctx.globalAlpha = 0.43;
        this.scene.drawProp(f, obj, g.time);
        ctx.globalAlpha = 1;
      } else {
        if (obj === p && p.inv > 0.8 && Math.floor(g.time * 10) % 2) ctx.globalAlpha = 0.48;
        this.actors.person(f, obj, obj === p);
        ctx.globalAlpha = 1;
      }
    }
    if (g.jump && g.car) {
      const z = Math.sin(g.jump.elapsed / g.jump.duration * Math.PI);
      ctx.save(); ctx.translate(Math.round(p.x), Math.round(p.y - 39 * z));
      ctx.scale(1 + z * 0.23, 1 + z * 0.23);
      this.actors.car(f, g.car, 0, 0);
      ctx.restore();
    }
    this.lighting(g, cars, props);
    this.effects(g);
    if (g.weather > .05) {
      ctx.globalAlpha=g.weather*.55;
      f.box(left,top,width,height,'#597caa28');
      for(let i=0;i<90;i++) {
        const x=left+((i*113+Math.floor(g.time*63))%width), y=top+((i*71+Math.floor(g.time*130))%height);
        f.line(x,y,x-2,y+6,'#b5dceb',1);
      }
      ctx.globalAlpha=1;
    }
    if (g.event) this.marker(g.event.point,g.time,CYAN,25);
    if (goal.point) this.marker(goal.point, g.time, YELLOW, goal.take ? 30 : 39);
    if (g.waypoint) this.marker(g.waypoint, g.time, CYAN, 23);
    this.atlas.draw(g);
  }

  // A sparse trail on the asphalt previews the next turns, even when the
  tram(f, { x, y }) {
    // W-class inspired Melbourne tram, drawn at the same pixel scale as cars.
    x = Math.round(x); y = Math.round(y);
    f.oval(x + 3, y + 10, 52, 10, '#15132c77');
    f.box(x - 52, y - 14, 104, 26, INK);
    f.box(x - 50, y - 13, 100, 23, '#195c4f');
    f.box(x - 47, y - 16, 94, 5, '#d6c59b');
    f.box(x - 46, y - 11, 92, 10, '#eee0b2');
    for (let k = -42; k < 40; k += 12) {
      f.box(x + k, y - 10, 9, 8, '#283b4e');
      f.box(x + k + 1, y - 9, 7, 3, '#779ba4');
    }
    f.box(x - 49, y + 3, 98, 2, '#dbbf81');
    f.box(x - 35, y + 9, 12, 4, '#241e35');
    f.box(x + 25, y + 9, 12, 4, '#241e35');
    f.label('35', x + 37, y + 2, '#fff1b1');
    f.line(x - 18, y - 17, x + 3, y - 23, '#342f44');
    f.line(x + 3, y - 23, x + 17, y - 17, '#342f44');
  }

  // straight-line bearing would send a driver through a block or the canal.
  guide(g, point) {
    if (distance(point, g.player) < 108) return;
    const f = this.screen, path = this.city.route(g.player, point);
    // Endpoints can themselves be intersections (every race checkpoint).
    // Skip off-road links, not simply the first and last segments.
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1];
      if (!(a.x === b.x && this.city.xs.includes(a.x)) && !(a.y === b.y && this.city.ys.includes(a.y))) continue;
      const length = distance(a, b);
      const dx = (b.x - a.x) / length, dy = (b.y - a.y) / length;
      for (let t = (length + 8) % 82; t < length; t += 82) {
        const x = a.x + t * dx, y = a.y + t * dy;
        if (!this.visible({ x, y }) || Math.hypot(g.player.x - x, g.player.y - y) < 48) continue;
        f.ctx.globalAlpha = 0.73 + 0.2 * Math.sin(t * 0.04 - g.time * 5);
        for (const k of [1, -1]) {
          f.line(x + 3 * dx, y + 3 * dy, x - 3 * dx + k * 5 * dy, y - 3 * dy + k * 5 * dx, INK, 4);
          f.line(x + 3 * dx, y + 3 * dy, x - 3 * dx + k * 5 * dy, y - 3 * dy + k * 5 * dx, g.waypoint ? CYAN : YELLOW, 2);
        }
        f.ctx.globalAlpha = 1;
      }
    }
  }

  water(t) {
    const f=this.screen;
    for(let y=Math.floor(this.top/18)*18;y<this.top+this.height;y+=18) for(let x=Math.floor(this.left/28)*28;x<this.left+this.width;x+=28) {
      if(!this.city.inRiver(x,y,0)) continue;
      const a=Math.sin(t*3+x*7.35+y*1.41); if(a>.15) f.box(x+Math.sin(t+x)*3,y,7*a,1,a>.9?'#a0efe6':'#58c5d6');
    }
  }

  pickup(item, time) {
    const f = this.screen, x = item.x, y = item.y - 8 + Math.sin(time * 3 + x) * 2;
    f.oval(x, item.y, 6, 2, '#18133366');
    if (item.kind === 'cash') {
      f.box(x - 6, y - 4, 13, 9, '#124440'); f.box(x - 5, y - 3, 11, 6, '#99ff94');
      f.box(x - 4, y - 2, 9, 4, '#25b874'); f.box(x - 1, y - 3, 3, 7, '#fff7b3');
    } else {
      f.box(x - 6, y - 5, 13, 11, '#74324c'); f.box(x - 5, y - 4, 11, 9, '#fff1d6');
      f.box(x - 1, y - 3, 3, 7, '#ff3956'); f.box(x - 3, y - 1, 7, 3, '#ff3956');
    }
    if (Math.cos(time * 3 + x) > 0.4) {
      f.box(x + 7, y - 8, 1, 5, '#fff7cd'); f.box(x + 5, y - 6, 5, 1, '#fff7cd');
    }
  }

  ambient(g) {
    const f = this.screen, ctx = f.ctx;
    const { left, top, width, height } = this;
    const n = g.night;
    const dusk = Math.max(0, 1 - Math.min(Math.abs(g.minutes - 1110), Math.abs(g.minutes - 360)) / 145);
    if (n) {
      ctx.globalAlpha = n * 0.45;
      f.box(left, top, width, height, '#110e48');
      ctx.globalAlpha = 1;
    }
    if (dusk) {
      const sun = ctx.createLinearGradient(left, top, left + width * 0.7, top + height);
      sun.addColorStop(0, '#ff742c3a'); sun.addColorStop(0.46, '#ff38720a'); sun.addColorStop(1, '#54146b25');
      ctx.globalAlpha = dusk;
      f.box(left, top, width, height, sun);
      ctx.globalAlpha = 1;
    }
    const power = this.power = Math.max(n, dusk * 0.62);
    ctx.globalCompositeOperation = 'lighter';
    for (const b of this.city.buildings) {
      if (!this.visible(b, 245) || b.style === 'container' || b.style === 'survey') continue;
      const x = b.x + b.w / 2, y = b.y + b.h;
      const neon = ['club', 'arcade', 'diner', 'motel'].includes(b.style);
      if (n > 0) {
        ctx.globalAlpha = n * (neon ? 0.42 : 0.18);
        ctx.drawImage(this.scene.emissive.get(b), b.x, b.y);
        ctx.globalAlpha = 1;
      }
      const color = neon ? '#ff2d6e' : '#ff9848';
      const flicker = 0.97 + Math.sin(g.time * 4 + x) * 0.03;
      this.lights.glow(ctx, x, y - 54, b.w * 0.64, 56, color, power * (neon ? 0.31 : 0.14) * flicker);
      this.lights.glow(ctx, x, y + 1, b.w * 0.6, 35, color, power * 0.23);
      if (neon) {
        this.lights.glow(ctx, x, y - 39, b.w * 0.55, 21, '#2cddfc', power * 0.17);
        this.lights.glow(ctx, x, y + 44, b.w * 0.4, 15, color, power * 0.13);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  lighting(g, cars, props) {
    const f = this.screen, ctx = f.ctx, power = this.power;
    ctx.globalCompositeOperation = 'lighter';
    for (const o of props) {
      if (o.kind === 'lamp') {
        this.lights.glow(ctx, o.x + 15, o.y, 49, 34, '#ff9b4b', power * 0.42);
        this.lights.glow(ctx, o.x + 15, o.y - 50, 21, 20, '#ffb755', power * 0.72);
      } else if (o.kind === 'signal') {
        const green = this.city.green(o.i, o.j, o.axis, g.time);
        this.lights.glow(ctx, o.x, o.y - (green ? 25 : 33), 10, 10, green ? '#29ff88' : '#ff1444', power * 0.68);
      } else if (o.kind === 'vending') this.lights.glow(ctx, o.x, o.y - 15, 17, 26, '#34c3fa', power * 0.32);
    }
    for (const car of cars) {
      if (!car.hp || (car === g.car && g.jump)) continue;
      const cs = Math.cos(car.a), sn = Math.sin(car.a), twoWheels = CAR[car.model].twoWheels, half = CAR[car.model].half + (twoWheels ? 5 : 10);
      const on = car === g.car || car.traffic || car.patrol;
      if (on) {
        const x = car.x + cs * half, y = car.y + sn * half * 0.83 - 6;
        if (power > 0) {
          ctx.save(); ctx.translate(x, y); ctx.rotate(car.a);
          const beam = ctx.createLinearGradient(0, 0, 55, 0);
          beam.addColorStop(0, '#ffca68'); beam.addColorStop(1, '#ffeb7600');
          ctx.globalAlpha = power * (twoWheels ? 0.12 : 0.25);
          f.poly([[0, -8], [55, -24], [55, 24], [0, 8]], beam);
          ctx.restore();
          this.lights.glow(ctx, x, y, twoWheels ? 9 : 19, twoWheels ? 8 : 16, '#fff0a0', power * 0.33);
        }
        this.lights.glow(ctx, car.x - cs * half, car.y - sn * half * 0.83 - 6, twoWheels ? 8 : 19, twoWheels ? 7 : 14, '#ff1133', car.brake ? 0.8 : power * 0.5);
      }
      if (car.patrol) {
        const red = Math.floor(g.time * 6) % 2;
        const x = car.x + sn * (red ? 5 : -5), y = car.y - 16;
        this.lights.glow(ctx, x, y, 46, 40, red ? '#ff133d' : '#287bff', 0.65);
        this.lights.glow(ctx, x, y, 14, 14, red ? '#ff342d' : '#2899ff', 1);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  effects(g) {
    const f = this.screen, p = g.player;
    if (p.swing > 0.13 && !g.car) {
      const center = p.a + (0.23 - p.swing) * 8;
      for (let i = -6; i <= 6; i++) {
        const a = center + i / 12;
        f.box(p.x + Math.cos(a) * 18, p.y - 11 + Math.sin(a) * 13, 2, i === 0 ? 3 : 2, '#fff4b9');
      }
    }
    for (const fx of g.fx) {
      if (fx.text) { f.label(fx.text, fx.x, fx.y + 1, INK, 2); f.label(fx.text, fx.x, fx.y - 1, '#9dfb93', 2); continue; }
      if (fx.kind === 'water') {
        f.box(fx.x, fx.y, 2, 3, '#94f4ff'); f.box(fx.x - 1, fx.y + 2, 1, 3, '#4dbdff');
      } else if (fx.kind === 'debris') {
        f.box(fx.x, fx.y, 3, 2, '#a38079'); f.box(fx.x, fx.y + 1, 2, 2, '#513951');
      } else if (fx.kind === 'smoke') {
        f.ctx.globalAlpha = fx.life * 0.65;
        f.oval(fx.x, fx.y, 5 - fx.life * 6, 4, '#e1c5c7');
        f.ctx.globalAlpha = 1;
      } else {
        const color = fx.kind === 'boost' ? '#4eeaff' : fx.kind === 'mint' ? '#7dff9b' : fx.life > 0.25 ? '#fff196' : '#ff8a37';
        f.box(fx.x, fx.y, fx.kind === 'boost' ? 3 : 2, 2, color);
      }
    }
  }

  ring(p, t, color, radius) {
    const f = this.screen, x = Math.round(p.x), y = Math.round(p.y);
    f.oval(x, y, radius, radius * 0.65, `${color}33`);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6 + t;
      f.line(x + Math.cos(a) * radius, y + Math.sin(a) * radius * 0.65,
        x + Math.cos(a + 0.34) * radius, y + Math.sin(a + 0.34) * radius * 0.65, color, 2);
    }
  }

  marker(point, t, color, lift) {
    const f = this.screen;
    const x = Math.round(point.x), y = Math.round(point.y - lift + Math.sin(t * 4) * 2);
    const dx = x - this.left - this.width / 2, dy = y - this.top - this.height / 2;
    if (Math.abs(dx) < this.width / 2 - 15 && Math.abs(dy) < this.height / 2 - 20) {
      for (let i = -8; i <= 8; i++) {
        const h = Math.floor(Math.abs(i) * 0.72);
        f.box(x + i - 1, y - h - 6, 3, 9, INK);
      }
      for (let i = -7; i <= 7; i++) {
        const h = Math.floor(Math.abs(i) * 0.72);
        f.box(x + i, y - h - 5, 1, 6, color); f.box(x + i, y - h - 5, 1, 1, '#fff5b9');
      }
      return;
    }
    const ratio = Math.max(Math.abs(dx) / (this.width * 0.445), Math.abs(dy) / (this.height * 0.32));
    const a = Math.atan2(dy, dx), px = this.left + this.width / 2 + dx / ratio, py = this.top + this.height / 2 + dy / ratio;
    f.oval(px, py, 11, 11, '#181333db');
    for (const s of [-1, 1]) {
      f.line(px - Math.cos(a) * 4 + Math.sin(a) * 5 * s - 1, py - Math.sin(a) * 4 - Math.cos(a) * 5 * s - 1,
        px + Math.cos(a) * 4 - 1, py + Math.sin(a) * 4 - 1, color, 3);
    }
  }
}

class Atlas {
  constructor(city, radar, map) {
    this.city = city;
    this.radar = new Pixels(radar);
    this.map = new Pixels(map);
    this.scale = map.width / city.width;
    const f = this.plate = Pixels.surface(map.width, map.height);
    const { left, top, right, bottom } = city.shore;
    const rect = (x, y, w, h, c) => f.box(x * this.scale, y * this.scale, w * this.scale, h * this.scale, c);
    f.box(0, 0, map.width, map.height, '#373154');
    rect(left, top, right - left, bottom - top, '#373154');
    rect(left, top, 120, bottom - top, '#666079'); rect(left, bottom - 73, right - left, 73, '#666079');

    const x0 = city.xs[0], y0 = city.ys[0], w = city.xs.at(-1) - x0, h = city.ys.at(-1) - y0;
    for (const [r, color] of [[57, '#221c41'], [46, '#aaa1bf'], [40, '#827ba0']]) {
      for (const x of city.xs) rect(x - r, y0 - r, r * 2, h + 2 * r, color);
      for (const y of city.ys) rect(x0 - r, y - r, w + 2 * r, r * 2, color);
    }

    for (const l of city.lots) {
      if (l.kind === 'park' || l.kind === 'court') rect(l.x + 16, l.y + 16, l.w - 32, l.h - 32, '#356b69');
    }
    if (geography) {
      f.ctx.save(); f.ctx.strokeStyle='#877e99'; f.ctx.lineWidth=4;
      for (const lane of geography.lanes) {
        f.ctx.beginPath();lane.p.forEach(([x,y],i)=>i?f.ctx.lineTo(x*this.scale,y*this.scale):f.ctx.moveTo(x*this.scale,y*this.scale));f.ctx.stroke();
      }
      f.ctx.restore();
    }
    if (geography) {
      f.ctx.save();f.ctx.beginPath();geography.river.forEach(([x,y],i)=>i?f.ctx.lineTo(x*this.scale,y*this.scale):f.ctx.moveTo(x*this.scale,y*this.scale));
      f.ctx.closePath();f.ctx.fillStyle='#226795';f.ctx.fill();f.ctx.restore();
      for(const x of city.bridgeXs) { const bank=city.riverBanks[Math.round(x)];if(bank)rect(x-40,bank[0],80,bank[1]-bank[0],'#aaa1bf'); }
    }
    for (const b of city.buildings) {
      if (b.style === 'survey') { f.poly(b.points.map(([x,y])=>[x*this.scale,y*this.scale]),'#625a7c'); continue; }
      rect(b.x + 8, b.y + 10, b.w, b.h, '#211f3e');
      rect(b.x, b.y, b.w, b.h, '#524977');
      rect(b.x, b.y, b.w, 7, '#6e5a87');
    }

  }

  draw(g, full = false) {
    const f = full ? this.map : this.radar, { width, height } = f.canvas, scale = this.scale;
    const ox = full ? 0 : Math.round(width / 2 - g.player.x * scale), oy = full ? 0 : Math.round(height / 2 - g.player.y * scale);
    const map = p => ({ x: Math.round(p.x * scale) + ox, y: Math.round(p.y * scale) + oy });
    f.box(0, 0, width, height, '#225687');
    f.ctx.drawImage(this.plate.canvas, ox, oy);
    if (full) {
      const names = [
        ['DOCKLANDS', 285, 780], ['CARLTON', 2520, 250], ['EAST MELBOURNE', 3130, 780],
        ['YARRA RIVER', 2500, 1742], ['SOUTHBANK', 1850, 2050],
      ];
      for (const [name, x, y] of names) {
        const p = map({ x, y });
        f.box(p.x - name.length * 4 - 4, p.y - 8, name.length * 8 + 8, 16, '#1a1333bd');
        f.label(name, p.x, p.y - 5, '#f2d4bd', 2);
      }
    }
    if (full) {
      for (let i=1;i<=9;i++) {
        const p=map({x:this.city.xs[i],y:540});
        f.ctx.save(); f.ctx.translate(p.x-3,p.y); f.ctx.rotate(-Math.PI/2);
        f.label(this.city.verticalNames[i].toUpperCase().replace(' STREET',' ST'),0,0,'#f7e6d3'); f.ctx.restore();
      }
      for (const j of [1,2,3,4,5]) {
        const p=map({x:1020,y:this.city.ys[j]});
        f.label(this.city.horizontalNames[j].toUpperCase().replace(' STREET',' ST'),p.x,p.y-3,'#f7e6d3');
      }
    }
    if (full) for (const landmark of this.city.landmarks) {
      const p = map(landmark);
      f.box(p.x - 2, p.y - 2, 5, 5, '#ffdb86');
      const short = { 'Flinders Street Station': 'FLINDERS', 'Federation Square': 'FED SQ',
        'Melbourne Cricket Ground': 'MCG', 'Queen Victoria Market': 'QV MARKET',
        'Southern Cross Station': 'SOUTHERN CROSS' }[landmark.name];
      if (short) {
        f.box(p.x - short.length * 2 - 2, p.y + 3, short.length * 4 + 4, 9, '#1a1333de');
        f.label(short, p.x, p.y + 5, '#ffdb86');
      }
    }
    const goal = g.goal.point;
    if (goal || g.waypoint) {
      const path = this.city.route(g.player, g.waypoint || goal).map(map);
      const color = g.waypoint ? CYAN : YELLOW;
      for (const [r, ink] of [[3, '#372e51'], [1, color]]) for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i];
        f.line(a.x - r, a.y - r, b.x - r, b.y - r, ink, r * 2 + 1);
      }
    }
    this.city.landmarks.forEach((landmark,i) => {
      if (g.postcards.has(i)) return;
      const p=map(landmark); f.box(p.x-3,p.y-2,7,5,INK); f.box(p.x-2,p.y-1,5,3,'#ffd58a');
    });
    if(g.event) { const p=map(g.event.point); f.oval(p.x,p.y,5,5,INK); f.oval(p.x,p.y,3,3,CYAN); }
    for (const item of g.pickups) {
      if (item.wait > 0) continue;
      const { x, y } = map(item);
      if (item.kind === 'health') {
        f.box(x - 4, y - 4, 9, 9, '#522045'); f.box(x - 3, y - 3, 7, 7, '#ff4d71');
        f.box(x, y - 2, 1, 5, '#fff6ec'); f.box(x - 2, y, 5, 1, '#fff6ec');
      } else {
        f.box(x - 3, y - 3, 7, 7, INK); f.box(x - 2, y - 2, 5, 5, '#74ed9c');
      }
    }
    for (const v of this.city.venues) if (v.kind === 'market' && !g.scores.has(v.x) && g.haul !== v.x) {
      const { x, y } = map(v);
      f.oval(x, y, 7, 7, INK); f.oval(x, y, 6, 6, '#ff4265'); f.label('$', x, y - 2, '#fff9d2');
    }
    this.city.ramps.forEach((ramp, i) => {
      const { x, y } = map(ramp);
      if (!full && (x < 0 || x > width || y < 0 || y > height)) return;
      f.ctx.save(); f.ctx.translate(x, y); f.ctx.rotate(ramp.d * Math.PI / 2);
      f.oval(0, 0, 6, 6, INK);
      const c = g.stunts.has(i) ? '#988eaa' : '#ff79df';
      f.line(-3, -4, 2, -1, c, 2); f.line(-3, 3, 2, -1, c, 2);
      f.ctx.restore();
    });
    for (const o of this.city.garages) {
      const { x, y } = map(o);
      f.oval(x, y, 7, 7, '#0e1c3d'); f.oval(x, y, 6, 6, '#2689b0');
      f.line(x - 4, y + 2, x + 1, y - 3, '#e6fcff', 3); f.oval(x + 2, y - 2, 2, 2, '#edffff');
      f.box(x + 2, y - 4, 3, 3, '#2689b0');
    }
    for (const c of g.cars) if (['motorcycle','bicycle','roadster','wagon','coupe','utility'].includes(c.model) && c.hp > 0) {
      const p=map(c);
      if (!full && (p.x < 0 || p.x > width || p.y < 0 || p.y > height)) continue;
      f.oval(p.x,p.y,4,4,INK); f.oval(p.x,p.y,2,2,CYAN);
    }
    for (const c of g.cars) if (c.patrol) {
      const pos = map(c);
      f.oval(pos.x, pos.y, 4, 4, INK); f.oval(pos.x, pos.y, 3, 3, Math.floor(g.time * 4) % 2 ? '#ff2958' : '#27a7ff');
    }
    const flag = (target, color) => {
      const pos = map(target), x = clamp(pos.x, 8, width - 9), y = clamp(pos.y, 9, height - 9);
      for (const [r, c] of [[8, INK], [6, color], [2, INK]]) f.poly([[x - r, y], [x, y - r], [x + r, y], [x, y + r]], c);
    };
    if (goal) flag(goal, YELLOW);
    if (g.waypoint) flag(g.waypoint, CYAN);
    const p = map(g.player);
    const a = g.player.a;
    const arrow = (r, color) => f.poly([0, 2.39, -2.39].map(t => [Math.round(p.x + Math.cos(a + t) * r), Math.round(p.y + Math.sin(a + t) * r)]), color);
    arrow(11, '#110e29'); arrow(8, '#fdfaf2');
  }
}
