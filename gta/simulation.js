'use strict';

const CAR = {
  sport:  { name: 'Comet GT',  max: 207, power: 139, turn: 2.85, half: 12 },
  sedan:  { name: 'Regal',     max: 166, power: 114, turn: 2.52, half: 12 },
  muscle: { name: 'Jackal',    max: 194, power: 148, turn: 2.38, half: 14 },
  van:    { name: 'Boxer',     max: 144, power:  94, turn: 2.25, half: 15 },
  taxi:   { name: 'City Cab',  max: 172, power: 122, turn: 2.70, half: 12 },
  patrol: { name: 'Interceptor', max: 196, power: 144, turn: 2.71, half: 13 },
  coupe:  { name: 'Laneway Coupe', max: 222, power: 150, turn: 2.95, half: 12 },
  utility: { name: 'Delivery Utility', max: 158, power: 128, turn: 2.25, half: 15 },
  motorcycle: { name: 'Motorcycle', max: 225, power: 158, turn: 3.35, half: 10, width: 5, twoWheels: true },
  bicycle: { name: 'City Bicycle', max: 74, power: 58, turn: 3.5, half: 9, width: 4, twoWheels: true },
  roadster: { name: 'Yarra Roadster', max: 210, power: 145, turn: 3.0, half: 12 },
  wagon: { name: 'City Wagon', max: 159, power: 110, turn: 2.4, half: 14 },
};
const PAINT = ['mint', 'blue', 'violet', 'cream', 'red', 'pink', 'gold', 'slate'];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const approach = (n, target, delta) => n + clamp(target - n, -delta, delta);
const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
// Melbourne traffic keeps left.
const LANE = -22;

// Each job is a sequence of conditions. Conditions are also the single source of
// truth for both GPS displays, the world markers and the current instructions.
function jobs(city) {
  const p = city.places;
  const ring = (i, j) => ({ x: city.xs[i], y: city.ys[j] });
  return [
    { title: 'First gear', reward: 600, steps: [
      { take: 'comet', text: 'Get in the red coupe' },
      { car: 'comet', point: p.garage3, text: 'Drive east to the garage' },
    ] },
    { title: 'Special delivery', reward: 950, steps: [
      { foot: true, point: { x: p.club1.x, y: p.club1.y - 27 }, text: 'Pick up the case at the laneway club' },
      { point: p.motel1, text: 'Deliver the case to the motel' },
    ] },
    { title: 'Hot property', reward: 1500, steps: [
      { take: 'jackal', text: 'Steal the gold Jackal' },
      { escape: true, car: 'jackal', text: 'Lose the cops in the Jackal' },
      { car: 'jackal', point: p.terminal5, text: 'Bring the Jackal to the depot' },
    ] },
    { title: 'Midnight circuit', reward: 1900, limit: 70, steps: [
      { drive: true, point: ring(6, 4), text: 'Drive to the starting line' },
      ...[[4, 4], [4, 3], [2, 3], [2, 1], [5, 1], [6, 2], [8, 4]].map(([i, j], k) =>
        ({ drive: true, point: ring(i, j), text: `Checkpoint ${k + 1} / 7` })),
    ] },
    { title: 'The big score', reward: 3000, steps: [
      { foot: true, point: { x: p.cathedral4.x, y: p.cathedral4.y - 27 }, text: 'Pick up the bag near St Pauls', heat: 3 },
      { escape: true, text: 'Shake off the patrols' },
      { point: p.diner5, text: 'Take the cash to the diner' },
    ] },
  ];
}

function vehicle(spec, rand) {
  const paint = spec.model === 'patrol' ? 'cream' : spec.model === 'taxi' ? 'gold' : PAINT[Math.floor(rand() * PAINT.length)];
  return { paint, hp: 100, speed: 0, vx: 0, vy: 0, brake: false, ...spec };
}

// Rendered cars have a longer body than the wall-collision probes. Use their
// oriented footprints for vehicle-to-vehicle clearance, including at corners.
function carsOverlap(a, b, margin = 1) {
  const ax = Math.cos(a.a), ay = Math.sin(a.a), bx = Math.cos(b.a), by = Math.sin(b.a);
  const dx = b.x - a.x, dy = b.y - a.y;
  const am = CAR[a.model], bm = CAR[b.model];
  const ah = am.half + (am.twoWheels ? 5 : 10), bh = bm.half + (bm.twoWheels ? 5 : 10);
  const aw = am.width || 11, bw = bm.width || 11;
  for (const [x, y] of [[ax, ay], [-ay, ax], [bx, by], [-by, bx]]) {
    const separation = Math.abs(dx * x + dy * y);
    const ar = ah * Math.abs(ax * x + ay * y) + aw * Math.abs(-ay * x + ax * y);
    const br = bh * Math.abs(bx * x + by * y) + bw * Math.abs(-by * x + bx * y);
    if (separation >= ar + br + margin) return false;
  }
  return true;
}

// Existing overlaps can occur in old saves or from a heavy impact. Allow a
// vehicle to move out of one rather than locking it permanently in place.
function blockedByVehicle(car, candidate, others, filter) {
  return others.some(other => {
    if (other === car || !filter(other) || Math.abs(other.x-candidate.x)>75 || Math.abs(other.y-candidate.y)>75) return false;
    if (!carsOverlap(candidate, other)) return false;
    return !carsOverlap(car, other) || distance(candidate, other) <= distance(car, other);
  });
}

// Lane followers choose their next street at intersections. A quadratic bend
// connects the two lane centres so that cars don't pivot in place at corners.
class Traffic {
  constructor(city, rand, cars) {
    this.city = city;
    this.rand = rand;
    this.cars = cars;
    this.laneCache = new Map();
    this.people = [];
    const { xs, ys } = city;
    xs.forEach((x, i) => ys.forEach((y, j) => {
      if (i < xs.length - 1 && this.city.edgeAllowed(i, j, i + 1, j) && rand() < 0.88) this.spawn(i, j, 0, xs[i + 1] - x);
      if (j < ys.length - 1 && this.city.edgeAllowed(i, j, i, j + 1) && rand() < 0.82) this.spawn(i, j, 1, ys[j + 1] - y);
    }));
    for (const lot of city.lots) {
      if (lot.kind === 'canal') continue;
      const count = ['strip', 'club', 'shops', 'market'].includes(lot.kind) ? 9 : 5;
      for (let k = 0; k < count; k++) {
        const inset = 9 + Math.floor(rand() * 10);
        const path = { x: lot.x + inset, y: lot.y + inset, w: lot.w - 2 * inset, h: lot.h - 2 * inset };
        const npc = {
          path, pos: rand() * (path.w + path.h) * 2, speed: (rand() > 0.5 ? 1 : -1) * (13 + rand() * 11),
          style: Math.floor(rand() * 12), phase: rand() * 6, down: 0, flee: 0,
        };
        this.walk(npc, 0);
        if (distance(npc, city.spawn) > 38 && !city.inRiver(npc.x, npc.y, 6)) this.people.push(npc);
      }
    }
  }

  spawn(i, j, d, length) {
    const { xs, ys } = this.city;
    const reverse = this.rand() < 0.5, s = 85 + this.rand() * (length - 170);
    const x = xs[i] + DX[d] * s, y = ys[j] + DY[d] * s;
    // Keep the opening interaction free of crossing traffic.
    if (Math.hypot(x - this.city.spawn.x, y - this.city.spawn.y) < 130) return;
    if (!reverse) { i += DX[d]; j += DY[d]; } else d += 2;
    const model = ['sedan', 'sport', 'taxi', 'muscle', 'van', 'sedan'][Math.floor(this.rand() * 6)];
    const cruise = 45 + this.rand() * 32;
    // The two sides of a road can meet the irregular river differently.
    // Check the actual left-hand lane, not only its centreline.
    if (!this.laneAllowed(i-DX[d], j-DY[d], d)) return;
    this.cars.push(vehicle({
      id: `traffic${this.cars.length}`, model, x: x - DY[d] * LANE, y: y + DX[d] * LANE, a: d * Math.PI / 2,
      speed: cruise, traffic: { i, j, d, cruise, wait: 0 },
    }, this.rand));
  }

