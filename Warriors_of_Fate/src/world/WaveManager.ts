import { AudioManager } from '../core/AudioManager';
import { Camera } from '../core/Camera';
import { Enemy } from '../entities/Enemy';
import { STAGE_1_WAVES, WaveDef } from './StageData';

export class WaveManager {
  private waves: WaveDef[] = STAGE_1_WAVES;
  private nextWaveIdx = 0;
  public activeWave: WaveDef | null = null;
  public showGoPromptTimer = 0;
  public stageCleared = false;

  public reset(): void {
    this.nextWaveIdx = 0;
    this.activeWave = null;
    this.showGoPromptTimer = 0;
    this.stageCleared = false;
  }

  public update(
    camera: Camera,
    enemies: Enemy[],
    audio: AudioManager,
    spawnEnemy: (e: Enemy) => void
  ): void {
    if (this.showGoPromptTimer > 0) {
      this.showGoPromptTimer--;
    }

    if (this.activeWave) {
      const anyAlive = enemies.some((e) => !e.dead && e.state !== 'DEAD');
      if (!anyAlive) {
        const wasBoss = this.activeWave.isBossWave;
        this.activeWave = null;
        camera.unlockArena();
        if (wasBoss) {
          this.stageCleared = true;
        } else {
          this.showGoPromptTimer = 150;
          audio.playGoChime();
        }
      }
      return;
    }

    if (this.nextWaveIdx < this.waves.length) {
      const wave = this.waves[this.nextWaveIdx];
      if (camera.x >= wave.triggerX) {
        this.activeWave = wave;
        this.nextWaveIdx++;
        camera.lockArena(wave.arenaMinX, wave.arenaMaxX);
        this.showGoPromptTimer = 0;

        for (const def of wave.enemies) {
          const spawnX =
            def.side === 'left'
              ? wave.arenaMinX + def.offsetX
              : wave.arenaMaxX + def.offsetX;
          const enemy = new Enemy({
            archetype: def.archetype,
            x: spawnX,
            z: def.z,
          });
          spawnEnemy(enemy);
        }
      }
    }
  }
}
