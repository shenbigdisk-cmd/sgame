'use strict';

// Shadow, body, paint, lit edge and glint for each coat.
const PALETTES = {
  red:    ['#741638', '#ba153a', '#f62d42', '#ff6158', '#ffad77'],
  mint:   ['#145263', '#148b91', '#37cfb4', '#6afcd4', '#c0ffea'],
  gold:   ['#99452e', '#dd7828', '#ffb42c', '#ffda47', '#fff5a4'],
  blue:   ['#243382', '#2760b6', '#2a93de', '#54c6fa', '#acecff'],
  violet: ['#472467', '#7852b5', '#a96af1', '#cd8aff', '#ffb4e2'],
  cream:  ['#665273', '#ab98ae', '#efdbca', '#fff4dc', '#ffffff'],
  pink:   ['#85205e', '#d92a72', '#ff578a', '#ff91a2', '#ffdfb9'],
  slate:  ['#29233a', '#413958', '#645f7d', '#827c9c', '#c1bfd5'],
};

class Actors {
  constructor() {
    this.frames = new Map();
  }

  // Bake only angles and walk frames actually seen. Each surface has integer
  // coordinates, so wheels stay on the ground instead of rotating a flat icon.
  car(f, car, x = car.x, y = car.y) {
    const angle = (Math.round(car.a * 32 / Math.PI) % 64 + 64) % 64;
    const color = car.hp <= 0 ? 'slate' : car.paint;
    const key = `${car.model}:${color}:${angle}:${CAR[car.model].twoWheels ? (car.rider === 'npc' ? 'npc' : car.rider ? 'rider' : 'parked') : 'parked'}`;
    if (!this.frames.has(key)) {
      const frame = Pixels.surface(72, 72);
      frame.ctx.translate(36, 42);
      if (CAR[car.model].twoWheels) this.twoWheeler(frame, car.model, color, angle * Math.PI / 32, car.rider);
      else this.body(frame, car.model, color, angle * Math.PI / 32);
      this.frames.set(key, frame.canvas);
    }
    f.ctx.drawImage(this.frames.get(key), Math.round(x) - 36, Math.round(y) - 42);
  }

  // Top-down two-wheelers have a narrow frame, two inline tyres, and a
  // distinct helmeted rider only while occupied. Rotation uses the same
  // bearing as the vehicle physics and the rest of the car sprites.
  twoWheeler(f, model, paint, angle, rider) {
    const bike = model === 'bicycle', [deep, dark, mid, light, bright] = PALETTES[paint];
    const ctx=f.ctx; ctx.save(); ctx.scale(1,0.83); ctx.rotate(angle);
    f.oval(2,4,18,bike?5:7,'#160f3077');
    for (const x of [-13,13]) {
      f.oval(x,0,bike?5:6,bike?3:4,INK);
      f.oval(x,0,bike?3:4,1,'#8993a3'); f.box(x,0,1,1,'#d6e8dc');
    }
    if (bike) {
      f.line(-12,0,-4,-4,deep,2); f.line(-4,-4,5,0,light,2);
      f.line(5,0,-5,4,mid,2); f.line(-5,4,-12,0,deep,2);
      f.line(-4,-4,-5,4,bright); f.box(-5,-1,4,3,'#c4ccd0');
      f.line(10,-5,14,-5,'#d1d6c7',2); f.line(12,-5,12,5,'#b2c4c1');
      f.box(-8,-6,6,2,'#292037');
    } else {
      f.box(-12,-3,23,7,INK); f.box(-10,-2,17,5,deep);
      f.box(-7,-3,13,6,mid); f.box(-5,-2,10,2,light);
      f.box(-12,-2,7,4,'#37374d'); f.box(7,-4,5,8,dark);
      f.line(9,-6,14,-6,'#b8cbd0',2); f.line(9,5,14,5,'#b8cbd0',2);
      f.box(13,-2,3,4,'#fff1b0'); f.box(-15,-2,2,4,'#fc4862');
    }
    if (rider) {
      const jacket = rider === 'npc' ? '#3b95b4' : '#e7a43f';
      const highlight = rider === 'npc' ? '#80d6d0' : '#f4c15d';
      f.box(-6,-5,9,10,INK); f.box(-5,-4,7,8,jacket);
      f.box(-4,-3,5,6,highlight); f.box(2,-4,7,8,INK);
      f.box(3,-3,5,6,'#e9ded1'); f.box(7,-2,2,4,'#344b5a');
      f.line(1,-5,9,-6,'#edb379',2); f.line(1,5,9,6,'#edb379',2);
    }
    ctx.restore();
  }

