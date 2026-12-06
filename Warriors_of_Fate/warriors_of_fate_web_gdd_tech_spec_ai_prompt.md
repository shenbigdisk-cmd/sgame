# Project: Dynasty Striker (三国吞食天地 Web 现代化重制版)
## Comprehensive Game Design Document, Technical Specification & AI Master Prompt

---

## 1. Deep Research: Why *Tenchi wo Kurau II* (三国吞食天地2 / Warriors of Fate) Is Iconic

Released by Capcom in 1992 on the CPS-1 arcade board, *Tenchi wo Kurau II: Sekiheki no Tatakai* (known globally as *Warriors of Fate* and in Chinese arcades as **三国志2 / 三国吞食天地2**) is widely considered one of the greatest 2.5D belt-scrolling beat 'em ups ever made.

### Core Pillars That Made It Legendary
1. **Visceral "Capcom Feel" (打击感):**
   - **Hitstop (Freeze Frames):** 3–6 frames of impact freeze on heavy hits, making every punch, slash, and slam feel weighty.
   - **Knockback & Crowd Control:** Throwing one enemy into a crowd knocks down everyone in their path.
   - **Finishers (Fatalities):** Killing enemies with heavy/special attacks or bladed weapons triggers dramatic finishing animations (knocking helmets off, sending enemies flying).
2. **5 Distinct Playable Shu Generals (五虎上将风格):**
   - **Guan Yu (关羽):** Balanced powerhouse; bare-handed melee, Green Dragon Crescent Blade on horseback; flying elbow & jumping backbreaker.
   - **Zhang Fei (张飞):** Heavy grappler; slow but devastating; spinning piledriver, suplex, and biting grab.
   - **Zhao Yun (赵云):** Agile swordsman; long reach, fast combos, air-throw specialist, spear on horseback.
   - **Huang Zhong (黄忠):** Ranged archer; fires arrows across the lane, triple-shot special, fragile up close but lethal with spacing.
   - **Wei Yan (魏延):** Combo specialist; saber fighter with a *Street Fighter*-style Flash Kick (倒挂金钩).
3. **Mounted Combat (骑马系统):**
   - Walking up to a horse lets you mount it, fundamentally changing your moveset: extended weapon reach, horse charge (multi-hit trample), quick-reverse turn, and mounted special attacks.
4. **Command Inputs in a Beat 'Em Up:**
   - Beyond simple `Attack` and `Jump` buttons, Capcom introduced *Street Fighter II*-style directional inputs (e.g., `↓ ↑ + Attack`, `→ → + Attack` dash attacks, and `Attack + Jump` health-draining Desperation Attack).
5. **Interactive Stages, Weapons & Bonus Rounds:**
   - Pickable weapons (swords, spears, hammers, and hidden legendary weapons like the *Qinggang Sword* 青釭剑).
   - Destructible crates/barrels dropping healing food (meat buns, roast chicken) and score treasures.
   - Iconic **Bonus Stages** (e.g., the button-mashing Meat Bun Eating Contest / 吃包子大赛).

---

## 2. Modernization Blueprint (Making It Better for the Modern Web)

To make a lightweight web version that feels both nostalgic and genuinely *better* than a 1992 ROM:

| Classic Arcade Limitation | Modernized Web Upgrade |
| :--- | :--- |
| **4:3 Aspect Ratio & Cluttered Screen** | **16:9 Widescreen** (logical resolution `640x360` or `480x270` scaled crisp nearest-neighbor) with dynamic camera zoom on boss finishers. |
| **Quarter-Munching Unfair Damage** | **Perfect Dodge / Roll (`Shift` / `L`)** with brief i-frames and a **Parry/Counter** window, rewarding skill over coin-feeding. |
| **Only 2 Buttons + Tricky Motion Inputs** | **Dual Input Mode:** Support classic motion inputs *plus* a dedicated **Special Skill button** and **Musou/Ultimate Gauge** (builds via combos, doesn't drain HP). |
| **Static Single-Run Arcade Loop** | **Combo Counter & Style Rank (D → S)**, floating damage numbers (toggleable), and an optional **Endless Arena / Boss Rush** mode. |
| **Arcade Cabinet Only** | **Zero-Install Web App:** Instant load, Keyboard + Full **Gamepad API** (Xbox/PS/Switch controllers) + Responsive Mobile Touch Controls. |
| **Flat Sprites** | **2.5D Lighting & Juice:** Dynamic ground shadows, additive-blend hit sparks, slash trails, screen shake, and optional **CRT Scanline Shader**. |

---

## 3. Recommended Tech Stack

For a lightweight, high-FPS 2.5D web beat 'em up, **PixiJS v8 + TypeScript + Vite** is the optimal choice.

### Why PixiJS v8 (Instead of Phaser or Three.js)?
* **Custom 2.5D Belt-Scroller Physics:** Standard 2D physics engines (like Phaser's Arcade Physics or Matter.js) are built for flat `X/Y` top-down or side-scrolling games. Beat 'em ups require a **fake-3D `(x, y, z)` coordinate system** (horizontal `x`, jump height `y`, lane depth `z`). Writing a clean, custom 2.5D AABB collision system in TypeScript on top of PixiJS is much simpler, faster, and less buggy than fighting a 2D physics engine.
* **WebGPU & WebGL2 Auto-Fallback:** PixiJS v8 automatically uses WebGPU where available and falls back to WebGL2, delivering locked 60–120 FPS even with 30+ enemies and hundreds of particles.
* **Ultra-Lightweight Bundle:** Tree-shakeable with Vite; loads in under a second.

### Full Stack Summary
- **Language:** TypeScript (Strict Mode)
- **Renderer:** `pixi.js` (v8.x)
- **Bundler / Dev Server:** `vite` (v5/v6+)
- **Audio:** `howler` (or lightweight native Web Audio API synthesizer for zero-asset prototyping)
- **Architecture:** Lightweight Data-Driven **ECS (Entity-Component-System)** or **Modular Entity + FSM (Finite State Machine)** pattern. *(For AI-assisted development, a clean Modular Entity + Component/FSM architecture is easiest to read, debug, and extend).*

---

## 4. Technical Specifications & Core Architecture

### 4.1 The 2.5D Coordinate System (`x, y, z`)
Every entity in the world exists in 3D space, projected onto the 2D PixiJS canvas:
- **`x`**: Horizontal position along the scrolling stage (`0` to `stageWidth`).
- **`z`**: Depth position on the walkable floor lane (e.g., `zMin = 180` to `zMax = 340`).
- **`y`**: Vertical elevation above the ground (`y >= 0`, where `0` is on the floor and positive `y` is jumping in the air).

**Screen Projection Formula:**
```ts
sprite.x = Math.round(entity.x);
sprite.y = Math.round(entity.z - entity.y);
sprite.zIndex = Math.round(entity.z); // Automatic depth sorting!

// Ground shadow always stays on the floor (y = 0)
shadow.x = Math.round(entity.x);
shadow.y = Math.round(entity.z);
shadow.scale.set(Math.max(0.4, 1 - entity.y / 150)); // Shrinks as entity jumps higher
```

### 4.2 Deterministic Fixed-Timestep Loop & Hitstop
Decouple game simulation from monitor refresh rate (60Hz, 120Hz, 144Hz):
- **Fixed Step:** `FIXED_DT = 1 / 60` (16.667ms).
- **Hitstop Manager:** Maintain a `hitstopFrames` counter. When a heavy attack lands, set `hitstopFrames = 4`. While `hitstopFrames > 0`, decrement it each tick and **skip entity physics/animation updates** while still running **Camera Shake** and **Hit Flash**. This creates the signature Capcom arcade impact.

### 4.3 3D AABB Hitbox & Hurtbox System
Attacks spawn temporary **Hitboxes** relative to the attacker's facing direction (`facing: 1 | -1`). A hit registers when an attacker's Hitbox overlaps a target's Hurtbox across all 3 axes:
```ts
interface Box3D {
  x: number; width: number;  // Horizontal reach
  y: number; height: number; // Vertical height (allows anti-air & jump attacks)
  z: number; depth: number;  // Lane thickness (typically 20–30px)
}
```
- **Multi-hit Prevention:** Each attack instance has a unique `attackId` and a `hitEntities: Set<string>` so a single swing doesn't hit the same enemy 10 times in 10 frames.

### 4.4 Input System & Command Buffer
- Support **Keyboard** (`WASD`/Arrows, `J` Attack, `K` Jump, `L` Dodge/Special, `U` Musou), **Gamepad API**, and **On-Screen Touch**.
- **Input Buffer (12 frames):** Store recent directional/button presses with timestamps to cleanly detect:
  - **Double-Tap Dash:** `→, →` within 12 frames.
  - **Combo Chaining:** Pressing `Attack` during the active/recovery frames of `Attack1` queues `Attack2` → `Attack3` → `Attack4 (Finisher)`.
  - **Classic Specials:** `↓ ↑ + Attack` or `Attack + Jump` (Desperation).

### 4.5 Entity Finite State Machine (FSM)
Every fighter (Player & Enemy) uses a strict state machine:
- `IDLE`, `WALK`, `DASH`
- `ATTACK_1`, `ATTACK_2`, `ATTACK_3`, `ATTACK_FINISHER`
- `JUMP`, `JUMP_ATTACK`
- `GRAB_HOLD`, `THROW`
- `SPECIAL`, `DESPERATION`
- `MOUNTED_IDLE`, `MOUNTED_MOVE`, `MOUNTED_ATTACK`, `MOUNTED_CHARGE`
- `HURT` (hitstun), `KNOCKDOWN` (launched in air, bounces on floor, brief ground invincibility), `GETUP`, `DEAD`

### 4.6 Enemy AI Director (The Capcom "Token" System)
In classic beat 'em ups, if 8 enemies all attack simultaneously, the game is unplayable. Implement an **AI Director**:
- **Attack Tokens:** Only `MAX_ACTIVE_ATTACKERS = 2` enemies can hold an Attack Token at a time.
- **Active Attackers:** Move directly to the player's `z` lane and optimal `x` range, telegraph briefly, and attack.
- **Flankers / Waiters:** Enemies without a token circle at a distance, try to flank the opposite side of the player, or taunt, waiting for a token to free up.

### 4.7 Camera & Wave-Lock System
- Camera smoothly follows the player horizontally (`cameraX`), clamped to `[0, stageWidth - viewWidth]`.
- **Wave Triggers:** When `cameraX` reaches a trigger point (e.g., `x = 800`), the camera locks (`isLocked = true`), spawns a wave of enemies from left/right off-screen edges, and unlocks with a flashing **"GO ->"** HUD arrow once all wave enemies are defeated.

### 4.8 Procedural Placeholder Graphics (Zero-Asset Playability)
To ensure the game is **100% playable immediately** before custom pixel-art sprites are drawn:
- Build a `ProceduralSpriteFactory` using PixiJS `Graphics` to render crisp, stylized retro-arcade characters (distinct color palettes, helmets/beards/weapons for Guan Yu, Zhang Fei, Zhao Yun, horses, and Wei soldiers) with animated limbs/weapon swing arcs and hit-flash shaders.
- Design the renderer so swapping procedural graphics for `Spritesheet` JSON/PNGs later requires changing only the visual component, not game logic.

---

## 5. Recommended Project Directory Structure

```text
dynasty-striker/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── main.ts                  # Bootstrap PixiJS v8 App & Game Engine
    ├── core/
    │   ├── Game.ts              # Main fixed-timestep loop, hitstop, state manager
    │   ├── InputManager.ts      # Keyboard, Gamepad, Touch + 12-frame input buffer
    │   ├── Camera.ts            # Smooth follow, wave-lock bounds, screen shake
    │   └── AudioManager.ts      # Web Audio API retro arcade SFX synthesizer
    ├── world/
    │   ├── World.ts             # Entity registry, 2.5D Z-sorting, collision checks
    │   ├── StageData.ts         # Stage 1: Battle of Bowang (waves, props, boss)
    │   └── WaveManager.ts       # Wave triggers, enemy spawning, "GO ->" indicator
    ├── entities/
    │   ├── Entity.ts            # Base 2.5D entity (x, y, z, vx, vy, vz, shadow)
    │   ├── Fighter.ts           # HP, FSM, combat stats, hurtbox, hit-flash
    │   ├── Player.ts            # Hero-specific combos, grabs, mounting, Musou
    │   ├── Enemy.ts             # Enemy archetypes (Grunt, Archer, Heavy, Boss)
    │   ├── Horse.ts             # Mountable horse entity & charge mechanics
    │   ├── Pickup.ts            # Weapons (Qinggang Sword) & Food (Meat Buns)
    │   └── Projectile.ts        # Arrows, shockwaves, thrown knives
    ├── systems/
    │   ├── CombatSystem.ts      # 3D AABB hitbox/hurtbox resolution, knockback
    │   ├── AIDirector.ts        # Attack token allocation & flanking behavior
    │   └── VFXSystem.ts         # Hit sparks, slash arcs, floating damage, dust
    ├── graphics/
    │   └── ProceduralSprites.ts # Stylized PixiJS Graphics rigs (swappable for spritesheets)
    └── ui/
        └── HUD.ts               # Arcade HUD: Portrait, HP bar, Musou bar, Boss HP, Combo
```

---

## 6. AI Master Prompt (Copy & Paste to Build the Game)

> **How to use:** Paste this prompt into your AI coding assistant (Cursor, Claude Code, Windsurf, etc.). It is structured in **Phases** so the AI builds a rock-solid, bug-free playable game step by step.

```markdown
You are a Senior Game Engine Architect and TypeScript/PixiJS v8 specialist.
We are building **Dynasty Striker (三国吞食天地 Web)**, a modernized, lightweight 2.5D belt-scrolling arcade beat 'em up inspired by Capcom's *Tenchi wo Kurau II / Warriors of Fate*.

### Tech Stack & Constraints
- **Vite + TypeScript (Strict Mode) + PixiJS v8** (`pixi.js`).
- **Logical Resolution:** `640x360` (16:9), scaled cleanly to fit the browser window with crisp nearest-neighbor scaling (`roundPixels: true`).
- **Zero External Assets Required Initially:** Use PixiJS `Graphics` to create stylized, readable retro-arcade characters, weapons, horses, and parallax backgrounds so the game is immediately playable and looks great. Keep visual rendering decoupled so spritesheets can be swapped in later.
- **Audio:** Use a lightweight native Web Audio API synthesizer (`AudioManager.ts`) to generate punchy retro arcade hit sounds, sword slashes, horse gallops, and pickup chimes without external MP3s.

### Core Technical Requirements
1. **2.5D Coordinate System:** Every entity has `(x, y, z)` where `x` is horizontal, `z` is floor depth (`190` to `340`), and `y >= 0` is jump height. Screen position is `(x, z - y)`. Enable `sortableChildren = true` on the world container and set `zIndex = Math.round(z)`. Render a ground shadow at `(x, z)`.
2. **Fixed-Timestep Loop:** 60Hz deterministic simulation (`dt = 1/60`) with a **Hitstop (freeze frame)** system (3–5 frames on heavy hits) and **Camera Shake**.
3. **3D AABB Combat:** Hitboxes and Hurtboxes check overlap on `x`, `y`, and `z`. Include hitstun, knockback, airborne launch, ground bounce, and brief invincibility on knockdown recovery.
4. **Controls:**
   - `WASD` or Arrow Keys: 8-way movement (double-tap Left/Right to Dash).
   - `J`: Attack (4-hit combo chain, Dash Attack, Jump Attack).
   - `K`: Jump.
   - `L`: Dodge Roll (with i-frames) / Special Attack (`Down + L` or `J + K` Desperation Attack).
   - `U`: Musou / Rage Ultimate (when gauge is full).
   - Also support basic Gamepad API polling.
5. **Playable Heroes (Character Select Screen):**
   - **Guan Yu (关羽):** Balanced, heavy hits, Flying Elbow special.
   - **Zhao Yun (赵云):** Fast, long sword reach, Rising Dragon Slash.
   - **Zhang Fei (张飞):** Slow powerhouse, massive knockback, Whirlwind Smash.
6. **AI Director:** Implement a 2-token attack system so enemies surround and flank the player naturally without all attacking on the exact same frame.
7. **Signature Features:**
   - **Mountable Horse:** Appears in Stage 1; walking up to it mounts the player, granting faster speed, extended weapon reach, and a multi-hit Horse Charge.
   - **Destructible Crates:** Drop healing Meat Buns (包子) and a pickable **Qinggang Sword (青釭剑)** that boosts attack range and damage.
   - **Stage 1 (Battle of Bowang 博望坡):** Parallax scrolling forest/campground, 3 wave-lock arenas with flashing "GO ->" prompt, culminating in a Boss Fight against **Li Dian (李典)** with a dedicated Boss HP bar.
   - **Arcade HUD:** Character portrait, HP bar, Musou bar, Score, Combo Counter with Style Rank (D to S), and Title/Character Select/Game Over/Victory overlays.

### Execution Plan
Please build this cleanly in phases, confirming each phase compiles with `npm run build` and has zero TypeScript errors:
- **Phase 1:** Project setup (`vite`, `typescript`, `pixi.js`), 2.5D `World`, `Camera`, `InputManager`, and a playable hero walking, dashing, and jumping with ground shadows on a parallax stage.
- **Phase 2:** `CombatSystem` (3D AABB hitboxes), 4-hit combo FSM, Hitstop, Camera Shake, VFX (hit sparks, slash arcs, floating damage), and `AudioManager`.
- **Phase 3:** `Enemy` archetypes (Wei Grunt, Archer, Heavy), `AIDirector` (token system), `WaveManager` (camera lock + "GO ->"), and Destructible Crates with Food/Weapon pickups.
- **Phase 4:** `Horse` mounting system, Boss Fight (Li Dian), Character Select screen (Guan Yu, Zhao Yun, Zhang Fei), and full Arcade HUD.

Start now with **Phase 1** and scaffold the project structure.
```