const { test } = require('node:test');
const assert = require('node:assert/strict');
const City = require('../city.js');
const { Game } = require('../simulation.js');

const city = new City();
const idle = { x: 0, y: 0 };
const gas = { x: 0, y: -1 };
const run = (game, frames, input = idle) => {
  for (let i = 0; i < frames; i++) game.tick(input);
};
function arrive(game, point = game.goal.point) {
  assert.ok(!city.blocked(point.x, point.y, 5), 'goal must be reachable');
  Object.assign(game.car || game.player, { x: point.x, y: point.y });
  game.tick(idle);
}
function firstJob() {
  const g = new Game(city);
  assert.equal(g.nearby.id, 'comet');
  g.interact();
  for (let i = 0; i < 400 && g.job === 0; i++) g.tick(gas);
  assert.equal(g.job, 1);
  return g;
}

test('collision geometry, objectives and spawns agree with the street layout', () => {
  const g = new Game(city);
  for (const b of city.buildings) assert.ok(city.blocked(b.x + b.w / 2, b.y + b.h / 2));
  for (const item of city.pickups) assert.ok(!city.blocked(item.x, item.y, 6));
  for (const c of g.cars) assert.ok(g.fits(c, c.x, c.y, c.a));
  for (const job of g.story) for (const { point } of job.steps) {
    if (point) assert.ok(!city.blocked(point.x, point.y, 10));
  }
  assert.ok(city.blocked(0, 0));
  const bank = city.riverBanks[city.xs[3]];
  assert.ok(city.blocked(city.xs[3], (bank[0]+bank[1])/2));
  for (const x of city.bridgeXs) { const b=city.riverBanks[x]; assert.ok(!city.blocked(x, (b[0]+b[1])/2, 12)); }
});

test('GPS uses a bridge even when two shops are vertically aligned', () => {
  const path = city.route(city.places.garage3, city.places.club1);
  assert.ok(path.some(p => city.xs.includes(p.x)));
  for (let i = 1; i < path.length; i++) assert.ok(city.clearLine(path[i - 1], path[i], 8));
});

test('opening drive works from spawn, pays once and stops within garage range', () => {
  const g = firstJob();
  run(g, 120);
  assert.equal(g.heat, 0);
  assert.equal(g.player.money, 350 + g.story[0].reward);
  assert.ok(g.atGarage);
  assert.equal(g.buy('armor'), false);
  assert.equal(g.buy('engine'), true);
  assert.equal(g.buy('engine'), false);
  assert.equal(g.player.money, 450);
  g.interact();
  assert.equal(g.car, null);
  assert.ok(!city.blocked(g.player.x, g.player.y, 6));
  assert.equal(g.buy('paint'), false);
});

test('entering the wrong car, leaving a required car or wrecking it never completes a delivery', () => {
  const g = new Game(city);
  const other = g.cars.find(c => !c.traffic && c.id !== 'comet');
  Object.assign(g.player, { x: other.x, y: other.y + 18 });
  g.interact(); g.tick(idle);
  assert.equal(g.goal.take, 'comet');
  assert.equal(g.heat, 1);
  g.respawn(); g.interact(); g.tick(idle); g.interact();
  assert.equal(g.goal.take, 'comet');
  arrive(g, city.places.garage3);
  assert.equal(g.job, 0);
  Object.assign(g.player, city.spawn);
  g.interact();
  const original = g.car;
  original.hp = 1;
  g.crash(150);
  assert.equal(g.car, null);
  assert.equal(g.goal.take, 'comet');
  assert.notEqual(g.goal.point, original);
  assert.equal(g.goal.point.hp, 100);
});

test('foot pickup, getaway gates, timed circuit and finale advance into repeatable jobs', () => {
  const g = firstJob();
  arrive(g);
  assert.equal(g.step, 0, 'club needs an on-foot pickup');
  g.interact(); arrive(g);
  assert.equal(g.step, 1);
  arrive(g);
  assert.equal(g.job, 2);
  arrive(g); g.interact(); g.tick(idle);
  assert.equal(g.car.id, 'jackal');
  assert.equal(g.heat, 2);
  assert.ok(g.goal.escape);
  g.clearPolice(); g.tick(idle); arrive(g);
  assert.equal(g.job, 3);
  arrive(g);
  assert.ok(g.timer > 0);
  g.timer = 0.001; g.tick(idle);
  assert.equal(g.step, 0);
  assert.equal(g.job, 3);
  for (let i = 0; i < g.story[3].steps.length; i++) arrive(g);
  assert.equal(g.job, 4);
  g.interact(); arrive(g);
  assert.ok(g.goal.escape);
  assert.equal(g.heat, 3);
  g.clearPolice(); g.tick(idle); arrive(g);
  assert.equal(g.job, g.story.length);
  const bank = g.player.money;
  arrive(g); arrive(g);
  assert.equal(g.job, g.story.length + 1);
  assert.equal(g.player.money, bank + 800);
});

