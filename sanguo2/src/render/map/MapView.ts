import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type { CityId, GameState } from '@core/types';
import { cityGenerals } from '@core/selectors';
import type { CityDef, RoadDef } from '@content/schemas';
import { localName } from '@content/i18n';
import {
  type CastleVariant,
  castleVariant,
  createArmyTexture,
  createCastleTexture,
  createChinaMapTexture,
} from './pixelArt';

const MAP_W = 1500;
const MAP_H = 960;

interface CityNodeView {
  container: Container;
  castleSprite: Sprite;
  plateBg: Graphics;
  label: Text;
  troopText: Text;
}

export class MapView {
  readonly world = new Container();
  private bgLayer = new Container();
  private roadLayer = new Container();
  private armyLayer = new Container();
  private cityLayer = new Container();
  private fxLayer = new Container();
  private selectionLayer = new Container();
  private selectionRing = new Graphics();
  private nodes = new Map<CityId, CityNodeView>();
  private castleTextureCache = new Map<string, Texture>();
  private armyTextureCache = new Map<number, Texture>();
  private activeFx: Array<{
    obj: Container | Graphics;
    life: number;
    maxLife: number;
    isRing?: boolean;
  }> = [];
  /** 行军动画：小旗从出兵城沿直线走向目标城 */
  private marches: Array<{
    sprite: Sprite;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    t: number;
    speed: number;
  }> = [];

  constructor(
    private cityDefs: CityDef[],
    private roadDefs: RoadDef[],
    private onSelectCity: (cityId: CityId) => void,
    private canTap: () => boolean,
  ) {
    this.world.addChild(
      this.bgLayer,
      this.roadLayer,
      this.selectionLayer,
      this.cityLayer,
      this.armyLayer,
      this.fxLayer,
    );
    this.drawBackground();
    this.drawRoads();
    this.initCities();
    this.selectionLayer.addChild(this.selectionRing);
  }

  get bounds(): { w: number; h: number } {
    return { w: MAP_W, h: MAP_H };
  }

  setRoadsVisible(visible: boolean): void {
    this.roadLayer.visible = visible;
  }

  private getCastleTexture(color: number, variant: CastleVariant): Texture {
    const key = `${color}:${variant}`;
    let tex = this.castleTextureCache.get(key);
    if (!tex) {
      tex = createCastleTexture(color, variant);
      this.castleTextureCache.set(key, tex);
    }
    return tex;
  }

  private getArmyTexture(color: number): Texture {
    let tex = this.armyTextureCache.get(color);
    if (!tex) {
      tex = createArmyTexture(color);
      this.armyTextureCache.set(color, tex);
    }
    return tex;
  }

  private drawBackground(): void {
    const mapTex = createChinaMapTexture();
    const bg = new Sprite(mapTex);
    bg.width = MAP_W;
    bg.height = MAP_H;
    this.bgLayer.addChild(bg);
  }

  private drawRoads(): void {
    const g = new Graphics();
    for (const r of this.roadDefs) {
      const a = this.cityDefs[r.a];
      const b = this.cityDefs[r.b];
      if (!a || !b) continue;
      if (r.terrain === 'road') {
        // Classic dotted tan highway
        this.drawDottedRoad(g, a.pos.x, a.pos.y, b.pos.x, b.pos.y, 0xd9c296, 4);
      } else {
        const color = r.terrain === 'river' ? 0x9ad1ff : r.terrain === 'pass' ? 0xf2b144 : 0xb38a5e;
        this.drawDottedRoad(g, a.pos.x, a.pos.y, b.pos.x, b.pos.y, color, 3);
      }
    }
    this.roadLayer.addChild(g);
  }

  private drawDottedRoad(
    g: Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: number,
    size: number,
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const step = 10;
    for (let d = 14; d < len - 14; d += step) {
      const t = d / len;
      const x = Math.round(x1 + dx * t);
      const y = Math.round(y1 + dy * t);
      g.rect(x - size / 2, y - size / 2, size, size)
        .fill({ color })
        .stroke({ width: 1, color: 0x241a10 });
    }
  }

  private initCities(): void {
    for (const def of this.cityDefs) {
      const container = new Container();
      container.position.set(def.pos.x, def.pos.y);
      container.eventMode = 'static';
      container.cursor = 'pointer';
      container.cullable = true;

      const castleSprite = new Sprite(
        this.getCastleTexture(0x888888, castleVariant(def.terrain, def.base.pop)),
      );
      castleSprite.anchor.set(0.5);
      castleSprite.scale.set(2.5);

      const plateBg = new Graphics();
      const label = new Text({
        text: localName(def.name),
        style: {
          fontFamily: '"Courier New", "Noto Sans SC", monospace',
          fontSize: 14,
          fontWeight: 'bold',
          fill: 0xf6efdc,
          stroke: { color: 0x000000, width: 3 },
        },
      });
      label.anchor.set(0.5, 0);
      label.position.set(0, 26);

      const troopText = new Text({
        text: '',
        style: {
          fontFamily: 'monospace',
          fontSize: 12,
          fontWeight: 'bold',
          fill: 0xffe48f,
          stroke: { color: 0x0b1021, width: 3 },
        },
      });
      troopText.anchor.set(0.5, 1);
      troopText.position.set(0, -25);

      container.addChild(castleSprite, plateBg, label, troopText);
      container.on('pointertap', () => {
        if (this.canTap()) {
          this.onSelectCity(def.id as CityId);
        }
      });

      this.cityLayer.addChild(container);
      this.nodes.set(def.id as CityId, {
        container,
        castleSprite,
        plateBg,
        label,
        troopText,
      });
    }
  }

