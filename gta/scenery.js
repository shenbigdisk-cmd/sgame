'use strict';

// Integer raster primitives keep the same pixel grid on scenery, rotating cars,
// characters and effects. The city floor is painted once, not once per frame.
class Pixels {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
  }

  static surface(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    return new Pixels(canvas);
  }

  box(x, y, w, h, color) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  oval(x, y, rx, ry, color) {
    x = Math.round(x); y = Math.round(y); ry = Math.round(ry);
    for (let j = -ry; j <= ry; j++) {
      const dx = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.25)) ** 2));
      this.box(x - dx, y + j, dx * 2 + 1, 1, color);
    }
  }

  line(x, y, x2, y2, color, width = 1) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x - x2), Math.abs(y - y2))));
    for (let i = 0; i <= steps; i++) this.box(x + (x2 - x) * i / steps, y + (y2 - y) * i / steps, width, width, color);
  }

  // Scan-convert a small convex polygon without antialiasing.
  poly(points, color) {
    let lo = Infinity, hi = -Infinity;
    for (const [, y] of points) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
    for (let y = Math.round(lo); y <= hi; y++) {
      let left = Infinity, right = -Infinity;
      let [a, b] = points[points.length - 1];
      for (const [x2, y2] of points) {
        if (y >= Math.min(b, y2) && y <= Math.max(b, y2)) {
          const x = b === y2 ? a : a + (x2 - a) * (y - b) / (y2 - b);
          left = Math.min(left, x); right = Math.max(right, x);
        }
        a = x2; b = y2;
      }
      if (left <= right) this.box(Math.round(left), y, Math.round(right) - Math.round(left) + 1, 1, color);
    }
  }

  label(text, x, y, color, scale = 1) {
    x -= (text.length * 4 - 1) * scale / 2;
    for (const char of text) {
      const glyph = Pixels.font[char] || 0;
      for (let bit = 0; bit < 15; bit++) {
        if ((glyph >> (14 - bit)) & 1) this.box(x + bit % 3 * scale, y + Math.floor(bit / 3) * scale, scale, scale, color);
      }
      x += scale * 4;
    }
  }

  static font = {
    A: 0o25755, B: 0o65656, C: 0o34443, D: 0o65556, E: 0o74647, F: 0o74644, G: 0o34553,
    H: 0o55755, I: 0o72227, J: 0o11152, K: 0o55655, L: 0o44447, M: 0o57755, N: 0o65755,
    O: 0o25552, P: 0o65644, Q: 0o25573, R: 0o65655, S: 0o34216, T: 0o72222, U: 0o55557,
    V: 0o55552, W: 0o55775, X: 0o55255, Y: 0o55222, Z: 0o71247, '$': 0o37276, '+': 0o02720,
    '0': 0o75557, '1': 0o26227, '2': 0o71747, '3': 0o71717, '4': 0o55711, '5': 0o74717,
    '6': 0o34757, '7': 0o71122, '8': 0o75757, '9': 0o75711,
  };
}

const INK = '#1b1535';
const SEA = '#265884';
const WALK = '#bd96a6';

class Scenery {
  constructor(city, images) {
    this.city = city;
    this.images = images;
    this.rand = City.random(313);
    this.floor = Pixels.surface(city.width, city.height);
    this.sprites = new Map();
    this.emissive = new Map();
    this.ground();
    this.streets();
    for (const lot of city.lots) this.lot(lot);
    this.surveyLanes();
    this.realRiver();
    for (const b of city.buildings) {
      this.building(b);
      if (b.style !== 'container' && b.style !== 'survey') this.litFacade(b);
    }
    for (const ramp of city.ramps) this.ramp(ramp);
    for (const p of city.props) this.shadow(p);
  }

  ground() {
    const f = this.floor, { shore: s, canal, width, height, xs } = this.city;
    const right = s.right, bottom = s.bottom;
    f.box(0, 0, width, height, '#81798c');
    const rim = (d, color) => f.box(s.left - d, s.top - d, right - s.left + 2 * d, bottom - s.top + 2 * d, color);
    rim(37, '#81798c'); rim(18, '#92899b'); rim(6, '#aaa0aa'); rim(2, '#c5b0ad');
    rim(0, '#a989a0');
    f.box(s.left, 2384, right - s.left, bottom - 2384, '#92899b');
  }