test('a close punch draws a real patrol; getting caught costs cash but keeps progress', () => {
  const g = firstJob();
  g.interact();
  const npc = g.traffic.people[0];
  Object.assign(npc, { x: g.player.x + 4, y: g.player.y });
  g.action(); g.action();
  assert.ok(npc.down > 0);
  assert.equal(g.heat, 1, 'punch has a cooldown');
  run(g, 60);
  assert.ok(g.cars.some(c => c.patrol));
  for (let i = 0; i < 500 && !g.recovery; i++) g.tick(idle);
  assert.equal(g.recovery?.reason, 'Busted');
  const before = g.player.money;
  run(g, 170);
  assert.equal(g.heat, 0);
  assert.equal(g.player.money, before - 150);
  assert.equal(g.job, 1);
  assert.equal(g.player.hp, 100);
});

test('a moving car can be taken, then outrun the pursuit without respawning', () => {
  const g = new Game(city);
  // Start on a clear eastbound stretch so this tests evasion, not a head-on arrest.
  g.minutes = 12 * 60; // No rush-hour slowdown in this escape scenario.
  const c = g.cars.find(o => o.id === 'traffic146');
  assert.ok(c && c.traffic && c.a === 0);
  Object.assign(g.player, { x: c.x, y: c.y + 19 });
  g.interact();
  assert.equal(g.car, c);
  assert.ok(!c.traffic && c.owned);
  assert.equal(g.heat, 1);
  run(g, 70, gas);
  assert.ok(g.cars.some(o => o.patrol));
  run(g, 645, gas);
  assert.equal(g.heat, 0);
  assert.equal(g.recovery, null);
  assert.ok(!g.cars.some(o => o.patrol));
  assert.equal(g.car, c);
});

test('boost is finite; a hard crash damages the car without crossing the map edge', () => {
  const g = new Game(city);
  g.interact();
  Object.assign(g.car, { x: 410, y: 182, a: Math.PI });
  run(g, 112, { ...gas, boost: true });
  assert.ok(g.boost < 0.5);
  assert.ok(g.car.hp < 100);
  assert.ok(g.player.x > city.shore.left);
  assert.ok(g.fits(g.car, g.car.x, g.car.y, g.car.a));
  run(g, 400);
  assert.equal(g.boost, 1);
});

test('all six stunt ramps can be approached, jumped and landed under power', () => {
  city.ramps.forEach((ramp, i) => {
    const g = new Game(city);
    g.interact();
    const a = ramp.d * Math.PI / 2;
    Object.assign(g.car, { x: ramp.x - Math.cos(a) * 110, y: ramp.y - Math.sin(a) * 110, a });
    run(g, 160, gas);
    assert.equal(g.jump, null);
    assert.ok(g.stunts.has(i));
    assert.ok(g.player.money >= 750);
  });
});

test('a raid only pays on escape; diners and motels charge for service', () => {
  const g = new Game(city);
  const venue = kind => arrive(g, city.venues.find(v => v.kind === kind));
  venue('market'); g.visit();
  assert.equal(g.player.money, 350);
  assert.equal(g.heat, 2);
  g.respawn();
  assert.equal(g.haul, null);
  venue('market'); g.visit();
  g.heat = 1; g.cool = 0.001; g.tick(idle);
  assert.equal(g.player.money, 1200);
  assert.equal(g.service, null);
  g.player.hp = 42;
  venue('diner'); g.visit();
  assert.equal(g.player.hp, 100);
  venue('motel'); g.visit();
  assert.equal(g.night, 0);
  assert.equal(g.player.money, 1080);
});

