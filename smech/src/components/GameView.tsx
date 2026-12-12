import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Game, PALETTES } from '../game/engine';
import type { AudioManager } from '../game/audio';
import type { ControlMode, GameStats, HudState, VehicleType } from '../game/types';
import type { Settings } from '../game/settings';
import { optionalBonusCredits } from '../game/campaign';
import type { CampaignMission, CampaignObjective, MissionThreat, RadioTransmission } from '../game/campaign';
import { CampaignEngine } from '../game/campaignEngine';
import { CampaignWorldManager, type ObjectiveWaypoint } from '../game/campaignWorld';
import type { PilotSkillRanks } from '../game/pilotSkills';
import type { SoundtrackDirector } from '../game/soundtrack';
import HUD from './HUD';
import CampaignHUD from './CampaignHUD';
import TouchControls from './TouchControls';
import { TIPS, TRAINING_WAVES, tipFor, type Tip, type TipId } from '../game/onboarding';

/** How long a coaching card stays up before it counts as read. */
const TIP_SECONDS = 6;
import UpgradeScreen from './UpgradeScreen';
import StageClear, { stageClearBonus } from './StageClear';
import SettingsPanel from './SettingsPanel';
import { VEHICLES, type VehicleConfig } from '../game/vehicles';
import * as THREE from 'three';
import { generateLayout } from '../game/layout';
import type { Obstacle } from '../game/colliders';
import { buildMapCooperative } from '../game/mapBuilder';
import { createTankMesh } from '../game/enemyMeshes';
import { randomSeedCode } from '../game/world';
import type { ComponentSlot } from '../game/forge';
import type { MechPaintId } from '../game/mechModels';
import FullscreenButton from './FullscreenButton';

interface Props {
  vehicle: VehicleType;
  /** the built mech configuration from the forge */
  config?: VehicleConfig;
  /** the equipped Forge parts for assembling the 3rd-person mech rig */
  equipped?: Partial<Record<ComponentSlot, string>>;
  /** hull paint / livery selected in the Forge or Hangar */
  paint?: MechPaintId;
  /** enemy difficulty weight carried by the equipped frame */
  stepWeight?: number;
  /** the name the player gave the mech */
  mechName?: string;
  controls: ControlMode;
  seed: string;
  audio: AudioManager;
  settings: Settings;
  onSettings: (settings: Settings) => void;
  onLoot: (amount: number) => void;
  onGameOver: (s: GameStats) => void;
  onAbort: () => void;
  campaignMission?: CampaignMission | null;
  /** first-run coaching is active for this sortie */
  training?: boolean;
  /** the player finished (or dismissed) the guided run */
  onTrainingDone?: () => void;
  /** earned campaign skill ranks; wired into the sim only while a mission runs */
  pilotSkills?: PilotSkillRanks;
  /** mission threat rating, scaled into hostile hull and damage */
  threat?: MissionThreat;
  /** fraction of max hull the mech deploys with after earlier losses */
  startHullMul?: number;
  onCampaignVictory?: (mission: CampaignMission, bonusCredits: number) => void;
  soundtrack?: SoundtrackDirector | null;
}

const DISPLAY = "'Orbitron', 'Share Tech Mono', monospace";
const MONO = "'Share Tech Mono', 'Courier New', monospace";