  /** 地图上把「上个月刚易手」的城标个小红点，玩家一眼看到战线变化 */
  sync(state: GameState, selectedCityId: CityId | null, recentCapture?: CityId | null): void {
    for (const city of state.cities) {
      const node = this.nodes.get(city.id);
      const def = this.cityDefs[city.id];
      if (!node || !def) continue;

      const faction = city.ownerId !== undefined ? state.factions[city.ownerId] : undefined;
      const color = faction ? faction.color : 0x7a7670;
      node.castleSprite.texture = this.getCastleTexture(
        color,
        castleVariant(def.terrain, city.pop),
      );
      node.label.text = localName(def.name);

      // Classic FC dark nameplate behind city name
      const pw = Math.max(44, node.label.width + 10);
      node.plateBg.clear();
      node.plateBg
        .rect(-pw / 2, 24, pw, 19)
        .fill({ color: 0x000000 })
        .stroke({ width: 2, color: faction ? color : 0xc8bfa8 });

      const troops = cityGenerals(state, city.id).reduce((a, g) => a + g.troops, 0);
      const isFresh = recentCapture !== undefined && recentCapture === city.id;
      node.troopText.text =
        troops > 0 ? `${(troops / 1000).toFixed(1)}k${isFresh ? ' ●' : ''}` : '';
      node.troopText.style.fill = isFresh ? 0xffd166 : 0xffe48f;
    }

    this.selectionRing.clear();
    if (selectedCityId !== null) {
      const def = this.cityDefs[selectedCityId];
      if (def) {
        // Blinking-style golden pixel bracket around selected castle
        const x = def.pos.x;
        const y = def.pos.y;
        this.selectionRing.rect(x - 27, y - 27, 54, 54).stroke({ width: 2.5, color: 0xffd166 });
      }
    }

    void this.armyLayer;
  }

  /** 出兵动画：旗帜沿道路方向移动，抵达后淡出 [推定]（原版地图上有行军演出） */
  spawnMarch(fromCityId: CityId, toCityId: CityId, color: number): void {
    const a = this.cityDefs[fromCityId];
    const b = this.cityDefs[toCityId];
    if (!a || !b) return;
    const sprite = new Sprite(this.getArmyTexture(color));
    sprite.anchor.set(0.5);
    sprite.position.set(a.pos.x, a.pos.y - 6);
    this.armyLayer.addChild(sprite);
    this.marches.push({
      sprite,
      x1: a.pos.x,
      y1: a.pos.y - 6,
      x2: b.pos.x,
      y2: b.pos.y - 6,
      t: 0,
      speed: 1 / 1100, // 约 1.1 秒走完全程
    });
  }

  private updateMarches(deltaMS: number): void {
    this.marches = this.marches.filter((m) => {
      m.t += deltaMS * m.speed;
      const t = Math.min(1, m.t);
      m.sprite.position.set(
        m.x1 + (m.x2 - m.x1) * t,
        m.y1 + (m.y2 - m.y1) * t - Math.sin(t * Math.PI) * 10,
      );
      m.sprite.alpha = t > 0.85 ? 1 - (t - 0.85) / 0.15 : 1;
      if (m.t >= 1) {
        this.armyLayer.removeChild(m.sprite);
        m.sprite.destroy();
        return false;
      }
      return true;
    });
  }

  spawnCityFx(cityId: CityId, labelText: string, color = 0x7ee8fa): void {
    const def = this.cityDefs[cityId];
    if (!def) return;

    const ring = new Graphics();
    ring.circle(0, 0, 20).stroke({ width: 3, color });
    ring.position.set(def.pos.x, def.pos.y);
    this.fxLayer.addChild(ring);
    this.activeFx.push({ obj: ring, life: 0, maxLife: 650, isRing: true });

    const box = new Container();
    box.position.set(def.pos.x, def.pos.y - 26);
    const txt = new Text({
      text: labelText,
      style: {
        fontFamily: '"Courier New", "Noto Sans SC", monospace',
        fontSize: 17,
        fontWeight: 'bold',
        fill: color,
        stroke: { color: 0x000000, width: 5 },
      },
    });
    txt.anchor.set(0.5, 1);
    box.addChild(txt);
    this.fxLayer.addChild(box);
    this.activeFx.push({ obj: box, life: 0, maxLife: 1300 });
  }

  updateFx(deltaMS: number): void {
    this.updateMarches(deltaMS);
    const next: typeof this.activeFx = [];
    for (const fx of this.activeFx) {
      fx.life += deltaMS;
      const t = Math.min(1, fx.life / fx.maxLife);
      if (fx.isRing) {
        fx.obj.scale.set(1 + t * 1.1);
        fx.obj.alpha = 1 - t;
      } else {
        fx.obj.y -= deltaMS * 0.032;
        fx.obj.alpha = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
      }
      if (fx.life < fx.maxLife) {
        next.push(fx);
      } else {
        this.fxLayer.removeChild(fx.obj);
        fx.obj.destroy({ children: true });
      }
    }
    this.activeFx = next;
  }
}
