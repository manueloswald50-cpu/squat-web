// Quick classifier that turns a handful of pose samples into a friendly
// verdict about how well the lifter is framed. Pure TS — no DOM.
//
// Side-view detection is based on the horizontal distance between the left
// and right shoulder (and hip) keypoints, normalized by the body's pixel
// height. In a true side view, the two sides project to nearly the same
// x-coordinate; in a frontal view, they're far apart.
//
// We deliberately do NOT use MediaPipe's per-landmark `visibility` scores
// for the side-view check — the model is good at hallucinating occluded
// landmark positions and reports them with high visibility anyway.

import { KP } from "./types";
import type { PoseFrame } from "./types";

export type FramingQuality = "great" | "ok" | "poor";

export interface FramingFeedback {
  quality: FramingQuality;
  /** One-line headline. */
  headline: string;
  /** Up to 2 short notes giving context (positive or actionable). */
  notes: string[];
  /** Optional camera-side shoulder position (pixel coords) — a rough hint
   *  for the bar selector, NOT a recommendation. May be null. */
  suggestedBar: [number, number] | null;
  /** Which side faced the camera, if determinable. */
  detectedSide: "L" | "R" | null;
}

interface SamplePose {
  pose: PoseFrame;
  height: number;
}

function ptOf(pose: PoseFrame, idx: number): { x: number; y: number; vis: number } | null {
  const k = pose.keypoints[idx];
  if (!k) return null;
  return { x: k.x, y: k.y, vis: k.visibility };
}

function bodyHeightPx(pose: PoseFrame): number | null {
  // nose to whichever ankle is lower — gives the projected body height.
  const nose = ptOf(pose, 0);
  const lAnk = ptOf(pose, KP.L_ANKLE);
  const rAnk = ptOf(pose, KP.R_ANKLE);
  if (!nose) return null;
  const ankleY = Math.max(lAnk?.y ?? -Infinity, rAnk?.y ?? -Infinity);
  if (!Number.isFinite(ankleY)) return null;
  const h = ankleY - nose.y;
  return h > 0 ? h : null;
}

function sideViewRatio(pose: PoseFrame): number | null {
  const shL = ptOf(pose, KP.L_SHOULDER);
  const shR = ptOf(pose, KP.R_SHOULDER);
  const hpL = ptOf(pose, KP.L_HIP);
  const hpR = ptOf(pose, KP.R_HIP);
  if (!shL || !shR || !hpL || !hpR) return null;

  const bodyH = bodyHeightPx(pose);
  if (!bodyH || bodyH < 50) return null;

  const shDx = Math.abs(shL.x - shR.x);
  const hpDx = Math.abs(hpL.x - hpR.x);
  // Normalize by body height so the metric is camera-distance independent.
  return (shDx + hpDx) / 2 / bodyH;
}

export function classifyFraming(samples: { pose: PoseFrame | null; height: number }[]): FramingFeedback {
  const valid: SamplePose[] = samples
    .filter((s): s is SamplePose => s.pose !== null);

  if (valid.length === 0) {
    return {
      quality: "poor",
      headline: "Couldn't detect a person in the video",
      notes: [
        "Make sure the lifter is fully visible and the lighting is reasonable.",
      ],
      suggestedBar: null,
      detectedSide: null,
    };
  }

  // --- Side-view ratio (lower = more side-on) ----------------------------
  const ratios = valid
    .map((s) => sideViewRatio(s.pose))
    .filter((r): r is number => r !== null);
  const meanRatio = ratios.length > 0 ? ratios.reduce((a, b) => a + b, 0) / ratios.length : null;

  // Empirically: true side view is < ~0.06; oblique view ~0.06–0.12;
  // anything bigger is closer to a 3/4 or frontal view.
  let sideQuality: FramingQuality = "great";
  if (meanRatio === null) sideQuality = "ok";
  else if (meanRatio > 0.12) sideQuality = "poor";
  else if (meanRatio > 0.06) sideQuality = "ok";

  // --- Whole-body coverage ----------------------------------------------
  let headVisible = false;
  let ankleVisible = false;
  let topClipped = false;
  let bottomClipped = false;

  for (const s of valid) {
    const nose = ptOf(s.pose, 0);
    const lAnk = ptOf(s.pose, KP.L_ANKLE);
    const rAnk = ptOf(s.pose, KP.R_ANKLE);
    if (nose && nose.vis >= 0.5) headVisible = true;
    if ((lAnk && lAnk.vis >= 0.5) || (rAnk && rAnk.vis >= 0.5)) ankleVisible = true;

    if (nose && nose.y < s.height * 0.03) topClipped = true;
    const ankleY = Math.max(lAnk?.y ?? -Infinity, rAnk?.y ?? -Infinity);
    if (Number.isFinite(ankleY) && ankleY > s.height * 0.985) bottomClipped = true;
  }

  // --- Pick the camera-facing side --------------------------------------
  // Use total visibility on each side across all samples; tie-break to L.
  let leftVisSum = 0;
  let rightVisSum = 0;
  for (const s of valid) {
    leftVisSum += (ptOf(s.pose, KP.L_HIP)?.vis ?? 0) +
                  (ptOf(s.pose, KP.L_KNEE)?.vis ?? 0) +
                  (ptOf(s.pose, KP.L_ANKLE)?.vis ?? 0);
    rightVisSum += (ptOf(s.pose, KP.R_HIP)?.vis ?? 0) +
                   (ptOf(s.pose, KP.R_KNEE)?.vis ?? 0) +
                   (ptOf(s.pose, KP.R_ANKLE)?.vis ?? 0);
  }
  const detectedSide: "L" | "R" = leftVisSum >= rightVisSum ? "L" : "R";

  // Average shoulder x/y on the camera side as a hint for the bar selector.
  const shoulderXs: number[] = [];
  const shoulderYs: number[] = [];
  for (const s of valid) {
    const sh = ptOf(s.pose, detectedSide === "L" ? KP.L_SHOULDER : KP.R_SHOULDER);
    if (sh) {
      shoulderXs.push(sh.x);
      shoulderYs.push(sh.y);
    }
  }
  const suggestedBar: [number, number] | null =
    shoulderXs.length > 0
      ? [
          Math.round(shoulderXs.reduce((a, b) => a + b, 0) / shoulderXs.length),
          Math.round(shoulderYs.reduce((a, b) => a + b, 0) / shoulderYs.length),
        ]
      : null;

  // --- Combine into final verdict ---------------------------------------
  let quality: FramingQuality = sideQuality;
  const notes: string[] = [];

  if (sideQuality === "poor") {
    notes.push("Camera looks closer to head-on than side — analysis works best from a true sagittal (side) view.");
  } else if (sideQuality === "ok") {
    notes.push("Camera angle is slightly off true side — analysis should still work, with some looseness.");
  }

  if (!headVisible || topClipped) {
    notes.push("Head is near or past the top edge — pull the camera back if possible.");
    if (quality === "great") quality = "ok";
  }
  if (!ankleVisible || bottomClipped) {
    notes.push("Feet are cut off or right at the bottom edge — depth detection needs the ankles in frame.");
    quality = "poor";
  }

  let headline: string;
  if (quality === "great") {
    headline = "Looks great — clean side view, full body in frame";
  } else if (quality === "ok") {
    headline = "Decent framing — should work, with minor caveats";
  } else {
    headline = "Framing could limit the analysis";
  }

  if (notes.length === 0) {
    notes.push("Lifter is well-centered with both feet and head visible.");
  }

  return {
    quality,
    headline,
    notes: notes.slice(0, 2),
    suggestedBar,
    detectedSide,
  };
}
