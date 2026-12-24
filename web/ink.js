// One-bit pictures: shapes are painted in greys on a small canvas, then every dot is set or left out against a
// threshold that fills every other row first. Red paint stays red, everything else comes out bone white.

const ROWS = [0, 5, 2, 7, 12, 9, 14, 11, 3, 6, 1, 4, 15, 10, 13, 8].map((v) => (v + 0.5) * 15.5);
const WHITE = 0xffdde5e9, RED = 0xff3a1fdc, HOT = 0xff5842ff;

export class Ink {
  constructor(canvas, dot = 2) {
    this.canvas = canvas;
    this.dot = dot;
    this.paper = document.createElement("canvas");
    this.g = this.paper.getContext("2d", { willReadFrequently: true });
    this.out = canvas.getContext("2d");
  }
  fit() {
    const w = Math.max(1, Math.round(this.canvas.clientWidth / this.dot));
    const h = Math.max(1, Math.round(this.canvas.clientHeight / this.dot));
    if (w === this.w && h === this.h) return false;
    this.w = this.paper.width = this.canvas.width = w;
    this.h = this.paper.height = this.canvas.height = h;
    this.sheet = new ImageData(w, h);
    this.dots = new Uint32Array(this.sheet.data.buffer);
    return true;
  }
  clear() {
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.fillStyle = "#000";
    this.g.fillRect(0, 0, this.w, this.h);
  }
  /** Turns the greys into dots. `slide` moves the pattern with the picture so that it does not swim. */
  print(slide = 0) {
    const { w, h, dots } = this;
    const from = this.g.getImageData(0, 0, w, h).data;
    for (let y = 0, i = 0; y < h; y++) {
      const row = (y & 3) << 2;
      for (let x = 0; x < w; x++, i++) {
        const tone = from[i * 4];
        if (tone <= ROWS[row | ((x + slide) & 3)]) { dots[i] = 0; continue; }
        dots[i] = from[i * 4 + 2] + 24 < tone ? (tone > 235 ? HOT : RED) : WHITE;
      }
    }
    this.out.putImageData(this.sheet, 0, 0);
  }
}

export const grey = (t) => { const v = Math.max(0, Math.min(255, Math.round(t * 255))); return `rgb(${v},${v},${v})`; };
export const red = (t) => `rgb(${Math.max(0, Math.min(255, Math.round(t * 255)))},0,0)`;

/** A tile of printed red with torn dots at its edges, for bars. */
export function printedRed() {
  const c = document.createElement("canvas");
  c.width = 160; c.height = 8;
  const g = c.getContext("2d");
  let s = 7;
  const roll = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 160; x++) {
    const tone = 0.72 + 0.28 * Math.sin(x * 0.09 + y * 0.5) * Math.sin(x * 0.037 + 1);
    if (roll() * 0.55 + (((x + y) % 3) / 3) * 0.55 < tone) { g.fillStyle = "#dc1f3a"; g.fillRect(x, y, 1, 1); }
  }
  return c.toDataURL();
}
