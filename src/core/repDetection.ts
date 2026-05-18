// Rep segmentation + scoring against the three coaching criteria.

import type { CheckResult, FrameMeasurement, RepResult, Verdict } from "./types";

// --- Depth thresholds (knee angle at the bottom, degrees) ---
const KNEE_GREAT = 95;        // ≤ this = great depth (well at/below parallel)
const KNEE_GOOD = 105;        // ≤ this = good (close to parallel)
// > KNEE_GOOD → "improve"

// --- Bar-over-midfoot thresholds (drift / leg length) ---
const DRIFT_GREAT = 0.04;
const DRIFT_GOOD = 0.07;
// > DRIFT_GOOD → "improve"

// --- Back-angle consistency thresholds (deg from rep 1) ---
const BACK_GREAT = 4;
const BACK_GOOD = 8;
// > BACK_GOOD → "improve"

// --- Signal processing -----------------------------------------------------

/** Simple symmetric moving-average smoothing — replaces scipy's Savitzky-Golay. */
function smooth(signal: number[], window = 7): number[] {
  if (signal.length < window) return signal.slice();
  const half = Math.floor(window / 2);
  const out = new Array<number>(signal.length);
  for (let i = 0; i < signal.length; i++) {
    let sum = 0;
    let count = 0;
    for (let j = -half; j <= half; j++) {
      const k = i + j;
      if (k >= 0 && k < signal.length) {
        sum += signal[k];
        count += 1;
      }
    }
    out[i] = sum / count;
  }
  return out;
}

/**
 * Replacement for scipy.signal.find_peaks(prominence=, distance=).
 * Detects local maxima with at least `prominence` height above the lowest
 * point on either side within the search window, and at least `minDistance`
 * frames between adjacent peaks.
 */
function findPeaks(signal: number[], prominence: number, minDistance: number): number[] {
  const peaks: number[] = [];
  const n = signal.length;
  for (let i = 1; i < n - 1; i++) {
    if (signal[i] <= signal[i - 1] || signal[i] <= signal[i + 1]) continue;
    // Walk left until the signal stops descending; record the lowest seen.
    let leftMin = signal[i];
    for (let k = i - 1; k >= 0; k--) {
      if (signal[k] > signal[i]) break;
      if (signal[k] < leftMin) leftMin = signal[k];
    }
    let rightMin = signal[i];
    for (let k = i + 1; k < n; k++) {
      if (signal[k] > signal[i]) break;
      if (signal[k] < rightMin) rightMin = signal[k];
    }
    const peakProminence = signal[i] - Math.max(leftMin, rightMin);
    if (peakProminence < prominence) continue;
    if (peaks.length > 0 && i - peaks[peaks.length - 1] < minDistance) {
      // Keep the higher of the two if too close together.
      const prev = peaks[peaks.length - 1];
      if (signal[i] > signal[prev]) peaks[peaks.length - 1] = i;
      continue;
    }
    peaks.push(i);
  }
  return peaks;
}

// --- Rep segmentation ------------------------------------------------------

