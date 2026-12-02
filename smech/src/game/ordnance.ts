import type { VehicleLoadout } from './vehicles';
import type { WeaponId } from './types';

/** Capacity belongs to the socket, not to the weapon fitted in it. */
export const RACK_CAPACITIES = { Q: 5, E: 3 } as const;
export type RackKey = keyof typeof RACK_CAPACITIES;

/** One cartridge per trigger pull, regardless of salvo size or deployable count. */
export class Ordnance {
  readonly count: Record<RackKey, number> = { Q: 0, E: 0 };
  /**
   * `bonus` is the campaign's Reserve Magazines skill: extra cartridges in every
   * mounted rack, on top of the socket's own capacity.
   */
  constructor(private loadout: VehicleLoadout, private bonus = 0) {
    this.refill();
  }
  private capacity(rack: RackKey) {
    return RACK_CAPACITIES[rack] + this.bonus;
  }
  key(id: WeaponId): RackKey | undefined {
    return this.loadout.abilityQ === id ? 'Q' : this.loadout.abilityE === id ? 'E' : undefined;
  }
  get missing() {
    return !!(
      (this.loadout.abilityQ && this.count.Q < this.capacity('Q')) ||
      (this.loadout.abilityE && this.count.E < this.capacity('E'))
    );
  }
  get dry() {
    return !!((this.loadout.abilityQ && !this.count.Q) || (this.loadout.abilityE && !this.count.E));
  }
  /** A field crate adds one charge to each mounted rack. */
  rearm() {
    if (this.loadout.abilityQ) this.count.Q = Math.min(this.capacity('Q'), this.count.Q + 1);
    if (this.loadout.abilityE) this.count.E = Math.min(this.capacity('E'), this.count.E + 1);
  }
  /** The pit crew completely reloads mounted racks at the start of each stage. */
  refill() {
    this.count.Q = this.loadout.abilityQ ? this.capacity('Q') : 0;
    this.count.E = this.loadout.abilityE ? this.capacity('E') : 0;
  }
}