  laneAllowed(i, j, d) {
    const key=`${i},${j},${d}`;
    if (this.laneCache.has(key)) return this.laneCache.get(key);
    const ni=i+DX[d], nj=j+DY[d], city=this.city;
    let ok=city.edgeAllowed(i,j,ni,nj);
    if (ok) {
      const x=city.xs[i]-DY[d]*LANE, y=city.ys[j]+DX[d]*LANE;
      const xx=city.xs[ni]-DY[d]*LANE, yy=city.ys[nj]+DX[d]*LANE;
      const steps=Math.ceil(Math.hypot(xx-x,yy-y)/10);
      for(let n=0;n<=steps;n++) if(city.inRiver(x+(xx-x)*n/steps,y+(yy-y)*n/steps,10)) { ok=false; break; }
    }
    this.laneCache.set(key,ok); return ok;
  }

  turnAllowed(car,x,y,d,k) {
    if(d===k) return true;
    const ex=x+DX[k]*40-DY[k]*LANE, ey=y+DY[k]*40+DX[k]*LANE;
    const uturn=(d+2)%4===k;
    const cx=uturn ? car.x+DX[d]*48 : DX[d] ? ex : car.x;
    const cy=uturn ? car.y+DY[d]*48 : DY[d] ? ey : car.y;
    const cx2=ex-DX[k]*48, cy2=ey-DY[k]*48;
    for(let n=0;n<=20;n++) {
      const t=n/20, u=1-t;
      const px=uturn ? car.x*u*u*u+3*cx*u*u*t+3*cx2*u*t*t+ex*t*t*t : car.x*u*u+2*cx*u*t+ex*t*t;
      const py=uturn ? car.y*u*u*u+3*cy*u*u*t+3*cy2*u*t*t+ey*t*t*t : car.y*u*u+2*cy*u*t+ey*t*t;
      if(this.city.inRiver(px,py,10)) return false;
    }
    return true;
  }

  walk(npc, dt) {
    if (npc.down > 0) { npc.down -= dt; return; }
    const { x, y, w, h } = npc.path;
    const len = (w + h) * 2;
    const step = dt * npc.speed * (npc.flee > 0 ? 3.6 : 1);
    npc.flee -= dt;
    npc.phase += Math.abs(step) * 0.32;
    const s = npc.pos = (npc.pos + step + len) % len;
    npc.x = s < w ? x + s : s < w + h ? x + w : s < 2 * w + h ? x + 2 * w + h - s : x;
    npc.y = s < w ? y : s < w + h ? y + s - w : s < 2 * w + h ? y + h : y + len - s;
    const d = s < w ? 0 : s < w + h ? 1 : s < 2 * w + h ? 2 : 3;
    npc.a = d * Math.PI / 2 + (npc.speed < 0 ? Math.PI : 0);
    // Walkers turn back at the river instead of following a rectangular lot
    // path through the water when the real bank cuts across it.
    if (dt && this.city.inRiver(npc.x, npc.y, 6)) {
      npc.pos = (s - step + len) % len;
      npc.speed = -npc.speed;
      this.walk(npc, 0);
    }
  }

  next(t, car, x, y) {
    const { d, i, j } = t;
    const valid = k => this.laneAllowed(i,j,k) && this.turnAllowed(car,x,y,d,k);
    const possible = [d, (d + 1) % 4, (d + 3) % 4].filter(valid);
    if (!possible.length && valid((d+2)%4)) possible.push((d+2)%4);
    // If neither lane nor a safe turning arc fits, remove the AI vehicle
    // instead of letting it drive into the water or stack up at the bank.
    if (!possible.length) { car.removeTraffic = true; return; }
    const k = possible[0] === d && this.rand() < 0.6 ? d : possible[Math.floor(this.rand() * possible.length)];
    t.i += DX[k]; t.j += DY[k]; t.d = k;
    if (d === k) return;
    const ex = x + DX[k] * 40 - DY[k] * LANE, ey = y + DY[k] * 40 + DX[k] * LANE;
    if ((d + 2) % 4 === k) {
      // A dead-end U-turn must finish tangent to the opposite lane. A
      // quadratic corner curve finishes sideways and leaves the car facing
      // across the road while its lane follower moves it forwards.
      const turn = 48;
      t.bend = { x: car.x, y: car.y, cx: car.x + DX[d]*turn, cy: car.y + DY[d]*turn,
        cx2: ex - DX[k]*turn, cy2: ey - DY[k]*turn, ex, ey, t: 0, length: 115 };
    } else {
      const cx = DX[d] ? ex : car.x, cy = DY[d] ? ey : car.y;
      t.bend = { x: car.x, y: car.y, cx, cy, ex, ey, t: 0, length: Math.hypot(cx - car.x, cy - car.y) * 1.6 };
    }
  }

  move(car, time, dt) {
    const t = car.traffic, { i, j, d, bend } = t;
    const x = this.city.xs[i], y = this.city.ys[j];
    const ahead = (x - car.x) * DX[d] + (y - car.y) * DY[d];
    let stop = !bend && ahead >= 82 && ahead < 99 && !this.city.green(i, j, d % 2, time);
    if (this.trams) for (const tram of this.trams) {
      const dx=tram.x-car.x, dy=tram.y-car.y;
      const forward=dx*DX[d]+dy*DY[d], lateral=Math.abs(dx*DY[d]-dy*DX[d]);
      if (forward>0 && forward<(d%2 ? 50 : 100) && lateral<(d%2 ? 60 : 27)) stop=true;
    }
    if (!bend && t.wait < 4) {
      for (const other of this.cars) {
        if (other === car) continue;
        const dx = other.x - car.x, dy = other.y - car.y;
        const gap = dx * DX[d] + dy * DY[d];
        if (gap > 0 && gap < 61 && Math.abs(dx * DY[d] - dy * DX[d]) < 16) { stop = true; break; }
      }
    }
    t.wait = stop ? t.wait + dt : Math.max(0, t.wait - dt * 0.5);
    car.brake = stop;
    const cruise=t.cruise * (this.flow || 1);
    car.speed = approach(car.speed, stop ? 0 : bend ? Math.min(cruise, 46) : cruise, (stop ? 210 : 58) * dt);
    const before = {x:car.x, y:car.y, a:car.a, t:bend?.t};
    if (bend) {
      const b = bend;
      const f = b.t = Math.min(1, b.t + car.speed * dt / b.length), l = 1 - f;
      if (b.cx2 !== undefined) {
        car.x = b.x*l*l*l + 3*b.cx*l*l*f + 3*b.cx2*l*f*f + b.ex*f*f*f;
        car.y = b.y*l*l*l + 3*b.cy*l*l*f + 3*b.cy2*l*f*f + b.ey*f*f*f;
        const dx=(b.cx-b.x)*l*l+2*(b.cx2-b.cx)*l*f+(b.ex-b.cx2)*f*f;
        const dy=(b.cy-b.y)*l*l+2*(b.cy2-b.cy)*l*f+(b.ey-b.cy2)*f*f;
        car.a = Math.atan2(dy,dx);
      } else {
        car.x = b.x * l * l + 2 * b.cx * l * f + b.ex * f * f;
        car.y = b.y * l * l + 2 * b.cy * l * f + b.ey * f * f;
        car.a = Math.atan2((b.cy - b.y) * l + (b.ey - b.cy) * f, (b.cx - b.x) * l + (b.ex - b.cx) * f);
      }
      if (f >= 1) { t.bend = null; car.a = t.d * Math.PI / 2; }
    } else {
      // Always align the sprite with the lane follower after a completed turn.
      car.a = d * Math.PI / 2;
      car.x += DX[d] * car.speed * dt;
      car.y += DY[d] * car.speed * dt;
      if (ahead < 40) this.next(t, car, x, y);
    }
    const candidate = { ...car };
    if (blockedByVehicle({ ...car, ...before }, candidate, this.cars, other => other !== car && !!other.patrol)) {
      car.x = before.x; car.y = before.y; car.a = before.a;
      if (bend) { t.bend = bend; bend.t = before.t; }
      car.speed = 0; car.brake = true;
    }
  }
}