test('JSON round trip restores the current ride, upgrades, location, stashes and job', () => {
  const g = firstJob();
  g.buy('paint'); g.buy('engine');
  g.waypoint = { ...city.places.club1 };
  const item = g.pickups.find(i => i.kind === 'cash');
  arrive(g, item);
  const restored = new Game(city, JSON.parse(JSON.stringify(g.save())));
  assert.equal(restored.car.id, 'comet');
  assert.equal(restored.car.paint, g.car.paint);
  assert.equal(restored.garage.engine, true);
  assert.deepEqual(restored.waypoint, g.waypoint);
  assert.equal(restored.player.x, g.player.x);
  assert.equal(restored.job, g.job);
  assert.equal(restored.pickups[item.id].wait, Infinity);
  run(restored, 2);
  assert.equal(restored.player.money, g.player.money);
  assert.equal(new Game(city, { version: 1, job: -1 }).nearby.id, 'comet');
});

test('taxi fares pause the story, survive a reload and reward a clean ride', () => {
  let g = new Game(city);
  const taxi = g.cars.find(c => !c.traffic && c.model === 'taxi');
  arrive(g, taxi); g.interact();
  assert.equal(g.service, null, 'no passengers while wanted');
  g.clearPolice(); g.visit();
  assert.ok(g.goal.passenger);
  arrive(g);
  assert.ok(g.fare.time > 0);
  const stop = g.goal.point;
  g = new Game(city, JSON.parse(JSON.stringify(g.save())));
  // Isolate the teleport-based fare test from unrelated moving traffic.
  g.cars = g.cars.filter(c => c === g.car || !c.traffic);
  assert.equal(g.goal.point, stop);
  const before = g.player.money;
  arrive(g);
  assert.equal(g.player.money, before + 500);
  assert.equal(g.goal.take, 'comet');
  g.visit(); g.tick(idle);
  g.crash(80); arrive(g);
  assert.equal(g.player.money, before + 500 + 350);
  g.visit(); g.interact();
  assert.equal(g.fare, null);
  assert.equal(g.job, 0);
});

test('landmarks, taxi stops and the Jackal have a clear approach from the street', () => {
  for (const stop of [...Object.values(city.places), ...city.taxiStops]) {
    const { point } = city.project(stop);
    assert.ok(city.clearLine(point, stop, 10), `obstruction at ${stop.x}, ${stop.y}`);
  }
});

test('hitting a hydrant at speed breaks it and starts a temporary spray', () => {
  const g = new Game(city);
  g.interact();
  const hydrantSite = city.props.find(p => p.kind === 'hydrant');
  Object.assign(g.car, { x: hydrantSite.x - 100, y: hydrantSite.y, a: 0 });
  run(g, 72, gas);
  const hydrant = [...g.broken.keys()].find(o => o.kind === 'hydrant');
  assert.ok(hydrant);
  assert.ok(g.fx.some(f => f.kind === 'water'));
  g.interact(); // Stop the car before advancing past the repair time.
  g.time += 9;
  run(g, 45);
  assert.ok(!g.fx.some(f => f.kind === 'water'));
  assert.ok(g.broken.has(hydrant));
  g.time += 27;
  g.tick(idle);
  assert.ok(!g.broken.has(hydrant));
});

test('a wreck left on the respawn point cannot trap the player', () => {
  const g = new Game(city);
  const wreck = g.cars.find(c => !c.traffic && c.id !== 'comet');
  Object.assign(wreck, city.spawn, { hp: 0, a: 0 });
  g.respawn();
  run(g, 25, { x: -1, y: 0 });
  assert.ok(!g.touches(wreck, g.player.x, g.player.y, 4));
  run(g, 25, { x: 1, y: 0 });
  assert.ok(g.player.x < city.spawn.x - 20, 'cannot walk back through the car');
});


test('Melbourne landmarks, river and left-hand traffic stay consistent', () => {
  const names = city.landmarks.map(l => l.name);
  for (const name of ['Flinders Street Station', 'Federation Square', 'Southern Cross Station', 'Queen Victoria Market', 'Melbourne Cricket Ground']) assert.ok(names.includes(name));
  const flinders = city.landmarks.find(l => l.name === 'Flinders Street Station');
  const fed = city.landmarks.find(l => l.name === 'Federation Square');
  assert.ok(flinders.y < city.canal.top && fed.x > flinders.x && fed.y < city.canal.top);
  assert.equal(city.district({x: 1600, y: (city.riverBanks[1600][0] + city.riverBanks[1600][1]) / 2}), 'Yarra River');
  assert.equal(city.district({x: 1600, y: 900}), 'Melbourne CBD');
  const g = new Game(city);
  // Before moving, each east/west or north/south car starts to the left of its direction.
  for (const car of g.cars.filter(c => c.traffic)) {
    const { d } = car.traffic;
    const line = d % 2 ? city.xs.reduce((a,b)=>Math.abs(b-car.x)<Math.abs(a-car.x)?b:a) : city.ys.reduce((a,b)=>Math.abs(b-car.y)<Math.abs(a-car.y)?b:a);
    const offset = d % 2 ? car.x - line : car.y - line;
    assert.equal(offset, [ -22, 22, 22, -22 ][d]);
  }
});


