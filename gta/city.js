'use strict';

const geography = typeof MELBOURNE_GEO !== 'undefined' ? MELBOURNE_GEO : (typeof require === 'function' ? require('./data/melbourne-geography.js') : null);

// All coordinates, including the minimap and the traffic network, are in world pixels.
class City {
  static random(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  constructor() {
    // The grid is rotated to run horizontally on screen, as in the supplied visitor map.
    // Western edge to eastern edge: Docklands, then the nine Hoddle Grid streets.
    this.xs = [180, 490, 800, 1110, 1420, 1730, 2040, 2350, 2660, 2970, 3280];
    this.verticalNames = ['Harbour Esplanade', 'Spencer Street', 'King Street', 'William Street', 'Queen Street', 'Elizabeth Street', 'Swanston Street', 'Russell Street', 'Exhibition Street', 'Spring Street', 'Lansdowne Street'];
    this.ys = [180, 430, 700, 970, 1240, 1510, 1900, 2306];
    this.horizontalNames = ['Victoria Street', 'La Trobe Street', 'Lonsdale Street', 'Bourke Street', 'Collins Street', 'Flinders Street', 'Southbank Boulevard', 'City Road'];
    this.bridgeXs = [this.xs[1], this.xs[2], this.xs[4], this.xs[6]];
    this.width = 3660;
    this.height = 2520;
    this.road = 56; // half width, including parking
    this.shore = { left: 60, right: 3510, top: 64, bottom: 2462 };
    this.canal = { top: 1700, bottom: 1785, bridge: 52 };
    this.lots = [];
    this.buildings = [];
    this.props = [];
    this.pickups = [];
    this.parked = [];
    this.garages = [];
    this.venues = [];
    this.taxiStops = [];
    this.places = {};
    // Stunt ramps are on straight, unobstructed approaches. Direction is
    // clockwise from east, in quarter turns, just like traffic headings.
    this.ramps = [
      {x: 625, y: 451, d: 0}, {x: 955, y: 679, d: 2},
      {x: 1280, y: 991, d: 0}, {x: 2185, y: 1219, d: 2},
      {x: 2800, y: 1531, d: 0}, {x: 1200, y: 2285, d: 2},
    ];
    this.riverBanks = [];
    if (geography) for (let x=0;x<=this.width;x++) {
      const hits=[], poly=geography.river;
      for(let k=0;k<poly.length;k++) {
        const a=poly[k],b=poly[(k+1)%poly.length];
        if ((a[0]<=x&&b[0]>x)||(b[0]<=x&&a[0]>x)) {
          const y=a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);
          if(y>1000&&y<this.height) hits.push(y);
        }
      }
      hits.sort((a,b)=>a-b);
      this.riverBanks[x] = hits.length >= 2 ? [hits[0],hits.at(-1)] : null;
    }
    this.blocks = new Map();
    this.rand = City.random(90);

    // Each lot corresponds to the streets surrounding it, not a random map tile.
    const plan = [
      ['shops','shops','park','shops','market','shops','shops','shops','park','park'],
      ['shops','shops','shops','shops','shops','shops','library','shops','shops','park'],
      ['shops','shops','shops','shops','shops','shops','shops','shops','shops','park'],
      ['southern','shops','shops','shops','shops','club','shops','shops','shops','shops'],
      ['shops','motel','shops','garage','shops','pub','cathedral','shops','shops','shops'],
      ['canal','canal','canal','canal','canal','flinders','federation','canal','canal','mcg'],
      ['shops','shops','shops','shops','strip','garage','shops','lot','diner','terminal'],
    ];
    plan.forEach((row, j) => row.forEach((kind, i) => this.makeRealLot(i, j, kind)));
    this.addSurveyBuildings();
    this.pickups = this.pickups.filter(p => !this.inRiver(p.x,p.y,8));
    this.pickups.forEach((p,i)=>p.id=i);
    this.parked = this.parked.filter(p=>!this.inRiver(p.x,p.y,30));
    this.places.market0 = this.places.market0 || this.places.market;
    this.places.motel1 = this.places.motel4;
    this.places.terminal1 = this.places.terminal6;
    this.places.terminal5 = this.places.terminal6;
    this.places.diner5 = this.places.diner6;
    this.places.motel5 = this.places.motel4;
    this.places.arcade3 = this.places.club3;
    this.places.market4 = this.places.market0;
    this.places.club1 = this.places.club3;
    this.places.garage3 = this.places.garage6;
    this.landmarks = this.buildings.filter(b => b.landmark).map(b => ({name: b.name, x: b.x + b.w / 2, y: ['flinders','federation','mcg'].includes(b.style) ? this.ys[5] : b.y + b.h + 25}));
    for (const x of [950, 1570, 1885, 2185, 2800]) this.prop('tramstop', x, this.ys[5] - 63);
    this.xs.forEach((x, i) => this.ys.forEach((y, j) => {
      if (this.hasLight(i, j)) {
        this.prop('signal', x - 60, y - 60, { i, j, axis: 0 });
        this.prop('signal', x + 60, y + 60, { i, j, axis: 1 });
      }
    }));
    // Street furniture should not stand in the river where the surveyed bank
    // cuts through the simplified street grid.
    this.props = this.props.filter(p => {
      if (this.inRiver(p.x, p.y, 5)) return false;
      if (p.kind !== 'signal' || this.bridgeXs.some(x => Math.abs(p.x-x) < 70)) return true;
      const bank = this.riverBanks[Math.max(0, Math.min(this.width, Math.round(p.x)))];
      return !bank || Math.min(Math.abs(p.y-bank[0]), Math.abs(p.y-bank[1])) > 40;
    });
  }