class Game {
  constructor(city, save = null) {
    this.city = city;
    this.rand = city.constructor.random(391);
    this.story = jobs(city);
    this.job = 0;
    this.step = 0;
    this.timer = 0;
    this.time = 0;
    this.minutes = 18 * 60 + 15;
    this.player = { ...city.spawn, a: Math.PI / 2, hp: 100, money: 350, phase: 0, swing: 0, inv: 0 };
    this.garage = { engine: false, nitro: false, armor: false, handling: false };
    this.car = null;
    this.cars = city.parked.map((spec, i) => vehicle({ id: `parked${i}`, ...spec }, this.rand));
    this.traffic = new Traffic(city, this.rand, this.cars);
    // A mix of moving riders across the map, including near the starting area.
    // Reuse existing lane followers so traffic density remains under control.
    const riders=this.cars.filter(c=>c.traffic).sort((a,b)=>distance(a,city.spawn)-distance(b,city.spawn));
    for(let i=0;i<riders.length;i+=8) {
      const c=riders[i], bicycle=(i/8)%2===0;
      c.model=bicycle?'bicycle':'motorcycle'; c.rider='npc';
      c.paint=bicycle?'mint':'red'; c.traffic.cruise=bicycle?34:65;
      c.speed=Math.min(c.speed,c.traffic.cruise);
    }
    // Distinctive discoverable rides; existing mission vehicles stay untouched.
    for (const spec of [
      {id:'laneway-coupe', model:'coupe', paint:'violet', x:city.xs[2]+94, y:city.ys[1]+32, a:0},
      {id:'delivery-van', model:'utility', paint:'mint', x:city.xs[7]+95, y:city.ys[3]+32, a:0},
      {id:'motorbike-1', model:'motorcycle', paint:'red', x:city.xs[1]+95, y:city.ys[2]+32, a:0, shared:true},
      {id:'bicycle-1', model:'bicycle', paint:'mint', x:city.xs[3]+95, y:city.ys[2]+32, a:0, shared:true},
      {id:'roadster-1', model:'roadster', paint:'gold', x:city.xs[5]+95, y:city.ys[3]+32, a:0},
      {id:'wagon-1', model:'wagon', paint:'blue', x:city.xs[8]+95, y:city.ys[1]+32, a:0},
      {id:'motorbike-2', model:'motorcycle', paint:'violet', x:city.xs[4]+95, y:city.ys[4]+32, a:0, shared:true},
      {id:'bicycle-2', model:'bicycle', paint:'gold', x:city.xs[6]+95, y:city.ys[2]+32, a:0, shared:true},
    ]) {
      const c=vehicle(spec,()=>0);
      if (this.fits(c,c.x,c.y,c.a) && !this.cars.some(o=>carsOverlap(c,o,6))) this.cars.push(c);
    }
    this.pickups = city.pickups.map(p => ({ ...p, wait: 0 }));
    this.heat = this.cool = this.caught = this.nextPatrol = 0;
    this.boost = 1;
    this.shake = this.flash = this.crashCooldown = this.hornCooldown = 0;
    this.fx = [];
    this.tracks = [];
    this.breakables = city.props.filter(o => ['bin', 'bench', 'hydrant', 'cone', 'boxes'].includes(o.kind));
    this.broken = new Map();
    this.jump = null;
    this.stunts = new Set();
    this.scores = new Set();
    this.haul = null;
    this.fare = null;
    this.sounds = [];
    this.message = null;
    this.waypoint = null;
    this.recovery = null;
    this.postcards = new Set();
    this.event = null;
    this.sideJob = null;
    this.nextEvent = 22;
    this.eventIndex = 0;
    this.weather = 0;
    this.trams = [{ kind: 'tram', x: city.xs[1], y: city.ys[5], speed: 0 },
      { kind: 'tram', x: city.xs[5], y: city.ys[5], speed: 0 }];
    this.traffic.trams = this.trams;
    this.nextRoadblock = 0;
    this.dirty = false;
    if (save) this.restore(save);
  }

  get night() {
    const h = this.minutes / 60;
    return clamp(Math.max((h - 18) / 2, (7 - h) / 2), 0, 1);
  }

  get mission() {
    if (this.job < this.story.length) return this.story[this.job];
    // Repeatable deliveries keep the map useful after the story.
    const p = this.city.places;
    const points = [p.motel5, p.arcade3, p.market0, p.diner5, p.club1, p.market4, p.terminal1];
    const i = this.job - this.story.length;
    return { title: 'Courier run', reward: 800, steps: [
      { point: points[i % points.length], text: 'Pick up a delivery' },
      { point: points[(i + 3) % points.length], text: 'Deliver the goods' },
    ] };
  }

  get goal() {
    if (this.sideJob) return { point: this.city.taxiStops[this.sideJob.to], text: this.sideJob.text, drive: true };
    if (this.fare) {
      const { from, to, time } = this.fare;
      const point = this.city.taxiStops[time ? to : from];
      return { point, passenger: !time, text: time ? `Stop at ${point.name}` : 'Stop for the passenger' };
    }
    const step = this.mission.steps[this.step];
    const id = step.take || step.car;
    if (id && this.car?.id !== id) {
      const car = this.cars.find(c => c.id === id);
      return { point: car, take: id, text: step.take ? step.text : `Get back in the ${CAR[car.model].name}` };
    }
    return step;
  }

  get atGarage() {
    return !!this.car && !this.jump && this.city.garages.some(p => distance(this.player, p) < 62);
  }

  get service() {
    if (this.recovery || this.jump) return null;
    if (this.event && !this.sideJob && !this.fare && !this.timer && !this.heat &&
        distance(this.player, this.event.point) < 58 && (!this.car || Math.abs(this.car.speed) < 35))
      return { kind: 'event', label: this.event.label };
    if (this.atGarage) return { kind: 'garage', label: 'Garage' };
    if (this.heat) return null;
    if (this.car) {
      if (this.sideJob || this.car.model !== 'taxi' || this.timer || Math.abs(this.car.speed) > 35) return null;
      return { kind: 'taxi', label: this.fare ? 'Cancel fare' : 'Take a fare' };
    }
    for (const v of this.city.venues) {
      if (Math.abs(v.y - this.player.y) > 22 || Math.abs(v.x - this.player.x) > v.w / 2 - 6) continue;
      if (v.kind === 'market' && !this.scores.has(v.x)) return { ...v, label: 'Raid market' };
      if (v.kind === 'motel') return { ...v, cost: 80, label: this.night > 0 ? 'Rest till dawn  $80' : 'Rest till dusk  $80' };
      if (v.kind === 'diner' && this.player.hp < 100) return { ...v, cost: 40, label: 'Heal up  $40' };
    }
    return null;
  }

  visit() {
    const shop = this.service;
    if (!shop || shop.kind === 'garage') return;
    if (shop.kind === 'event') {
      const event = this.event;
      if (event.type === 3) {
        this.player.money += event.reward; this.event = null; this.dirty = true;
        this.notify(`Driver helped   +$${event.reward}`, 'mint'); this.sound('cash'); return;
      }
      if (!this.car) { this.notify('Get in a car to take this job', 'gold'); return; }
      this.sideJob = { to: event.to, text: event.text, title: event.title, reward: event.reward, time: 95 };
      this.event = null; this.waypoint = null;
      this.notify(`${event.title}: follow the gold route`, 'mint', 4); this.sound('ding');
    } else if (shop.kind === 'taxi') {
      if (this.fare) this.cancelFare();
      else {
        const stops = this.city.taxiStops;
        const from = stops.reduce((best, stop, i) => distance(this.player, stop) < distance(this.player, stops[best]) ? i : best, 0);
        const to = (from + 1 + Math.floor(this.rand() * (stops.length - 1))) % stops.length;
        this.fare = { from, to, time: 0, clean: true };
        this.waypoint = null;
        this.sound('ding');
      }
    } else if (shop.kind === 'market') {
      // The cash is at risk until the pursuit ends, not paid on pickup.
      this.haul = shop.x;
      this.wanted(2);
      this.sound('cash');
      this.notify('Lose the cops for $850', 'pink');
    } else {
      if (this.player.money < shop.cost) { this.notify('Not enough cash', 'pink'); return; }
      if (shop.kind === 'motel') this.minutes = this.night > 0 ? 7 * 60 : 18 * 60 + 15;
      this.player.money -= shop.cost;
      this.player.hp = 100;
      this.notify(shop.kind === 'motel' ? 'Rested up' : 'Back to full health', 'mint');
      this.sound('ding');
    }
    this.dirty = true;
  }