test('Hoddle Grid order and landmark relationships match the Melbourne reference', () => {
  assert.deepEqual(city.verticalNames.slice(1, 10), ['Spencer Street','King Street','William Street','Queen Street','Elizabeth Street','Swanston Street','Russell Street','Exhibition Street','Spring Street']);
  assert.deepEqual(city.horizontalNames.slice(1, 6), ['La Trobe Street','Lonsdale Street','Bourke Street','Collins Street','Flinders Street']);
  const byName = name => city.landmarks.find(l => l.name === name);
  assert.ok(byName('Southern Cross Station').x < city.xs[1]);
  assert.ok(byName('Queen Victoria Market').y < city.ys[1]);
  assert.ok(byName('State Library Victoria').x > city.xs[6] && byName('State Library Victoria').y < city.ys[2]);
  assert.ok(byName('Flinders Street Station').x < city.xs[6]);
  assert.ok(byName('Federation Square').x > city.xs[6]);
  assert.ok(byName('Melbourne Cricket Ground').x > city.xs[9]);
  const path=city.route({x:city.xs[3],y:city.ys[5]}, {x:city.xs[3],y:city.ys[6]});
  for(let i=1;i<path.length;i++) assert.ok(city.clearLine(path[i-1],path[i],8));
  assert.ok(path.some(p=>city.bridgeXs.includes(p.x)));
});


test('pins on the river snap to a reachable street or bridge', () => {
  const bank=city.riverBanks[city.xs[3]];
  const p=city.snapToStreet({x:city.xs[3],y:(bank[0]+bank[1])/2});
  assert.ok(!city.blocked(p.x,p.y,8));
  for (let i=1,path=city.route(city.spawn,p);i<path.length;i++) assert.ok(city.clearLine(path[i-1],path[i],8));
});

test('survey-derived city has a curved river, footprint buildings and real laneways', () => {
  const geo = require('../data/melbourne-geography.js');
  assert.ok(city.buildings.filter(b => b.style === 'survey').length > 200);
  assert.ok(geo.lanes.some(l => l.name === 'LITTLE COLLINS STREET'));
  assert.ok(geo.lanes.some(l => l.name === 'FLINDERS LANE'));
  assert.ok(city.riverBanks[2350][0] > city.riverBanks[1420][0] + 100);
  assert.ok(city.edgeAllowed(6, 5, 6, 6), 'Princes Bridge corridor');
  assert.ok(!city.edgeAllowed(3, 5, 3, 6), 'no bridge on William Street');
});


test('patrols maintain vehicle clearance while chasing and spawning', () => {
  const g = new Game(city);
  g.interact();
  const car = g.car;
  g.cars = [car];
  g.traffic.cars = g.cars;
  g.wanted(3);
  g.spawnPatrol();
  const patrol = g.cars.find(c => c.patrol);
  assert.ok(patrol, 'patrol should spawn');
  Object.assign(patrol, { x: car.x + 100, y: car.y, a: Math.PI, speed: 100 });
  g.followCar();
  for (let i = 0; i < 180; i++) {
    g.chase(patrol, 1 / 60);
    assert.ok(Math.hypot(patrol.x-car.x, patrol.y-car.y) > 35, 'patrol must not overlap the player car');
  }
  const before = g.cars.length;
  for (let i = 0; i < 4; i++) g.spawnPatrol();
  const patrols = g.cars.filter(c => c.patrol);
  assert.ok(g.cars.length >= before);
  for (let i = 0; i < patrols.length; i++) for (let j = i+1; j < patrols.length; j++) {
    assert.ok(Math.hypot(patrols[i].x-patrols[j].x, patrols[i].y-patrols[j].y) > 30, 'patrol spawns must not stack');
  }
});

test('pedestrians and street furniture stay out of the river', () => {
  const g = new Game(city);
  assert.ok(city.props.every(p => !city.inRiver(p.x, p.y, 5)));
  for (let frame = 0; frame < 600; frame++) {
    for (const person of g.traffic.people) {
      g.traffic.walk(person, 1 / 60);
      assert.ok(!city.inRiver(person.x, person.y, 6));
    }
  }
});

