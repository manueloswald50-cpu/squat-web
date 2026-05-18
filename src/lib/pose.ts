// Browser pose adapter. Wraps MediaPipe Tasks Vision and converts its output
// into the core/PoseFrame shape so the rest of the app stays library-agnostic.
//
// On React Native this whole file is replaced; the function signatures are the
// public contract.

"use client";

import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import type { PoseFrame } from "@/core/types";

const WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task";

let landmarkerPromise: Promise<PoseLandmarker> | null = null;

/** Lazy-initialize a single PoseLandmarker for the lifetime of the page. */
export function getPoseLandmarker(): Promise<PoseLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(WASM_URL);
      return PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: MODEL_URL,
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numPoses: 1,
      });
    })();
  }
  return landmarkerPromise;
}

/**
 * MediaPipe's PoseLandmarker requires strictly monotonic timestamps for the
 * lifetime of the landmarker instance. Using the source video's media time
 * breaks the second time you analyze a video, because the new video starts
 * at 0 while the landmarker still expects timestamps ≥ the previous video's
 * end. We use a session-wide monotonic counter seeded from performance.now()
 * — same effect, no chance of regression. Each call advances by at least 1ms.
 */
let lastTimestampMs = 0;
function nextTimestampMs(): number {
  const now = Math.max(performance.now(), lastTimestampMs + 1);
  lastTimestampMs = now;
  return now;
}

/**
 * Run pose detection on a video element at its current frame and convert the
 * result to a PoseFrame in pixel coordinates (matching the video's natural size).
 *
 * The timestamp passed to MediaPipe is generated internally — callers don't
 * need to (and shouldn't) supply one. The video's actual media time lives in
 * the FrameMeasurement.t field instead.
 */
export function detectOnVideo(
  landmarker: PoseLandmarker,
  video: HTMLVideoElement,
  width: number,
  height: number,
): PoseFrame | null {
  const result = landmarker.detectForVideo(video, nextTimestampMs());
  if (!result.landmarks || result.landmarks.length === 0) return null;
  const lms = result.landmarks[0];
  // MediaPipe sometimes returns a separate worldLandmarks array for visibility,
  // but the per-landmark `visibility` is also in the normalized landmarks.
  const keypoints: PoseFrame["keypoints"] = new Array(33);
  for (let i = 0; i < lms.length; i++) {
    const lm = lms[i];
    keypoints[i] = {
      x: lm.x * width,
      y: lm.y * height,
      visibility: lm.visibility ?? 1,
    };
  }
  return { keypoints };
}
