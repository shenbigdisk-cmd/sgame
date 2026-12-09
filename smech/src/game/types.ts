export type VehicleType = 'warden' | 'pyre' | 'glacier' | 'gundam' | 'type61' | 'stryker';
export type EnemyKind =
  | 'tank'
  | 'mech'
  | 'heavy'
  | 'sniper'
  | 'mender'
  | 'bastion'
  | 'jackal'
  | 'skimmer'
  | 'sapper'
  | 'zaku'
  | 'dom'
  | 'mammoth'
  | 'apc'
  | 'mlrs';
/** 'arcade' = hull auto-follows the aim, WASD moves relative to where you look. */
export type ControlMode = 'arcade' | 'realistic';

export type WeaponId =
  | 'autocannon'
  | 'cannon'
  | 'scatter'
  | 'coil'
  | 'flame'
  | 'cryo'
  | 'cryoball'
  | 'emp'
  | 'cinder'
  | 'orbital'
  | 'mines'
  | 'smoke'
  | 'missiles'
  | 'turret'
  | 'mortar'
  | 'overdrive'
  | 'rail'
  | 'beamcannon'
  | 'nova';
export type Rarity = 'common' | 'rare' | 'epic';

export type UpgradeTag = 'HULL' | 'WEAPON' | 'SYSTEM' | 'SIGNATURE';

export interface UpgradeDef {
  id: string;
  name: string;
  desc: string;
  rarity: Rarity;
  icon: string;
  tag: UpgradeTag;
  /** signature upgrades add a new mechanic instead of a stat bonus */
  signature?: boolean;
  evolution?: boolean;
  evolves?: WeaponId;
  /** maximum number of times this can be taken (undefined = unlimited) */
  max?: number;
}

export type DropKind = 'repair' | 'shield' | 'overcharge' | 'rapid' | 'emp' | 'score' | 'coins' | 'aegis' | 'ammo';

export interface HudFloater {
  id: number;
  /** 0..1 across the screen */
  x: number;
  /** 0..1 down the screen */
  y: number;
  text: string;
  /** hit = normal damage, crit = critical hit, score = banked points */
  kind: 'hit' | 'crit' | 'score';
  age: number;
  maxAge: number;
}

export interface HudBuff {
  id: string;
  name: string;
  icon: string;
  time: number;
  max: number;
}

export interface HudDrop {
  bearing: number;
  kind: DropKind;
  label: string;
  /** seconds until the pod lands (0 = on the ground) */
  inbound: number;
  dist: number;
}

export interface HudWeapon {
  cooldownLeft?: number;
  charges?: number;
  capacity?: number;
  cost?: number;
  underpowered?: boolean;
  /** null when the socket is empty — the player removed the weapon */
  id: WeaponId | null;
  name: string;
  /** Compact weapon name for the cockpit slots. */
  short: string;
  key: string;
  owned: boolean;
  /** 0..1 cooldown progress (1 = ready) */
  ready: number;
  /** active duration remaining 0..1 (shield) */
  active: number;
  detail: string;
  /** Installed ranks that actually affect this weapon, including its evolution. */
  upgradeCount: number;
  upgrades: { name: string; rank: number; evolution: boolean }[];
  evolved: boolean;
}

/** Enemy contacts only; terrain, objectives and pickups stay off the radar. */
export interface RadarBlip {
  x: number; // right component (relative to turret facing)
  y: number; // forward component
  kind: EnemyKind | 'boss';
  /** enemy has spotted the player */
  alert?: boolean;
  /** clamped to the outer edge of the radar */
  edge?: boolean;
  /** actual distance in meters to target */
  dist?: number;
}

export interface FeedEntry {
  text: string;
  age: number;
}

export interface DamageDir {
  angle: number; // relative to view, positive = left
  age: number;
}