test('city events offer side jobs, pay on delivery, and resume the story', () => {
  let g = new Game(city);
  g.interact();
  const before = g.player.money, original = g.goal.text;
  g.event = {point:{x:g.player.x,y:g.player.y}, to:9, title:'Coffee run',
    label:'Pick up a coffee run', text:'Deliver coffee to the MCG', reward:450, type:0, life:90};
  g.visit();
  assert.equal(g.sideJob.title, 'Coffee run');
  assert.equal(g.goal.point, city.taxiStops[9]);
  const save=JSON.parse(JSON.stringify(g.save()));
  g=new Game(city,save);
  assert.equal(g.sideJob.title, 'Coffee run');
  Object.assign(g.car,{x:g.goal.point.x,y:g.goal.point.y,speed:0,vx:0,vy:0}); g.followCar();
  g.checkJob(1/60);
  assert.equal(g.player.money,before+450);
  assert.equal(g.sideJob,null);
  assert.equal(g.goal.text,original);
  g.event={point:{x:g.player.x,y:g.player.y},label:'Help stranded driver',type:3,reward:200,life:20};
  g.visit(); assert.equal(g.player.money,before+650);
});

test('postcards persist, new vehicles and all-weather upgrade are available', () => {
  let g=new Game(city);
  const point=city.landmarks[0]; Object.assign(g.player,{x:point.x,y:point.y}); g.collect(1/60);
  assert.ok(g.postcards.has(0));
  g=new Game(city,JSON.parse(JSON.stringify(g.save())));
  assert.ok(g.postcards.has(0));
  assert.ok(g.cars.some(c=>c.model==='coupe'));
  assert.ok(g.cars.some(c=>c.model==='utility'));
  assert.ok(g.offers().some(o=>o.key==='handling'));
});

test('rain changes over time and route 35 trams run and stop for traffic', () => {
  const g=new Game(city), tram=g.trams[0];
  const start=tram.x; for(let i=0;i<120;i++) g.updateCity(1/60);
  assert.ok(tram.x>start);
  g.time=110; for(let i=0;i<700;i++)g.updateCity(1/60);
  assert.ok(g.weather>.9);
  const obstacle=g.cars[0]; Object.assign(obstacle,{x:tram.x+30,y:tram.y});
  for(let i=0;i<120;i++)g.updateCity(1/60);
  assert.equal(tram.speed,0);
});

test('high wanted levels can create a temporary physical roadblock', () => {
  const g=new Game(city); g.cars=[]; g.traffic.cars=g.cars;
  Object.assign(g.player,{x:city.xs[1],y:city.ys[1],a:0});
  g.heat=3; g.cool=10; g.nextPatrol=999; g.police(1/60);
  const block=g.cars.find(c=>c.patrol?.roadblock);
  assert.ok(block);
  assert.ok(g.fits(block,block.x,block.y,block.a));
  g.heat=2; g.police(1/60);
  assert.ok(!g.cars.includes(block));
});

test('bicycles and motorcycles can be ridden, saved, and dismounted', () => {
  for (const model of ['bicycle','motorcycle']) {
    let g=new Game(city), ride=g.cars.find(c=>c.model===model && c.shared);
    assert.ok(ride, `${model} must be available in the city`);
    g.cars=g.cars.filter(c=>c===ride || !c.traffic);
    Object.assign(g.player,{x:ride.x,y:ride.y+17});
    g.interact();
    assert.equal(g.car,ride); assert.equal(g.heat,0); assert.equal(ride.rider,true);
    const start=ride.x; for(let i=0;i<60;i++)g.tick(gas);
    assert.ok(ride.x>start+10, `${model} should accelerate`);
    const save=JSON.parse(JSON.stringify(g.save()));
    g=new Game(city,save);
    assert.equal(g.car.model,model); assert.equal(g.car.rider,true);
    const restored=g.car;
    assert.equal(g.leaveCar(),true); assert.equal(restored.rider,false); assert.equal(g.car,null);
  }
});

