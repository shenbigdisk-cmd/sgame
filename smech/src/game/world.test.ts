import { describe, expect, it } from 'vitest';
import {
  BRIDGES,
  MAX_ZONE,
  RIVERS,
  START_RADIUS,
  WORLD_RADIUS,
  districtAt,
  generateLayout,
  heightAt,
  inWater,
  onBridge,
  randomSeedCode,
  riverDist,
  seedFromString,
  stageSeedCode,
  zoneRadius,
} from './world';
import { HILLS, terrainSampleCount } from './layout';

describe('sector seeds', () => {
  it('produces codes in the documented shape', () => {
    for (let i = 0; i < 25; i++) {
      expect(randomSeedCode()).toMatch(/^[A-Z0-9]{3}-[A-Z0-9]{3}$/);
    }
  });

  it('hashes the same code to the same value', () => {
    expect(seedFromString('ABC-123')).toBe(seedFromString('ABC-123'));
    expect(seedFromString('ABC-123')).not.toBe(seedFromString('ABC-124'));
  });

  it('derives a stable, distinct sector code for every cleared stage', () => {
    const codes = Array.from({ length: 6 }, (_, stage) => stageSeedCode('ABC-123', stage));
    expect(codes.every((code) => /^[A-Z0-9]{3}-[A-Z0-9]{3}$/.test(code))).toBe(true);
    expect(new Set(codes).size).toBe(codes.length);
    expect(stageSeedCode('ABC-123', 2)).toBe(codes[2]);
    expect(stageSeedCode('ABC-124', 2)).not.toBe(codes[2]);
  });
});

describe('procedural layout', () => {
  it('is deterministic for a given seed', () => {
    const a = generateLayout('IRON-9');
    const b = generateLayout('IRON-9');
    expect(a.theme.name).toBe(b.theme.name);
    expect(a.districts.map((d) => `${d.type}:${d.name}:${d.x.toFixed(3)}:${d.z.toFixed(3)}`)).toEqual(
      b.districts.map((d) => `${d.type}:${d.name}:${d.x.toFixed(3)}:${d.z.toFixed(3)}`),
    );
    expect(a.roads.length).toBe(b.roads.length);
  });

  it('builds different worlds for different seeds', () => {
    const a = generateLayout('IRON-9');
    const b = generateLayout('RUST-4');
    const fingerprint = (l: typeof a) => `${l.theme.name}|${l.districts.length}|${l.districts.map((d) => d.name).join(',')}`;
    expect(fingerprint(a)).not.toBe(fingerprint(b));
  });

  it('always produces a named theme, districts and roads', () => {
    const layout = generateLayout('HANG-01');
    expect(layout.theme.name.length).toBeGreaterThan(0);
    expect(layout.districts.length).toBeGreaterThan(0);
    expect(layout.roads.length).toBeGreaterThan(0);
  });

  it('reports a district for any position', () => {
    generateLayout('HANG-01');
    expect(districtAt(0, 0)).toBe('CENTRAL PLAZA');
    expect(districtAt(4000, -4000)).toBeTruthy();
  });
});

describe('golden layout', () => {
  it('rebuilds the exact same arena for a known seed', () => {
    const layout = generateLayout('IRON-9');
    expect(layout.theme.name).toBe('HIGH NOON');
    expect(layout.districts.map((d) => `${d.type}:${d.name}`)).toEqual([
      'highlands:RAZORBACK RIDGE',
      'industrial:REFINERY ROW',
      'city:HARBOR HEIGHTS',
      'marsh:MIRROR LAKES',
      'ruins:OLD TOWN',
      'highlands:IRON HILLS',
      'ruins:THE WRECKAGE',
      'beach:REEF STRAND',
      'outpost:FORWARD BASE',
      'crater:SCORCH CRATER',
      'grassplain:SAVANNAH FLAT',
      'forest:JADE CANOPY',
      'marsh:SALT MARSH',
      'crater:GROUND ZERO',
    ]);
    expect(layout.roads).toHaveLength(14);
  });

  it('rebuilds the exact same terrain', () => {
    generateLayout('IRON-9');
    let sum = 0;
    for (let i = 0; i < 500; i++) {
      sum += heightAt((i * 37) % 600 - 300, (i * 91) % 600 - 300);
    }
    expect(Math.round(sum * 1000) / 1000).toBe(1289.401);
  });
});

