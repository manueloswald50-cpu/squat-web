// Per-frame measurement: turn raw pose keypoints + tracked bar position into
// a FrameMeasurement that downstream rep detection / scoring can use.

import { angle3pt, angleFromHorizontal, angleFromVertical, norm, sub } from "./geometry";
import { KP } from "./types";
import type { FrameMeasurement, PoseFrame, Side, Vec2 } from "./types";

/**
 * Pick the body side that the camera is looking at: average visibility of
 * hip + knee + ankle on each side, take the higher one.
 */
function pickSide(pf: PoseFrame): Side {
  const visMean = (a: number, b: number, c: number): number => {
    const ka = pf.keypoints[a];
    const kb = pf.keypoints[b];
    const kc = pf.keypoints[c];
    if (!ka || !kb || !kc) return 0;
    return (ka.visibility + kb.visibility + kc.visibility) / 3;
  };
  const left = visMean(KP.L_HIP, KP.L_KNEE, KP.L_ANKLE);
  const right = visMean(KP.R_HIP, KP.R_KNEE, KP.R_ANKLE);
  return left >= right ? "L" : "R";
}

export interface MeasureFrameInput {
  frame: number;
  t: number;
  pose: PoseFrame;
  /** Tracked bar end position. If undefined, falls back to the camera-side shoulder. */
  barXY?: Vec2;
  /** Min mean visibility before the frame is considered usable. */
  minVisibility?: number;
}

export function measureFrame(input: MeasureFrameInput): FrameMeasurement | null {
  const { frame, t, pose, barXY, minVisibility = 0.4 } = input;

  const side = pickSide(pose);

  // Side-suffixed keypoint lookup. The string concatenation produces a valid
  // key like "L_SHOULDER" / "R_SHOULDER" — the cast tells TS we know that.
  const sideIdx = (joint: "SHOULDER" | "HIP" | "KNEE" | "ANKLE" | "HEEL" | "FOOT"): number =>
    KP[`${side}_${joint}` as keyof typeof KP];

  const getKP = (i: number) => pose.keypoints[i];
  const getPt = (i: number): Vec2 | null => {
    const k = getKP(i);
    return k ? [k.x, k.y] : null;
  };
  const getVis = (i: number): number => getKP(i)?.visibility ?? 0;

  const sh = getPt(sideIdx("SHOULDER"));
  const hp = getPt(sideIdx("HIP"));
  const kn = getPt(sideIdx("KNEE"));
  const an = getPt(sideIdx("ANKLE"));
  const heel = getPt(sideIdx("HEEL"));
  const foot = getPt(sideIdx("FOOT"));

  if (!sh || !hp || !kn || !an || !heel || !foot) return null;

  const visMean =
    (getVis(sideIdx("HIP")) + getVis(sideIdx("KNEE")) + getVis(sideIdx("ANKLE"))) / 3;
  if (visMean < minVisibility) return null;

  const bar: Vec2 = barXY ?? sh;
  const midfoot: Vec2 = [(heel[0] + foot[0]) / 2, (heel[1] + foot[1]) / 2];

  // Toes (foot_index) are forward of the heel — sign of (foot.x - heel.x)
  // tells us which way the lifter faces.
  const facing: 1 | -1 = foot[0] >= heel[0] ? 1 : -1;

  const kneeAngle = angle3pt(hp, kn, an);
  const hipAngle = angle3pt(bar, hp, kn);
  const trunkLean = angleFromVertical(sh, hp);
  const shinAngle = angleFromVertical(kn, an);
  const backAngle = angleFromHorizontal(hp, bar);
  const legLength = norm(sub(hp, an));

  return {
    frame,
    t,
    side,
    kneeAngle,
    hipAngle,
    trunkLean,
    shinAngle,
    hipX: hp[0],
    hipY: hp[1],
    kneeX: kn[0],
    kneeY: kn[1],
    ankleX: an[0],
    ankleY: an[1],
    barX: bar[0],
    barY: bar[1],
    midfootX: midfoot[0],
    midfootY: midfoot[1],
    backAngle,
    legLength,
    facing,
    visibility: visMean,
  };
}
