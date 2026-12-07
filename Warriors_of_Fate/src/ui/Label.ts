import { CanvasSource, Sprite, Texture } from 'pixi.js';

/**
 * CJK label rendering.
 *
 * Pixi's Text pipeline produced empty boxes for Chinese glyphs in some
 * environments, so Chinese text is rasterised here with a plain 2D canvas and
 * handed to Pixi as a texture. The canvas pipeline is what the browser itself
 * uses, so it renders correctly everywhere; the result is also pixel-crisp
 * because we render at the logical resolution.
 */
export const CJK_FONT = '"Noto Sans SC", "Noto Sans CJK SC", "Noto Serif CJK SC", "Songti SC", "SimSun", serif';

export interface LabelOptions {
  size: number;
  color?: string;
  weight?: number;
  /** extra pixels around the glyphs for the outline */
  pad?: number;
  outline?: string | null;
  outlineWidth?: number;
  maxWidth?: number;
  align?: 'left' | 'center';
}

type ResolvedOptions = Required<Omit<LabelOptions, 'maxWidth'>>;

export class Label extends Sprite {
  public text: string;
  private opts: ResolvedOptions;
  private cacheKey = '';
  private loading = '';

  constructor(text: string, opts: LabelOptions) {
    super();
    this.text = text;
    this.opts = {
      size: opts.size,
      color: opts.color ?? '#ffffff',
      weight: opts.weight ?? 700,
      pad: opts.pad ?? 2,
      outline: opts.outline === undefined ? '#12080a' : opts.outline,
      outlineWidth: opts.outlineWidth ?? 3,
      align: opts.align ?? 'left',
    };
    this.refresh();
  }

  /** Update the string (no-op when unchanged). */
  public setText(text: string): void {
    if (text === this.text) return;
    this.text = text;
    this.refresh();
  }

  public setColor(color: string): void {
    if (this.opts.color === color) return;
    this.opts.color = color;
    this.refresh();
  }

  /** Re-rasterise (call once the web font finished loading). */
  public refresh(force = false): void {
    const key = `${this.text}|${this.opts.size}|${this.opts.color}|${this.opts.weight}|${this.opts.outline}|${this.opts.outlineWidth}`;
    if (!force && key === this.cacheKey && this.texture) return;
    this.cacheKey = key;

    const { size, color, weight, pad, outline, outlineWidth, align } = this.opts;
    const font = `${weight} ${size}px ${CJK_FONT}`;
    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');
    if (!mctx) return;
    mctx.font = font;
    const metrics = mctx.measureText(this.text || ' ');
    const textW = Math.ceil(metrics.width) + 2;
    const textH = Math.ceil(size * 1.35);
    const w = Math.max(1, textW + pad * 2);
    const h = Math.max(1, textH + pad * 2);

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.font = font;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = outlineWidth;
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.strokeText(this.text, pad, pad + Math.round(size * 0.06));
    }
    ctx.fillStyle = color;
    ctx.fillText(this.text, pad, pad + Math.round(size * 0.06));

    const source = new CanvasSource({ resource: canvas, scaleMode: 'nearest', autoDensity: false });
    const tex = new Texture({ source });
    // NOTE: destroying the old CanvasSource asynchronously can free the
    // canvas while Pixi still uploads it, so leave it to the GC.
    this.texture = tex;
    this.anchor.set(align === 'center' ? 0.5 : 0, 0);

    // The CJK subset has one file per unicode range and the browser only
    // downloads a range when a glyph needs it, so the first paint can still
    // show boxes. Re-rasterise as soon as the needed ranges are in.
    // The CJK subset ships one file per unicode range and the browser fetches a
    // range lazily, so the very first rasterisation can land on missing glyphs.
    // FontFaceSet.check() is not reliable for that (it can report coverage while
    // the file is still in flight), so rasterise again on a short schedule once
    // the ranges are actually in - by then this is a no-op if nothing changed.
    if (!force && this.text && this.text.trim() && typeof document !== 'undefined' && document.fonts) {
      const strict = `${weight} ${size}px "Noto Sans SC"`;
      if (this.loading !== key) {
        this.loading = key;
        const again = () => {
          if (this.loading === key) this.refresh(true);
        };
        void document.fonts.load(strict, this.text).catch(() => undefined);
        if (document.fonts.ready) void document.fonts.ready.then(again).catch(() => undefined);
        for (const ms of [60, 250, 900, 2200]) window.setTimeout(again, ms);
      }
    }
  }
}