const isTouchDevice = () =>
  typeof window !== 'undefined' && ('ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0) && window.matchMedia('(pointer: coarse)').matches;

export default function GameView({
  vehicle,
  config,
  equipped,
  paint,
  stepWeight,
  mechName,
  controls,
  seed,
  audio,
  settings,
  onSettings,
  onLoot,
  onGameOver,
  onAbort,
  campaignMission,
  training = false,
  onTrainingDone,
  pilotSkills,
  threat,
  startHullMul,
  onCampaignVictory,
  soundtrack,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  // Skill ranks are locked for the sortie: the Game reads them once when it is
  // built, so a mid-mission state update can never rebuild the world underfoot.
  const initialPilotSkills = useRef(pilotSkills);
  const initialThreat = useRef(threat);
  const initialHullMul = useRef(startHullMul);
  const [game, setGame] = useState<Game | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [paused, setPaused] = useState(true);
  const [loading, setLoading] = useState(true);
  const [everLocked, setEverLocked] = useState(false);
  const [pauseTab, setPauseTab] = useState<'controls' | 'settings'>('controls');

  // Campaign objective and radio comms state
  const campaignEngineRef = useRef<CampaignEngine | null>(null);
  const worldManagerRef = useRef<CampaignWorldManager | null>(null);
  const prevKillsRef = useRef(0);
  const lastSoundtrackUpdateRef = useRef(0);
  const lastWaypointUpdateRef = useRef(0);
  const soundtrackRef = useRef(soundtrack);
  const [objectives, setObjectives] = useState<CampaignObjective[]>(() =>
    campaignMission ? campaignMission.objectives.map((o) => ({ ...o })) : [],
  );
  const [campaignStage, setCampaignStage] = useState(1);
  const [activeTransmission, setActiveTransmission] = useState<RadioTransmission | null>(null);
  const [extractionReady, setExtractionReady] = useState(false);
  const extractionReadyRef = useRef(extractionReady);
  const [waypoints, setWaypoints] = useState<ObjectiveWaypoint[]>([]);

  useEffect(() => {
    soundtrackRef.current = soundtrack;
  }, [soundtrack]);

  useEffect(() => {
    if (!campaignMission) return;
    const engine = new CampaignEngine(campaignMission, {
      onTransmission: (t) => setActiveTransmission(t),
      onObjectiveUpdate: () => {
        setObjectives([...engine.objectives]);
        setCampaignStage(engine.currentStage);
      },
      onStageAdvance: (stage, newSpawns) => {
        setObjectives([...engine.objectives]);
        setCampaignStage(stage);
        extractionReadyRef.current = engine.extractionReady;
        setExtractionReady(engine.extractionReady);
        const g = gameRef.current;
        if (g) {
          for (const s of newSpawns) {
            g.spawnTacticalEnemy(s.kind, s.pos[0], s.pos[1], s.boss, false);
          }
        }
      },
      onMissionSuccess: () => {
        onCampaignVictory?.(campaignMission, optionalBonusCredits(engine.objectives));
      },
    });
    campaignEngineRef.current = engine;
    setObjectives([...engine.objectives]);
    setCampaignStage(engine.currentStage);
    extractionReadyRef.current = engine.extractionReady;
    setExtractionReady(engine.extractionReady);
    prevKillsRef.current = 0;
  }, [campaignMission, onCampaignVictory]);

  // A failure while building the simulation (no WebGL, corrupt sector, ...)
  // happens inside a timer callback, so it never reaches the error boundary on
  // its own. It is captured here and re-thrown during render instead.
  const [bootError, setBootError] = useState<Error | null>(null);
  const onGameOverRef = useRef(onGameOver);
  const settingsRef = useRef(settings);
  const equippedRef = useRef(equipped);
  const paintRef = useRef(paint);
  useEffect(() => {
    onGameOverRef.current = onGameOver;
  }, [onGameOver]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    equippedRef.current = equipped;
  }, [equipped]);
  useEffect(() => {
    paintRef.current = paint;
  }, [paint]);
  const touch = useMemo(() => isTouchDevice(), []);

  /**
   * First-run coaching.
   *
   * Kept in refs and folded into a single state value, because the tip is
   * derived from the HUD snapshot roughly every 66 ms and re-rendering the
   * whole cockpit (or worse, restarting the engine effect) on every update
   * would undo the frame work. The engine effect must not depend on any of it.
   */
  const [tip, setTip] = useState<Tip | null>(null);
  const trainingRef = useRef<{
    hasMoved: boolean;
    hasFired: boolean;
    hasUsedOrdnance: boolean;
    wave: number;
    seen: Partial<Record<TipId, boolean>>;
    /** when the current tip appeared, so it can retire itself */
    shownAt?: number;
    /** rack charges the moment training started, to detect a spent charge */
    ordnanceStart?: number;
    ordnanceStartE?: number;
  }>({ hasMoved: false, hasFired: false, hasUsedOrdnance: false, wave: 0, seen: {} });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let g: Game | null = null;
    let lockTimer = 0;
    // let the loading screen paint, then assemble the sector across frames
    // instead of in one blocking swallow: everything the engine needs before
    // this point is cheap, and the arena is what costs a fifth of a second.
    let cancelled = false;
    const boot = window.setTimeout(async () => {
      try {
        // A blank seed means "anywhere": pick the code here so the arena and
        // the engine agree on which sector this is.
        const seedCode = seed.trim() ? seed.trim().toUpperCase() : randomSeedCode();
        const layout = generateLayout(seedCode);
        const arenaRoot = new THREE.Group();
        const arenaObstacles: Obstacle[] = [];
        const prebuilt = await buildMapCooperative(
          arenaRoot,
          arenaObstacles,
          () => createTankMesh(PALETTES.wreck).group,
          layout,
          () => cancelled,
        );
        if (cancelled || !prebuilt) return;
        g = new Game({
          canvas,
          vehicle,
          config,
          equipped: equippedRef.current,
          paint: paintRef.current,
          stepWeight,
          mechName,
          controls,
          seed: seedCode,
          audio,
          settings: settingsRef.current,
          prebuilt,
          campaignMode: Boolean(campaignMission),
          pilotSkills: initialPilotSkills.current,
          threat: initialThreat.current,
          startHullMul: initialHullMul.current,
          squadCallins: Boolean(campaignMission),
          onSimulationTick: campaignMission ? (dt, x, z) => {
            const engine = campaignEngineRef.current;
            if (!engine) return;
            engine.update(dt, x, z, 1);
            worldManagerRef.current?.update(dt, x, z, engine.extractionReady, engine.currentStage, engine.objectives);
          } : undefined,
          onEnemyKilled: (e) => {
            campaignEngineRef.current?.onEnemyKilled(e.kind, e.pos, e.boss);
          },
          onCheckInstallationHit: (start, end, damage, splash) => {
            return worldManagerRef.current?.checkHit(start, end, damage, splash) ?? false;
          },
          onAreaDamage: (pos, damage, radius) => {
            worldManagerRef.current?.applySplashDamage(pos, damage, radius);
          },
          onHud: (nextHud) => {
            setHud(nextHud);
            if (training) {
              const t = trainingRef.current;
              if (Math.abs(nextHud.speed) > 0.4) t.hasMoved = true;
              if (nextHud.priReady < 0.999) t.hasFired = true;
              const q = nextHud.weapons[2]?.charges;
              const e = nextHud.weapons[3]?.charges;
              // the first sighting of live racks is the baseline; a later drop
              // means a charge was actually spent
              if (t.ordnanceStart === undefined && q !== undefined) t.ordnanceStart = q;
              if (t.ordnanceStartE === undefined && e !== undefined) t.ordnanceStartE = e;
              if (q !== undefined && t.ordnanceStart !== undefined && q < t.ordnanceStart) t.hasUsedOrdnance = true;
              if (e !== undefined && t.ordnanceStartE !== undefined && e < t.ordnanceStartE) t.hasUsedOrdnance = true;
              t.wave = Math.max(t.wave, nextHud.wave);
              const next = tipFor({
                wave: t.wave,
                hasMoved: t.hasMoved,
                hasFired: t.hasFired,
                hasUsedOrdnance: t.hasUsedOrdnance,
                crateInbound: nextHud.drops.length > 0,
                seen: t.seen,
              });
              setTip((prev) => (prev?.id === next ? prev : next ? TIPS[next] : null));
              // a shown tip retires itself once the player has had time to read
              // it; retiring on show would flash it for a single frame
              if (next && t.shownAt === undefined) t.shownAt = nextHud.time;
              if (next && t.shownAt !== undefined && nextHud.time - t.shownAt > TIP_SECONDS) {
                t.seen[next] = true;
                t.shownAt = undefined;
              } else if (!next) {
                t.shownAt = undefined;
              }
              // the guided run hands over once the first few waves are cleared
              if (t.wave > TRAINING_WAVES) onTrainingDone?.();
            }
            const now = performance.now();
            const engine = campaignEngineRef.current;
            const currentSoundtrack = soundtrackRef.current;

            if (currentSoundtrack && now - lastSoundtrackUpdateRef.current > 350) {
              lastSoundtrackUpdateRef.current = now;
              if (nextHud.enemiesLeft > 0) {
                currentSoundtrack.setMood(nextHud.boss ? 'boss' : 'combat');
                currentSoundtrack.setIntensity(Math.min(1, nextHud.enemiesLeft / 6));
              } else if (engine?.extractionReady ?? extractionReadyRef.current) {
                currentSoundtrack.setMood('victory');
              } else {
                currentSoundtrack.setMood('patrol');
                currentSoundtrack.setIntensity(0.2);
              }
            }

            if (engine && g) {
              if (engine.extractionReady !== extractionReadyRef.current) {
                extractionReadyRef.current = engine.extractionReady;
                setExtractionReady(engine.extractionReady);
              }

              if (worldManagerRef.current) {
                if (now - lastWaypointUpdateRef.current > 200) {
                  lastWaypointUpdateRef.current = now;
                  const wps = worldManagerRef.current.getWaypoints(
                    g.playerPos.x,
                    g.playerPos.z,
                    nextHud.turretYaw,
                    engine.currentStage,
                    engine.extractionReady,
                    engine.objectives,
                  );
                  setWaypoints(wps);
                }
              }
            }
          },
          onLoot,
          onGameOver: (st) => onGameOverRef.current(st),
          onPause: (p) => {
            setPaused(p);
            if (!p) setEverLocked(true);
          },
        });
        gameRef.current = g;
        setGame(g);
        (window as unknown as { __steelGame?: Game }).__steelGame = g;
        if (campaignMission) {
          worldManagerRef.current = new CampaignWorldManager(g.worldScene, campaignMission, audio, {
            onInstallationDestroyed: (id) => {
              campaignEngineRef.current?.onInstallationDestroyed(id);
            },
          });
          const initialSpawns = campaignEngineRef.current?.getSpawnsForStage(1) || [];
          for (const s of initialSpawns) {
            g.spawnTacticalEnemy(s.kind, s.pos[0], s.pos[1], s.boss, false);
          }
        }
        g.start();
        setLoading(false);
        // TouchControls un-pauses touch games on mount; mouse games grab the pointer now
        if (!touch) lockTimer = window.setTimeout(() => g?.requestPointerLock(), 50);
      } catch (err) {
        setBootError(err instanceof Error ? err : new Error(String(err)));
      }
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(boot);
      window.clearTimeout(lockTimer);
      worldManagerRef.current?.dispose();
      worldManagerRef.current = null;
      g?.dispose();
      gameRef.current = null;
      setGame(null);
    };
    // Deliberately *not* depending on `training` or `onTrainingDone`: a tip
    // firing or retiring must never tear down and rebuild the whole engine.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicle, config, stepWeight, mechName, controls, seed, audio, touch, onLoot, campaignMission]);

  // live cockpit preferences are pushed into the running simulation
  useEffect(() => {
    gameRef.current?.applySettings(settings);
  }, [settings]);

  const handleSettings = useCallback(
    (next: Settings) => {
      onSettings(next);
      gameRef.current?.applySettings(next);
    },
    [onSettings],
  );

  const accent = VEHICLES[vehicle].accent;
  const campaignTarget = [...waypoints].sort((a, b) => {
    if (Boolean(a.optional) !== Boolean(b.optional)) return a.optional ? 1 : -1;
    return a.dist - b.dist;
  })[0];

  // Hand a boot failure to the error boundary by throwing during render.
  if (bootError) throw bootError;

  return (
    <div className="app-viewport relative w-full bg-black overflow-hidden" style={{ touchAction: 'none' }}>
      <canvas tabIndex={-1} aria-label="Arena cockpit" ref={canvasRef} className="absolute inset-0 w-full h-full block" />
      {hud && (
        <HUD
          onUnstick={() => gameRef.current?.unstick()}
          touch={touch}
          onZoom={() => gameRef.current?.toggleZoom()}
          onToggleCamera={() => gameRef.current?.toggleThirdPerson()}
          hud={hud}
          vehicle={vehicle}
          settings={settings}
          onExtract={() => gameRef.current?.extractNow()}
          onWeapon={(id) => gameRef.current?.useWeapon(id)}
          campaignTarget={campaignMission ? campaignTarget : undefined}
          tip={training && hud?.alive ? tip : null}
        />
      )}
      {campaignMission && (
        <CampaignHUD
          squad={hud?.squad}
          onCallin={(id) => gameRef.current?.callSquad(id)}
          objectives={objectives}
          stage={campaignStage}
          transmission={activeTransmission}
          extractionReady={extractionReady}
          playerPosition={hud?.alive && game ? game.playerPos : undefined}
          missionTitle={campaignMission.title}
          operationName={campaignMission.operationName}
        />
      )}
      {touch && <TouchControls game={game} accent={accent} enabled={!!hud?.alive && !hud.offer && !loading} />}
      {/*
        The champion stage: the beat between the last kill and the draft. It is
        deliberately not modal and not blurred — the mech underneath is doing
        its victory gesture, and covering that up would waste it.
      */}
      {hud && !hud.offer && hud.victoryCountdown > 0 && !hud.salvageWindow && hud.alive && (
        <StageClear
          wave={hud.wave}
          champion={(VEHICLES[vehicle].shortName || VEHICLES[vehicle].name).toUpperCase()}
          bonus={stageClearBonus(hud.wave)}
          accent={accent}
        />
      )}
      {hud?.offer && <UpgradeScreen hud={hud} accent={accent} onPick={(i) => gameRef.current?.pickUpgrade(i)} onHover={() => audio.playUiHover()} />}
      {loading && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-[#070d0f] text-center" role="status" aria-live="polite">
          <div className="text-[10px] tracking-[0.5em] text-zinc-400" style={{ fontFamily: MONO }}>// PROCEDURAL GENERATION</div>
          <div className="text-2xl md:text-4xl font-black tracking-[0.2em] text-white" style={{ fontFamily: DISPLAY }}>GENERATING SECTOR {seed}</div>
          <div className="h-[3px] w-64 overflow-hidden rounded-full bg-white/10">
            <div className="h-full w-1/3 rounded-full loading-bar" style={{ background: accent, boxShadow: `0 0 12px ${accent}` }} />
          </div>
          <div className="text-[10px] tracking-[0.3em] text-zinc-500" style={{ fontFamily: MONO }}>SURVEYING TERRAIN · LAYING ROADS · PLACING DISTRICTS</div>
        </div>
      )}
      {paused && !touch && !loading && !hud?.offer && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center cursor-pointer select-none"
          style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(2px)' }}
          onClick={() => gameRef.current?.requestPointerLock()}
          role="dialog"
          aria-modal="true"
          aria-label={everLocked ? 'Simulation paused' : 'Cockpit ready'}
        >
          <div
            className="pause-panel text-center px-8 py-8 rounded-lg"
            style={{ background: 'rgba(8,10,14,0.85)', border: `1px solid ${accent}66`, boxShadow: `0 0 50px ${accent}22` }}
            // Everything inside the panel is interactive: tabs, sliders and
            // buttons must not bubble up to the overlay, or changing a setting
            // would immediately resume the simulation and close this menu.
            onClick={(event) => event.stopPropagation()}
          >
            <div className="text-[10px] tracking-[0.5em] text-zinc-400" style={{ fontFamily: MONO }}>
              {everLocked ? '// SIMULATION PAUSED' : '// COCKPIT READY'}
            </div>
            <div className="mt-3 text-2xl md:text-4xl font-black tracking-[0.25em] text-white" style={{ fontFamily: DISPLAY, textShadow: `0 0 20px ${accent}88` }}>
              {everLocked ? 'PAUSED' : 'TAKE CONTROL'}
            </div>
            <div className="mt-4 text-xs md:text-sm tracking-[0.3em]" style={{ fontFamily: MONO, color: accent }}>
              CLICK TO {everLocked ? 'RESUME' : 'ENGAGE'} · MOUSE WILL BE CAPTURED
            </div>

            <div className="pause-tabs" role="tablist" aria-label="Pause menu sections">
              <button role="tab" aria-selected={pauseTab === 'controls'} className="pause-tab" onClick={() => setPauseTab('controls')}>CONTROLS</button>
              <button role="tab" aria-selected={pauseTab === 'settings'} className="pause-tab" onClick={() => setPauseTab('settings')}>SETTINGS</button>
            </div>

            {pauseTab === 'controls' ? (
              <div className="mt-5 grid grid-cols-2 gap-x-8 gap-y-1 text-[11px] text-zinc-400 text-left" style={{ fontFamily: MONO }}>
                {controls === 'arcade' ? (
                  <>
                    <span><b className="text-zinc-200">WASD</b> move toward aim</span>
                    <span><b className="text-zinc-200">MOUSE / ARROWS</b> aim</span>
                    <span><b className="text-zinc-200">A / D</b> sidestep</span>
                    <span><b className="text-zinc-200">HULL</b> lines up itself</span>
                  </>
                ) : (
                  <>
                    <span><b className="text-zinc-200">WASD</b> drive hull</span>
                    <span><b className="text-zinc-200">MOUSE / ARROWS</b> aim turret</span>
                  </>
                )}
                <span><b className="text-zinc-200">SPACE</b> flight / jump-jets / siege ram</span>
                <span><b className="text-zinc-200">LMB / F</b> primary weapon</span>
                <span><b className="text-zinc-200">RMB / CTRL / C</b> secondary weapon</span>
                <span><b className="text-zinc-200">Q / E</b> special weapons</span>
                <span><b className="text-zinc-200">V</b> 1st / 3rd person mech cam</span>
                <span><b className="text-zinc-200">Z</b> scope</span>
                <span><b className="text-zinc-200">M</b> music on / off</span>
                <span><b className="text-zinc-200">ESC</b> pause</span>
                <span><b className="text-zinc-200">U</b> unstick when drive is blocked</span>
              </div>
            ) : (
              <div className="mt-5 text-left">
                <SettingsPanel settings={settings} onChange={handleSettings} accent={accent} dense />
              </div>
            )}

            <div className="pause-menu">
              <div className="pause-menu-actions">
                <button
                  type="button"
                  className="pause-action is-primary"
                  style={{ ['--pause-accent' as string]: accent }}
                  onClick={(e) => { e.stopPropagation(); gameRef.current?.requestPointerLock(); }}
                >
                  <span>RESUME</span>
                </button>
                <button
                  type="button"
                  className="pause-action is-ghost"
                  onClick={(e) => { e.stopPropagation(); onAbort(); }}
                >
                  <span>ABORT TO HANGAR</span>
                </button>
              </div>
            </div>

            <div className="pause-fullscreen" onClick={(event) => event.stopPropagation()}><FullscreenButton /></div>
          </div>
        </div>
      )}
    </div>
  );
}