  // Random opportunities never replace the story until the player accepts one.
  updateCity(dt) {
    const hour=this.minutes/60;
    // Slower rush-hour flows; rain makes the streets and walking pace calmer.
    this.traffic.flow = ((hour>=7 && hour<9) || (hour>=16 && hour<19) ? .78 : 1) * (1-this.weather*.12);
    const rainy = (Math.floor(this.time / 100) % 3) === 1;
    this.weather = approach(this.weather, rainy ? 1 : 0, dt * 0.09);
    if (!this.event && !this.sideJob && !this.fare && !this.timer && !this.heat && (this.nextEvent -= dt) <= 0) {
      const stops = this.city.taxiStops;
      const choices = stops.map((p,i) => ({p,i,d:distance(p,this.player)}))
        .filter(v => v.d > 130 && v.d < 950 && !this.city.blocked(v.p.x,v.p.y,8));
      if (choices.length) {
        const start = choices[Math.floor(this.rand()*choices.length)];
        const options = stops.map((p,i) => ({p,i})).filter(v => v.i !== start.i &&
          distance(v.p,start.p)>350 && !this.city.blocked(v.p.x,v.p.y,8));
        if (options.length) {
          const to = options[Math.floor(this.rand()*options.length)];
          const type = this.eventIndex++ % 4;
          const templates = [
            ['Coffee run', 'Pick up a coffee run', `Deliver coffee to ${to.p.name}`, 450],
            ['Lost tourist', 'Help a lost tourist', `Drive the tourist to ${to.p.name}`, 550],
            ['Market delivery', 'Take a market delivery', `Deliver supplies to ${to.p.name}`, 650],
            ['Breakdown assistance', 'Help the stranded driver', '', 200],
          ];
          const [title,label,text,reward] = templates[type];
          this.event = {point:start.p, to:to.i, title,label,text,reward, type, life:90};
          this.notify(`${title} nearby: look for the cyan marker`, 'gold', 4);
        }
      }
      this.nextEvent = 50;
    }
    if (this.event && (this.event.life -= dt) <= 0) this.event = null;
    const xs=this.city.xs, y=this.city.ys[5], span=xs.at(-1)-xs[0];
    for (const tram of this.trams) {
      const i=xs.findIndex(x=>x>tram.x && x-tram.x<95);
      const red=(i>0 && !this.city.green(i,5,0,this.time)) || this.cars.some(c => Math.abs(c.x-tram.x)<75 && Math.abs(c.y-tram.y)<24);
      tram.speed=approach(tram.speed,red?0:37,dt*(red?65:25));
      tram.x+=tram.speed*dt;
      if (tram.x>xs.at(-1)) tram.x-=span;
      tram.y=y;
    }
  }

  // A taxi shift temporarily takes over navigation, never story progression.
  cancelFare() {
    this.fare = null;
    this.notify('Fare cancelled', 'pink');
    this.dirty = true;
  }

  checkFare(dt) {
    const trip = this.fare;
    if (this.heat || (trip.time && (trip.time -= dt) <= 0)) {
      this.cancelFare();
      this.sound('error');
      return;
    }
    if (this.jump || Math.abs(this.car.speed) > 32 || distance(this.player, this.goal.point) > 73) return;
    if (!trip.time) {
      const target = this.city.taxiStops[trip.to];
      const path = this.city.route(this.player, target);
      const length = path.slice(1).reduce((total, point, i) => total + distance(path[i], point), 0);
      trip.time = Math.ceil(14 + length / 86);
      this.sound('enter');
      this.notify('Smooth ride earns a $150 tip');
    } else {
      const pay = trip.clean ? 500 : 350;
      this.player.money += pay;
      this.fare = null;
      this.sound('complete');
      this.notify(`${trip.clean ? 'Fare + tip' : 'Fare paid'}   +$${pay}`, 'mint');
    }
    this.dirty = true;
  }

  get nearby() {
    let best = null, min = 43;
    const target = this.goal.take;
    for (const c of this.cars) {
      if (c.hp <= 0) continue;
      if (Math.abs(c.x - this.player.x) > 43 || Math.abs(c.y - this.player.y) > 43) continue;
      const d = distance(c, this.player);
      if (d > 43 || !this.city.clearLine(this.player, c, 2)) continue;
      if (target && c.id === target) return c;
      if (d < min) { best = c; min = d; }
    }
    return best;
  }

  notify(text, color = 'gold', duration = 2.4) {
    this.message = { text, color, life: duration };
  }

  sound(name) {
    this.sounds.push(name);
  }

  burst(x, y, kind, count, v = 45) {
    for (let i = 0; i < count; i++) {
      const t = this.rand() * 6.28, speed = this.rand() * v;
      this.fx.push({ x, y, vx: Math.cos(t) * speed, vy: Math.sin(t) * speed - 16, life: 0.15 + this.rand() * 0.35, kind });
    }
  }

  tickEffects(dt) {
    this.shake = approach(this.shake, 0, dt * 16);
    this.flash = approach(this.flash, 0, dt * 3.5);
    this.player.swing -= dt;
    this.player.inv -= dt;
    this.crashCooldown -= dt;
    this.hornCooldown -= dt;
    if (this.message && (this.message.life -= dt) <= 0) this.message = null;
    for (const fx of this.fx) {
      if (fx.kind === 'water') fx.vy += 415 * dt;
      fx.life -= dt; fx.x += fx.vx * dt; fx.y += fx.vy * dt;
    }
    this.fx = this.fx.filter(f => f.life > 0);
    for (const [prop, time] of this.broken) {
      if (this.time - time > 35) this.broken.delete(prop);
      if (prop.kind === 'hydrant' && this.time - time < 8) {
        this.fx.push({ kind: 'water', x: prop.x, y: prop.y, vx: this.rand() * 36 - 18, vy: -125, life: 0.6 });
      }
    }
    while (this.tracks.length && (this.tracks.length > 300 || this.time - this.tracks[0].time > 13)) this.tracks.shift();
  }

  tick(input, dt = 1 / 60) {
    this.time += dt;
    this.minutes = (this.minutes + dt * 1.45) % 1440;
    this.tickEffects(dt);
    if (this.recovery) {
      if ((this.recovery.life -= dt) <= 0) this.respawn();
      return;
    }
    this.updateCity(dt);
    for (const c of this.cars) {
      if (c.traffic) this.traffic.move(c, this.time, dt);
      else if (c.tumble) this.slide(c, dt);
    }
    for(let i=this.cars.length-1;i>=0;i--) if(this.cars[i].removeTraffic) this.cars.splice(i,1);
    if (this.car) this.drive(input, dt);
    else this.walk(input, dt);
    this.crowd(dt);
    this.police(dt);
    if (this.recovery) return;
    this.collect(dt);
    this.checkJob(dt);
    if (this.waypoint && distance(this.waypoint, this.player) < 34) {
      this.waypoint = null;
      this.notify('Waypoint reached', 'mint');
    }
  }