  body(f, model, paint, angle) {
    const sport = model === 'sport' || model === 'coupe' || model === 'roadster', police = model === 'patrol', taxi = model === 'taxi';
    const van = model === 'van' || model === 'utility' || model === 'wagon', muscle = model === 'muscle';
    const [deep, dark, mid, light, bright] = PALETTES[paint];
    const tire = '#100e20', glass = '#223258', sky = '#4174a0';
    const cs = Math.cos(angle), sn = Math.sin(angle);
    const point = (u, v, z) => [Math.round(u * cs - v * sn), Math.round((u * sn + v * cs) * 0.83 - z)];
    const line = (a, b, color, weight = 1) => f.line(...point(...a), ...point(...b), color, weight);
    const panel = (coords, color) => f.poly(coords.map(p => point(...p)), color);
    const slab = (rear, front, width, z, cut, color) => {
      panel([[rear + cut, -width, z], [front - cut, -width, z], [front, cut - width, z],
        [front, width - cut, z], [front - cut, width, z], [rear + cut, width, z],
        [rear, width - cut, z], [rear, cut - width, z]], color);
    };
    const length = CAR[model].half + 10, hood = van ? 9 : 7, top = van ? 21 : sport ? 13 : 15;
    const start = van ? -length + 2 : sport ? -10 : -12, end = van ? 10 : sport ? 3 : 5;
    const windshield = van ? 16 : 12, tail = van ? start : start - 5;
    f.ctx.save(); f.ctx.translate(4, 3);
    slab(-length - 2, length + 2, 13, 1, 6, '#160f3077'); f.ctx.restore();
    slab(-length, length, 11, 0, 3, tire);
    for (let z = 1; z <= hood; z++) {
      slab(-length - 1, length + 1, 11, z, 3, z === 1 || z === hood ? tire : z < 5 ? deep : dark);
    }
    slab(-length, length, 11, hood + 1, 3, INK);
    slab(-length, length, 10, hood + 1, 3, mid);
    const h = hood + 1;
    line([-length + 2, -10, h], [length - 3, -10, h], bright);
    line([-length + 2, 10, h], [length - 3, 10, h], dark);
    line([-length + 1, -7, h], [-length + 1, 7, h], deep);
    slab(windshield + 1, length - 2, 7, h, 1, police ? '#252340' : sport ? mid : light);
    if (sport) {
      line([length - 3, -6, h], [length - 3, 7, h], light);
      line([length - 5, -5, h], [length - 5, -1, h], light);
    }
    if (police) slab(-length + 2, -13, 8, h, 1, '#2a2841');
    if (muscle || sport) {
      for (const k of [-1, 1]) {
        line([windshield, k * 6, h], [length - 3, k * 6, h], bright);
        line([windshield + 1, k * 3, h], [windshield + 4, k * 3, h], dark);
      }
      if (muscle) for (const k of [-3, 1]) line([windshield + 1, k, h], [length - 1, k, h], '#30213f', 2);
    }
    // Side panels, door seams and wheel wells on the camera-facing flank.
    const side = cs >= 0 ? 1 : -1, v = side * 11;
    line([-length + 3, v, 3], [length - 3, v, 3], deep);
    line([-length + 4, v, 5], [length - 5, v, 5], dark);
    line([8, v, 7], [8, v, 2], deep);
    line([-6, v, 7], [-6, v, 2], deep);
    line([-4, v, 6], [-2, v, 6], tire);
    if (sport) {
      for (let i = 0; i < 3; i++) line([-11, v, 3 + i * 2], [-8, v, 3 + i * 2], tire);
      line([-length + 3, v, 7], [length - 5, v, 7], light);
    }
    if (taxi) for (let i = -9; i < 9; i += 4) {
      line([i, v, 5], [i + 1, v, 5], tire); line([i + 2, v, 4], [i + 3, v, 4], tire);
    }
    if (van) {
      panel([[-length + 3, v, 5], [4, v, 5], [4, v, 17], [-length + 3, v, 17]], dark);
      line([-length + 3, v, 7], [5, v, 7], deep, 2);
    }
    if (Math.abs(cs) > 0.13) {
      for (const u of [-length + 8, length - 8]) {
        const [x, y] = point(u, v, 2);
        f.oval(x, y, 4.6 * Math.abs(cs), 4, tire); f.oval(x, y, 2.6 * Math.abs(cs), 2, '#65617c');
        f.box(x - 1, y - 1, 2, 2, '#e3bcac'); f.box(x, y, 1, 2, '#37304c');
      }
    }
    const face = sn > 0 ? 1 : -1, u = face * length;
    if (Math.abs(sn) > 0.15) {
      line([u, -8, 4], [u, 8, 4], tire, 2);
      line([u, -7, 1], [u, 7, 1], '#4b3852');
      line([u, -2, 3], [u, 2, 3], '#f2b989');
    }
    for (const k of [-1, 1]) {
      const headZ = sn > 0 ? hood - 1 : h;
      line([length - 1, k * 4, headZ], [length - 1, k * 8, headZ], '#fff9bf', 2);
      line([-length, k * 4, hood], [-length, k * 7, hood], '#ff2446', 2);
      line([-length, k * 5, hood], [-length, k * 7, hood], '#ffbb64');
    }
    // Glass wraps up from the hood to the raised roof, with a sunset reflection.
    panel([[tail, 9, h], [windshield, 9, h], [end, 8, top], [start, 8, top]], tire);
    panel([[tail, -9, h], [windshield, -9, h], [end, -8, top], [start, -8, top]], tire);
    panel([[tail + 2, side * 9, h + 1], [windshield - 2, side * 9, h + 1], [end, side * 8, top - 1], [start + 1, side * 8, top - 1]], van ? dark : glass);
    if (van) panel([[5, v, h], [14, v, h], [10, v, top - 3], [5, v, top - 3]], glass);
    else line([-2, side * 9, h], [-2, side * 8, top], INK, 2);
    panel([[end, -8, top], [end, 8, top], [windshield, 9, h], [windshield, -9, h]], tire);
    panel([[end, -6, top], [end, 6, top], [windshield - 1, 8, h], [windshield - 1, -8, h]], glass);
    line([end + 1, -6, top - 1], [windshield - 2, -3, h + 1], sky, 2);
    line([end + 1, 3, top - 1], [windshield - 2, 6, h + 1], '#8c7899');
    if (sn < 0) line([windshield, -7, h], [windshield, 7, h], deep);
    panel([[tail, -9, h], [tail, 9, h], [start, 8, top], [start, -8, top]], INK);
    if (!van) {
      panel([[tail + 1, -7, h], [tail + 1, 7, h], [start, 6, top], [start, -6, top]], glass);
      for (let i = 0; i <= 4; i += 2) line([tail + i, -7, h + i], [tail + i, 7, h + i], sport ? tire : '#495581');
    } else {
      line([tail, 0, h], [start, 0, top], '#77677c');
    }
    slab(start, end, 8, top, 2, INK);
    slab(start + 1, end - 1, 7, top, 1, light);
    slab(start + 1, end - 2, 6, top, 1, mid);
    line([start + 2, -6, top], [end - 2, -6, top], bright);
    if (sport) {
      for (const k of [-1, 1]) line([-length + 3, k * 6, h], [-length + 3, k * 6, h + 3], tire);
      line([-length + 2, -10, h + 2], [-length + 2, 10, h + 2], deep, 2);
      line([-length + 2, -10, h + 3], [-length + 2, 10, h + 3], light);
      line([-length + 3, -8, h + 1], [-length + 3, 8, h + 1], tire);
      line([-5, side * 8, top - 1], [-11, side * 9, h], deep);
      line([start + 2, -4, top], [end - 3, -4, top], light);
    }
    if (muscle) for (const k of [-3, 1]) line([start + 1, k, top], [end - 1, k, top], '#30213f', 2);
    if (police || taxi) {
      slab(-5, 0, 7, top + 1, 1, INK);
      if (taxi) slab(-4, -1, 5, top + 2, 0, '#ffe76e');
      else {
        line([-3, -6, top + 2], [-3, -1, top + 2], '#ff2451', 3);
        line([-3, 1, top + 2], [-3, 5, top + 2], '#3698ff', 3);
      }
    }
    for (const k of [-1, 1]) line([7, k * 10, h], [7, k * 12, h], deep, 2);
  }