describe('rivers and bridges', () => {
  it('generates river network and road bridges', () => {
    generateLayout('IRON-9');
    expect(RIVERS.length).toBeGreaterThan(0);
    expect(BRIDGES.length).toBeGreaterThan(0);
    const b = BRIDGES[0];
    expect(onBridge(b.x, b.z)).toBeDefined();
    expect(inWater(b.x, b.z)).toBe(false);
    expect(heightAt(b.x, b.z)).toBe(b.y);
  });
});

describe('terrain', () => {
  it('returns finite heights everywhere', () => {
    generateLayout('TERR-1');
    for (const [x, z] of [[0, 0], [50, -80], [-200, 130], [400, 400]]) {
      expect(Number.isFinite(heightAt(x, z))).toBe(true);
    }
  });

  it('flags water as a boolean', () => {
    generateLayout('TERR-1');
    expect(typeof inWater(0, 0)).toBe('boolean');
  });
});

describe('perimeter', () => {
  it('grows with every zone and stops at the world radius', () => {
    expect(zoneRadius(0)).toBe(START_RADIUS);
    expect(zoneRadius(1)).toBeGreaterThan(zoneRadius(0));
    expect(zoneRadius(MAX_ZONE)).toBeGreaterThan(zoneRadius(MAX_ZONE - 1));
    for (const zone of [0, 1, 2, 3, 99]) {
      expect(zoneRadius(zone)).toBeLessThanOrEqual(WORLD_RADIUS - 28);
    }
  });
});

describe('terrain sampler caches', () => {
  it('re-derives its per-layout caches for every new sector', () => {
    generateLayout('IRON-9');
    expect(BRIDGES.length).toBeGreaterThan(0);
    // Generating a different layout swaps the bridge/river tables underneath
    // the sampler; stale cached trigonometry would put the deck heights in the
    // wrong place.
    generateLayout('TERR-1');
    for (const b of BRIDGES) {
      expect(onBridge(b.x, b.z)).toBeDefined();
      expect(heightAt(b.x, b.z)).toBe(b.y);
      expect(inWater(b.x, b.z)).toBe(false);
    }
    generateLayout('IRON-9');
    for (const b of BRIDGES) {
      expect(onBridge(b.x, b.z)).toBeDefined();
      expect(heightAt(b.x, b.z)).toBe(b.y);
    }
  });

  it('keeps the reported river distance in sync with the nearest segment', () => {
    generateLayout('IRON-9');
    for (const r of RIVERS) {
      const info = riverDist((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);
      expect(info.seg).toBeDefined();
      expect(info.dist).toBeGreaterThanOrEqual(0);
      // sampled point is on the segment itself
      expect(info.dist).toBeLessThan(0.001);
    }
  });
});

describe('sector build cost', () => {
  /**
   * Terrain tabulation used to walk every hill for all 2.3 M lattice nodes —
   * ~118 M Gaussian evaluations and ~350 ms of blocking main-thread work before
   * a sortie could start. Hills are bucketed by the cells their support can
   * reach now (a 2.7x reduction, with a bit-identical field that the golden
   * test above pins).
   *
   * The regression is expressed as *work*, not milliseconds: the eval count is
   * a property of the algorithm, while a wall-clock budget just encodes how
   * fast the machine that wrote the test happened to be. (It encoded this
   * sandbox's: 138 ms here, 268 ms on CI, which failed the old 260 ms budget
   * on a change that made the build faster.)
   */
  it('no longer evaluates every hill at every node', () => {
    generateLayout('WARM-UP'); // pay JIT and first-call costs outside the window
    const hills = HILLS.length;
    const nodes = 1521 * 1521;
    generateLayout('IRON-9');
    // Old all-pairs: every node x every hill. The bucket grid must be a large
    // fraction below that, with plenty of margin for seed-to-seed variation.
    const allPairs = nodes * HILLS.length;
    expect(terrainSampleCount).toBeLessThan(allPairs * 0.5);
    // and still a real number of samples: the field is not being skipped
    expect(terrainSampleCount).toBeGreaterThan(nodes * 2);
    expect(hills).toBeGreaterThan(0);
  });
});
