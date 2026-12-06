export type ActionButton = 'attack' | 'jump' | 'dodge' | 'special' | 'musou' | 'pause' | 'debug' | 'mute' | 'crt';

interface BufferedInput {
  type: 'dir' | ActionButton;
  dir?: 'left' | 'right' | 'up' | 'down';
  frame: number;
}

export class InputManager {
  private keysDown = new Set<string>();
  private keysJustPressed = new Set<string>();
  private prevGamepadButtons = new Set<number>();
  private prevStickDir = { left: false, right: false, up: false, down: false };

  private buffer: BufferedInput[] = [];
  private readonly bufferWindow = 12;
  private currentFrame = 0;

  private lastTapDir: 'left' | 'right' | null = null;
  private lastTapFrame = -999;
  private dashTriggeredThisFrame = false;

  public moveX = 0;
  public moveZ = 0;

  private actionsJustPressed = new Set<ActionButton>();
  private actionsHeld = new Set<ActionButton>();

  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchHeld = new Set<ActionButton>();
  private touchQueuedPress = new Set<ActionButton>();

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

  private onBlur = (): void => {
    this.keysDown.clear();
    this.keysJustPressed.clear();
    this.actionsHeld.clear();
    this.actionsJustPressed.clear();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      [
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Space',
        'ShiftLeft',
        'ShiftRight',
        'F1',
      ].includes(code)
    ) {
      e.preventDefault();
    }
    if (!this.keysDown.has(code)) {
      this.keysDown.add(code);
      this.keysJustPressed.add(code);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  /**
   * Called once per fixed-timestep simulation tick (60Hz).
   */
  public update(): void {
    this.currentFrame++;
    this.actionsJustPressed.clear();
    this.actionsHeld.clear();
    this.dashTriggeredThisFrame = false;

    // 1. Keyboard directional
    let kx = 0;
    let kz = 0;
    if (this.isKeyHeld('KeyA') || this.isKeyHeld('ArrowLeft')) kx -= 1;
    if (this.isKeyHeld('KeyD') || this.isKeyHeld('ArrowRight')) kx += 1;
    if (this.isKeyHeld('KeyW') || this.isKeyHeld('ArrowUp')) kz -= 1;
    if (this.isKeyHeld('KeyS') || this.isKeyHeld('ArrowDown')) kz += 1;

    // 2. Keyboard actions
    this.checkKeyAction(['KeyJ', 'KeyZ'], 'attack');
    this.checkKeyAction(['KeyK', 'KeyX'], 'jump');
    this.checkKeyAction(['ShiftLeft', 'ShiftRight', 'Space'], 'dodge');
    this.checkKeyAction(['KeyL', 'KeyC'], 'special');
    this.checkKeyAction(['KeyU', 'KeyV'], 'musou');
    this.checkKeyAction(['Escape', 'Enter', 'KeyP'], 'pause');
    this.checkKeyAction(['F1', 'Backquote'], 'debug');
    this.checkKeyAction(['KeyM'], 'mute');
    this.checkKeyAction(['F2'], 'crt');

    // Double-tap left/right on keyboard
    if (this.keysJustPressed.has('KeyA') || this.keysJustPressed.has('ArrowLeft')) {
      this.registerDirTap('left');
    }
    if (this.keysJustPressed.has('KeyD') || this.keysJustPressed.has('ArrowRight')) {
      this.registerDirTap('right');
    }

    // 3. Gamepad polling
    let gx = 0;
    let gz = 0;
    const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of gamepads) {
      if (!gp) continue;
      const axisX = Math.abs(gp.axes[0] ?? 0) > 0.25 ? gp.axes[0] : 0;
      const axisY = Math.abs(gp.axes[1] ?? 0) > 0.25 ? gp.axes[1] : 0;
      const dLeft = gp.buttons[14]?.pressed ? -1 : 0;
      const dRight = gp.buttons[15]?.pressed ? 1 : 0;
      const dUp = gp.buttons[12]?.pressed ? -1 : 0;
      const dDown = gp.buttons[13]?.pressed ? 1 : 0;

      gx = axisX !== 0 ? axisX : dLeft + dRight;
      gz = axisY !== 0 ? axisY : dUp + dDown;

      const leftNow = gx < -0.5;
      const rightNow = gx > 0.5;
      if (leftNow && !this.prevStickDir.left) this.registerDirTap('left');
      if (rightNow && !this.prevStickDir.right) this.registerDirTap('right');
      this.prevStickDir.left = leftNow;
      this.prevStickDir.right = rightNow;

      this.checkGamepadButton(gp, 2, 'attack'); // X / Square
      this.checkGamepadButton(gp, 0, 'jump'); // A / Cross
      this.checkGamepadButton(gp, 1, 'dodge'); // B / Circle
      this.checkGamepadButton(gp, 3, 'special'); // Y / Triangle
      this.checkGamepadButton(gp, 5, 'musou'); // RB / R1
      this.checkGamepadButton(gp, 9, 'pause'); // Start
      break;
    }

    this.moveX = Math.max(-1, Math.min(1, kx + gx + this.touchMoveX));
    this.moveZ = Math.max(-1, Math.min(1, kz + gz + this.touchMoveZ));

    for (const act of this.touchHeld) {
      this.actionsHeld.add(act);
    }
    for (const act of this.touchQueuedPress) {
      this.actionsJustPressed.add(act);
      this.pushBuffer(act);
    }
    this.touchQueuedPress.clear();

    // Normalize diagonal movement
    const len = Math.hypot(this.moveX, this.moveZ);
    if (len > 1) {
      this.moveX /= len;
      this.moveZ /= len;
    }

    // Classic J + K desperation shortcut -> special
    if (
      (this.actionsJustPressed.has('attack') && this.actionsHeld.has('jump')) ||
      (this.actionsJustPressed.has('jump') && this.actionsHeld.has('attack'))
    ) {
      this.actionsJustPressed.add('special');
      this.pushBuffer('special');
    }

    // Prune expired buffer entries
    this.buffer = this.buffer.filter((b) => this.currentFrame - b.frame <= this.bufferWindow);
    this.keysJustPressed.clear();
  }