  checkJob(dt) {
    if (this.sideJob) {
      const job = this.sideJob;
      if (this.heat || (job.time -= dt) <= 0) {
        this.sideJob = null; this.notify('Side job cancelled', 'pink'); this.sound('error'); this.dirty = true;
      } else if (this.car && Math.abs(this.car.speed) < 38 && distance(this.player, this.city.taxiStops[job.to]) < 65) {
        const bonus = this.car.model === 'bicycle' ? 150 : 0;
        this.player.money += job.reward + bonus; this.sideJob = null; this.dirty = true;
        this.notify(`${job.title} complete   +$${job.reward + bonus}${bonus ? ' (bike bonus)' : ''}`, 'mint'); this.sound('complete');
      }
      return;
    }
    if (this.fare) return this.checkFare(dt);
    const { limit, steps, reward } = this.mission;
    if (limit && this.step > 0 && (this.timer -= dt) <= 0) {
      this.notify('Out of time! Return to the start', 'pink');
      this.sound('error');
      this.step = this.timer = 0;
      return;
    }
    const goal = this.goal;
    if (goal.take && goal.take !== this.car?.id) return;
    if (goal.escape && this.heat > 0) return;
    if (goal.point && distance(this.player, goal.point) > (goal.foot ? 29 : 53)) return;
    if ((goal.foot && this.car) || (goal.drive && !this.car)) return;
    if (goal.heat) this.wanted(goal.heat);
    if (goal.take === 'jackal' && !this.heat) this.wanted(2);
    if (this.job === 0 && this.step === 1) {
      // Ease into the first service bay so a new driver has time to use it.
      this.car.speed = this.car.vx = this.car.vy = 0;
    }
    this.step++;
    this.dirty = true;
    if (this.step === steps.length) {
      this.player.money += reward;
      this.job++;
      this.step = this.timer = 0;
      this.sound('complete');
      const finish = this.job === this.story.length;
      this.notify(`${finish ? 'Story complete' : 'Job complete'}   +$${reward.toLocaleString('en-US')}`, 'mint', finish ? 5 : 3);
      this.burst(this.player.x, this.player.y - 12, 'gold', 25, 100);
    } else if (limit) {
      if (this.step === 1) this.timer = limit;
      this.sound('ding');
      this.notify(this.step === 1 ? 'Go!   Beat the clock' : 'Checkpoint', 'gold', 1);
    } else if (!goal.take) {
      this.sound('ding');
      this.notify(goal.escape ? 'All clear' : 'Package collected', 'mint');
    }
  }

  collect(dt) {
    this.city.landmarks.forEach((landmark, i) => {
      if (!this.postcards.has(i) && distance(landmark, this.player) < 42) {
        this.postcards.add(i); this.dirty = true;
        this.notify(`Postcard: ${landmark.name}`, 'mint'); this.sound('cash');
        if (this.postcards.size === this.city.landmarks.length) {
          this.player.money += 1500; this.notify('All postcards found!   +$1,500', 'mint', 4);
        }
      }
    });
    for (const item of this.pickups) {
      if (item.wait > 0) { item.wait -= dt; continue; }
      if (distance(item, this.player) > (this.car ? 23 : 15)) continue;
      const cash = item.kind === 'cash';
      if (cash) this.player.money += 125;
      else if (this.player.hp < 100) this.player.hp = Math.min(100, this.player.hp + 45);
      else continue;
      item.wait = cash ? Infinity : 60;
      this.sound('cash');
      this.burst(item.x, item.y, 'mint', 7);
      this.fx.push({ x: item.x, y: item.y - 15, text: cash ? '+$125' : '+HP', life: 1.25, vx: 0, vy: -27 });
      if (cash && this.pickups.every(p => p.kind !== 'cash' || p.wait)) {
        this.player.money += 3000;
        this.notify('All cash stashes found!   +$3,000', 'mint', 4);
      }
      this.dirty = true;
    }
  }

  interact() {
    if (this.recovery || this.jump) return;
    if (this.car) { this.leaveCar(); return; }
    const c = this.nearby;
    if (!c) { this.notify('Move closer to a car'); return; }
    const hijackedRider = c.traffic && CAR[c.model].twoWheels && c.rider === 'npc';
    if (!c.owned && !c.shared && c.id !== 'comet') {
      this.wanted(c.patrol || c.id === 'jackal' ? 2 : 1);
      this.notify('Vehicle taken   •   Lose the cops!', 'pink');
    }
    if (hijackedRider) {
      // The former rider moves away on foot, rather than disappearing.
      const x=c.x-Math.sin(c.a)*21, y=c.y+Math.cos(c.a)*21;
      if (!this.city.inRiver(x,y,8)) {
        const person={path:{x:x-20,y:y-16,w:40,h:32},pos:20,speed:28,style:3,phase:0,down:0,flee:5};
        this.traffic.walk(person,0); this.traffic.people.push(person);
      }
    }
    this.car = c;
    if (!c.id) c.id = `recovered${this.cars.filter(o => o.id?.startsWith('recovered')).length}`;
    c.owned = true;
    c.rider = true;
    c.patrol = c.traffic = c.tumble = null;
    c.vx = Math.cos(c.a) * c.speed; c.vy = Math.sin(c.a) * c.speed;
    this.followCar();
    this.player.inv = 0.35;
    this.player.swing = 0;
    this.sound(c.model === 'bicycle' ? 'bell' : 'enter');
    this.dirty = true;
  }

  followCar() {
    this.player.x = this.car.x; this.player.y = this.car.y; this.player.a = this.car.a;
  }

  leaveCar() {
    const c = this.car;
    // At a pickup, leave by the door facing the sidewalk, not into traffic.
    const goal = this.goal;
    const side = goal.foot && distance(c, goal.point) < 110 && Math.cos(c.a) < 0 ? 1 : -1;
    for (const offset of [side * Math.PI / 2, -side * Math.PI / 2, Math.PI, 0, 0.8, -0.8, 2.3, -2.3]) {
      const a = c.a + offset, r = Math.abs(offset) === Math.PI / 2 ? 23 : 34;
      const x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r;
      if (this.city.blocked(x, y, 6) || !this.city.clearLine(c, { x, y }, 4)) continue;
      if (this.cars.some(o => c !== o && !o.traffic && !o.patrol && this.touches(o, x, y, 5))) continue;
      this.player.x = x; this.player.y = y; this.player.a = a;
      this.player.inv = 0.7;
      c.vx = c.vy = c.speed = 0;
      c.brake = c.boosting = c.drift = false;
      this.car = null;
      c.rider = false;
      if (this.fare) this.cancelFare();
      this.sound('exit');
      this.dirty = true;
      return true;
    }
    this.notify(CAR[c.model].twoWheels ? 'No room to dismount' : 'The doors are blocked');
    return false;
  }

  // A capsule aligned with the long axis is used for vehicle contacts.
  touches(c, x, y, r) {
    if (Math.abs(x - c.x) > 27 + r || Math.abs(y - c.y) > 27 + r) return false;
    const cs = Math.cos(c.a), sn = Math.sin(c.a), half = CAR[c.model].half;
    const t = clamp((x - c.x) * cs + (y - c.y) * sn, -half, half);
    return Math.hypot(x - c.x - t * cs, y - c.y - t * sn) < (CAR[c.model].width || 10) + r;
  }

  walk(input, dt) {
    const p = this.player;
    const len = Math.hypot(input.x, input.y);
    p.walking = len > 0.08;
    if (p.walking) {
      const step = (input.boost ? 131 : 79) * dt / Math.max(1, len);
      if (p.swing < 0.17) p.a = Math.atan2(input.y, input.x);
      p.phase += step * len * 0.245;
      // A car can slide into the player, or come to rest on the respawn point.
      // Block entry into it but always let a player already inside walk out.
      const free = (x, y) => !this.city.blocked(x, y, 5) && !this.cars.some(c =>
        !c.patrol && !c.traffic && this.touches(c, x, y, 4) && !this.touches(c, p.x, p.y, 4));
      if (free(p.x + input.x * step, p.y)) p.x += input.x * step;
      if (free(p.x, p.y + input.y * step)) p.y += input.y * step;
    }
    if (p.inv <= 0) {
      for (const c of this.cars) {
        if (c.traffic && c.speed > 25 && this.touches(c, p.x, p.y, 4)) {
          this.damage(14);
          c.speed = 0;
          break;
        }
      }
    }
  }