export interface HudState {
  /** Campaign only: Raven Squad command meter and call-in readiness. */
  squad?: import('./squadCallins').SquadHud;
  driveBlocked: boolean;
  lootCredits: number;
  hp: number;
  maxHp: number;
  shield: number;
  shieldMax: number;
  shieldActive: boolean;
  shieldStatus: 'online' | 'recharging' | 'restarting';
  shieldDelay: number;
  mgHeat: number; // 0..1
  mgOverheat: boolean;
  priName: string;
  priReady: number; // 0..1
  priIsHeat: boolean;
  priHeat: number; // 0..1
  priOverheat: boolean;
  secName: string;
  secReady: number; // 0..1
  secIsHeat: boolean;
  secHeat: number; // 0..1
  secOverheat: boolean;
  secCharging?: boolean;
  secCharge?: number;
  secCooldownLeft?: number;
  score: number;
  kills: number;
  wave: number;
  enemiesLeft: number;
  turretYaw: number;
  hullYaw: number;
  pitch: number;
  speed: number;
  maxSpeed: number;
  blips: RadarBlip[];
  message: string;
  messageAge: number;
  relay?: {progress: number; name: string};
  feed: FeedEntry[];
  hitMarkerAge: number;
  critAge: number;
  killAge?: number;
  /** transient world-anchored damage / score readouts, projected to the screen */
  floaters: HudFloater[];
  damageFlash: number;
  damageDirs: DamageDir[];
  waveCountdown: number;
  /** stored reactor energy, in kilojoules */
  power: number;
  /** reactor capacity, in kilojoules */
  powerMax: number;
  /** reactor recharge rate, in kilojoules per second */
  powerOutput: number;
  /** sustained draw of the current loadout, in kilojoules per second */
  powerDraw: number;
  /** seconds until the reward draft appears after a stage is cleared (0 = none) */
  victoryCountdown: number;
  salvageWindow: boolean;
  alive: boolean;
  time: number;
  zoom: boolean;
  thirdPerson?: boolean;
  aimedEnemy: boolean;
  /** 3rd-person FCS target-lock bracket projected into [0..1] viewport coordinates */
  lockedTarget?: { x: number; y: number; name: string; dist: number; hp: number };
  /** Active chassis mobility system (Spacebar: Vernier Flight, Jump-Jets, Slam Jet, or Siege Ram) */
  mobility?: {
    mode: 'vernier_flight' | 'jump_jets' | 'heavy_jump' | 'siege_ram';
    label: string;
    fuel: number;
    active: boolean;
    altitude: number;
  };
  vehicleName: string;
  controls: ControlMode;
  /** true while the hull is auto-aligning to the aim direction (arcade mode) */
  autoAlign: boolean;
  /** lateral movement, -1 (left) .. 1 (right) */
  lean: number;
  weapons: HudWeapon[];
  /** pending upgrade choice (null when nothing to pick) */
  offer: UpgradeDef[] | null;
  perks: { name: string; icon: string; count: number }[];
  boss?: { name: string; hp: number };
  /** strike marker is placed and impacts are inbound */
  strikeInbound: number;
  strikeKind?: 'mortar' | 'orbital';
  /** sniper is locking on to the player (0..1 charge) */
  lockWarning: number;
  streak: number;
  streakAge: number;
  /** number of enemies currently hunting you / with eyes on you */
  detected: number;
  seenBy: number;
  ambushAge: number;
  inWater: boolean;
  /** The pilot is currently inside a live smoke cloud, not just undetected. */
  concealed: boolean;
  buffs: HudBuff[];
  drops: HudDrop[];
  /** next supply drop, if one is on its way down */
  dropInbound?: { label: string; seconds: number };
  /** shots fired since the last overcharged round (signature upgrade) */
  overchargeCount: number;
  /** procedural sector info */
  district: string;
  seed: string;
  themeName: string;
  condition: string;
  zone: number;
  maxZone: number;
  arenaRadius: number;
  /** waves left before the perimeter expands (0 = fully expanded) */
  expandIn: number;
  /** modifier of the current wave, e.g. SWARM */
  waveTag: string;
  musicOn: boolean;
  expandAge: number;
  /** smoothed frames per second, for the optional performance readout */
  fps: number;
  /**
   * Frame-time breakdown for the detailed performance readout.
   *
   * FPS alone cannot say which half of the frame is slow, and this renderer
   * has three distinct regimes (simulation, GPU submission, still-frame skip).
   */
  frameStats: FrameStats;
}

export interface FrameStats {
  /** frames presented in the last second */
  submit: number;
  /** of those, how many were full redraws rather than held still frames */
  awake: number;
  /** rolling p50 / p90 of CPU simulation time per frame, milliseconds */
  updateP50: number;
  updateP90: number;
  /** rolling p50 / p90 of GPU submission time per frame, milliseconds */
  submitP50: number;
  submitP90: number;
  /** draw calls the renderer submitted in the last frame */
  draws: number;
  /** meshes in the current sector that still cast shadows */
  casters: number;
}

export interface GameStats {
  /** Credits already banked on pickup, not part of the end-of-run bonus. */
  lootCredits?: number;
  score: number;
  wave: number;
  kills: number;
  timeSurvived: number;
  vehicle: VehicleType;
  /** the name of the mech the player took into the pits */
  mechName?: string;
  perks: string[];
  seed: string;
  zone: number;
  /** credits this run paid out */
  credits?: number;
  /** true when the run set a new personal best */
  isBest?: boolean;
  /** position in the hall of fame (0 = first) */
  rank?: number;
}