  // Index only static colliders. Moving actors have much smaller local neighbourhoods.
  solid(x, y, w, h) {
    const rect = { x, y, right: x + w, bottom: y + h };
    for (let i = x >> 7; i <= rect.right >> 7; i++) {
      for (let j = y >> 7; j <= rect.bottom >> 7; j++) {
        const k = i + j * 32;
        if (!this.blocks.has(k)) this.blocks.set(k, []);
        this.blocks.get(k).push(rect);
      }
    }
  }

  blocked(x, y, r = 0) {
    const s = this.shore;
    if (x - r < s.left || x + r > s.right || y - r < s.top || y + r > s.bottom) return true;
    if (this.inRiver(x,y,r)) return true;
    for (let i = (x - r) >> 7; i <= (x + r) >> 7; i++) {
      for (let j = (y - r) >> 7; j <= (y + r) >> 7; j++) {
        const walls = this.blocks.get(i + j * 32);
        if (!walls) continue;
        for (const b of walls) {
          if (x + r > b.x && y + r > b.y && x - r < b.right && y - r < b.bottom) return true;
        }
      }
    }
    return false;
  }

  inRiver(x,y,r=0) {
    if (this.bridgeXs.some(v=>Math.abs(x-v)+r<=this.canal.bridge)) return false;
    for(const xx of [x-r,x,x+r]) {
      const bank=this.riverBanks[Math.max(0,Math.min(this.width,Math.round(xx)))];
      if(bank && y+r>bank[0] && y-r<bank[1]) return true;
    }
    return false;
  }