export function segmentReps(measurements: FrameMeasurement[], fps: number): RepResult[] {
  if (measurements.length < 30) return [];

  const knee = measurements.map((m) => m.kneeAngle);
  const trunk = measurements.map((m) => m.trunkLean);
  const kneeS = smooth(knee, 7);

  // Squat bottoms = minima in knee angle = peaks in -kneeS.
  const inv = kneeS.map((v) => -v);
  const peaks = findPeaks(inv, /* prominence */ 25, /* minDistance */ Math.round(fps * 0.8));

  const out: RepResult[] = [];
  for (let i = 0; i < peaks.length; i++) {
    const p = peaks[i];

    // Walk left to the rep's start (last local maximum of kneeS before p).
    let left = p;
    while (left > 0 && kneeS[left - 1] >= kneeS[left]) left -= 1;
    let right = p;
    while (right < kneeS.length - 1 && kneeS[right + 1] >= kneeS[right]) right += 1;

    const sliceKnee = kneeS.slice(left, right + 1);
    const sliceTrunk = trunk.slice(left, right + 1);
    const minKnee = Math.min(...sliceKnee);
    const maxLean = Math.max(...sliceTrunk);
    const descentSeconds = (p - left) / fps;
    const ascentSeconds = (right - p) / fps;

    // ---- Criterion 1: depth ----
    const depth = scoreDepth(minKnee);

    // ---- Criterion 2: bar over mid-foot ----
    let signedExtreme = 0;
    let maxDrift = 0;
    let extremeIdx = 0;
    for (let j = 0; j < sliceKnee.length; j++) {
      const m = measurements[left + j];
      if (m.legLength <= 1) continue;
      const off = (m.barX - m.midfootX) / m.legLength;
      if (Math.abs(off) > Math.abs(signedExtreme)) {
        signedExtreme = off;
        maxDrift = Math.abs(off);
        extremeIdx = j;
      }
    }
    const mb = measurements[left + extremeIdx];
    let barDriftDirection: "forward" | "backward" | "none" = "none";
    if (maxDrift > DRIFT_GREAT) {
      const driftSign = signedExtreme > 0 ? 1 : -1;
      barDriftDirection = driftSign === mb.facing ? "forward" : "backward";
    }
    const verticalLine = scoreVerticalLine(maxDrift, barDriftDirection);

    // ---- Criterion 3: back angle (consistency filled in below) ----
    const backAtBottom = measurements[p].backAngle;

    out.push({
      repIndex: i + 1,
      startFrame: measurements[left].frame,
      bottomFrame: measurements[p].frame,
      endFrame: measurements[right].frame,
      startTime: measurements[left].t,
      bottomTime: measurements[p].t,
      endTime: measurements[right].t,
      repDuration: measurements[right].t - measurements[left].t,
      descentSeconds,
      ascentSeconds,
      minKneeAngle: minKnee,
      maxTrunkLean: maxLean,
      maxBarDriftRatio: maxDrift,
      barDriftDirection,
      backAngleAtBottom: backAtBottom,
      depth,
      verticalLine,
      backAngle: { verdict: "good", note: "" }, // filled in below
    });
  }

  // Back-angle consistency: rep 1 is the reference; later reps compared to it.
  if (out.length > 0) {
    const ref = out[0].backAngleAtBottom;
    out[0].backAngle = {
      verdict: "good",
      note: "Reference rep — sets the back-angle target for the rest of the set.",
    };
    for (let i = 1; i < out.length; i++) {
      const r = out[i];
      if (Number.isNaN(ref) || Number.isNaN(r.backAngleAtBottom)) {
        r.backAngle = { verdict: "good", note: "Not enough data to compare." };
        continue;
      }
      r.backAngle = scoreBackAngle(r.backAngleAtBottom - ref);
    }
  }

  return out;
}

// --- Verdict helpers --------------------------------------------------------

function scoreDepth(minKnee: number): CheckResult {
  if (minKnee <= 80) {
    return { verdict: "great", note: "Below parallel — solid depth." };
  }
  if (minKnee <= KNEE_GREAT) {
    return {
      verdict: "great",
      note: "At parallel with room to spare — strong squat depth.",
    };
  }
  if (minKnee <= KNEE_GOOD) {
    return {
      verdict: "good",
      note: "Right around parallel — could push slightly deeper for more range.",
    };
  }
  if (minKnee <= 115) {
    return {
      verdict: "improve",
      note: "A touch above parallel — focus on sitting a bit lower next set.",
    };
  }
  return {
    verdict: "improve",
    note: "Above parallel — work on hitting depth, even if it means dropping the load.",
  };
}

function scoreVerticalLine(
  drift: number,
  direction: "forward" | "backward" | "none",
): CheckResult {
  if (drift <= DRIFT_GREAT) {
    return { verdict: "great", note: "Bar tracks beautifully over the mid-foot." };
  }
  if (drift <= DRIFT_GOOD) {
    const dirNote =
      direction === "forward"
        ? "with a small forward drift"
        : direction === "backward"
          ? "with a small backward drift"
          : "with minor wobble";
    return {
      verdict: "good",
      note: `Bar tracks well over the mid-foot ${dirNote} — keep grooving the pattern.`,
    };
  }
  if (direction === "forward") {
    return {
      verdict: "improve",
      note: "Slight forward shift — feel for pressure through the heels and brace harder before descending.",
    };
  }
  if (direction === "backward") {
    return {
      verdict: "improve",
      note: "Slight backward shift — sit slightly less far back, keep the chest proud over the mid-foot.",
    };
  }
  return {
    verdict: "improve",
    note: "Bar drifts off the mid-foot line — focus on staying balanced over the middle of the foot.",
  };
}

function scoreBackAngle(diffDeg: number): CheckResult {
  const absDiff = Math.abs(diffDeg);
  if (absDiff <= BACK_GREAT) {
    return { verdict: "great", note: "Back angle stays right where it should — strong bracing." };
  }
  if (absDiff <= BACK_GOOD) {
    return {
      verdict: "good",
      note: "Back angle close to the first rep — small variation, nothing to worry about.",
    };
  }
  if (diffDeg < 0) {
    return {
      verdict: "improve",
      note: "Slightly more forward lean than the first rep — bracing might be fading; reset between reps.",
    };
  }
  return {
    verdict: "improve",
    note: "More upright than the first rep — could be a tweaked setup; aim to repeat the same starting position.",
  };
}
