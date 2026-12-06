import { Enemy } from '../entities/Enemy';

export class AIDirector {
  public readonly maxTokens = 2;

  public update(enemies: Enemy[], playerX: number, playerZ: number): void {
    const alive = enemies.filter(
      (e) => !e.dead && e.state !== 'DEAD' && e.state !== 'KNOCKDOWN' && !e.isGrabbed
    );

    for (const e of alive) {
      e.hasAttackToken = false;
    }

    // Sort by distance to player, giving bosses slight priority
    alive.sort((a, b) => {
      const distA = Math.hypot(a.x - playerX, (a.z - playerZ) * 1.4) - (a.archetype === 'boss' ? 40 : 0);
      const distB = Math.hypot(b.x - playerX, (b.z - playerZ) * 1.4) - (b.archetype === 'boss' ? 40 : 0);
      return distA - distB;
    });

    let granted = 0;
    for (const e of alive) {
      if (granted >= this.maxTokens) break;
      e.hasAttackToken = true;
      granted++;
    }
  }
}
