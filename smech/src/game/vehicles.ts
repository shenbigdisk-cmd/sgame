import type { VehicleType, WeaponId } from './types';

/** The four cockpit sockets a weapon can be fired from. */
export type WeaponSocket = 'primary' | 'secondary' | 'specialQ' | 'specialE';

/** Kilojoules consumed by one activation of each socket. */
export type PowerCosts = Record<WeaponSocket, number>;

/** The four cockpit weapon sockets; a stripped socket is null. */
export type VehicleLoadout = Record<'primary' | 'secondary' | 'abilityQ' | 'abilityE', WeaponId | null>;

export interface VehicleConfig {
  name: string;
  shortName: string;
  role: string;
  epithet: string;
  description: string;
  backstory: string;
  style: string;
  accent: string;
  armorColor: number;
  loadout: VehicleLoadout;
  maxHp: number;
  shield: number;
  maxSpeed: number;
  accel: number;
  turnRate: number;
  /** dry mass of the chassis in tonnes */
  mass: number;
  /** stored energy in kilojoules */
  powerCapacity: number;
  /** recharge rate in kilojoules per second */
  powerOutput: number;
  /** sustained draw of the factory loadout in kilojoules per second */
  powerDraw: number;
  /**
   * Kilojoules drawn per activation, per socket.
   *
   * Each socket has its own cost, so mounting two guns that happen to fire
   * the same round still costs what each gun actually burns.
   */
  powerCost: PowerCosts;
  camHeight: number;
  radius: number;
  /** Trigger-weapon travel limits, in metres from the muzzle (beams from the sight). */
  primaryRange: number;
  secondaryRange: number;
  /** Fraction of movement-induced spread absorbed by each projectile weapon. */
  primaryStability: number;
  secondaryStability: number;
  /** Additional stabilization supplied by the drive. */
  driveStability: number;
  /** secondary cannon: shell damage, cycle time, muzzle speed, blast radius */
  cannonDamage: number;
  cannonReload: number;
  shellSpeed: number;
  splash: number;
  /** primary bullet gun: hit points, cycle time, heat per shot */
  mgDamage: number;
  mgInterval: number;
  mgHeatPerShot: number;
  /** primary scattergun: its own shell profile, separate from the cannons */
  scatterDamage: number;
  scatterReload: number;
  scatterSpeed: number;
  scatterSplash: number;
  scatterSpread: number;
  /** secondary beam weapons: damage and cycle time per tick */
  flameDamage: number;
  cryoDamage: number;
  cryoSlowTime: number;
  beamInterval: number;
  /** cryo grenade: blast damage and canister cycle */
  cryoGrenadeDamage: number;
  cryoGrenadeReload: number;
  /** EMP disruptor: direct damage and seconds between pulses. */
  empDamage: number;
  empReload: number;
}

/** Resolve a weapon id to the socket that actually fires it. */
export function socketForWeapon(weapon: WeaponId, loadout: VehicleLoadout): WeaponSocket | null {
  if (weapon === loadout.primary) return 'primary';
  if (weapon === loadout.secondary) return 'secondary';
  if (weapon === loadout.abilityQ) return 'specialQ';
  if (weapon === loadout.abilityE) return 'specialE';
  return null;
}

export const VEHICLE_ORDER: VehicleType[] = ['warden', 'pyre', 'glacier', 'gundam', 'type61', 'stryker'];

