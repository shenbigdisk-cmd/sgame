import { Container, Sprite } from 'pixi.js';
import { Painter } from '../art/Painter';
import { buildScenery, SceneryLayers } from '../art/Scenery';
import { drawBarrel, drawCrate, drawHaystack, drawHorseProp, drawLantern, drawRock, drawTent, drawTree, drawPickup, PickupKind } from '../art/StageProps';
import { painterSprite, painterTexture } from '../art/SpriteBank';
import { Theme } from '../art/Scenery';

export interface PropSprite {
  sprite: Sprite;
  kind: string;
  x: number;
  z: number;
  w: number;
  h: number;
  hp: number;
  drop: PickupKind | null;
  broken: boolean;
  crackSprite: Sprite | null;
}

export interface StageVisuals {
  root: Container;
  bands: { c: Container; parallax: number }[];
  props: PropSprite[];
  horses: { sprite: Sprite; x: number; z: number; used: boolean }[];
  tileW: number;
}

const PROP_ART: Record<string, () => Painter> = {
  crate: () => drawCrate(false),
  barrel: () => drawBarrel(),
  tent: () => drawTent(),
  tree: () => drawTree(),
  lantern: () => drawLantern(),
  hay: () => drawHaystack(),
  rock: () => drawRock(),
};

/** Build a stage: three parallax bands + walkable ground + props, all tiled. */
export function buildStageVisuals(theme: Theme, script: {
  props: { kind: string; x: number; z?: number; drop?: string }[];
  horses: number[];
}, stageWidth: number): StageVisuals {
  const root = new Container();
  const layers: SceneryLayers = buildScenery(theme, 7);
  const tileW = layers.sky.w;
  const repeats = Math.ceil(stageWidth / tileW) + 1;

  const band = (p: Painter, parallax: number): Container => {
    const c = new Container();
    for (let i = 0; i < repeats; i++) {
      const s = new Sprite(painterTexture(p));
      s.x = i * tileW;
      c.addChild(s);
    }
    c.zIndex = parallax;
    root.addChild(c);
    return c;
  };

  const skyC = band(layers.sky, 0);
  const farC = band(layers.far, 14);
  const midC = band(layers.mid, 22);
  const nearC = band(layers.near, 24);
  const groundC = band(layers.ground, 26);

  const props: PropSprite[] = [];
  const cratesTex = new Map<string, ReturnType<typeof painterTexture>>();
  for (const def of script.props) {
    const art = PROP_ART[def.kind] ?? PROP_ART.crate;
    const key = def.kind;
    if (!cratesTex.has(key)) cratesTex.set(key, painterTexture(art()));
    const p = art();
    const s = new Sprite(cratesTex.get(key));
    s.anchor.set(0.5, 1);
    const z = def.z ?? 180;
    s.x = def.x;
    s.y = z;
    s.zIndex = z;
    root.addChild(s);
    props.push({
      sprite: s,
      kind: def.kind,
      x: def.x,
      z,
      w: p.w * 0.8,
      h: p.h * 0.8,
      hp: def.kind === 'tent' || def.kind === 'tree' ? 3 : 2,
      drop: (def.drop as PickupKind) ?? null,
      broken: false,
      crackSprite: null,
    });
  }

  const horses: { sprite: Sprite; x: number; z: number; used: boolean; base: Sprite }[] = [];
  for (const hx of script.horses) {
    const art = drawHorseProp(0);
    const s = new Sprite(painterTexture(art));
    s.anchor.set(0.5, 1);
    s.x = hx;
    s.y = 186;
    s.zIndex = 186;
    root.addChild(s);
    horses.push({ sprite: s, x: hx, z: 186, used: false, base: s });
  }

  return {
    root,
    bands: [
      { c: skyC, parallax: 0 },
      { c: farC, parallax: 0.25 },
      { c: midC, parallax: 0.55 },
      { c: nearC, parallax: 0.8 },
      { c: groundC, parallax: 1 },
    ],
    props,
    horses,
    tileW,
  };
}

export function scrollStage(stage: StageVisuals, camX: number): void {
  for (const b of stage.bands) {
    const off = camX * b.parallax;
    const shift = -(off % stage.tileW);
    for (let i = 0; i < b.c.children.length; i++) {
      const s = b.c.children[i] as Sprite;
      s.x = Math.round(shift + i * stage.tileW);
    }
  }
  for (const p of stage.props) p.sprite.x = Math.round(p.x - camX);
  for (const h of stage.horses) h.sprite.x = Math.round(h.x - camX);
}

export { drawPickup, painterSprite };
