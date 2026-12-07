import { Enemy } from './Enemy';
import { EnemyKind } from '../core/types';
import { Audio } from '../core/Audio';

export interface BossHook {
  /** called every tick while the boss is alive and has a valid target */
  tick(enemy: Enemy, dt: number, targetX: number, targetZ: number, audio: Audio, time: number): void;
  /** fires a projectile / area effect; the world owns the visuals */
  fire?: (enemy: Enemy, kind: 'arrow' | 'bomb' | 'fire' | 'meteor' | 'knife') => void;
}

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/**
 * Per-boss behaviour quirks, following the arcade's boss personalities:
 *  - Li Dian: long spear, flying kick, flame breath
 *  - Xiahou Dun: mounted broadsword, bombs, fire breath, rushing punch
 *  - Xu Chu: iron hammer, wheel charge, flying press
 *  - Cao Ren: long sword + meteor hammer
 *  - Chunyu Dao: twin crescent blades, steals the player's horse
 *  - Yan Ming / Xiahou Jie: shockwaves & wheel charges
 *  - Zhang Liao: fast sword combos
 *  - Xu Huang: mounted axe, calls assassin ambushes
 *  - Lu Bu: horse-slaying sword + whip, the hardest fight
 */
export const BOSS_AI: Partial<Record<EnemyKind, BossHook>> = {
  lidian: {
    tick(e, _dt, tx, _tz, audio) {
      e.specialTimer = (e.specialTimer ?? 0) + 1;
      if (e.specialTimer % 260 === 0) {
        // flying kick
        e.faceTarget(tx);
        e.startLunge(300);
        e.startAttack(e.moves[Math.min(1, e.moves.length - 1)].data);
        e.setState('ATTACK_2');
        audio.play('dash');
        e.shout('LI DIAN KICK', 0);
      }
      if (e.specialTimer % 420 === 0) e.cast('fire');
    },
  },
  xiahoudun: {
    tick(e, _dt, tx, _tz, audio) {
      e.specialTimer = (e.specialTimer ?? 0) + 1;
      if (e.specialTimer % 300 === 0) {
        e.faceTarget(tx);
        e.startLunge(280);
        e.startAttack(e.moves[0].data);
        e.setState('ATTACK_1');
        audio.play('dash');
      }
      if (e.specialTimer % 200 === 0) e.cast('bomb');
      if (e.specialTimer % 640 === 0) e.cast('fire');
    },
  },
  xuchu: {
    tick(e, _dt, tx, _tz, audio) {
      e.specialTimer = (e.specialTimer ?? 0) + 1;
      if (e.specialTimer % 320 === 0) {
        // wheel charge across the arena
        e.faceTarget(tx);
        e.startLunge(340);
        e.startAttack(e.moves[e.moves.length - 1].data);
        e.setState('SPECIAL');
        audio.play('roar');
      }
    },
  },
  caoren: {
    tick(e, _dt, tx, _tz, audio) {
      e.specialTimer = (e.specialTimer ?? 0) + 1;
      if (e.specialTimer % 250 === 0) e.cast('meteor');
      if (e.specialTimer % 330 === 0) {
        e.faceTarget(tx);
        e.startLunge(260);
        e.startAttack(e.moves[1].data);
        e.setState('ATTACK_2');
        audio.play('swing');
      }
    },
  },
  chunyu: {
    tick(e, _dt, tx, _tz, audio) {
      e.specialTimer = (e.specialTimer ?? 0) + 1;
      if (e.specialTimer % 280 === 0) {
        e.faceTarget(tx);
        e.startLunge(290);
        e.startAttack(e.moves[1].data);
        e.setState('ATTACK_2');
        audio.play('dash');
      }
      if (e.specialTimer % 600 === 0) e.cast('knife');
    },
  },
  yanming: {
    tick(e, _dt, tx, _tz, audio) {
      e.specialTimer = (e.specialTimer ?? 0) + 1;
      if (e.specialTimer % 240 === 0) e.cast('meteor');
      if (e.specialTimer % 400 === 0) {
        e.faceTarget(tx);
        e.startLunge(320);
        e.startAttack(e.moves[e.moves.length - 1].data);
        e.setState('SPECIAL');
        audio.play('roar');
      }
    },
  },
  xiahoujie: {
    tick(e, _dt, tx, _tz, audio) {
      e.specialTimer = (e.specialTimer ?? 0) + 1;
      if (e.specialTimer % 220 === 0) {
        e.faceTarget(tx);
        e.startLunge(310);
        e.startAttack(e.moves[0].data);
        e.setState('ATTACK_1');
        audio.play('dash');
      }
    },
  },
  zhangliao: {
    tick(e, _dt, tx, _tz, audio) {
      e.specialTimer = (e.specialTimer ?? 0) + 1;
      if (e.specialTimer % 170 === 0) {
        e.faceTarget(tx);
        e.startLunge(250);
        e.startAttack(e.moves[0].data);
        e.setState('ATTACK_1');
        audio.play('swing');
      }
    },
  },
  xuhuang: {
    tick(e, _dt, tx, _tz, audio) {
      e.specialTimer = (e.specialTimer ?? 0) + 1;
      if (e.specialTimer % 320 === 0) e.cast('knife');
      if (e.specialTimer % 260 === 0) {
        e.faceTarget(tx);
        e.startLunge(240);
        e.startAttack(e.moves[1].data);
        e.setState('ATTACK_2');
        audio.play('swing');
      }
    },
  },
  lubu: {
    tick(e, _dt, tx, _tz, audio) {
      e.specialTimer = (e.specialTimer ?? 0) + 1;
      if (e.specialTimer % 200 === 0) {
        e.faceTarget(tx);
        e.startLunge(320);
        e.startAttack(e.moves[1].data);
        e.setState('ATTACK_2');
        audio.play('dash');
      }
      if (e.specialTimer % 300 === 0) e.cast('meteor');
      if (e.specialTimer % 120 === 0) e.addFlash();
      void rnd;
    },
  },
};