export const VEHICLES: Record<VehicleType, VehicleConfig> = {
  warden: {
    name: 'WARDEN-9 "OATHKEEPER"',
    shortName: 'WARDEN',
    role: 'BALANCED VETERAN',
    epithet: 'THE OATHKEEPER',
    description: 'Twin autocannons, honest cannons, and a loyal sentry. The honest all-rounder.',
    backstory:
      'Sergeant Ilsa Renn forfeited a palace-guard commission to buy her family out of debt — the price was ten bouts in the pits. Forty bouts later she has never left the sand. The crowd respects her because she never fights dirty: rotary guns, straight cannons, and a sentry turret she maintains herself between rounds.',
    style: 'Hold the middle ground. Shred at mid range, plant the sentry to cover a flank, and finish with missiles.',
    accent: '#8fdbe1',
    armorColor: 0x526271,
    loadout: { primary: 'autocannon', secondary: 'cannon', abilityQ: 'missiles', abilityE: 'turret' },
    maxHp: 150,
    shield: 80,
    maxSpeed: 19,
    accel: 16,
    turnRate: 1.8,
    mass: 9.4,
    powerCapacity: 90,
    powerOutput: 26,
    powerDraw: 25.7,
    powerCost: { primary: 0.9, secondary: 11, specialQ: 16, specialE: 12 },
    camHeight: 4,
    radius: 2.4,
    primaryRange: 125,
    secondaryRange: 170,
    primaryStability: 0.3,
    secondaryStability: 0.35,
    driveStability: 0,
    cannonDamage: 40,
    cannonReload: 1.35,
    shellSpeed: 150,
    splash: 4.5,
    mgDamage: 5,
    mgInterval: 0.09,
    mgHeatPerShot: 0.024,
    scatterDamage: 11,
    scatterReload: 1.05,
    scatterSpeed: 175,
    scatterSplash: 1.4,
    scatterSpread: 0.085,
    flameDamage: 5.4,
    cryoDamage: 3.8,
    cryoSlowTime: 2.4,
    beamInterval: 0.12,
    cryoGrenadeDamage: 26,
    cryoGrenadeReload: 2.8,
    empDamage: 12,
    empReload: 3.2,
  },
  pyre: {
    name: 'PYRE-12 "CROWD-EATER"',
    shortName: 'PYRE',
    role: 'FIRE BRAWLER',
    epithet: 'THE CROWD-EATER',
    description: 'A close-quarters brawler: scattergun, flamethrower, proximity mines, and Skyfall orbital gun.',
    backstory:
      'Nobody knows his real name — the foundry worker who walked into the pits with a welding rig and walked out a legend. PYRE fights for spectacle, not score: the louder the crowd, the hotter he burns. He seeds the sand with mines, calls down a Skyfall orbital barrage, and refuses to let anyone walk away clean.',
    style: 'Close the gap. Scorch them at point blank, seed the sand with mines, and aim Skyfall at a crowd.',
    accent: '#e8915a',
    armorColor: 0x7a4a33,
    loadout: { primary: 'scatter', secondary: 'flame', abilityQ: 'mines', abilityE: 'orbital' },
    maxHp: 185,
    shield: 70,
    maxSpeed: 16.5,
    accel: 14,
    turnRate: 1.6,
    mass: 10.8,
    powerCapacity: 140,
    powerOutput: 38,
    powerDraw: 35.3,
    powerCost: { primary: 6, secondary: 2.4, specialQ: 8, specialE: 30 },
    camHeight: 4.4,
    radius: 2.6,
    primaryRange: 65,
    secondaryRange: 30,
    primaryStability: 0.25,
    secondaryStability: 0,
    driveStability: 0,
    cannonDamage: 40,
    cannonReload: 1.35,
    shellSpeed: 150,
    splash: 4.5,
    mgDamage: 5,
    mgInterval: 0.09,
    mgHeatPerShot: 0.03,
    scatterDamage: 11,
    scatterReload: 1.05,
    scatterSpeed: 175,
    scatterSplash: 1.4,
    scatterSpread: 0.085,
    flameDamage: 5.4,
    cryoDamage: 3.8,
    cryoSlowTime: 2.4,
    beamInterval: 0.12,
    cryoGrenadeDamage: 26,
    cryoGrenadeReload: 2.8,
    empDamage: 12,
    empReload: 3.2,
  },
  glacier: {
    name: 'GLACIER-7 "THE EXILE"',
    shortName: 'GLACIER',
    role: 'CRYO DUELIST',
    epithet: 'THE EXILE',
    description: 'A sniper duelist: precision coil repeater, cryo grenade launcher, a lightning railgun, and escape smoke.',
    backstory:
      'Lady Vey of House Meridian was exiled after a duel that ended one second too late. She brought her house dueling rig to the pits and never looked back. GLACIER does not brawl. She picks a lane, freezes the first thing that rushes her with a cryo grenade, and vanishes in smoke. The crowd is quiet when she fights. That is how you know she is winning.',
    style: 'Hold long sightlines. Lob cryo grenades at anyone closing in, railgun priority targets, and smoke out when they get too close.',
    accent: '#a8d8f0',
    armorColor: 0x4a5e6e,
    loadout: { primary: 'coil', secondary: 'cryoball', abilityQ: 'rail', abilityE: 'smoke' },
    maxHp: 120,
    shield: 95,
    maxSpeed: 21,
    accel: 18,
    turnRate: 2.0,
    mass: 8.6,
    powerCapacity: 210,
    powerOutput: 58,
    powerDraw: 56.4,
    powerCost: { primary: 1.2, secondary: 4, specialQ: 55, specialE: 10 },
    camHeight: 4.2,
    radius: 2.3,
    primaryRange: 185,
    secondaryRange: 55,
    primaryStability: 0.6,
    secondaryStability: 0,
    driveStability: 0,
    cannonDamage: 40,
    cannonReload: 1.35,
    shellSpeed: 150,
    splash: 4.5,
    mgDamage: 4.5,
    mgInterval: 0.105,
    mgHeatPerShot: 0.024,
    scatterDamage: 11,
    scatterReload: 1.05,
    scatterSpeed: 175,
    scatterSplash: 1.4,
    scatterSpread: 0.085,
    flameDamage: 5.4,
    cryoDamage: 3.8,
    cryoSlowTime: 2.4,
    beamInterval: 0.12,
    cryoGrenadeDamage: 26,
    cryoGrenadeReload: 2.8,
    empDamage: 12,
    empReload: 3.2,
  },
  gundam: {
    name: 'RX-78 "VANGUARD"',
    shortName: 'RX-78',
    role: 'MOBILE SUIT',
    epithet: 'THE WHITE DEVIL',
    description: 'High-mobility humanoid Mobile Suit: XBR Beam Rifle, Federation Star Shield cannon, Longbow railgun, and Overdrive verniers.',
    backstory:
      'Recovered from an orbital Federation colony hangar, the RX-78 Vanguard is a true 18-metre Luna-Titanium Mobile Suit. Its field-motor joints, Minovsky fusion core, and iconic V-fin sensor crest let a skilled pilot dance around tank formations while punching clean beam shots through heavy plating.',
    style: 'Stay mobile in 3rd-person or cockpit view. Snap beam-rifle shots on the move, block and counter with the Star Shield cannon, and ignite Overdrive verniers to dominate sightlines.',
    accent: '#ffd24c',
    armorColor: 0xeef3f8,
    loadout: { primary: 'coil', secondary: 'cannon', abilityQ: 'missiles', abilityE: 'beamcannon' },
    maxHp: 160,
    shield: 110,
    maxSpeed: 20.5,
    accel: 18.5,
    turnRate: 2.1,
    mass: 8.9,
    powerCapacity: 220,
    powerOutput: 60,
    powerDraw: 38.7,
    powerCost: { primary: 1.6, secondary: 13, specialQ: 55, specialE: 45 },
    camHeight: 4.5,
    radius: 2.35,
    primaryRange: 205,
    secondaryRange: 180,
    primaryStability: 0.72,
    secondaryStability: 0.65,
    driveStability: 0.18,
    cannonDamage: 43,
    cannonReload: 1.4,
    shellSpeed: 165,
    splash: 4.8,
    mgDamage: 4.8,
    mgInterval: 0.12,
    mgHeatPerShot: 0.026,
    scatterDamage: 11,
    scatterReload: 1.05,
    scatterSpeed: 175,
    scatterSplash: 1.4,
    scatterSpread: 0.085,
    flameDamage: 5.4,
    cryoDamage: 3.8,
    cryoSlowTime: 2.4,
    beamInterval: 0.12,
    cryoGrenadeDamage: 26,
    cryoGrenadeReload: 2.8,
    empDamage: 12,
    empReload: 3.2,
  },
  type61: {
    name: 'M61A5 "VALKYRIE"',
    shortName: 'M61A5',
    role: 'HEAVY SIEGE TANK',
    epithet: 'THE IRON ANVIL',
    description: 'Twin-155mm tracked Main Battle Tank: coaxial 30mm vulcan, twin smoothbore siege cannons, incendiary mortars, and IR smoke.',
    backstory:
      'Designed as an anti-Mobile Suit heavy armor spearhead, the M61A5 Valkyrie trades bipedal height for sloped Kontakt ERA reactive armor, wide caterpillar tracks, and a low-profile bustle turret mounting twin 155mm smoothbore cannons.',
    style: 'Anchor sightlines with zero recoil drift on heavy tracks. Hammer armored columns with twin 155mm shells, drop mortar barrages behind berms, and pop IR smoke when flanked.',
    accent: '#e2a94b',
    armorColor: 0x626b54,
    loadout: { primary: 'autocannon', secondary: 'cannon', abilityQ: 'mortar', abilityE: 'smoke' },
    maxHp: 265,
    shield: 85,
    maxSpeed: 14.2,
    accel: 12.0,
    turnRate: 1.55,
    mass: 13.6,
    powerCapacity: 205,
    powerOutput: 52,
    powerDraw: 31.5,
    powerCost: { primary: 1.1, secondary: 16, specialQ: 24, specialE: 10 },
    camHeight: 3.4,
    radius: 3.1,
    primaryRange: 150,
    secondaryRange: 215,
    primaryStability: 0.78,
    secondaryStability: 0.85,
    driveStability: 0.28,
    cannonDamage: 45,
    cannonReload: 1.55,
    shellSpeed: 185,
    splash: 5.4,
    mgDamage: 5.2,
    mgInterval: 0.092,
    mgHeatPerShot: 0.026,
    scatterDamage: 11,
    scatterReload: 1.05,
    scatterSpeed: 175,
    scatterSplash: 1.4,
    scatterSpread: 0.085,
    flameDamage: 5.4,
    cryoDamage: 3.8,
    cryoSlowTime: 2.4,
    beamInterval: 0.12,
    cryoGrenadeDamage: 26,
    cryoGrenadeReload: 2.8,
    empDamage: 12,
    empReload: 3.2,
  },
  stryker: {
    name: 'LAV-88 "STRYKER"',
    shortName: 'STRYKER',
    role: '6X6 STRIKE IFV',
    epithet: 'THE OUTRIDER',
    description: 'High-speed 6x6 wheeled armored fighting vehicle: 35mm rail-bushmaster, ATGM EMP disruptor pod, homing missiles, and sentry.',
    backstory:
      'Built on an all-terrain 6x6 independent wishbone chassis with mine-resistant V-hull plating, the LAV-88 Stryker races across salt flats at 80 km/h while its unmanned remote turret locks targets on the move.',
    style: 'Never stop rolling. Circle-strafe heavy walkers at full throttle, stun priority threats with the turret disruptor pod, and deploy sentry & missile crossfires.',
    accent: '#4de2c2',
    armorColor: 0x4c5d67,
    loadout: { primary: 'coil', secondary: 'emp', abilityQ: 'missiles', abilityE: 'turret' },
    maxHp: 135,
    shield: 105,
    maxSpeed: 24.5,
    accel: 21.5,
    turnRate: 2.35,
    mass: 7.4,
    powerCapacity: 185,
    powerOutput: 48,
    powerDraw: 29.2,
    powerCost: { primary: 1.3, secondary: 22, specialQ: 16, specialE: 12 },
    camHeight: 3.3,
    radius: 2.6,
    primaryRange: 195,
    secondaryRange: 120,
    primaryStability: 0.74,
    secondaryStability: 0.68,
    driveStability: 0.2,
    cannonDamage: 40,
    cannonReload: 1.35,
    shellSpeed: 150,
    splash: 4.5,
    mgDamage: 4.7,
    mgInterval: 0.105,
    mgHeatPerShot: 0.025,
    scatterDamage: 11,
    scatterReload: 1.05,
    scatterSpeed: 175,
    scatterSplash: 1.4,
    scatterSpread: 0.085,
    flameDamage: 5.4,
    cryoDamage: 3.8,
    cryoSlowTime: 2.4,
    beamInterval: 0.12,
    cryoGrenadeDamage: 26,
    cryoGrenadeReload: 2.8,
    empDamage: 13,
    empReload: 3.1,
  },
};