  private isKeyHeld(code: string): boolean {
    return this.keysDown.has(code);
  }

  private checkKeyAction(codes: string[], action: ActionButton): void {
    let held = false;
    let pressed = false;
    for (const c of codes) {
      if (this.keysDown.has(c)) held = true;
      if (this.keysJustPressed.has(c)) pressed = true;
    }
    if (held) this.actionsHeld.add(action);
    if (pressed) {
      this.actionsJustPressed.add(action);
      this.pushBuffer(action);
    }
  }

  private checkGamepadButton(gp: Gamepad, idx: number, action: ActionButton): void {
    const pressed = gp.buttons[idx]?.pressed ?? false;
    const wasPressed = this.prevGamepadButtons.has(idx);
    if (pressed) {
      this.actionsHeld.add(action);
      if (!wasPressed) {
        this.actionsJustPressed.add(action);
        this.pushBuffer(action);
      }
      this.prevGamepadButtons.add(idx);
    } else {
      this.prevGamepadButtons.delete(idx);
    }
  }

  private registerDirTap(dir: 'left' | 'right'): void {
    if (this.lastTapDir === dir && this.currentFrame - this.lastTapFrame <= this.bufferWindow) {
      this.dashTriggeredThisFrame = true;
      this.lastTapDir = null;
    } else {
      this.lastTapDir = dir;
      this.lastTapFrame = this.currentFrame;
    }
    this.buffer.push({ type: 'dir', dir, frame: this.currentFrame });
  }

  private pushBuffer(action: ActionButton): void {
    this.buffer.push({ type: action, frame: this.currentFrame });
  }

  public justPressed(action: ActionButton): boolean {
    return this.actionsJustPressed.has(action);
  }

  public isHeld(action: ActionButton): boolean {
    return this.actionsHeld.has(action);
  }

  public consumeBuffered(action: ActionButton, maxAgeFrames = 10): boolean {
    const idx = this.buffer.findIndex(
      (b) => b.type === action && this.currentFrame - b.frame <= maxAgeFrames
    );
    if (idx !== -1) {
      this.buffer.splice(idx, 1);
      return true;
    }
    return false;
  }

  public isDashTriggered(): boolean {
    return this.dashTriggeredThisFrame;
  }

  public setTouchMove(mx: number, mz: number): void {
    this.touchMoveX = mx;
    this.touchMoveZ = mz;
  }

  public setTouchButton(action: ActionButton, pressed: boolean): void {
    if (pressed) {
      if (!this.touchHeld.has(action)) {
        this.touchQueuedPress.add(action);
      }
      this.touchHeld.add(action);
    } else {
      this.touchHeld.delete(action);
    }
  }

  public anyConfirmPressed(): boolean {
    return (
      this.justPressed('attack') ||
      this.justPressed('jump') ||
      this.justPressed('pause')
    );
  }
}
