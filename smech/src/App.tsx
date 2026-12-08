import { useCallback, useMemo, useRef, useState } from 'react';
import Menu from './components/Menu';
import GameView from './components/GameView';
import GameOver from './components/GameOver';
import CampaignMap from './components/CampaignMap';
import CampaignDebrief from './components/CampaignDebrief';
import MechBuilder from './components/MechBuilder';
import { AudioManager } from './game/audio';
import { randomSeedCode } from './game/world';
import { loadSettings, saveSettings, type Settings } from './game/settings';
import { loadRecords, submitRecord } from './game/records';
import { buildConfig, frameOf } from './game/forge';
import {
  creditsForRun,
  garageStepWeight,
  grantCredits,
  loadGarage,
  saveGarage,
  type GarageState,
} from './game/garage';
import {
  completeCampaignMission,
  loadCampaign,
  missionIsBreached,
  missionRewardCredits,
  missionSetbacks,
  optionalBonusCredits,
  recordCampaignFailure,
  redeployHullMul,
  salvageCreditsMul,
  saveCampaign,
  type CampaignMission,
  type CampaignSetback,
  type CampaignState,
  type SalvageItem,
} from './game/campaign';
import type { ControlMode, GameStats, VehicleType } from './game/types';
import {
  completeOnboarding,
  loadOnboarding,
  saveOnboarding,
  type OnboardingState,
} from './game/onboarding';
import { resetAllProgress } from './game/savegame';

type Screen = 'menu' | 'playing' | 'gameover' | 'campaign' | 'debrief' | 'forge';