export const WEAPON_INFO: Record<
  WeaponId,
  { name: string; short: string; description: string; cooldown: number; icon: string; key: string }
> = {
  autocannon: { name: 'ROTARY AUTOCANNONS', short: 'AUTOCANNONS', description: 'Twin rapid-fire guns. Reliable at mid range.', cooldown: 0, icon: 'autocannon', key: 'LMB' },
  cannon: { name: 'TWIN 60MM CANNONS', short: '60MM CANNONS', description: 'Honest high-explosive shells.', cooldown: 0.9, icon: 'cannon', key: 'RMB' },
  scatter: { name: 'SCRAP SCATTERGUN', short: 'SCATTERGUN', description: 'Six barrels of close-range persuasion.', cooldown: 1.05, icon: 'scatter', key: 'LMB' },
  coil: { name: 'COIL REPEATER', short: 'COIL REPEATER', description: 'Hypervelocity needles. Precise and punishing.', cooldown: 0, icon: 'coil', key: 'LMB' },
  flame: { name: "DRAGON'S BREATH", short: 'FLAMETHROWER', description: 'A cone of liquid fire. Sets mechs ablaze.', cooldown: 0, icon: 'flame', key: 'RMB' },
  cryo: { name: 'CRYO LANCE', short: 'CRYO LANCE', description: 'A freezing lance that locks a target in frost.', cooldown: 3.5, icon: 'cryo', key: 'RMB' },
  cryoball: { name: 'CRYO GRENADE', short: 'CRYO GRENADE', description: 'Lobbed ice charge that freezes everything in the blast.', cooldown: 2.8, icon: 'cryoball', key: 'RMB' },
  emp: { name: 'VOLT EMP DISRUPTOR', short: 'EMP GUN', description: 'A low-damage pulse that briefly disables an enemy; targets resist repeat EMP hits.', cooldown: 3.2, icon: 'bolt', key: 'RMB' },
  cinder: { name: 'CINDER CANISTER', short: 'CINDER POD', description: 'Lob a fire canister that bursts on impact and burns the ground for 6 seconds.', cooldown: 7, icon: 'flame', key: 'Q' },
  orbital: { name: 'SKYFALL ORBITAL', short: 'SKYFALL', description: 'Mark a wide area under the sight for a barrage from orbit.', cooldown: 7, icon: 'strike', key: 'E' },
  mines: { name: 'CINDER MINES', short: 'MINES', description: 'Deploy proximity mines that detonate into fire.', cooldown: 6, icon: 'mines', key: 'Q' },
  smoke: { name: 'VEIL SMOKE', short: 'SMOKE', description: 'Block enemy bullets and break locks. Heavy shots penetrate at 70% damage; move to avoid blind fire.', cooldown: 11, icon: 'smoke', key: 'E' },
  missiles: { name: 'HOMING MISSILES', short: 'MISSILE POD', description: 'A salvo of guided rockets.', cooldown: 6, icon: 'missile', key: 'Q' },
  turret: { name: 'SENTRY TURRET', short: 'SENTRY', description: 'An automated gun turret. Holds a flank for 24s.', cooldown: 14, icon: 'turret', key: 'E' },
  mortar: { name: 'INCENDIARY MORTARS', short: 'MORTARS', description: 'Marks an area for burning mortar shells.', cooldown: 13, icon: 'mortar', key: 'Q' },
  overdrive: { name: 'OVERDRIVE VENT', short: 'OVERDRIVE', description: 'Vent the reactor: speed, reload and a burn nova.', cooldown: 14, icon: 'overdrive', key: 'E' },
  rail: { name: 'LONGBOW RAILGUN', short: 'RAILGUN', description: 'An instant lightning beam. Lethal precision.', cooldown: 6, icon: 'target', key: 'Q' },
  beamcannon: { name: 'MINOVSKY BEAM CANNON', short: 'BEAM CANNON', description: 'A piercing Minovsky lance. Punches through every hull on the line and detonates at the far end.', cooldown: 9, icon: 'target', key: 'E' },
  nova: { name: 'STASIS NOVA', short: 'STASIS NOVA', description: 'A freezing pulse that locks enemies in place.', cooldown: 10, icon: 'nova', key: 'E' },
};

/** Total number of distinct weapons in the arsenal. */
export const WEAPON_COUNT = Object.keys(WEAPON_INFO).length;
