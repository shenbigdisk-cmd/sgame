/* Minimal DOM/canvas shim so Pixi's texture + text code can run under Node. */
class Ctx2D {
  canvas: any;
  font = '10px monospace';
  fillStyle = '#fff';
  strokeStyle = '#000';
  imageSmoothingEnabled = false;
  globalAlpha = 1;
  constructor(canvas: any) { this.canvas = canvas; }
  save() {} restore() {}
  setTransform() {} translate() {} scale() {} rotate() {}
  clearRect() {} fillRect() {} strokeRect() {}
  beginPath() {} closePath() {} moveTo() {} lineTo() {} arc() {} ellipse() {} rect() {}
  fill() {} stroke() {} clip() {}
  drawImage() {}
  putImageData() {}
  createImageData(w: number, h: number) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  getImageData(_x: number, _y: number, w: number, h: number) { return this.createImageData(w, h); }
  measureText(t: string) { return { width: t.length * 6, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }; }
  fillText() {}
  strokeText() {}
  get fontFamily() { return 'monospace'; }
}

class FakeCanvas {
  width = 1;
  height = 1;
  style: any = {};
  _ctx = new Ctx2D(this);
  getContext() { return this._ctx; }
  toDataURL() { return 'data:image/png;base64,'; }
  addEventListener() {}
  removeEventListener() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: this.width, height: this.height }; }
}

export const createCanvas = {
  HTMLCanvasElement: FakeCanvas,
  document: {
    createElement(tag: string) { return new FakeCanvas(); },
    createTextNode(t: string) { return { textContent: t }; },
    body: { appendChild() {} },
    getElementById() { return null; },
    addEventListener() {},
    removeEventListener() {},
    fonts: { add() {}, load: async () => [] },
  },
};
