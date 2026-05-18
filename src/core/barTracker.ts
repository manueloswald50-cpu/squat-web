// Template-matching bar tracker — pure TS, runs on raw image data.
// Browser adapter passes ImageData; React Native adapter would pass an
// equivalent {data, width, height} object from a frame buffer.

export interface ImageDataLike {
  width: number;
  height: number;
  data: Uint8ClampedArray;     // RGBA, 4 bytes per pixel
}

interface GrayPatch {
  width: number;
  height: number;
  data: Uint8Array;
}

function rgbaToGray(img: ImageDataLike): GrayPatch {
  const out = new Uint8Array(img.width * img.height);
  const src = img.data;
  for (let i = 0, j = 0; i < src.length; i += 4, j += 1) {
    // Rec. 601 luma — the same formula OpenCV uses for cvtColor(BGR2GRAY).
    out[j] = (0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]) | 0;
  }
  return { width: img.width, height: img.height, data: out };
}

function cropGray(g: GrayPatch, x: number, y: number, w: number, h: number): GrayPatch {
  const out = new Uint8Array(w * h);
  for (let row = 0; row < h; row++) {
    const srcStart = (y + row) * g.width + x;
    out.set(g.data.subarray(srcStart, srcStart + w), row * w);
  }
  return { width: w, height: h, data: out };
}

/**
 * Normalized cross-correlation between a small template and every position
 * inside `search`, returning the (x, y) of the best match within search and
 * the score in [-1, 1]. Equivalent to OpenCV's matchTemplate(TM_CCOEFF_NORMED).
 */
function matchTemplate(search: GrayPatch, tpl: GrayPatch): { x: number; y: number; score: number } {
  const sw = search.width;
  const sh = search.height;
  const tw = tpl.width;
  const th = tpl.height;
  const tplArea = tw * th;

  // Pre-compute template mean and variance.
  let tplSum = 0;
  for (let i = 0; i < tplArea; i++) tplSum += tpl.data[i];
  const tplMean = tplSum / tplArea;
  let tplVar = 0;
  for (let i = 0; i < tplArea; i++) {
    const d = tpl.data[i] - tplMean;
    tplVar += d * d;
  }
  if (tplVar < 1e-6) return { x: 0, y: 0, score: 0 };
  const tplStd = Math.sqrt(tplVar);

  let bestX = 0;
  let bestY = 0;
  let bestScore = -2;

  for (let py = 0; py + th <= sh; py++) {
    for (let px = 0; px + tw <= sw; px++) {
      // Patch mean.
      let sum = 0;
      for (let row = 0; row < th; row++) {
        const start = (py + row) * sw + px;
        for (let col = 0; col < tw; col++) sum += search.data[start + col];
      }
      const patchMean = sum / tplArea;

      // Numerator (sum of (P - meanP)*(T - meanT)) and patch variance.
      let num = 0;
      let patchVar = 0;
      for (let row = 0; row < th; row++) {
        const sStart = (py + row) * sw + px;
        const tStart = row * tw;
        for (let col = 0; col < tw; col++) {
          const dp = search.data[sStart + col] - patchMean;
          const dt = tpl.data[tStart + col] - tplMean;
          num += dp * dt;
          patchVar += dp * dp;
        }
      }
      if (patchVar < 1e-6) continue;
      const score = num / (Math.sqrt(patchVar) * tplStd);
      if (score > bestScore) {
        bestScore = score;
        bestX = px;
        bestY = py;
      }
    }
  }
  return { x: bestX, y: bestY, score: bestScore };
}

export interface BarTrackerOptions {
  patchSize?: number;     // template size in pixels (default 50)
  searchRadius?: number;  // search window half-width (default 80)
  matchThreshold?: number; // below this, hold last position (default 0.3)
}

export class BarTracker {
  private template: GrayPatch;
  private patchSize: number;
  readonly searchRadius: number;
  private matchThreshold: number;

  lastX: number;
  lastY: number;
  lastScore = 1.0;

  constructor(initFrame: ImageDataLike, initX: number, initY: number, opts: BarTrackerOptions = {}) {
    const patchSize = opts.patchSize ?? 50;
    this.patchSize = patchSize;
    this.searchRadius = opts.searchRadius ?? 80;
    this.matchThreshold = opts.matchThreshold ?? 0.3;

    const half = patchSize >> 1;
    const x0 = Math.max(0, Math.min(initFrame.width - patchSize, initX - half));
    const y0 = Math.max(0, Math.min(initFrame.height - patchSize, initY - half));
    const gray = rgbaToGray(initFrame);
    this.template = cropGray(gray, x0, y0, patchSize, patchSize);

    this.lastX = initX;
    this.lastY = initY;
  }

  update(frame: ImageDataLike): { x: number; y: number; score: number } {
    const gray = rgbaToGray(frame);
    const tw = this.template.width;
    const th = this.template.height;
    const r = this.searchRadius;

    const x0 = Math.max(0, this.lastX - r);
    const y0 = Math.max(0, this.lastY - r);
    const x1 = Math.min(frame.width, this.lastX + r + tw);
    const y1 = Math.min(frame.height, this.lastY + r + th);
    if (x1 - x0 < tw || y1 - y0 < th) {
      return { x: this.lastX, y: this.lastY, score: 0 };
    }
    const search = cropGray(gray, x0, y0, x1 - x0, y1 - y0);
    const { x, y, score } = matchTemplate(search, this.template);
    this.lastScore = score;
    if (score < this.matchThreshold) {
      return { x: this.lastX, y: this.lastY, score };
    }
    this.lastX = x0 + x + (tw >> 1);
    this.lastY = y0 + y + (th >> 1);
    return { x: this.lastX, y: this.lastY, score };
  }
}
