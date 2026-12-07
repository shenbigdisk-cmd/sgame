export type Button = 'attack' | 'jump' | 'start' | 'coin' | 'special' | 'mute' | 'crt' | 'pause' | 'stageSelect';

interface Press {
  button: Button;
  frame: number;
}

interface DirTap {
  dir: 'left' | 'right' | 'up' | 'down';
  frame: number;
}

const KEYMAP: Record<string, Button | 'left' | 'right' | 'up' | 'down'> = {
  KeyJ: 'attack',
  KeyZ: 'attack',
  KeyK: 'jump',
  KeyX: 'jump',
  Space: 'jump',
  KeyL: 'special',
  KeyC: 'special',
  Enter: 'start',
  NumpadEnter: 'start',
  Digit5: 'coin',
  KeyM: 'mute',
  F2: 'crt',
  F1: 'stageSelect',
  Tab: 'stageSelect',
  Escape: 'pause',
  KeyP: 'pause',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
};

/**
 * Arcade input: keyboard + gamepad + touch, with a small press buffer so
 * combos and double taps feel responsive at 60Hz.
 */
export class Input {
  private down = new Set<string>();
  private pressedThisFrame = new Set<Button>();
  private heldButtons = new Set<Button>();
  private buffer: Press[] = [];
  private taps: DirTap[] = [];
  private frame = 0;
  private dashDir: 1 | -1 | 0 = 0;
  private dashFrame = -999;

  public axisX = 0;
  public axisZ = 0;
  /** true when the player is holding the attack button (for rapid fire) */
  public attackHeld = false;

  private touch = { x: 0, z: 0 };
  private touchHeld = new Set<Button>();
  private touchQueue = new Set<Button>();
  private prevPad = new Map<number, boolean>();
  private prevPadDir = { left: false, right: false, up: false, down: false };

  private onKeyDown = (e: KeyboardEvent): void => {
    const mapped = KEYMAP[e.code];
    if (mapped) {
      e.preventDefault();
      if (['left', 'right', 'up', 'down'].includes(mapped)) {
        if (!this.down.has(e.code)) this.registerTap(mapped as DirTap['dir']);
      } else if (!this.down.has(e.code)) {
        // queue it: a tap shorter than one fixed step must still register
        this.pendingPresses.add(mapped as Button);
      }
    }
    if (!this.down.has(e.code)) this.down.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.down.delete(e.code);
  };

  private onBlur = (): void => {
    this.down.clear();
    this.heldButtons.clear();
  };

