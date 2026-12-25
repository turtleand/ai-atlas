import * as T from 'three';
import { createSeededRandom } from '../scene-utils';
import { headlines } from './headlines';

export const leadFont = '820 200px ArchivoStorm, sans-serif';
export const displayFont = '200px AntonStorm, Impact, sans-serif';

// Optical size is measured in the scene, including the short phone tracker.
// The DOM article link and the texture use the same box.
export function layout(width: number, height: number, index: number, pixel = 1) {
  const line = headlines[index];
  const unit = Math.min(width, height * 1.66);
  const narrow = width / height < 0.82;
  const compact = width / pixel < 550;
  const center = Math.max(
    (narrow ? 0.483 : 0.485) * height,
    Math.min(height * 0.58, 67 * pixel + unit * 0.087 + height * 0.05),
  );
  const cap = Math.min(unit * 0.097, height * 0.213) * line.height;
  const mainWidth = unit * (narrow ? 0.842 : 0.82) * line.width;
  const intro = Math.max(12.7 * pixel, unit * (compact ? 0.034 : 0.026));
  const gap = unit * 0.023;
  const mainY = center + (intro + gap) * 0.5;
  const leadY = mainY - cap * 0.5 - gap - intro * 0.5;
  const leadWidth = unit * line.leadWidth * (compact ? 1.18 : 1);
  return { unit, center, mainWidth, mainY, leadWidth, leadY, intro, cap, height: intro + gap + cap };
}

// Each seeded arc forks, tapers and loses energy toward the tips. The blue
// channel carries this charge separately from the two lines of lettering.
function filaments(ctx: CanvasRenderingContext2D, index: number) {
  const rand = createSeededRandom(3845 + index * 73);
  function split(x0: number, y0: number, x1: number, y1: number, width: number, n: number, energy: number) {
    if (!n) {
      ctx.strokeStyle = 'rgb(0,0,' + Math.round(255 * energy) + ')';
      ctx.lineWidth = Math.max(0.65, width);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      return;
    }
    const dx = x1 - x0,
      dy = y1 - y0;
    const d = Math.sqrt(dx * dx + dy * dy);
    const x = (x0 + x1) * 0.5 + d * (rand() - 0.5) * 0.285;
    const y = (y0 + y1) * 0.5 + d * (rand() - 0.5) * 0.325;
    split(x0, y0, x, y, width, n - 1, energy);
    split(x, y, x1, y1, width * 0.943, n - 1, energy * 0.991);
    if (n >= 2 && energy > 0.3 && rand() < 0.47) {
      const phi = Math.atan2(dy, dx) + (rand() > 0.5 ? 1 : -1) * (0.42 + 0.87 * rand());
      const l = d * (0.3 + 0.55 * rand());
      split(x, y, x + l * Math.cos(phi), y + l * Math.sin(phi), width * 0.67, n - 1, energy * 0.58);
    }
  }
  return split;
}

export function makeLettering() {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const texture = new T.CanvasTexture(canvas);
  const box = new T.Vector4();
  const baselines = new T.Vector3();
  let last = -1;
  let lastPixel = 0;

  function compose(width: number, height: number, dpr: number, index: number) {
    if (!ctx) return false;
    const zoom = Math.min(1, 2700 / Math.max(width, height));
    const pixel = dpr * zoom;
    const w = Math.round(width * zoom),
      h = Math.round(height * zoom);
    if (w !== canvas.width || h !== canvas.height) {
      texture.dispose();
      canvas.width = w;
      canvas.height = h;
    } else if (last === index && lastPixel === pixel) return true;
    last = index;
    lastPixel = pixel;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    function line(
      text: string,
      font: string,
      spacing: number,
      color: string,
      y: number,
      span: number,
      cap: number,
    ) {
      if (!ctx) return;
      ctx.font = font;
      ctx.letterSpacing = spacing + 'px';
      ctx.fontKerning = 'normal';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = color;
      const m = ctx.measureText(text);
      const original = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
      const ascent = ctx.measureText('H').actualBoundingBoxAscent;
      ctx.save();
      ctx.translate((w - span) / 2, y + cap * 0.5);
      ctx.scale(span / original, cap / ascent);
      ctx.fillText(text, m.actualBoundingBoxLeft, 0);
      ctx.restore();
    }

    const { lead, end } = headlines[index];
    const l = layout(w, h, index, pixel);
    line(lead.toUpperCase(), leadFont, 48, '#f00', l.leadY, l.leadWidth, l.intro);
    line(end.replace("'", '’').toUpperCase(), displayFont, 3, '#0f0', l.mainY, l.mainWidth, l.cap);
    const fork = filaments(ctx, index);
    const { unit, leadY } = l;
    for (const side of [-1, 1]) {
      const stop = w * 0.5 + side * (l.leadWidth / 2 + unit * 0.023);
      const x = w * 0.5 + side * unit * (0.42 - index * 0.017);
      fork(stop, leadY, x, leadY - unit * 0.018, unit * 0.00191, 6, 1);
      fork(
        stop + side * unit * 0.035,
        leadY,
        stop + side * unit * 0.12,
        leadY + unit * 0.024,
        unit * 0.00112,
        5,
        0.69,
      );
    }
    box.set(0.5, l.center / h, l.mainWidth / w, l.height / h);
    baselines.set(leadY / h, l.mainY / h, l.cap / h);
    texture.needsUpdate = true;
    return true;
  }

  return {
    available: !!ctx,
    texture,
    box,
    baselines,
    compose,
    refresh() {
      last = -1;
    },
  };
}