  // Streets are drawn along local X. Rotate one quarter turn for the avenues.
  streets() {
    const f = this.floor, { xs, ys, road: r } = this.city;
    const ctx = f.ctx;
    const lane = (axis, cross, vertical) => {
      ctx.save();
      if (vertical) ctx.transform(0, 1, 1, 0, 0, 0);
      for (const y of cross) {
        const x = axis[0] - r, w = axis.at(-1) - axis[0] + 2 * r;
        f.box(x, y - r - 2, w, 2 * r + 5, '#5f536e');
        f.box(x, y - r, w, 2 * r, '#3a3653');
        f.box(x, y - r + 3, w, 2 * r - 6, '#494660');
        for (const sign of [-1, 1]) {
          f.box(x, y + sign * 19 - 15, w, 30, '#46435f');
          f.box(x, y + sign * 19 - 11, w, 21, '#44415c');
          f.box(x, y + sign * 19 - 4, w, 8, '#47445e');
          f.box(x, y + sign * 50, w, 2, '#79758d');
        }
        for (let i = 0; i < axis.length - 1; i++) {
          const left = axis[i] + 85, right = axis[i + 1] - 85;
          for (let pos = left; pos < right; pos += 26) {
            const len = Math.min(24, right - pos);
            f.box(pos, y - 2, len, 1, '#efb45d');
            f.box(pos, y + 1, len, 1, '#dda358');
          }
          for (const side of [-1, 1]) {
            const edge = y + side * 33;
            f.box(left, edge, right - left, 1, '#948396');
            for (let k = left; k < right; k += 56) {
              f.box(k, edge, 1, 5 * side, '#c1a8a1');
              f.box(k, edge, 8, 1, '#bfa9a7');
            }
            const direction = vertical ? side : -side;
            const tx = direction === -1 ? left + 45 : right - 45, ty = y + side * 17;
            f.box(tx - 7, ty - 1, 15, 3, '#93859a');
            for (let k = 0; k < 6; k++) f.box(tx + direction * (k + 4), ty - 6 + k, 1, 13 - 2 * k, '#b1a0a6');
            const drain = left + (right - left) * this.rand();
            f.box(drain, y + side * 52 - 3, 12, 5, '#282a45');
            for (let k = 0; k < 6; k++) f.box(drain + k * 2, y + side * 52 - 3, 1, 4, '#655973');
          }
          const mx = left + 65 + this.rand() * (right - left - 100);
          f.oval(mx, y - 26, 6, 5, '#322e48'); f.oval(mx, y - 26, 5, 4, '#66596f');
          for (let k = -2; k <= 2; k += 2) f.box(mx - 3, y - 26 + k, 7, 1, '#39344e');
        }
      }
      ctx.restore();
    };
    lane(xs, ys, false); lane(ys, xs, true);
    xs.forEach((x, i) => ys.forEach((y, j) => {
      f.box(x - r - 2, y - r, r * 2 + 5, r * 2, '#47445e');
      for (let k = 0; k < 4; k++) {
        if (xs[i + DX[k]] === undefined || ys[j + DY[k]] === undefined) continue;
        ctx.save(); ctx.translate(x, y); ctx.rotate(k * Math.PI / 2);
        f.box(53, -51, 9, 103, '#47445e');
        for (let l = -46; l <= 44; l += 9) {
          f.box(61, l, 15, 5, '#aea0ab');
          f.box(61, l, 14, 3, '#d4bdb6');
        }
        f.box(80, -42, 2, 39, '#c8afb1');
        ctx.restore();
      }
    }));
    // Tram rails along Flinders Street and Swanston Street, continuous through intersections.
    for (const offset of [-7, 7]) {
      f.box(xs[0], ys[5] + offset, xs.at(-1) - xs[0], 2, '#b6a8a1');
      f.box(xs[6] + offset, ys[0], 2, ys.at(-1) - ys[0], '#b6a8a1');
    }
    // On-street names are repeated so the player can navigate without the map.
    for (const [j,name] of [[1,'LA TROBE ST'],[2,'LONSDALE ST'],[3,'BOURKE ST'],[4,'COLLINS ST'],[5,'FLINDERS ST']])
      for (let i=1;i<xs.length-1;i++) f.label(name,(xs[i]+xs[i+1])/2,ys[j]+29,'#e0cfc1');
    for (let i=1;i<=9;i++) {
      ctx.save(); ctx.translate(xs[i]-29, (ys[2]+ys[3])/2); ctx.rotate(-Math.PI/2);
      f.label(this.city.verticalNames[i].toUpperCase().replace(' STREET',' ST'),0,0,'#e0cfc1'); ctx.restore();
    }
    // A small reusable asphalt grain, to avoid giant flat stretches of tarmac.
    const grit = Pixels.surface(151, 143);
    for (let k = 0; k < 1090; k++) grit.box(this.rand() * 151, this.rand() * 143, 1 + 1.4 * this.rand(), 1, k % 3 ? '#15132c22' : '#efa99b25');
    for (let k = 0; k < 4; k++) {
      const x = this.rand() * 134, y = this.rand() * 120;
      grit.line(x, y, x + 5, y + 2, '#2b284447');
      grit.line(x + 5, y + 2, x + 4, y + 5, '#2b284447');
      grit.line(x + 4, y + 5, x + 9, y + 9, '#2b284447');
    }
    ctx.fillStyle = ctx.createPattern(grit.canvas, 'repeat');
    for (const x of xs) ctx.fillRect(x - r, ys[0] - r, r * 2, ys.at(-1) - ys[0] + 2 * r);
    for (const y of ys) for (let i = 0; i < xs.length - 1; i++) ctx.fillRect(xs[i] + r, y - r, xs[i + 1] - xs[i] - r * 2, r * 2);
  }

