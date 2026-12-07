import { Painter } from '../art/Painter';

/** Injected painter factory so core/fighter code stays free of art imports. */
export const SpriteAccess = {
  shadow: (rx: number): Painter => {
    const p = new Painter(rx * 2 + 2, rx + 4);
    p.ellipse(rx + 1, rx / 2 + 1, rx, rx * 0.36, 0x000000);
    return p;
  },
};