  person(f, p, main) {
    const x = Math.round(p.x), y = Math.round(p.y);
    if (p.down > 0) {
      f.oval(x, y, 11, 4, '#1a142a88'); f.box(x - 8, y - 4, 14, 5, INK);
      f.box(x - 9, y - 4, 8, 4, '#967597'); f.box(x + 6, y - 6, 5, 6, '#dc885f');
      f.box(x + 7, y - 7, 6, 3, INK);
      return;
    }
    const d = (Math.round(p.a * 2 / Math.PI) % 4 + 4) % 4;
    const step = main && !p.walking ? 0 : Math.floor(p.phase * 2 / Math.PI) % 4;
    const swing = main && p.swing > 0.13;
    const key = `${main ? 'hero' : p.style}-${d}-${step}-${swing}`;
    if (!this.frames.has(key)) {
      const frame = Pixels.surface(48, 40);
      frame.ctx.translate(24, 33);
      if (d === 2) frame.ctx.scale(-1, 1);
      this.human(frame, main, p.style, d === 2 ? 0 : d, step, swing);
      this.frames.set(key, frame.canvas);
    }
    f.oval(x + 1, y, 7, 3, '#1b193657');
    f.ctx.drawImage(this.frames.get(key), x - 24, y - 33);
  }

  human(f, main, style, d, step, swing) {
    const back = d === 3, side = d === 0;
    const palette = main ? 'gold' : ['mint', 'red', 'pink', 'cream', 'blue', 'violet'][style % 6];
    const [deep, shadow, jacket, highlight] = PALETTES[palette];
    const hair = main ? '#23172f' : ['#2e193a', '#602a48', '#f09b55', '#222039', '#7e3d43'][style % 5];
    const [skin, shaded] = main ? ['#ffb374', '#bd5c44'] : [
      ['#bd6a4b', '#854342'], ['#ffc594', '#e28e69'], ['#a35c47', '#743842'], ['#ee9767', '#b96054'],
    ][style % 4];
    const clothes = {
      '#': '#171229', h: hair, l: main ? '#493151' : '#ffffff33', o: '#fb7b52',
      s: skin, d: shaded, g: '#20182f', r: '#615676', w: '#fff3cb',
      J: jacket, H: highlight, S: shadow, D: deep, p: '#253564', b: '#384a82', t: '#442140',
    };
    const pixel = (x, y, pattern) => pattern.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (clothes[row[i]]) f.box(x + i, y + j, 1, 1, clothes[row[i]]);
    });
    const stride = [0, 1, 0, -1][step];
    const long = !main && style % 3 === 1, cap = !main && style % 3 === 0;
    // Outer feet, a moving knee and a flash of white sole on the lead foot.
    for (const k of [-1, 1]) {
      const x = side ? k * (1 + Math.abs(stride) * 2) - 2 : k > 0 ? 0 : -5;
      const y = stride * k === 1 ? -2 : 0;
      f.box(k > 0 ? -1 : -4, -10, 5, 6, INK);
      f.box(x, -8, 5, 8 + y, INK);
      f.box(x + 1, -7, 3, 5 + y, '#243157');
      f.box(x + 1, -7, 1, 3, '#46548a');
      const shoe = x + (side ? 1 : k < 0 ? -1 : 0);
      f.box(shoe, y - 2, 6, 3, INK);
      f.box(shoe + 1, y - 2, 3, 1, main ? '#ede5cc' : '#898399');
      f.box(shoe + 1, y - 1, 4, 1, main ? '#fff8d8' : '#bda7ae');
    }
    f.ctx.translate(0, (stride ? 0 : 1) + (main ? 0 : 2));
    if (side) {
      pixel(-5, -18, [
        '.########.', '##HJJS###.', '#HJJJJS#t#', '#HJJJJS#p#', '#JJJSSS#p#', '#JSJJSS###',
        '#SJJJJS#t#', '#DJJJSS#t#', '.#DSSDD###', '.########.',
      ]);
    } else if (back) {
      pixel(-6, -18, [
        '..########..', '.##D####D##.', '#HHJJSSSSSS#', '#HJJJJJJJJS#', '#HJJJJJJJJS#', '#HJJJJJJJJS#',
        '#SJJJJJJJJS#', '.#JJSSSJJSD#', '.#SJJJJSSD#.', '.##########.',
      ]);
      if (main) pixel(-3, -16, ['..HH#.', '.Jo###', '.ooo#o', '.oDo#D', '.DD#DD', '..###.']);
    } else {
      pixel(-6, -18, [
        '..########..', '.##DddddD##.', '#HHJ#ww#JSS#', '#HJJS##SJS#.', '#HJJS##JJS#.', '#HJJS#tJJS#.',
        '.#JDS##JDS#.', '.#SJS##JSS#.', '.#JSSwwJSD#.', '.##########.',
      ]);
    }
    if (!main && style % 2) {
      f.box(-4, -15, side ? 7 : 8, 6, jacket);
      f.box(-3, -12, 5, 1, highlight);
    }
    // Arm offsets follow the opposite foot. A side-on swing extends the fist.
    for (const k of [-1, 1]) {
      if (side && k < 0) continue;
      if (k > 0 && swing && side) {
        f.box(-2, -17, 19, 6, INK); f.box(-1, -16, 13, 4, jacket);
        f.box(-1, -16, 10, 1, highlight); f.box(13, -16, 4, 4, skin);
      } else {
        const ax = side ? -3 - stride * 2 : k < 0 ? -8 : 4;
        const ay = k > 0 && swing ? (back ? -22 : -12) : -17 + stride * k;
        pixel(ax, ay, ['.###', '#HJ#', '#HJ#', '#JJ#', '#JS#', '#SS#', '####', '#sd#', '.##.']);
        if (k > 0 && !side) f.box(ax + 1, ay + 1, 1, 5, shadow);
        if (main) f.box(ax + 1, ay + 3, 2, 1, '#fd9141');
      }
    }
    if (side) {
      pixel(-5, -29, [
        '...###.##..#', '..#llh#hh##.', '.#lhhhh####.', '#lhhh######.', '#hhh##hh#ss.', '#hh###h#ssd.', '#hh#sd###gg#', '.#hhss#ggr#.', '.##h#dsssss#', '..##dsssss#.', '...#dddddd#.', '....######..',
      ]);
    } else if (back) {
      pixel(-6, -29, [
        '...##..##..#', '..#lh##hh##.', '.#llhhhhhh#.', '.#lhh######.', '#lhhh#######', '#hhh########', '#hhh########', '.#h########.', '.#hh#####h#.', '..########..', '...#dddd#...', '...######...',
      ]);
    } else {
      pixel(-6, -29, [
        '...##..###.#', '..#lh##hh##.', '.#llhhh####.', '#llh###h###.', '#hhh#s#ssd#.', '.##sssdss##.', '.#sssssssd#.', '#ss#ssd#sdd#', '.#sssssdsd#.', '..#ssdddss#.', '...#ssssd#..', '....#####...',
      ]);
      if (main) pixel(-5, -23, ['##########', '#rgg##ggw#', '.###sd###.']);
    }
    if (main) {
      f.box(-5, -26, 1, 3, '#ad5541'); f.box(-3, -28, 2, 1, '#935151');
      f.box(-6, -24, 1, 1, '#f08a54');
    } else if (cap) {
      f.box(-4, -29, 8, 4, shadow); f.box(-5, -28, 10, 3, jacket);
      f.box(-5, -25, side ? 13 : 10, 1, deep); f.box(-2, -28, 3, 1, highlight);
    } else if (long) {
      f.box(-5, -25, 2, 10, hair); if (!side) f.box(4, -25, 2, 10, hair);
      if (back) f.box(-3, -23, 7, 6, hair);
    }
  }
}