  lot({ x, y, w, h, kind, i }) {
    if (kind === 'canal') return;
    const f = this.floor, r = x + w, b = y + h, cx = x + w / 2, cy = y + h / 2;
    // Segmented concrete, painted curb and corner ramps.
    f.box(x, y, w, h, WALK);
    for (let a = x; a < r; a += 19) {
      for (let t = y; t < b; t += 16) {
        const sw = Math.min(19, r - a), sh = Math.min(16, b - t);
        f.box(a, t, sw, sh, '#9f829c');
        f.box(a, t, sw - 1, sh - 1, this.rand() > 0.75 ? '#bc9fad' : '#c5a2ab');
        f.box(a, t, sw - 1, 1, '#d7adb0');
        f.box(a + 2, t + 2, 3, 1, '#a883923b');
      }
    }
    for (let i = 0; i < 300; i++) f.box(x + this.rand() * (w - 2), y + this.rand() * h, 2, 1, '#7e637451');
    f.box(x, b - 3, w, 4, '#655975'); f.box(x, b - 4, w, 2, '#f6ccae');
    f.box(x, y, w, 2, '#f9ccaf'); f.box(x, y, 2, h - 2, '#eac0ab');
    f.box(r - 2, y, 2, h - 2, '#806985');
    for (let i = 10; i < w; i += 19) f.box(x + i, b - 3, 1, 3, '#523f61');
    for (const a of [x + 4, r - 35]) {
      f.box(a, b - 4, 31, 2, '#f5736f'); f.box(a, b - 2, 31, 3, '#985066');
      f.box(a, y, 31, 2, '#ed746a');
    }
    if (kind === 'court' || kind === 'park') {
      f.box(x + 23, y + 23, w - 46, h - 46, '#436163');
      f.box(x + 25, y + 25, w - 50, h - 50, '#51a472');
      for (let k = 0; k < 1300; k++) f.box(x + 25 + this.rand() * (w - 54), y + 25 + this.rand() * (h - 53), 1 + this.rand() * 3, 2, k % 3 ? '#34796565' : '#b5cc605f');
      for (const a of [x + 55, r - 89]) for (const t of [y + 35, b - 48]) {
        f.oval(a + 12, t, 21, 7, '#236557');
        for (let k = 0; k < 18; k++) {
          const px = a + this.rand() * 32, py = t - 6 + this.rand() * 11;
          f.box(px, py, 4, 2, '#80bd59');
          f.box(px, py - 1, 2, 2, k % 2 ? '#ff8c80' : '#fff282');
        }
      }
      if (kind === 'court') {
        f.box(cx - 94, cy - 53, 188, 106, '#f5c094');
        f.box(cx - 92, cy - 51, 184, 102, '#ce695e');
        f.oval(cx, cy, 18, 17, '#f6d39d'); f.oval(cx, cy, 16, 15, '#d56560');
        f.box(cx - 1, cy - 52, 2, 104, '#f9c69a');
        for (const s of [-1, 1]) {
          f.oval(cx + s * 64, cy, 14, 15, '#ffd2a7'); f.oval(cx + s * 64, cy, 12, 13, '#c95759');
          f.box(cx + s * 64, cy - 16, s * 29, 32, '#ffcea6'); f.box(cx + s * 66, cy - 14, s * 26, 28, '#5685a0');
        }
      } else {
        f.box(cx - 10, y + 23, 20, h - 46, '#e6bc91'); f.box(x + 23, cy - 9, w - 46, 18, '#e6bc91');
        f.oval(cx, cy, 51, 41, '#e6bc91'); f.oval(cx, cy, 44, 34, '#c59182'); f.oval(cx, cy, 42, 32, '#dbaf97');
      }
    } else {
      const open = kind === 'lot' || kind === 'cargo';
      f.box(x + 21, y + 24, w - 42, h - 53, open ? '#55526b' : '#887691');
      if (open) {
        f.box(cx - 36, b - 36, 72, 37, '#55526b');
        for (let a = x + 40; a < r - 46; a += 31) {
          f.box(a, y + 32, 1, 36, '#ebc5a2');
          if (Math.abs(a - cx) > 44) f.box(a, b - 70, 1, 36, '#ebc5a2');
        }
        for (let i = 0; i < 320; i++) f.box(x + 22 + this.rand() * (w - 49), y + 24 + this.rand() * (h - 54), 2 + this.rand() * 3, 1, '#29234336');
        f.label(kind === 'lot' ? 'P' : 'LOADING', cx, y + 44, '#ddac9299', 3);
      } else {
        f.box(x + 22, y + 25, w - 44, 2, '#554862');
        for (let stall = x + 78; stall < r - 45; stall += 54) {
          f.box(stall, y + 32, 1, 26, '#d0a59f');
          f.box(stall + 2, y + 32, 6, 2, '#e5b296');
        }
        for (let a = x + 24; a < r - 40; a += 13) f.box(a, y + 25, 1, 8, '#d4a595');
        for (let i = 0; i < 16; i++) {
          const xx = x + 42 + this.rand() * (w - 88), yy = y + 32 + this.rand() * 24;
          f.box(xx, yy, 3, 1, '#746078');
        }
      }
    }
  }