  action(angle) {
    if (this.recovery) return;
    const p = this.player;
    if (this.car) {
      if (this.hornCooldown > 0) return;
      this.sound(this.car.model === 'bicycle' ? 'bell' : 'horn');
      this.hornCooldown = 0.45;
      for (const n of this.traffic.people) if (distance(n, p) < 130) n.flee = 2;
      return;
    }
    if (p.swing > 0) return;
    if (angle !== undefined) p.a = angle;
    p.swing = 0.34;
    this.sound('swing');
    let victim, reach = 29;
    for (const n of this.traffic.people) {
      const d = distance(n, p);
      if (n.down > 0 || d >= reach) continue;
      const a = Math.atan2(n.y - p.y, n.x - p.x);
      if (angle !== undefined && Math.abs(angleDelta(p.a, a)) > 1.5) continue;
      reach = d; victim = n;
    }
    if (victim) {
      p.a = Math.atan2(victim.y - p.y, victim.x - p.x);
      this.knock(victim);
    }
  }

  knock(n) {
    n.down = 3;
    n.flee = 6;
    this.burst(n.x, n.y - 9, 'spark', 9);
    this.sound('hit');
    this.shake = 1.7;
    this.wanted(1);
  }

  crowd(dt) {
    for (const n of this.traffic.people) {
      this.traffic.walk(n, dt * (1-this.weather*.12));
      if (n.down > 0 || Math.abs(n.x - this.player.x) > 90 || Math.abs(n.y - this.player.y) > 90) continue;
      if (this.car && !this.jump && Math.abs(this.car.speed) > 42) {
        if (this.touches(this.car, n.x, n.y, 3)) this.knock(n);
        else if (distance(n, this.car) < 55) n.flee = 2;
      } else if (this.player.swing > 0.25) n.flee = 2;
    }
  }

  fits(c, x, y, a) {
    const dx = Math.cos(a) * CAR[c.model].half, dy = Math.sin(a) * CAR[c.model].half;
    return !this.city.blocked(x + dx, y + dy, 10) && !this.city.blocked(x - dx, y - dy, 10) && !this.city.blocked(x, y, 10);
  }

  drive(input, dt) {
    const c = this.car, model = CAR[c.model];
    const throttle = -input.y, speed = Math.abs(c.speed);
    const engine = this.garage.engine ? 1.15 : 1;
    c.brake = input.brake || throttle < 0;
    c.boosting = input.boost && throttle > 0 && !input.brake && this.boost > 0;
    if (c.boosting) this.boost = Math.max(0, this.boost - dt / (this.garage.nitro ? 5.5 : 3));
    else if (!input.boost) this.boost = Math.min(1, this.boost + dt / 6);
    const target = throttle * (throttle < 0 ? (c.model === 'bicycle' ? 26 : 77) : model.max * engine + (c.boosting ? (c.model === 'bicycle' ? 25 : 85) : 0));
    let rate = throttle === 0 ? 106 : throttle * c.speed < 0 ? 270 : model.power * engine;
    if (c.boosting) rate += c.model === 'bicycle' ? 35 : 148;
    c.speed = approach(c.speed, input.brake ? 0 : target, dt * (input.brake ? 145 : rate));

    const turn = model.turn * (this.garage.handling ? 1.12 : 1) * clamp(0.44 + speed / 95, 0.44, 1) * (input.brake ? 1.45 : 1);
    const a = c.a + input.x * turn * dt * (c.speed < -2 ? -1 : 1) * (this.jump ? 0.14 : 1);
    const aligned = Math.round(a / (Math.PI / 2)) * Math.PI / 2;
    const yaw = !input.x && Math.abs(a - aligned) < 0.14 ? approach(a, aligned, dt * 0.85) : a;
    if (this.fits(c, c.x, c.y, yaw)) c.a = yaw;
    else if (input.x && speed < 40) {
      // Allow a slow pivot away from a wall, while keeping both ends outside it.
      for (const k of [-1, 1]) {
        const x = c.x + k * Math.cos(c.a), y = c.y + k * Math.sin(c.a);
        if (this.fits(c, x, y, yaw)) { c.x = x; c.y = y; c.a = yaw; break; }
      }
    }
    const cs = Math.cos(c.a), sn = Math.sin(c.a);
    const grip = 1 - Math.exp(-dt * (input.brake ? 3.8 : 18) * (1 - this.weather * (this.garage.handling ? 0.12 : 0.32)));
    c.vx += (cs * c.speed - c.vx) * grip;
    c.vy += (sn * c.speed - c.vy) * grip;
    c.drift = speed > 60 && (input.brake || Math.abs(cs * c.vy - sn * c.vx) > 28);
    if (!this.jump && (c.drift || c.boosting)) {
      for (const k of [-7, 7]) {
        const x = c.x - cs * model.half + sn * k, y = c.y - sn * model.half - cs * k;
        if (c.drift) this.tracks.push({ x, y, time: this.time, a: c.a });
        this.burst(x, y, c.boosting ? 'boost' : 'smoke', 1, 18);
      }
    }
    if (c.hp < 35 && this.rand() < 0.4) this.burst(c.x + cs * 15, c.y + sn * 15 - 6, 'smoke', 1, 16);

    const nx = c.x + c.vx * dt, ny = c.y + c.vy * dt;
    let impact = 0;
    if (this.fits(c, nx, c.y, c.a)) c.x = nx;
    else { impact = Math.abs(c.vx); c.vx *= -0.35; }
    if (this.fits(c, c.x, ny, c.a)) c.y = ny;
    else { impact = Math.max(impact, Math.abs(c.vy)); c.vy *= -0.35; }
    // Trams have a physical footprint; the driver can brake before crossing.
    if (!this.jump && this.trams.some(t => Math.abs(c.x-t.x)<65 && Math.abs(c.y-t.y)<25)) {
      c.x -= c.vx*dt; c.y -= c.vy*dt;
      impact = Math.max(impact, Math.abs(c.speed)); c.vx *= -0.2; c.vy *= -0.2;
    }
    const wall = impact > 0;
    this.stunt(c, dt, impact);
    if (!this.jump) {
      impact = Math.max(impact, this.contacts(c, dt));
      if (speed > 45) this.smash(c);
    }
    if (impact > 45) {
      c.speed *= wall ? -0.24 : 0.42;
      this.crash(impact);
    } else if (wall) c.speed *= 0.84;
    if (this.car) this.followCar();
  }

  contacts(c, dt) {
    const cs = Math.cos(c.a), sn = Math.sin(c.a), half = CAR[c.model].half;
    let impact = 0;
    for (const o of this.cars) {
      if (o === c || o.tumble || Math.abs(o.x - c.x) > 56 || Math.abs(o.y - c.y) > 56) continue;
      if (o.patrol) {
        if (!carsOverlap(c, o)) continue;
        const x = c.x - c.vx * dt, y = c.y - c.vy * dt;
        if (this.fits(c, x, y, c.a)) { c.x = x; c.y = y; }
        impact = Math.max(impact, Math.abs(c.speed) * 0.66);
        c.vx *= -0.2; c.vy *= -0.2; c.speed *= -0.2;
        continue;
      }
      const side = (o.x - c.x) * cs + (o.y - c.y) * sn > 0 ? 1 : -1;
      if (!this.touches(o, c.x + cs * side * half, c.y + sn * side * half, 9) && !this.touches(o, c.x, c.y, 9)) continue;
      const closing = (c.speed - o.speed * Math.cos(c.a - o.a)) * side;
      if (closing <= 0) continue;
      impact = Math.max(impact, closing * 0.66);
      // A heavy hit knocks a car out of its lane and transfers momentum.
      if (closing > 64) {
        const sign = (o.y - c.y) * cs - (o.x - c.x) * sn >= 0 ? 1 : -1;
        const sideways = sign * Math.max(84, closing * 0.47);
        o.traffic = null; o.speed = 0;
        o.tumble = { vx: cs * side * closing * 0.66 - sn * sideways,
          vy: sn * side * closing * 0.66 + cs * sideways, spin: sign * closing * 0.013 };
        c.vx *= 0.32; c.vy *= 0.32;
      } else if (o.traffic) o.speed *= 0.7;
      else {
        const force = Math.min(9, closing * dt * 1.8);
        const ox = o.x + cs * side * force, oy = o.y + sn * side * force;
        if (this.fits(o, ox, oy, o.a)) { o.x = ox; o.y = oy; }
        else {
          const x = c.x - c.vx * dt, y = c.y - c.vy * dt;
          if (this.fits(c, x, y, c.a)) { c.x = x; c.y = y; }
        }
      }
    }
    return impact;
  }