  constructor() {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  public destroy(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }

  private registerTap(dir: DirTap['dir']): void {
    const last = [...this.taps].reverse().find((t) => t.frame === this.frame - 1 || this.frame - t.frame <= 14);
    this.taps.push({ dir, frame: this.frame });
    if ((dir === 'left' || dir === 'right') && last && last.dir === dir && this.frame - last.frame <= 14) {
      this.dashDir = dir === 'right' ? 1 : -1;
      this.dashFrame = this.frame;
    }
  }

  public setTouchAxis(x: number, z: number): void {
    this.touch.x = x;
    this.touch.z = z;
  }

  public setTouchButton(b: Button, pressed: boolean): void {
    if (pressed) {
      if (!this.touchHeld.has(b)) this.touchQueue.add(b);
      this.touchHeld.add(b);
    } else {
      this.touchHeld.delete(b);
    }
  }

  /** Called once per fixed tick. */
  public update(): void {
    this.frame++;
    this.pressedThisFrame.clear();
    this.heldButtons.clear();
    const prevDown = this.prevDirDown;
    this.dirPressed.clear();
    for (const d of ['left', 'right', 'up', 'down'] as const) {
      const nowDown = this.down.has(
        { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS' }[d]
      ) || this.down.has(
        { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' }[d]
      ) || (d === 'left' && this.touch.x < -0.4) || (d === 'right' && this.touch.x > 0.4);
      if (nowDown && !prevDown.has(d)) this.dirPressed.add(d);
    }
    this.prevDirDown = new Set(
      (['left', 'right', 'up', 'down'] as const).filter((d) =>
        this.down.has({ left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS' }[d]) ||
        this.down.has({ left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' }[d])
      )
    );

    let kx = 0;
    let kz = 0;
    if (this.down.has('KeyA') || this.down.has('ArrowLeft')) kx -= 1;
    if (this.down.has('KeyD') || this.down.has('ArrowRight')) kx += 1;
    if (this.down.has('KeyW') || this.down.has('ArrowUp')) kz -= 1;
    if (this.down.has('KeyS') || this.down.has('ArrowDown')) kz += 1;

    for (const [code, b] of Object.entries(KEYMAP)) {
      if (typeof b === 'string' && !['left', 'right', 'up', 'down'].includes(b)) {
        if (this.down.has(code)) {
          this.heldButtons.add(b as Button);
        }
      }
    }

    // one-shot detection for keyboard buttons
    for (const b of this.heldButtons) {
      if (!this.prevKeyHeld.has(b)) {
        this.pressedThisFrame.add(b);
        this.buffer.push({ button: b, frame: this.frame });
      }
    }
    this.prevKeyHeld = new Set(this.heldButtons);
    for (const b of this.pendingPresses) {
      this.pressedThisFrame.add(b);
      this.buffer.push({ button: b, frame: this.frame });
    }
    this.pendingPresses.clear();

    // gamepads
    let gx = 0;
    let gz = 0;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (!pad) continue;
      const ax = Math.abs(pad.axes[0] ?? 0) > 0.3 ? (pad.axes[0] ?? 0) : 0;
      const az = Math.abs(pad.axes[1] ?? 0) > 0.3 ? (pad.axes[1] ?? 0) : 0;
      gx = ax !== 0 ? ax : (pad.buttons[15]?.pressed ? 1 : 0) - (pad.buttons[14]?.pressed ? 1 : 0);
      gz = az !== 0 ? az : (pad.buttons[13]?.pressed ? 1 : 0) - (pad.buttons[12]?.pressed ? 1 : 0);
      const leftNow = gx < -0.6;
      const rightNow = gx > 0.6;
      const upNow = gz < -0.6;
      const downNow = gz > 0.6;
      if (leftNow && !this.prevPadDir.left) this.registerTap('left');
      if (rightNow && !this.prevPadDir.right) this.registerTap('right');
      if (upNow && !this.prevPadDir.up) this.registerTap('up');
      if (downNow && !this.prevPadDir.down) this.registerTap('down');
      this.prevPadDir = { left: leftNow, right: rightNow, up: upNow, down: downNow };

      const map: [number, Button][] = [
        [0, 'jump'],
        [1, 'attack'],
        [2, 'attack'],
        [3, 'special'],
        [9, 'start'],
        [8, 'coin'],
      ];
      for (const [idx, b] of map) {
        const now = pad.buttons[idx]?.pressed ?? false;
        const was = this.prevPad.get(idx) ?? false;
        if (now) {
          this.heldButtons.add(b);
          if (!was) {
            this.pressedThisFrame.add(b);
            this.buffer.push({ button: b, frame: this.frame });
          }
        }
        this.prevPad.set(idx, now);
      }
      break;
    }

    for (const b of this.touchQueue) {
      this.pressedThisFrame.add(b);
      this.buffer.push({ button: b, frame: this.frame });
    }
    this.touchQueue.clear();
    for (const b of this.touchHeld) this.heldButtons.add(b);

    this.axisX = Math.max(-1, Math.min(1, kx + gx + this.touch.x));
    this.axisZ = Math.max(-1, Math.min(1, kz + gz + this.touch.z));
    this.attackHeld = this.heldButtons.has('attack');

    // trim old entries
    this.buffer = this.buffer.filter((p) => this.frame - p.frame <= 14);
    this.taps = this.taps.filter((t) => this.frame - t.frame <= 20);
  }

  private pendingPresses = new Set<Button>();
  private prevKeyHeld = new Set<Button>();
  private prevDirDown = new Set<'left' | 'right' | 'up' | 'down'>();

  public justPressed(b: Button): boolean {
    return this.pressedThisFrame.has(b);
  }

  public isHeld(b: Button): boolean {
    return this.heldButtons.has(b);
  }

  /** Consume a buffered press (used for combo chaining). */
  public consume(b: Button, window = 10): boolean {
    const i = this.buffer.findIndex((p) => p.button === b && this.frame - p.frame <= window);
    if (i >= 0) {
      this.buffer.splice(i, 1);
      return true;
    }
    return false;
  }

  public consumeDash(): 1 | -1 | 0 {
    if (this.frame - this.dashFrame <= 1) {
      this.dashFrame = -999;
      return this.dashDir;
    }
    return 0;
  }

  /** Edge-triggered direction press (menu navigation). */
  public justPressedDir(d: 'left' | 'right' | 'up' | 'down'): boolean {
    const codes: Record<string, string[]> = {
      left: ['KeyA', 'ArrowLeft'],
      right: ['KeyD', 'ArrowRight'],
      up: ['KeyW', 'ArrowUp'],
      down: ['KeyS', 'ArrowDown'],
    };
    return codes[d].some((c) => this.down.has(c)) && this.dirPressed.has(d);
  }

  private dirPressed = new Set<'left' | 'right' | 'up' | 'down'>();

  public anyStart(): boolean {
    return this.justPressed('start') || this.justPressed('attack') || this.justPressed('jump');
  }
}