  realRiver() {
    if(!geography) return;
    const f=this.floor,ctx=f.ctx,poly=geography.river;
    // A continuous retaining wall makes it clear when a road ends at the
    // river. Paint the wall before water so it remains on the landward side.
    ctx.save(); ctx.lineJoin='round'; ctx.lineCap='round'; ctx.beginPath();
    poly.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); ctx.closePath();
    // Riverside reserve and a pedestrian promenade cover stray road markings
    // from the straightened grid, so blocked roads no longer appear to enter
    // the water. The bridge decks are painted back on top below.
    ctx.strokeStyle='#426b60'; ctx.lineWidth=116; ctx.stroke();
    ctx.strokeStyle='#5b896a'; ctx.lineWidth=105; ctx.stroke();
    ctx.strokeStyle='#756d79'; ctx.lineWidth=41; ctx.stroke();
    ctx.strokeStyle='#ba9d9e'; ctx.lineWidth=36; ctx.stroke();
    ctx.strokeStyle='#dac0ae'; ctx.lineWidth=25; ctx.stroke();
    ctx.strokeStyle='#443c56'; ctx.lineWidth=18; ctx.stroke();
    ctx.strokeStyle='#c6a5a0'; ctx.lineWidth=12; ctx.stroke();
    ctx.strokeStyle='#e5c3ad'; ctx.lineWidth=5; ctx.stroke();
    ctx.fillStyle=SEA; ctx.fill();
    ctx.strokeStyle='#478c9b'; ctx.lineWidth=2; ctx.stroke(); ctx.restore();
    // Regular bollards read as a physical waterfront edge at street ends.
    // They are decorative; collision follows the same river bank as before.
    for(let x=24;x<this.city.width;x+=22) {
      if(this.city.bridgeXs.some(b=>Math.abs(x-b)<66)) continue;
      const bank=this.city.riverBanks[x]; if(!bank)continue;
      for(const [y,side] of [[bank[0],-1],[bank[1],1]]) {
        const yy=Math.round(y+side*7);
        f.box(x-2,yy-3,5,6,'#493d54'); f.box(x-1,yy-4,3,3,'#f4d4b4');
      }
    }
    for(const x of this.city.bridgeXs) {
      // The shore bends: cover the complete water width across the bridge,
      // not just the banks sampled at its centre.
      const banks=[];
      for(let xx=x-54;xx<=x+54;xx+=2) {
        const bank=this.city.riverBanks[Math.round(xx)]; if(bank)banks.push(bank);
      }
      if(!banks.length)continue;
      const y=Math.floor(Math.min(...banks.map(b=>b[0])))-62;
      const bottom=Math.ceil(Math.max(...banks.map(b=>b[1])))+62, h=bottom-y;
      f.box(x-56,y,112,h,'#39354c');
      f.box(x-52,y,104,h,'#a9949e');
      f.box(x-47,y,94,h,'#47445e');
      f.box(x-3,y,2,h,'#efb45d'); f.box(x+2,y,2,h,'#dda358');
      for(const edge of [-54,52]) {
        f.box(x+edge,y,2,h,'#f2c3aa');
        for(let yy=y+5;yy<bottom;yy+=18) f.box(x+edge-1,yy,4,3,'#61536a');
      }
    }
  }

  surveyLanes() {
    if (!geography) return;
    const f=this.floor, ctx=f.ctx;
    // Actual sampled Little streets and laneways from the Vicmap extract.
    for (const lane of geography.lanes) {
      ctx.save(); ctx.lineCap='butt'; ctx.lineJoin='round';
      for (const [width,color] of [[25,'#86778c'],[19,'#4b465d']]) {
        ctx.beginPath(); lane.p.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
        ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
      }
      ctx.restore();
    }
  }

  ramp({ x, y, d }) {
    const f = this.floor;
    f.ctx.save(); f.ctx.translate(x, y); f.ctx.rotate(d * Math.PI / 2);
    f.box(-17, -17, 41, 35, '#24193688');
    f.box(-17, -16, 36, 32, INK);
    f.box(-16, -15, 31, 30, '#554774');
    for (let k = -12; k <= 12; k += 6) f.box(14, k, 4, 3, '#ffbf45');
    for (let k = -16; k <= 13; k += 5) f.box(k, -15, 2, 30, '#9785a858');
    for (const sign of [-1, 1]) {
      f.box(-16, sign * 14, 30, 2, '#ffe7b4');
      for (let k = -13; k < 8; k += 10) {
        f.line(k, sign * 9, k + 5, -1, INK, 4);
        f.line(k, sign * 9, k + 5, -1, '#ff71b8', 3);
      }
    }
    f.ctx.restore();
  }

  // Yarra promenade, moorings and bridge footpaths.
  quay(x, y, w, h, i) {
    const f = this.floor, { top, bottom } = this.city.canal;
    for (const bank of [y, bottom]) {
      const height = top - y;
      for (let u = 13; u < w - 12; u += 9) {
        const length = Math.min(9, w - u - 12);
        f.box(x + u, bank, length, height, '#7e5a77');
        f.box(x + u + 1, bank + 1, length - 1, height - 3, this.rand() > 0.5 ? '#b07978' : '#bf8379');
        f.box(x + u + 1, bank + 1, 1, height - 4, '#d49a87');
        for (let k = 0; k < 4; k++) f.box(x + u + 2 + this.rand() * 5, bank + 2 + this.rand() * 19, 1, 5, '#683f6954');
      }
      const edge = bank === y ? top - 4 : bottom;
      f.box(x + 14, edge, w - 28, 5, '#583958'); f.box(x + 14, edge - 1, w - 28, 2, '#f9b892');
      f.box(x + 15, edge - 7, w - 29, 2, '#523452');
      for (let k = 14; k <= w - 14; k += 28) {
        f.box(x + k, edge - 9, 5, 14, '#713951'); f.box(x + k, edge - 10, 5, 2, '#eaa580');
        if (k % 3 === 0) {
          f.oval(x + k, edge - 2, 5, 5, '#ff9267'); f.oval(x + k, edge - 2, 3, 3, INK);
          f.box(x + k, edge - 8, 2, 3, '#ffe4b1'); f.box(x + k, edge + 2, 2, 2, '#ffe4b1');
        }
      }
    }
    for (const side of [x + 15, x + w - 27]) f.box(side, top + 1, 12, bottom - top - 2, '#1c25485a');
    for (let u = 38; u < w - 34; u += 67) {
      f.box(x + u, top + 5, 2, 3 + this.rand() * 12, '#ffd0b675');
      f.box(x + u + 2, top + 7, 1, 16 + this.rand() * 11, '#5bbfea48');
    }
    f.ctx.save();
    f.ctx.translate(x + w * (i % 2 ? 0.72 : 0.34), top + (i % 2 ? 25 : 51));
    if (i % 2) f.ctx.scale(-1, 1);
    f.oval(6, 5, 34, 11, '#16153577');
    f.poly([[-32, -9], [8, -11], [23, -7], [35, 1], [23, 9], [9, 13], [-31, 11]], INK);
    f.poly([[-31, -8], [9, -10], [24, -5], [33, 0], [21, 8], [6, 11], [-30, 9]], '#df4c57');
    f.poly([[-31, -10], [7, -12], [24, -7], [33, -2], [21, 4], [6, 8], [-30, 7]], '#ffe0b2');
    f.box(-34, -6, 5, 9, INK); f.box(-24, -9, 28, 14, '#89475f');
    f.box(-13, -8, 5, 12, '#e87454'); f.box(-6, -8, 3, 12, '#f7a076');
    f.poly([[-1, -12], [10, -8], [10, 3], [-1, 5]], '#243054');
    f.box(3, -9, 4, 10, '#4089b1'); f.box(17, -4, 8, 2, '#e87554');
    f.ctx.restore();
  }

  // A second pass over the shop fronts at night lets their windows and signs
  // stay luminous without lighting up the whole roof or nearby characters.
  litFacade(b) {
    const f = Pixels.surface(b.w, b.h);
    f.ctx.drawImage(this.floor.canvas, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
    const mask = f.ctx.createLinearGradient(0, 0, 0, b.h);
    mask.addColorStop(0.22, '#0000'); mask.addColorStop(0.43, '#000');
    mask.addColorStop(0.86, '#000'); mask.addColorStop(1, '#0000');
    f.ctx.globalCompositeOperation = 'destination-in';
    f.box(0, 0, b.w, b.h, mask);
    this.emissive.set(b, f.canvas);
  }

  building(b) {
    const { x, y, w, h, style, seed } = b, f = this.floor;
    if (style === 'survey') {
      const colors=['#6f7186','#897b87','#786d7d','#9a8d92','#637781'];
      const roof=colors[seed%colors.length];
      const pts=b.points;
      f.poly(pts.map(([px,py])=>[px+5,py+7]),'#25203b66');
      f.poly(pts,INK);
      f.poly(pts.map(([px,py])=>[x+(px-x)*.96+1,y+(py-y)*.96+1]),roof);
      if (w>23 && h>23) {
        f.box(x+w*.32,y+h*.3,Math.min(13,w*.25),Math.min(10,h*.23),'#b6a4a0');
        f.box(x+w*.32+2,y+h*.3+2,Math.min(8,w*.15),Math.min(5,h*.13),'#554c68');
      }
      return;
    }
    const s = style === 'container' ? 9 : 20;
    f.poly([[x, y], [x + w, y], [x + w + s, y + 17], [x + w + s, y + h + 15], [x + s, y + h + 15], [x, y + h]], '#221d4752');
    f.box(x + 3, y + h - 4, w, 6, '#49345577');
    if (this.images[b.art || style]) {
      f.ctx.drawImage(this.images[b.art || style], x, y, w, h);
      return;
    }
    if (style === 'container') {
      const color = ['#cf5857', '#3399a5', '#7568ac', '#df944a'][seed % 4];
      f.box(x, y, w, h, INK); f.box(x + 1, y + 1, w - 2, h - 2, color);
      f.box(x + 1, y + 23, w - 2, 10, '#1f1c4a77');
      for (let i = 3; i < w - 3; i += 4) {
        f.box(x + i, y + 2, 1, h - 4, '#11093366'); f.box(x + i + 1, y + 2, 1, 19, '#ffe6ae5c');
      }
      f.box(x + 3, y + 23, w - 6, 1, INK); f.label('CARGO', x + 28, y + 25, '#e6d7b3');
      return;
    }
    this.facade(b);
    if (style === 'shops' && seed % 2) this.mural(b);
  }

  // Original, abstract Hosier Lane-inspired street art on selected laneway walls.
  mural({ x, y, w }) {
    const f = this.floor, cx = x + w / 2;
    f.box(cx - 42, y + 11, 84, 24, '#302745');
    f.poly([[cx-39,y+29],[cx-25,y+13],[cx-14,y+25],[cx-2,y+13],[cx+7,y+29]], '#e95183');
    f.poly([[cx-21,y+30],[cx-8,y+16],[cx+2,y+27],[cx+17,y+12],[cx+34,y+30]], '#4ecbd0');
    f.line(cx - 39, y + 28, cx + 32, y + 15, '#ffc65a', 2);
    f.box(cx + 20, y + 23, 10, 4, '#fff3ae');
  }

  facade({ x, y, w, h, seed, style, name }) {
    const f = this.floor, cx = x + w / 2, by = y + h;
    const [wall, trim, light] = [
      ['#e28983', '#9c4259', '#ffb782'], ['#66a4b4', '#34658c', '#95f6de'],
      ['#f7b16b', '#bc6352', '#ffec96'], ['#a172a5', '#563e80', '#ff93bc'],
      ['#d5947f', '#994853', '#ffe2a6'], ['#908cd1', '#444884', '#85ecd9'],
    ][seed % 6];
    const condo = style === 'condos', roofH = h - (condo ? 82 : 65);
    f.box(x, y, w, h, INK); f.box(x + 2, y + 2, w - 4, h - 4, wall);
    f.box(x + 3, y + 3, w - 6, roofH - 3, '#fed6af');
    f.box(x + 4, y + 5, w - 8, roofH - 6, '#4d3d65');
    f.box(x + 6, y + 8, w - 11, roofH - 10, '#776389');
    for (let dx = 16; dx < w - 8; dx += 28) f.box(x + dx, y + 8, 1, roofH - 10, '#605578');
    for (let dy = 19; dy < roofH - 4; dy += 25) f.box(x + 6, y + dy, w - 11, 1, '#5e4e73');
    const rand = City.random(seed);
    for (let i = 0; i < 3; i++) {
      const xx = x + 10 + Math.floor((i + rand() * 0.42) * (w - 24) / 3), yy = y + 9 + Math.floor(rand() * (roofH - 25));
      f.box(xx + 6, yy + 5, 19, 14, '#584769'); f.box(xx, yy, 19, 14, INK);
      f.box(xx + 1, yy, 17, 12, '#bfa2ad'); f.box(xx + 1, yy, 16, 1, '#ffd7ba');
      f.oval(xx + 7, yy + 6, 5, 4, '#604b6e'); f.oval(xx + 7, yy + 6, 1, 1, '#e4b293');
      for (let k = 0; k < 5; k++) f.box(xx + 14, yy + 2 + k * 2, 3, 1, '#574466');
    }
    f.box(x + 1, y + roofH, w - 2, 7, trim); f.box(x + 1, y + roofH, w - 2, 2, light);
    f.box(x + 3, y + roofH + 7, w - 6, 5, '#26215366');
    f.box(x + 1, by - 6, w - 2, 5, trim);
    const windowPane = (wx, wy, ww, wh) => {
      const lit = rand() < 0.6;
      f.box(wx - 2, wy - 2, ww + 4, wh + 6, trim);
      f.box(wx - 1, wy - 1, ww + 2, wh + 3, INK);
      f.box(wx, wy, ww, wh, lit ? '#fd9d72' : '#4c5289');
      f.box(wx, wy, ww, 4, lit ? '#e26065' : '#303963');
      for (let j = 0; j < ww - 4; j += 11) f.box(wx + j + 2, wy + wh - 6, 5, 6, lit ? '#db6968' : '#38315d');
      f.line(wx + ww - 4, wy + 2, wx + 2, wy + wh - 6, '#ffd79881', 2);
      f.box(wx + Math.floor(ww / 2), wy, 1, wh, INK); f.box(wx - 2, wy + wh + 1, ww + 4, 1, light);
    };
    const count = Math.max(1, Math.floor((w - 44) / 43));
    for (const side of [-1, 1]) {
      for (let i = 0; i < count; i++) {
        const ww = Math.floor((w / 2 - 20) / count) - 5;
        const wx = cx + side * (17 + i * (ww + 5)) - (side < 0 ? ww : 0);
        windowPane(wx, by - 29, ww, 19);
        if (condo) windowPane(wx, by - 66, ww, 19);
      }
    }
    f.box(cx - 11, by - 31, 22, 30, INK); f.box(cx - 9, by - 29, 18, 27, '#423455');
    f.box(cx - 7, by - 26, 14, 16, '#864974'); f.box(cx - 6, by - 26, 12, 8, '#e98568');
    f.box(cx + 6, by - 13, 2, 3, light); f.box(cx - 13, by - 3, 26, 2, '#f7ad89');
    if (condo) {
      windowPane(cx - 9, by - 66, 18, 19);
      f.box(x + 2, by - 41, w - 4, 6, trim); f.box(x + 2, by - 41, w - 4, 1, '#f4c6ac');
      for (let i = 8; i < w - 5; i += 5) f.box(x + i, by - 48, 1, 7, INK);
      f.box(x + 6, by - 49, w - 12, 2, '#433057');
    } else {
      f.box(x + 2, by - 40, w - 4, 10, INK);
      for (let i = 3; i < w - 7; i += 6) {
        const stripe = (i - 3) % 12 === 0;
        f.box(x + i, by - 39, 6, 8, stripe ? trim : light);
        f.box(x + i, by - 33, 6, 3, '#2b153c55');
      }
      const sign = name.length * 8 + 12;
      f.box(cx - sign / 2 - 2, by - 58, sign + 4, 21, INK);
      f.box(cx - sign / 2, by - 57, sign, 18, light);
      f.box(cx - sign / 2 + 1, by - 56, sign - 2, 16, '#3b284e');
      f.label(name, cx, by - 52, trim, 2); f.label(name, cx, by - 53, light, 2);
    }
  }

  shadow(p) {
    const f = this.floor, { x, y, kind } = p;
    const color = '#241e454d';
    if (kind === 'palm' || kind === 'tree') {
      const h = kind === 'palm' ? 42 : 27;
      f.line(x, y, x + h, y + h / 2, color, 2);
      f.oval(x + h, y + h / 2, 17, 8, color);
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4;
        f.poly([[x + h - 3, y + h / 2 - 2], [x + h + 4, y + h / 2 + 3], [x + h + Math.cos(a) * 26, y + h / 2 + Math.sin(a) * 13]], color);
      }
    } else if (kind === 'lamp' || kind === 'signal') f.line(x, y, x + 29, y + 16, color, 2);
    else f.oval(x + 5, y + 1, 9, 3, color);
  }

  drawProp(screen, p, time) {
    let key = p.kind;
    if (p.kind === 'palm' || p.kind === 'tree' || p.kind === 'umbrella') key += p.seed % 7;
    if (!this.sprites.has(key)) {
      const s = Pixels.surface(92, 102);
      s.ctx.translate(46, 85);
      this.furniture(s, p.kind, p.seed % 7);
      this.sprites.set(key, s.canvas);
    }
    screen.ctx.drawImage(this.sprites.get(key), p.x - 46, p.y - 85);
    if (p.kind === 'signal') {
      const green = this.city.green(p.i, p.j, p.axis, time);
      screen.box(p.x - 1, p.y - (green ? 27 : 35), 3, 3, green ? '#46ffaf' : '#ff4e68');
    }
    if (p.kind === 'fountain') {
      for (let k = 0; k < 8; k++) {
        const d = ((time + k / 8) % 1);
        screen.box(p.x + (k % 2 ? 1 : -1) * d * 15, p.y - 18 - 38 * d * (1 - d) + 14 * d, 2, 2, '#c6fff7');
      }
    }
  }

  palm(f, seed) {
    const h = 47 + seed * 2, lean = seed % 2 ? 6 : -5;
    for (let y = 0; y < h; y++) {
      const x = Math.round(Math.sin(y * 2.4 / h) * lean);
      f.box(x - 3, -y, 6, 1, '#35213e');
      f.box(x - 2, -y, 3, 1, y % 5 ? '#995557' : '#5c3548');
      f.box(x - 2, -y, 1, 1, y % 5 === 0 ? '#a35d55' : '#e59461');
    }
    f.box(-4, -2, 9, 3, '#4e3542'); f.box(-3, -3, 4, 2, '#955752');
    const x = Math.round(Math.sin(2.4) * lean), y = -h;
    const rand = City.random(seed * 134);
    // A palm leaf has a curved spine, a dark silhouette, and alternating leaflets.
    const branch = (side, length, height, droop, palette) => {
      const [deep, low, mid, tip] = palette;
      const curve = t => y - 4 * height * (1 - t) * t + droop * t;
      for (let i = length; i >= 0; i--) {
        const t = i / length, xx = x + i * side, yy = curve(t);
        const width = Math.ceil(Math.sin(t * Math.PI) * 6), split = Math.floor(rand() * 4);
        f.line(xx, yy - 1, xx + 2 * side, yy + width + split, deep, 2);
        f.line(xx, yy, xx + 2 * side, yy + width + split - 1, low);
        f.box(xx, yy - 1, 1, width * 0.7 + 1, i % 4 < 2 ? mid : low);
        if (t < 0.85) f.box(xx, yy - 1, 1, 1, tip);
      }
    };
    const shade = ['#18253b', '#15505b', '#24685e', '#388c70'];
    const bright = ['#113445', '#216e62', '#4aa356', '#a8e76c'];
    for (const side of [-1, 1]) {
      branch(side, 15 + seed % 5, 15, -9, shade);
      branch(side, 31 - seed % 4, 11, 7, side > 0 ? shade : bright);
      branch(side, 24, 5, 15, shade);
      branch(side, 10 + seed, 6, 18 + seed, side > 0 ? shade : bright);
      branch(side, 22 + seed, 9, -4 + rand() * 5, bright);
      branch(side, 9 + seed, 8, 9, bright);
    }
    f.oval(x, y + 3, 3, 2, '#683443'); f.box(x - 2, y + 1, 3, 2, '#e88956');
  }

  furniture(f, kind, seed) {
    const dark = '#2b2647', steel = '#68627a', light = '#e8bbac';
    switch (kind) {
      case 'palm': this.palm(f, seed); break;
      case 'tree': {
        const rand = City.random(seed);
        f.box(-3, -22, 7, 24, dark); f.box(-2, -20, 2, 20, '#c47752');
        f.oval(0, -30, 21, 18, '#1a4652');
        for (let k = 0; k < 22; k++) {
          const x = rand() * 33 - 16, y = -20 - rand() * 23, r = 4 + rand() * 6;
          f.oval(x, y, r, r - 2, '#245551'); f.oval(x - 1, y - 2, r - 2, r - 3, '#36845e');
          f.oval(x - 2, y - 4, r - 4, 2, '#75ae5d');
        }
        break;
      }
      case 'tramstop':
        f.box(-2, -40, 4, 41, INK); f.box(-1, -39, 2, 38, '#929398');
        f.box(-10, -51, 20, 18, INK); f.box(-9, -50, 18, 16, '#17785a');
        f.box(-8, -49, 16, 3, '#a4e3a6'); f.label('35', 0, -44, '#fff1b8', 1);
        f.box(-6, -35, 12, 5, '#eee3b5');
        break;
      case 'lamp':
        f.box(-2, -48, 4, 48, dark); f.box(-1, -46, 1, 46, '#a0879a');
        f.box(-3, -6, 6, 7, dark); f.box(-2, -5, 2, 5, steel);
        f.line(-1, -48, 6, -54, dark, 3); f.box(7, -54, 13, 4, dark);
        f.box(8, -53, 10, 1, steel); f.box(9, -50, 11, 2, '#ffebaa');
        break;
      case 'signal':
        f.box(-1, -25, 3, 26, dark); f.box(-1, -25, 1, 25, '#c29682');
        f.box(-4, -37, 9, 15, INK); f.box(-3, -36, 7, 13, '#cb733d'); f.box(-2, -36, 5, 12, '#302442');
        f.box(-1, -35, 3, 3, '#672840'); f.box(-1, -31, 3, 3, '#864b3d'); f.box(-1, -27, 3, 3, '#224755');
        f.box(-2, -3, 5, 4, INK);
        break;
      case 'hydrant':
        f.box(-3, -8, 6, 9, INK); f.box(-2, -9, 4, 8, '#d43c51');
        f.box(-4, -6, 8, 2, '#f44943'); f.box(-2, -9, 3, 1, '#ffa369'); f.box(-2, -6, 1, 4, '#ffd387');
        break;
      case 'bin':
        f.box(-5, -12, 10, 13, INK); f.box(-4, -11, 8, 10, '#41707a'); f.box(-3, -8, 6, 6, '#294556');
        f.box(-5, -11, 10, 1, '#8dae9f'); f.box(-5, -8, 10, 1, dark); f.box(-3, -6, 1, 4, '#598386');
        break;
      case 'vending':
        f.box(-8, -25, 17, 26, INK); f.box(-7, -24, 15, 24, '#e53357');
        f.box(-6, -23, 13, 13, '#363757'); f.box(-6, -8, 5, 2, '#ffc367'); f.box(-5, -4, 9, 3, INK);
        for (let k = 0; k < 12; k++) f.box(-5 + k % 4 * 3, -22 + Math.floor(k / 4) * 4, 2, 3, ['#57ece7', '#ffba51', '#ff7a7f'][k % 3]);
        break;
      case 'bench':
        for (const x of [-10, 7]) f.box(x, -11, 3, 12, dark);
        for (const y of [-12, -9, -5]) {
          f.box(-12, y, 24, 3, '#5c364d'); f.box(-11, y, 22, 2, '#b76b57'); f.box(-11, y, 22, 1, '#f4a862');
        }
        break;
      case 'cone':
        f.box(-5, -2, 10, 3, dark); f.poly([[-4, -2], [0, -11], [3, -2]], '#fc673c'); f.box(-2, -6, 4, 2, '#ffebbe');
        break;
      case 'boxes':
        for (const [x, y] of [[-13, -12], [1, -13], [-9, -24]]) {
          f.box(x, y, 14, 13, '#533047'); f.box(x + 1, y + 1, 12, 11, '#ac5a48');
          f.line(x + 2, y + 11, x + 11, y + 2, '#ec9354', 2); f.box(x + 1, y + 1, 12, 2, '#ecb36f');
        }
        break;
      case 'dumpster':
        f.box(-15, -16, 30, 17, INK); f.box(-14, -14, 28, 13, '#275269');
        f.box(-16, -17, 32, 6, dark); f.box(-15, -17, 30, 2, '#558388');
        for (let i = -12; i < 13; i += 6) f.box(i, -10, 2, 8, '#38737a');
        f.box(-6, -9, 12, 5, '#f0b751'); f.box(-3, -8, 6, 3, '#4f3951');
        break;
      case 'planter':
        f.box(-17, -8, 34, 10, '#87526b'); f.box(-18, -9, 36, 3, '#f4af85');
        for (let k = -13; k < 16; k += 7) {
          f.oval(k, -12, 6, 4, '#2a6e5a'); f.oval(k - 1, -15, 4, 2, '#63ae5f');
          f.box(k - 3, -15, 2, 2, '#ff806b');
        }
        break;
      case 'board':
        f.oval(0, 0, 6, 13, '#c87e74'); f.oval(-2, -2, 5, 14, '#fff2a0');
        f.box(-4, -13, 4, 24, '#ff6465'); f.box(-2, -5, 6, 2, '#22567c');
        break;
      case 'umbrella':
        f.box(-13, -4, 19, 28, '#d699795e'); f.box(-11, -6, 15, 28, '#fff0ba');
        for (let k = 0; k < 4; k++) f.box(-11, -4 + k * 7, 15, 3, seed % 2 ? '#cf5a63' : '#38979a');
        f.box(-1, -16, 2, 17, '#805874'); f.oval(0, -16, 18, 12, '#8c4263');
        f.oval(0, -18, 17, 11, seed % 2 ? '#ed4664' : '#33bbb5');
        for (const s of [-1, 1]) {
          f.poly([[0, -20], [15 * s, -13], [7 * s, -8]], '#ffdeaa');
          f.poly([[0, -20], [14 * s, -24], [5 * s, -28]], '#fff3c6');
        }
        f.box(-2, -22, 4, 4, '#ffd86b');
        break;
      case 'fountain':
        f.oval(0, 0, 30, 16, dark); f.oval(0, -3, 30, 16, light); f.oval(0, -3, 26, 13, '#2b7096');
        f.oval(0, -2, 24, 10, '#55caca'); f.box(-3, -17, 7, 16, '#bb95a1'); f.oval(0, -15, 8, 4, light);
        break;
      case 'hoop':
        f.box(-1, -34, 3, 35, dark); f.box(-10, -36, 21, 13, INK); f.box(-9, -35, 19, 11, '#f9cea1');
        f.box(-4, -32, 9, 8, '#e26455'); f.box(-3, -31, 7, 6, light);
        f.oval(0, -24, 5, 3, '#e94c4c'); f.oval(0, -24, 3, 1, dark);
        break;
    }
  }
}
