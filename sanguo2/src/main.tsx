import { render } from 'preact';
import { effect } from '@preact/signals';
import {
  game,
  lastEventBatch,
  localeSignal,
  selectedCityId,
  showRoads,
  staticContent,
} from '@client/store';
import { createPixiApp } from '@render/app';
import { Camera } from '@render/camera';
import { MapView } from '@render/map/MapView';
import { App } from '@ui/App';
import '@ui/styles/app.css';

async function bootstrap(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) return;

  const pixiHost = document.createElement('div');
  pixiHost.id = 'pixi-host';
  const uiHost = document.createElement('div');
  root.replaceChildren(pixiHost, uiHost);

  render(<App />, uiHost);

  const app = await createPixiApp(pixiHost);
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

  app.ticker.add((ticker) => {
    mapView.updateFx(ticker.deltaMS);
  });

  effect(() => {
    mapView.setRoadsVisible(showRoads.value);
  });

  effect(() => {
    void localeSignal.value;
    mapView.sync(game.value, selectedCityId.value);
  });

  effect(() => {
    const batch = lastEventBatch.value;
    for (const ev of batch) {
      if (ev.type === 'taskCompleted') {
        mapView.spawnCityFx(ev.cityId, ev.deltaText, 0x7ee8fa);
      } else if (ev.type === 'armyMoved') {
        mapView.spawnCityFx(ev.fromCityId, '出征!', 0xffd166);
      } else if (ev.type === 'battleResolved') {
        mapView.spawnCityFx(
          ev.cityId,
          ev.attackerWon ? '攻克!' : '守住!',
          ev.attackerWon ? 0xffd166 : 0x7ee8fa,
        );
      } else if (ev.type === 'officerRecruited' && ev.success) {
        mapView.spawnCityFx(ev.cityId, '登用成功!', 0x80ed99);
      }
    }
  });
}

void bootstrap();
