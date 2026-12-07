import { render } from 'preact';
import { effect } from '@preact/signals';
import {
  activeBattle,
  game,
  lastEvents,
  localeSignal,
  mapZoom,
  recentCapture,
  selectedCityId,
  showRoads,
  staticContent,
} from '@client/store';
import { setMusicTrack } from '@client/music';
import { createPixiApp } from '@render/app';
import { Camera } from '@render/camera';
import { MapView } from '@render/map/MapView';
import { App, tryLoadAutosave } from '@ui/App';
import '@ui/styles/app.css';
import '@ui/styles/fc.css';
import { bootHint, installBootGuards, renderBootError } from '@client/bootError';

async function bootstrap(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) return;
  installBootGuards(root);

  const pixiHost = document.createElement('div');
  pixiHost.id = 'pixi-host';
  const uiHost = document.createElement('div');
  root.replaceChildren(pixiHost, uiHost);
  render(<App />, uiHost);
  // 有自动存档时继续上次进度（失败则保持新开局）
  void tryLoadAutosave();

  // 地图渲染失败（无 WebGL 等）不应让整个界面白屏：UI 先渲染，地图降级
  let app: Awaited<ReturnType<typeof createPixiApp>>;
  try {
    app = await createPixiApp(pixiHost);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // 只在控制台告知，界面继续可用（侧栏、指令、战报都不依赖 Pixi）
    console.warn('[sanguo] 地图渲染初始化失败：', msg, '（界面仍可用）');
    return;
  }
  let camera: Camera | null = null;

  const mapView = new MapView(
    staticContent.cities,
    staticContent.roads,
    (cityId) => {
      selectedCityId.value = cityId;
    },
    () => !(camera?.wasDrag ?? false),
  );

  app.stage.addChild(mapView.world);
  camera = new Camera(mapView.world, app.stage, mapView.bounds, () => ({
    w: app.screen.width,
    h: app.screen.height,
  }));

  app.ticker.add((ticker) => mapView.updateFx(ticker.deltaMS));

  effect(() => mapView.setRoadsVisible(showRoads.value));

  // 进战场切战斗曲，回到内政切回平曲 [推定]
  effect(() => setMusicTrack(activeBattle.value ? 'battle' : 'peace'));

  // 顶栏缩放按钮：整体缩放世界容器
  effect(() => {
    const z = mapZoom.value;
    mapView.world.scale.set(z);
  });

  effect(() => {
    void localeSignal.value;
    mapView.sync(game.value, selectedCityId.value, recentCapture.value);
  });

  effect(() => {
    for (const ev of lastEvents.value) {
      if (ev.type === 'taskDone') {
        mapView.spawnCityFx(ev.cityId, ev.text, 0x8be9fd);
      } else if (ev.type === 'economy') {
        mapView.spawnCityFx(
          ev.cityId,
          ev.kind === 'gold' ? `+金${ev.gold}` : `+米${ev.rice}`,
          0xf5d76e,
        );
      } else if (ev.type === 'disaster') {
        mapView.spawnCityFx(
          ev.cityId,
          ev.kind === 'flood' ? '水灾' : ev.kind === 'drought' ? '旱灾' : '民变',
          0xff6b6b,
        );
      } else if (ev.type === 'cityCaptured') {
        mapView.spawnCityFx(ev.cityId, '陷落!', 0xffd166);
      } else if (ev.type === 'search' && ev.found === 'general') {
        mapView.spawnCityFx(ev.cityId, '得贤才!', 0x80ed99);
      } else if (ev.type === 'march') {
        mapView.spawnCityFx(ev.fromCityId, '出征!', 0xffd166);
        const faction = game.value.factions[ev.factionId];
        mapView.spawnMarch(ev.fromCityId, ev.toCityId, faction?.color ?? 0xffd166);
      }
    }
  });

  void camera;
}

void bootstrap().catch((e: unknown) => {
  const root = document.getElementById('app');
  const msg = e instanceof Error ? e.message : String(e);
  if (root) {
    renderBootError(root, {
      message: msg,
      hint: bootHint(msg),
      ...(e instanceof Error && e.stack ? { stack: e.stack } : {}),
    });
  }
  console.error('[sanguo] 启动失败', e);
});