test('bike deliveries receive a bonus and new rides have distinct models', () => {
  const g=new Game(city), bike=g.cars.find(c=>c.model==='bicycle' && c.shared);
  Object.assign(g.player,{x:bike.x,y:bike.y+17}); g.interact();
  g.sideJob={to:9,title:'Coffee run',text:'Deliver coffee',time:50,reward:450};
  Object.assign(bike,{x:city.taxiStops[9].x,y:city.taxiStops[9].y,speed:0});g.followCar();
  const cash=g.player.money;g.checkJob(1/60);
  assert.equal(g.player.money,cash+600);assert.equal(g.sideJob,null);
  assert.ok(g.cars.some(c=>c.model==='roadster'));assert.ok(g.cars.some(c=>c.model==='wagon'));
});

test('waterfront road closures remain blocked while bridge routes remain open', () => {
  assert.ok(!city.edgeAllowed(8, 6, 8, 7), 'eastern grid road does not cross the river');
  assert.ok(city.bridgeXs.every(x => {
    const bank=city.riverBanks[x];
    return bank && !city.inRiver(x, (bank[0]+bank[1])/2, 10);
  }), 'each marked bridge crosses navigable land');
  for (const p of city.props.filter(p=>p.kind==='signal')) {
    if (city.bridgeXs.some(x=>Math.abs(x-p.x)<70)) continue;
    const bank=city.riverBanks[Math.round(p.x)];
    if (bank) assert.ok(Math.min(Math.abs(p.y-bank[0]),Math.abs(p.y-bank[1]))>40);
  }
});

test('traffic turns around at a dead end and then faces the direction it travels', () => {
  const g = new Game(city);
  const car = g.cars.find(c => c.traffic);
  // The east end of City Road has only a westbound exit.
  const i=8, j=7, x=city.xs[i], y=city.ys[j];
  Object.assign(car, {x:x-40, y:y-22, a:0, speed:45,
    traffic:{i,j,d:0,cruise:45,wait:0}});
  g.traffic.cars=[car]; g.traffic.trams=[];
  g.traffic.next(car.traffic,car,x,y);
  assert.equal(car.traffic.d,2);
  assert.ok(car.traffic.bend);
  for(let n=0;n<300 && car.traffic.bend;n++) g.traffic.move(car,n/60,1/60);
  assert.equal(car.traffic.bend,null,'U-turn must finish');
  assert.ok(Math.abs(Math.atan2(Math.sin(car.a-Math.PI),Math.cos(car.a-Math.PI)))<0.01,
    'car should face west at the end of the turn');
  const previous=car.x;
  for(let n=0;n<15;n++) g.traffic.move(car,n/60,1/60);
  assert.ok(car.x<previous,'car should move west');
  assert.ok(Math.abs(Math.atan2(Math.sin(car.a-Math.PI),Math.cos(car.a-Math.PI)))<0.01,
    'car must not slide sideways after turning');
});

test('moving cyclists and motorcyclists can be hijacked', () => {
  for(const model of ['bicycle','motorcycle']) {
    const g=new Game(city), bike=g.cars.find(c=>c.model===model && c.traffic && c.rider==='npc');
    assert.ok(bike, `traffic includes a rider on a ${model}`);
    g.cars=[bike];g.traffic.cars=g.cars;g.traffic.trams=[];
    const initial={x:bike.x,y:bike.y};
    for(let n=0;n<60;n++)g.traffic.move(bike,n/60,1/60);
    assert.ok(Math.hypot(bike.x-initial.x,bike.y-initial.y)>5, 'rider travels on the street');
    Object.assign(g.player,{x:bike.x,y:bike.y+15});
    const people=g.traffic.people.length;
    g.interact();
    assert.equal(g.car,bike);assert.equal(bike.traffic,null);assert.equal(bike.rider,true);
    assert.equal(g.heat,1,'hijacking attracts police');
    assert.equal(g.traffic.people.length,people+1,'former rider is left on foot');
  }
});

test('traffic uses river-safe lanes and turning paths', () => {
  const g=new Game(city), t=g.traffic;
  assert.equal(t.laneAllowed(0,7,3),false,'a lane crossing the river must be rejected');
  for(let frame=0;frame<1800;frame++) {
    for(const car of g.cars) {
      if(!car.traffic || car.removeTraffic) continue;
      t.move(car,frame/60,1/60);
      assert.ok(!city.inRiver(car.x,car.y,10), `${car.id} must stay out of the river`);
      if (!car.traffic.bend && !car.removeTraffic) {
        const difference=car.a-car.traffic.d*Math.PI/2;
        assert.ok(Math.abs(Math.atan2(Math.sin(difference),Math.cos(difference)))<0.01,
          `${car.id} must face along its lane`);
      }
    }
  }
});
