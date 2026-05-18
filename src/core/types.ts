// Core data types — pure TS, portable to React Native.

export type Vec2 = readonly [number, number];

export type Side = "L" | "R";

/**
 * Indices into a flat keypoints array. The web pose adapter (and any future
 * mobile pose adapter) is responsible for producing keypoints in this order
 * so the core logic stays pose-library-agnostic.
 *
 * The numbering matches MediaPipe Pose's 33-landmark output, which keeps the
 * adapter trivial. If a different pose model only emits 17 (COCO) keypoints,
 * its adapter just maps them into this same array shape.
 */
export const KP = {
  L_SHOULDER: 11,
  R_SHOULDER: 12,
  L_HIP: 23,
  R_HIP: 24,
  L_KNEE: 25,
  R_KNEE: 26,
  L_ANKLE: 27,
  R_ANKLE: 28,
  L_HEEL: 29,
  R_HEEL: 30,
  L_FOOT: 31,
  R_FOOT: 32,
} as const;

export interface Keypoint {
  x: number;          // pixel coordinate
  y: number;          // pixel coordinate
  visibility: number; // [0, 1]
}

export interface PoseFrame {
  /**
   * 33-element array (sparse — only the indices listed in KP need to be
   * populated). undefined entries mean "not detected".
   */
  keypoints: (Keypoint | undefined)[];
}

export interface FrameMeasurement {
  frame: number;
  t: number;          // seconds from start of video
  side: Side;         // which side faces the camera
  kneeAngle: number;
  hipAngle: number;
  trunkLean: number;
  shinAngle: number;
  // Joint positions on the camera-facing side. Stored so the overlay can be
  // redrawn during playback without re-running pose detection.
  hipX: number;
  hipY: number;
  kneeX: number;
  kneeY: number;
  ankleX: number;
  ankleY: number;
  barX: number;
  barY: number;
  midfootX: number;
  midfootY: number;
  backAngle: number;  // hip→bar, degrees from horizontal (90 = upright)
  legLength: number;
  facing: 1 | -1;     // +1 = lifter faces right in the frame
  visibility: number;
}

/**
 * Verdict for each coaching check. Three buckets — no harsh pass/fail:
 *   great   — nailed it
 *   good    — solid, with room to push further
 *   improve — something to focus on next time
 */
export type Verdict = "great" | "good" | "improve";

export interface CheckResult {
  verdict: Verdict;
  note: string;
}

export interface RepResult {
  repIndex: number;
  startFrame: number;
  bottomFrame: number;
  endFrame: number;
  startTime: number;
  bottomTime: number;
  endTime: number;
  repDuration: number;
  descentSeconds: number;
  ascentSeconds: number;

  // Internal numbers, kept for plotting / debugging. The UI hides them.
  minKneeAngle: number;
  maxTrunkLean: number;
  maxBarDriftRatio: number;
  barDriftDirection: "forward" | "backward" | "none";
  backAngleAtBottom: number;

  // The three coaching checks (verdict + constructive note each).
  depth: CheckResult;
  verticalLine: CheckResult;
  backAngle: CheckResult;
}

export interface AnalysisResult {
  fps: number;
  framesAnalyzed: number;
  framesWithPose: number;
  measurements: FrameMeasurement[];
  reps: RepResult[];
}