  clearLine(a, b, r) {
    const n = Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) / 12);
    for (let k = 1; k <= n; k++) {
      if (this.blocked(a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n, r)) return false;
    }
    return true;
  }

  prop(kind, x, y, options) {
    if (kind === 'palm') kind = 'tree';
    if (kind === 'palm' || kind === 'tree') this.solid(x - 2, y - 2, 4, 4);
    this.props.push({ kind, x: Math.round(x), y: Math.round(y), seed: Math.floor(this.rand() * 999), ...options });
  }

  pickup(kind, x, y) {
    this.pickups.push({ kind, x, y, id: this.pickups.length });
  }

  building(style, x, base, w, h, name = '') {
    const y = base - h;
    this.buildings.push({ style, x, y, w, h, name, seed: Math.floor(this.rand() * 999) });
    if (['market', 'diner', 'motel'].includes(style)) {
      this.venues.push({ kind: style, x: x + w / 2, y: base + 16, w });
    }
    if (['market', 'diner', 'motel', 'club', 'arcade', 'terminal'].includes(style)) {
      const name = style === 'club' ? 'the laneway club' : `the ${style}`;
      this.taxiStops.push({ name, x: x + w / 2, y: base + 26 });
    }
    this.solid(x + 1, y + 1, w - 2, h - 4);
  }

  makeRealLot(i, j, kind) {
    const x = this.xs[i] + this.road, y = this.ys[j] + this.road;
    const right = this.xs[i + 1] - this.road, bottom = this.ys[j + 1] - this.road;
    const w = right - x, h = bottom - y, cx = (x + right) / 2, cy = (y + bottom) / 2;
    this.lots.push({ kind: j === 5 ? 'canal' : kind, x, y, w, h, i, j });
    if (j === 5) {
      // A station and Fed Square fit on the short bank between Flinders St and the Yarra.
      if (kind === 'flinders' || kind === 'federation' || kind === 'mcg') {
        const size = kind === 'flinders' ? [194, 105, 'Flinders Street Station'] : kind === 'federation' ? [192, 90, 'Federation Square'] : [194, 105, 'Melbourne Cricket Ground'];
        const bank = this.riverBanks[Math.round(cx)];
        this.building(kind, cx - size[0] / 2, bank ? bank[0] - 5 : 1695, size[0], size[1], size[2]);
        this.buildings.at(-1).landmark = true;
        this.taxiStops.push({ name: size[2], x: cx, y: this.ys[5] + 25 });
      }
      return;
    }
    const base = bottom - 34;
    const specs = {
      southern: [190, 110, 'Southern Cross Station'], library: [190, 94, 'State Library Victoria'],
      pub: [172, 97, 'Young and Jackson'], cathedral: [120, 121, 'St Pauls Cathedral'],
      market: [190, 100, 'Queen Victoria Market'], mcg: [190, 125, 'Melbourne Cricket Ground'],
    };
    if (specs[kind]) {
      const [bw, bh, name] = specs[kind];
      this.building(kind === 'market' ? 'market' : kind, cx - bw / 2, base, bw, bh, name);
      const b = this.buildings.at(-1); b.landmark = true;
      if (kind === 'market') b.art = 'market-hall';
      this.places[kind + j] = {x: cx, y: bottom + 11};
      if (kind !== 'market') this.taxiStops.push({name, x: cx, y: base + 26});
    } else if (kind === 'park') {
      for (const [dx,dy] of [[-62,-25],[65,-25],[-62,30],[65,30]]) this.prop('tree', cx+dx, cy+dy);
      this.prop('bench', cx, cy+38);
      this.pickup('health', cx, cy+10);
    } else if (kind === 'lot') {
      this.parked.push({id:'jackal', x:cx, y:cy, a:0, model:'muscle', paint:'gold'});
      this.places.lot = {x:cx,y:cy};
    } else if (kind === 'strip') {
      this.building('diner', cx-90, base, 180, 100);
      this.buildings.at(-1).art = 'terrace';
      this.spawn = {x:cx-50,y:bottom-13};
      this.prop('hydrant', cx + 36, bottom + 2);
      this.parked.push({id:'comet', x:cx-19, y:bottom+13,a:0,model:'sport',paint:'red'});
      this.places.strip = {x:cx,y:bottom+11};
    } else if (['garage','club','motel','diner','terminal'].includes(kind)) {
      const [bw,bh] = {garage:[180,100],club:[180,105],motel:[190,105],diner:[180,100],terminal:[190,100]}[kind];
      this.building(kind,cx-bw/2,base,bw,bh);
      this.places[kind+j] = {x:cx,y:bottom+11};
      if(kind==='garage') this.garages.push({x:cx,y:bottom-6});
    } else {
      // Survey footprints are inserted after all lots have been laid out.
    }
    this.prop('lamp', x+18,bottom-6);
    this.prop('tree', right-14,bottom-12);
    this.prop('bin',x+10,y+20);
    if (!['park','lot'].includes(kind)) this.pickup('cash',x+5,bottom-12);
    if (kind !== 'strip' && kind !== 'lot') this.parked.push({x:x+65,y:bottom+13,a:Math.PI,model:(i+j)%3?'sedan':'taxi'});
  }

  addSurveyBuildings() {
    if (!geography) return;
    const shops = this.lots.filter(l => l.kind === 'shops');
    const counts = new Map();
    for (const feature of geography.footprints) {
      const xs=feature.p.map(p=>p[0]), ys=feature.p.map(p=>p[1]);
      const x=Math.floor(Math.min(...xs)), y=Math.floor(Math.min(...ys));
      const w=Math.ceil(Math.max(...xs))-x, h=Math.ceil(Math.max(...ys))-y;
      // Clip to interiors of ordinary blocks. Special buildings, footpaths,
      // the Yarra and playable mission areas retain their authored geometry.
      const lot=shops.find(l=>x>=l.x+8 && y>=l.y+8 && x+w<=l.x+l.w-8 && y+h<=l.y+l.h-8);
      if (!lot || w<8 || h<8 || this.inRiver(x+w/2,y+h/2,Math.max(w,h)/2)) continue;
      counts.set(lot, (counts.get(lot) || 0) + 1);
      // Bounding boxes approximate a survey polygon for collision. Never let
      // that approximation close a mapped laneway.
      const crossesLane=geography.lanes.some(l=>l.p.some(([lx,ly],i)=>{
        if(!i) return false;
        const [ax,ay]=l.p[i-1], steps=Math.ceil(Math.hypot(lx-ax,ly-ay)/10);
        for(let k=0;k<=steps;k++) {const xx=ax+(lx-ax)*k/steps,yy=ay+(ly-ay)*k/steps;
          if(xx>x-12 && xx<x+w+12 && yy>y-12 && yy<y+h+12) return true;}
        return false;
      }));
      if(crossesLane) continue;
      if (this.pickups.some(p=>p.x>x-8&&p.x<x+w+8&&p.y>y-8&&p.y<y+h+8)) continue;
      const b={style:'survey',x,y,w,h,points:feature.p, height:feature.h, seed:Math.floor(this.rand()*999)};
      this.buildings.push(b); this.solid(x+1,y+1,w-2,h-2);
    }
    // The source is cropped. Fill gaps with the original artwork rather than
    // pretending that unmapped blocks have been surveyed.
    for(const l of shops) if (!counts.get(l)) {
      this.building('shops',l.x+13,l.y+l.h-34,l.w-26,105,'COFFEE');
    }
  }

  district({ x, y }) {
    const bank=this.riverBanks[Math.max(0,Math.min(this.width,Math.round(x)))];
    if (bank && y > bank[0] && y < bank[1]) return 'Yarra River';
    if (bank && y > bank[1]) return x < this.xs[1] ? 'South Wharf' : 'Southbank';
    if (x < this.xs[1]) return 'Docklands';
    if (x > this.xs[9]) return 'East Melbourne';
    if (y < this.ys[1]) return x > this.xs[6] ? 'Carlton' : 'Queen Victoria Market';
    return 'Melbourne CBD';
  }

  streetName(p) {
    const nearest = a => a.reduce((best,v,i) => Math.abs(v-(a===this.xs?p.x:p.y)) < best.d ? {i,d:Math.abs(v-(a===this.xs?p.x:p.y))} : best, {i:0,d:Infinity});
    const x=nearest(this.xs), y=nearest(this.ys);
    let best=Math.min(x.d,y.d), label=x.d < y.d ? this.verticalNames[x.i] : this.horizontalNames[y.i];
    if (geography && best>16) for (const lane of geography.lanes) for(let i=1;i<lane.p.length;i++) {
      const a=lane.p[i-1],b=lane.p[i],dx=b[0]-a[0],dy=b[1]-a[1],len=dx*dx+dy*dy;
      const t=len ? Math.max(0,Math.min(1,((p.x-a[0])*dx+(p.y-a[1])*dy)/len)) : 0;
      const d=Math.hypot(p.x-a[0]-t*dx,p.y-a[1]-t*dy);
      if(d<best && d<15){best=d;label=lane.name.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());}
    }
    return label;
  }

  edgeAllowed(i, j, ni, nj) {
    if (this.xs[ni] === undefined || this.ys[nj] === undefined) return false;
    const x=this.xs[i], y=this.ys[j], xx=this.xs[ni], yy=this.ys[nj];
    const steps=Math.ceil(Math.hypot(xx-x,yy-y)/20);
    for(let k=0;k<=steps;k++) if(this.inRiver(x+(xx-x)*k/steps,y+(yy-y)*k/steps,14)) return false;
    return true;
  }

  hasLight(i, j) {
    return i > 0 && j > 0 && i < this.xs.length - 1 && j < this.ys.length - 1;
  }

  green(i, j, axis, time) {
    return !this.hasLight(i, j) || Math.floor((time + i * 2 + j) / 5) % 2 === axis;
  }

  // Project onto a street, then route via either end of the segment. All intersections
  // connect, including the bridges, so shortest travel between nodes is Manhattan distance.
  project(p) {
    // Project only onto usable street segments. A segment can stop at the
    // real river even when its straightened grid coordinates look connected.
    const candidates=[];
    const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    for(let j=0;j<this.ys.length;j++) for(let i=0;i<this.xs.length;i++) {
      for(const [di,dj] of [[1,0],[0,1]]) {
        const ni=i+di,nj=j+dj;
        if(!this.edgeAllowed(i,j,ni,nj)) continue;
        const a={x:this.xs[i],y:this.ys[j]},b={x:this.xs[ni],y:this.ys[nj]};
        const point=di ? {x:clamp(p.x,a.x,b.x),y:a.y} : {x:a.x,y:clamp(p.y,a.y,b.y)};
        if(this.blocked(point.x,point.y,8)) continue;
        candidates.push({point,ends:[a,b],vertical:!!dj,distance:Math.hypot(p.x-point.x,p.y-point.y)});
      }
    }
    candidates.sort((a,b)=>a.distance-b.distance);
    return candidates.find(c=>this.clearLine(p,c.point,5)) || candidates[0];
  }

  snapToStreet(p) {
    const clamp = (v,lo,hi) => Math.max(lo, Math.min(hi,v));
    const candidates = [];
    for (const x of this.xs) candidates.push({x,y:clamp(p.y,this.ys[0],this.ys.at(-1))});
    for (const y of this.ys) candidates.push({x:clamp(p.x,this.xs[0],this.xs.at(-1)),y});
    for (const x of this.xs) for (const y of this.ys) candidates.push({x,y});
    return candidates.filter(q=>!this.blocked(q.x,q.y,8)).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];
  }

  route(from, to) {
    const a=this.project(from), b=this.project(to);
    const dist=(p,q)=>Math.abs(p.x-q.x)+Math.abs(p.y-q.y);
    const same=(a.point.x===b.point.x && (a.vertical||b.vertical)) || (a.point.y===b.point.y && (!a.vertical||!b.vertical));
    if (same && this.clearLine(a.point,b.point,8)) return [from,a.point,b.point,to].filter((p,i,arr)=>!i||dist(p,arr[i-1])>.01);
    let best=null, cost=Infinity;
    for(const start of a.ends) for(const end of b.ends) {
      const si=this.xs.indexOf(start.x), sj=this.ys.indexOf(start.y), ei=this.xs.indexOf(end.x), ej=this.ys.indexOf(end.y);
      if(si<0||sj<0||ei<0||ej<0 || !this.clearLine(a.point,start,8) || !this.clearLine(b.point,end,8)) continue;
      const queue=[{i:si,j:sj,d:0,path:[start]}], seen=new Map();
      while(queue.length){
        queue.sort((u,v)=>u.d-v.d); const cur=queue.shift(), key=cur.i+','+cur.j;
        if(seen.has(key))continue; seen.set(key,cur.d);
        if(cur.i===ei&&cur.j===ej){const c=dist(a.point,start)+cur.d+dist(end,b.point);if(c<cost){cost=c;best=cur.path;}break;}
        for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){
          const ni=cur.i+di,nj=cur.j+dj;if(!this.edgeAllowed(cur.i,cur.j,ni,nj))continue;
          const point={x:this.xs[ni],y:this.ys[nj]};
          queue.push({i:ni,j:nj,d:cur.d+dist(cur.path.at(-1),point),path:[...cur.path,point]});
        }
      }
    }
    const path=[from,a.point,...(best||[]),b.point,to];
    return path.filter((p,i)=>i===0||dist(p,path[i-1])>.01);
  }

}

if (typeof module !== 'undefined') module.exports = City;