  slide(c, dt) {
    const v = c.tumble, drag = Math.exp(-2.45 * dt);
    const x = c.x + v.vx * dt, y = c.y + v.vy * dt, a = c.a + v.spin * dt;
    if (this.fits(c, x, c.y, c.a)) c.x = x;
    else v.vx *= -0.3;
    if (this.fits(c, c.x, y, c.a)) c.y = y;
    else v.vy *= -0.3;
    if (this.fits(c, c.x, c.y, a)) c.a = a;
    v.vx *= drag; v.vy *= drag; v.spin *= drag;
    if (Math.hypot(v.vx, v.vy) < 4) c.tumble = null;
  }

  smash(c) {
    for (const prop of this.breakables) {
      if (this.broken.has(prop) || !this.touches(c, prop.x, prop.y, 3)) continue;
      this.broken.set(prop, this.time);
      this.burst(prop.x, prop.y, 'debris', 12, 92);
      this.shake = 1.6;
      c.speed *= 0.91;
      this.sound('hit');
    }
  }

  stunt(c, dt, impact) {
    if (this.jump) {
      const jump = this.jump;
      jump.elapsed += dt;
      if (jump.elapsed < jump.duration && !impact) return;
      this.jump = null;
      this.shake = 2.4;
      this.burst(c.x, c.y, 'smoke', 11, 54);
      if (impact || distance(jump, c) < 65) return;
      const meters = Math.round(distance(jump, c) / 5);
      const reward = this.stunts.has(jump.id) ? 75 : 400;
      this.stunts.add(jump.id);
      this.player.money += reward;
      this.notify(`Stunt jump   ${meters} m   +$${reward}`, 'mint');
      this.sound('complete');
      this.dirty = true;
    } else if (c.speed >= 110) {
      const id = this.city.ramps.findIndex(r => distance(r, c) < 17 && Math.abs(angleDelta(c.a, r.d * Math.PI / 2)) < 0.35);
      if (id === -1) return;
      this.jump = { id, x: c.x, y: c.y, elapsed: 0, duration: 0.56 + c.speed / 930 };
      this.sound('jump');
    }
  }

  crash(impact) {
    if (this.crashCooldown > 0 || !this.car) return;
    const c = this.car;
    if (this.fare?.time && this.fare.clean) {
      this.fare.clean = false;
      this.notify('Rough ride   •   Tip lost', 'pink');
    }
    this.crashCooldown = 0.48;
    this.shake = Math.min(5, impact / 40);
    this.sound('crash');
    this.burst(c.x + 16 * Math.cos(c.a), c.y + 16 * Math.sin(c.a), 'spark', 13, 86);
    c.hp = Math.max(0, c.hp - Math.ceil(impact * (this.garage.armor ? 0.03 : 0.055)));
    if (!c.hp) {
      this.burst(c.x, c.y, 'smoke', 34, 90);
      if (!this.leaveCar()) this.recover('Wrecked');
      else this.damage(25);
      this.notify('Wrecked!   Find another ride', 'pink');
      const spec = this.city.parked.find(s => s.id && s.id === c.id);
      if (spec) {
        // A mission car can never be permanently lost or soft-lock the story.
        c.id = undefined;
        this.cars.push(vehicle(spec, this.rand));
        if (this.goal.take === spec.id) this.notify('Wrecked!   A replacement is marked', 'pink');
      }
    }
  }

  wanted(n) {
    this.heat = Math.min(5, this.heat + n);
    this.cool = 10;
    this.nextPatrol = Math.min(this.nextPatrol, 0.7);
  }

  spawnPatrol() {
    const { point: road, vertical } = this.city.project(this.player);
    const side = this.rand() > 0.5 ? 1 : -1;
    for (const sign of [side, -side]) {
      const x = road.x + (vertical ? 0 : sign * 390), y = road.y + (vertical ? sign * 390 : 0);
      const a = Math.atan2(road.y - y, road.x - x);
      const c = vehicle({ model: 'patrol', x, y, a, patrol: { next: 0 }, speed: 83 }, this.rand);
      if (this.fits(c, x, y, a) && !this.cars.some(other => carsOverlap(c, other, 8))) { this.cars.push(c); return; }
    }
  }

  chase(c, dt) {
    const ai = c.patrol, p = this.player;
    if ((ai.next -= dt) <= 0) {
      const path = this.city.route(c, p);
      const target = path.reverse().find(q => distance(q, c) > 16 && this.city.clearLine(c, q, 15)) || p;
      ai.target = { x: target.x, y: target.y };
      ai.next = 0.18;
    }
    const a = Math.atan2(ai.target.y - c.y, ai.target.x - c.x), delta = angleDelta(c.a, a);
    const old = { ...c };
    c.a += clamp(delta, -dt * 4.6, dt * 4.6);
    const limit = 113 + this.heat * 13;
    c.speed = approach(c.speed, Math.abs(delta) > 0.78 ? 43 : limit, dt * 195);
    const x = c.x + Math.cos(c.a) * c.speed * dt, y = c.y + Math.sin(c.a) * c.speed * dt;
    const candidate = { ...c, x, y };
    const vehicleBlocked = blockedByVehicle(old, candidate, this.cars, other => other !== c);
    if (vehicleBlocked) {
      c.a = old.a;
      c.speed = 0;
      // A patrol can still ram the player and apply the existing damage rules.
      if (this.car && carsOverlap(candidate, this.car, 1) && !this.jump && old.speed > 45) this.crash(Math.max(55, old.speed * 0.7));
    } else if (this.fits(c, x, y, c.a)) { c.x = x; c.y = y; }
    else {
      ai.next = 0;
      c.speed = -44;
      c.a += 0.3;
    }
    const gap = distance(c, p);
    if (gap < (this.car ? 33 : 22)) {
      if (this.car && !this.jump) this.crash(Math.max(55, c.speed * 0.7));
      c.speed = -56;
    }
    return gap;
  }