export default function App() {
  const [screen, setScreen] = useState<Screen>('menu');
  const [vehicle, setVehicle] = useState<VehicleType>('warden');
  const [controls, setControls] = useState<ControlMode>('arcade');
  const [seed, setSeed] = useState('');
  const [stats, setStats] = useState<GameStats | null>(null);
  const [session, setSession] = useState(0);
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [records, setRecords] = useState(() => loadRecords());
  // The mech the player builds in the forge, and the credits it was bought with.
  const [garage, setGarage] = useState<GarageState>(() => loadGarage());
  // Mercenary campaign state
  const [campaign, setCampaign] = useState<CampaignState>(() => loadCampaign());
  const [campaignMission, setCampaignMission] = useState<CampaignMission | null>(null);
  const [debriefMission, setDebriefMission] = useState<CampaignMission | null>(null);
  // What the last lost sortie cost, shown on the game-over screen.
  const [setbackNotice, setSetbackNotice] = useState<CampaignSetback | null>(null);
  // Bonus credits earned by optional objectives in the sortie just flown.
  const [debriefBonus, setDebriefBonus] = useState(0);
  // First-run coaching. `pending` until the guided sortie is played or skipped.
  const [onboarding, setOnboarding] = useState<OnboardingState>(() => loadOnboarding());
  /** true while the sortie on screen is the guided first run */
  const [training, setTraining] = useState(false);

  // The built configuration must keep a stable identity: the simulation
  // rebuilds itself whenever it changes, and a fresh object every render
  // would rebuild it in a loop.
  const build = useMemo(() => buildConfig(garage.equipped), [garage.equipped]);
  // The audio graph outlives a single run, so it is kept in a ref and mirrored
  // into state (only for rendering) — never read a ref during render.
  const audioRef = useRef<AudioManager | null>(null);
  const [audio, setAudio] = useState<AudioManager | null>(null);

  const ensureAudio = useCallback((): AudioManager => {
    if (!audioRef.current) {
      audioRef.current = new AudioManager();
      setAudio(audioRef.current);
    }
    const manager = audioRef.current;
    manager.resume();
    manager.setVolume(settings.volume);
    manager.setMusicVolume(settings.music);
    return manager;
  }, [settings]);

  const start = useCallback((v: VehicleType, c: ControlMode, sd: string, guided = false) => {
    ensureAudio();
    setCampaignMission(null);
    setVehicle(v);
    setControls(c);
    setSeed(sd);
    setStats(null);
    setTraining(guided);
    setSession((s) => s + 1);
    setScreen('playing');
  }, [ensureAudio]);

  /** The guided first run is over, however it ended. */
  const finishTraining = useCallback(() => {
    setTraining(false);
    setOnboarding((prev) => {
      const next = completeOnboarding(prev);
      saveOnboarding(next);
      return next;
    });
  }, []);

  const startCampaignMission = useCallback((mission: CampaignMission) => {
    ensureAudio();
    setTraining(false);
    const frame = frameOf(garage.equipped);
    setVehicle(frame);
    setControls('arcade');
    setSeed(mission.seed);
    setCampaignMission(mission);
    setSetbackNotice(null);
    setStats(null);
    setSession((s) => s + 1);
    setScreen('playing');
  }, [ensureAudio, garage.equipped]);

  const handleCampaignVictory = useCallback((mission: CampaignMission, bonusCredits = 0) => {
    setDebriefMission(mission);
    setDebriefBonus(bonusCredits);
    setScreen('debrief');
  }, []);

  const handleConfirmDebrief = useCallback((chosenSalvage?: SalvageItem) => {
    if (debriefMission) {
      const updatedCampaign = completeCampaignMission(campaign, debriefMission.id, chosenSalvage);
      setCampaign(updatedCampaign);
      saveCampaign(updatedCampaign);
      const bonusScrap = chosenSalvage?.kind === 'scrap' ? chosenSalvage.value : 0;
      const totalCreditsEarned = missionRewardCredits(campaign, debriefMission) + debriefBonus + bonusScrap;
      setGarage((current) => {
        const nextGarage = grantCredits(current, totalCreditsEarned);
        saveGarage(nextGarage);
        return nextGarage;
      });
    }
    setDebriefMission(null);
    setCampaignMission(null);
    setDebriefBonus(0);
    setScreen('campaign');
  }, [campaign, debriefMission, debriefBonus]);

  const updateSettings = useCallback((next: Settings) => {
    setSettings(next);
    saveSettings(next);
    audioRef.current?.setVolume(next.volume);
    audioRef.current?.setMusicVolume(next.music);
  }, []);

  /**
   * Wipe progress and pull every piece of state back to a fresh install.
   *
   * A reload would be simpler, but the storage is cleared before this runs, so
   * re-reading the saves is enough — and it keeps an unsaved change to settings
   * (which the reset spares) from being thrown away.
   */
  const handleResetProgress = useCallback(() => {
    resetAllProgress();
    setCampaign(loadCampaign());
    setGarage(loadGarage());
    setRecords(loadRecords());
    setOnboarding(loadOnboarding());
    setCampaignMission(null);
    setDebriefMission(null);
    setDebriefBonus(0);
    setScreen('menu');
  }, []);

  const bankLoot = useCallback((amount: number) => {
    setGarage(current => grantCredits(current, amount));
  }, []);

  const handleGameOver = useCallback((s: GameStats) => {
    const { records: next, isBest, rank } = submitRecord(s);
    setRecords(next);
    // Winning in the sand pays out credits for the forge.
    const earned = creditsForRun(s, isBest);
    setGarage((current) => grantCredits(current, earned));
    // A lost campaign sortie is a committed loss: hull condition and salvage
    // are what the next attempt costs, and Command remembers.
    if (campaignMission) {
      const updated = recordCampaignFailure(campaign, campaignMission.id);
      setCampaign(updated);
      setSetbackNotice({
        operationNumber: campaignMission.operationNumber,
        title: campaignMission.title,
        setbacks: missionSetbacks(updated, campaignMission.id),
        hullMul: redeployHullMul(updated, campaignMission.id),
        salvageMul: salvageCreditsMul(updated, campaignMission.id),
        breached: missionIsBreached(updated, campaignMission.id),
      });
    } else {
      setSetbackNotice(null);
    }
    setStats({ ...s, isBest, rank, credits: earned + (s.lootCredits ?? 0), mechName: garage.mechName });
    setScreen('gameover');
  }, [garage.mechName, campaign, campaignMission]);

  if (screen === 'menu') {
    return (
      <Menu
        onStart={start}
        onOpenCampaign={() => setScreen('campaign')}
        onResetProgress={handleResetProgress}
        onboardPending={onboarding.pending && !training}
        // the campaign hint retires once a mission is in the books; the forge
        // hint once the player has mounted anything beyond the starter kit
        nudgeCampaign={campaign.completedMissionIds.length > 0 || campaign.activeMissionId !== null}
        nudgeForge={garage.customMechs.length > 0 || garage.blueprints.length > 0}
        onStartTraining={() => start('warden', 'arcade', '', true)}
        settings={settings}
        onSettings={updateSettings}
        records={records}
        garage={garage}
        onGarage={(next: GarageState) => {
          setGarage(next);
          saveGarage(next);
        }}
      />
    );
  }

  if (screen === 'campaign') {
    return (
      <CampaignMap
        campaign={campaign}
        garage={garage}
        onUpdateCampaign={(next) => {
          setCampaign(next);
          saveCampaign(next);
        }}
        onDeployMission={startCampaignMission}
        onOpenForge={() => setScreen('forge')}
        onBackToMenu={() => setScreen('menu')}
      />
    );
  }

  if (screen === 'forge') {
    return (
      <MechBuilder
        garage={garage}
        onBuild={(next) => {
          setGarage(next);
          saveGarage(next);
          setScreen('campaign');
        }}
        onCancel={() => setScreen('campaign')}
        accent="#c0f069"
      />
    );
  }

  return (
    <div className="app-viewport relative w-full bg-black">
      {screen === 'playing' && audio && (
        <GameView
          key={session}
          vehicle={vehicle}
          config={build}
          equipped={garage.equipped}
          paint={garage.paint}
          stepWeight={garageStepWeight(garage)}
          mechName={garage.mechName}
          controls={controls}
          seed={seed}
          audio={audio}
          settings={settings}
          onSettings={updateSettings}
          onLoot={bankLoot}
          onGameOver={handleGameOver}
          onAbort={() => setScreen(campaignMission ? 'campaign' : 'menu')}
          campaignMission={campaignMission}
          training={training}
          onTrainingDone={finishTraining}
          pilotSkills={campaignMission ? campaign.skills : undefined}
          threat={campaignMission?.threatLevel}
          startHullMul={campaignMission ? redeployHullMul(campaign, campaignMission.id) : undefined}
          onCampaignVictory={handleCampaignVictory}
          soundtrack={null}
        />
      )}
      {screen === 'debrief' && debriefMission && (
        <CampaignDebrief
          mission={debriefMission}
          credits={missionRewardCredits(campaign, debriefMission)}
          setbacks={missionSetbacks(campaign, debriefMission.id)}
          bonusCredits={debriefBonus}
          bonusAvailable={optionalBonusCredits(debriefMission.objectives)}
          onConfirmDebrief={handleConfirmDebrief}
        />
      )}
      {screen === 'gameover' && stats && (
        <GameOver
          stats={stats}
          records={records}
          campaignSetback={setbackNotice}
          onRetry={(fresh) => {
            if (campaignMission) {
              startCampaignMission(campaignMission);
            } else {
              start(vehicle, controls, fresh ? randomSeedCode() : seed);
            }
          }}
          onMenu={() => setScreen(campaignMission ? 'campaign' : 'menu')}
        />
      )}
    </div>
  );
}