  police(dt) {
    if (!this.heat) return;
    if (this.heat >= 3 && (this.nextRoadblock -= dt) <= 0) {
      this.nextRoadblock = 28;
      const road = this.city.project(this.player);
      const direction = this.car ? Math.sign(road.vertical ? Math.sin(this.car.a) : Math.cos(this.car.a)) || 1 : 1;
      const x = road.point.x + (road.vertical ? 0 : direction * 260);
      const y = road.point.y + (road.vertical ? direction * 260 : 0);
      const patrol = vehicle({model:'patrol',x,y,a:road.vertical ? 0 : Math.PI/2,
        patrol:{roadblock:12},speed:0},this.rand);
      if (distance(patrol,this.player)>170 && this.fits(patrol,x,y,patrol.a) &&
          !this.cars.some(c=>carsOverlap(patrol,c,8))) {
        this.cars.push(patrol); this.notify('Police roadblock ahead!', 'pink');
      }
    }
    let count = 0, nearest = Infinity;
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (!c.patrol) continue;
      if (c.patrol.roadblock) {
        c.patrol.roadblock -= dt;
        if (c.patrol.roadblock <= 0 || this.heat < 3) { this.cars.splice(i, 1); continue; }
        const d = distance(c, this.player);
        if (d < 136 && this.city.clearLine(c, this.player, 3)) nearest = Math.min(d, nearest);
        count++; continue;
      }
      const d = this.chase(c, dt);
      if (d > 910) { this.cars.splice(i, 1); continue; }
      if (d < 136 && this.city.clearLine(c, this.player, 3)) nearest = Math.min(d, nearest);
      count++;
    }
    if ((this.nextPatrol -= dt) < 0 && count < this.heat) {
      this.nextPatrol = 2.8;
      this.spawnPatrol();
    }
    const trapped = nearest < (this.car ? 49 : 55) && (!this.car || Math.abs(this.car.speed) < 38);
    this.caught = clamp(this.caught + (trapped ? dt * 0.42 : -dt * 0.72), 0, 1);
    if (this.caught >= 1) { this.recover('Busted'); return; }
    if (nearest > 135) this.cool -= dt;
    if (this.cool <= 0) {
      this.heat--;
      this.cool = this.heat ? 5 : 0;
      if (!this.heat) {
        this.clearPolice();
        if (this.haul !== null) {
          this.player.money += 850;
          this.scores.add(this.haul);
          this.haul = null;
          this.notify('Clean getaway   +$850', 'mint');
          this.sound('complete');
        } else {
          this.notify('Lost the cops', 'mint');
          this.sound('ding');
        }
        this.dirty = true;
      }
    }
  }

  clearPolice() {
    this.heat = this.caught = this.cool = this.nextPatrol = 0;
    for (let i = this.cars.length - 1; i >= 0; i--) if (this.cars[i].patrol) this.cars.splice(i, 1);
  }

  damage(n) {
    this.player.hp = Math.max(0, this.player.hp - n);
    this.player.inv = 1.4;
    this.shake = 3;
    this.flash = 1;
    this.sound('hit');
    if (this.player.hp === 0) this.recover('Knocked out');
  }

  recover(reason) {
    this.recovery = { reason, life: 2.7, cost: Math.min(150, this.player.money) };
    this.sound('error');
  }

  respawn() {
    this.player.money -= this.recovery?.cost || 0;
    this.recovery = null;
    this.message = null;
    this.haul = null;
    this.fare = null;
    this.sideJob = null; this.event = null; this.nextEvent = 25;
    this.clearPolice();
    if (this.car) { this.car.speed = this.car.vx = this.car.vy = 0; this.car.boosting = this.car.drift = this.car.rider = false; }
    this.car = null;
    this.step = this.timer = 0;
    this.jump = null;
    for (const spec of this.city.parked) {
      if (!spec.id) continue;
      const c = this.cars.find(o => o.id === spec.id);
      Object.assign(c, spec, { hp: 100, owned: false, tumble: null });
    }
    Object.assign(this.player, this.city.spawn, { hp: 100, inv: 2, a: Math.PI / 2 });
    this.boost = 1;
    this.waypoint = null;
    this.dirty = true;
  }

  offers() {
    return [
      { key: 'repair', label: 'Repair & heal', cost: 120, done: this.car?.hp === 100 && this.player.hp === 100 },
      { key: 'paint', label: 'Respray', cost: 75 },
      { key: 'engine', label: 'Engine  +15%', cost: 500, done: this.garage.engine },
      { key: 'nitro', label: 'Longer boost', cost: 850, done: this.garage.nitro },
      { key: 'armor', label: 'Reinforced body', cost: 1200, done: this.garage.armor },
      { key: 'handling', label: 'All-weather tyres', cost: 700, done: this.garage.handling },
    ];
  }

  buy(key) {
    const item = this.offers().find(o => o.key === key);
    if (!this.atGarage || !item || item.done || this.player.money < item.cost) return false;
    this.player.money -= item.cost;
    if (key === 'repair') this.car.hp = this.player.hp = 100;
    else if (key === 'paint') this.car.paint = PAINT[(PAINT.indexOf(this.car.paint) + 1) % PAINT.length];
    else this.garage[key] = true;
    this.dirty = true;
    this.sound('cash');
    return true;
  }

  // Persist progression and player-owned cars, not frame state or moving traffic.
  save() {
    const p = this.player;
    return {
      version: 1, job: this.job, step: this.step, timer: this.timer, minutes: this.minutes,
      player: { x: p.x, y: p.y, a: p.a, money: p.money, hp: p.hp }, heat: this.heat,
      scores: [...this.scores], haul: this.haul, fare: this.fare && { ...this.fare }, sideJob: this.sideJob && { ...this.sideJob },
      garage: { ...this.garage }, stunts: [...this.stunts], postcards: [...this.postcards], waypoint: this.waypoint && { ...this.waypoint },
      cash: this.pickups.filter(i => i.wait && i.kind === 'cash').map(i => i.id),
      cars: this.cars.filter(c => c.owned && c.hp > 0).map(c => ({
        id: c.id, x: c.x, y: c.y, a: c.a, paint: c.paint, model: c.model, hp: c.hp, active: c === this.car,
      })),
    };
  }

  restore(s) {
    const valid = o => o && [o.x, o.y, o.a, o.hp].every(Number.isFinite) && o.hp > 0 && o.hp <= 100 && !this.city.blocked(o.x, o.y, 4);
    if (s.version !== 1 || !valid(s.player) || !Number.isFinite(s.player.money) || !Number.isSafeInteger(s.job) || s.job < 0) return;
    this.job = s.job;
    this.step = Number.isInteger(s.step) && this.mission.steps[s.step] ? s.step : 0;
    this.timer = Number.isFinite(s.timer) ? s.timer : 0;
    if (Number.isFinite(s.minutes)) this.minutes = s.minutes % 1440;
    for (const k of ['money', 'hp', 'x', 'y', 'a']) this.player[k] = s.player[k];
    if (s.waypoint && Number.isFinite(s.waypoint.x) && Number.isFinite(s.waypoint.y)) {
      const { x, y } = s.waypoint;
      if (!this.city.blocked(x, y, 5)) this.waypoint = { x, y };
    }
    for (const v of this.city.venues) if (v.kind === 'market') {
      if (Array.isArray(s.scores) && s.scores.includes(v.x)) this.scores.add(v.x);
      if (s.haul === v.x && s.heat > 0) this.haul = v.x;
    }
    if (Array.isArray(s.postcards)) this.city.landmarks.forEach((_, i) => { if (s.postcards.includes(i)) this.postcards.add(i); });
    if (Array.isArray(s.stunts)) this.city.ramps.forEach((_, i) => { if (s.stunts.includes(i)) this.stunts.add(i); });
    for (const k in this.garage) this.garage[k] = !!s.garage?.[k];
    for (const p of this.pickups) if (p.kind === 'cash' && Array.isArray(s.cash) && s.cash.includes(p.id)) p.wait = Infinity;
    for (const spec of Array.isArray(s.cars) ? s.cars : []) {
      if (!valid(spec) || typeof spec.id !== 'string' || !Object.hasOwn(CAR, spec.model) || !PAINT.includes(spec.paint)) continue;
      const { id, x, y, a, hp, model, paint } = spec;
      let c = id && this.cars.find(o => o.id === id);
      if (!c) { c = vehicle({ model }, this.rand); this.cars.push(c); }
      Object.assign(c, { id, x, y, a, hp, model, paint, owned: true, traffic: null, speed: 0 });
      if (spec.active) { this.car = c; c.rider = true; this.followCar(); }
    }
    if (Number.isInteger(s.heat) && s.heat > 0) this.wanted(s.heat);
    if (s.sideJob && this.car && !this.heat && !this.timer && Number.isInteger(s.sideJob.to) &&
        this.city.taxiStops[s.sideJob.to] && Number.isFinite(s.sideJob.time) && s.sideJob.time > 0 &&
        ['Coffee run','Lost tourist','Market delivery'].includes(s.sideJob.title)) {
      const titles = {'Coffee run':['Deliver coffee to',450], 'Lost tourist':['Drive the tourist to',550], 'Market delivery':['Deliver supplies to',650]};
      const [verb,reward] = titles[s.sideJob.title];
      this.sideJob = {to:s.sideJob.to,title:s.sideJob.title,reward,time:Math.min(s.sideJob.time,95),
        text:`${verb} ${this.city.taxiStops[s.sideJob.to].name}`};
    }
    if (s.fare && !this.sideJob && this.car?.model === 'taxi' && !this.heat && !this.timer) {
      const { from, to, time, clean } = s.fare;
      const validStop = i => Number.isInteger(i) && this.city.taxiStops[i];
      if (validStop(from) && validStop(to) && from !== to && Number.isFinite(time) && time >= 0) {
        this.fare = { from, to, time, clean: !!clean };
      }
    }
  }
}

if (typeof module !== 'undefined') module.exports = { Game, CAR };
