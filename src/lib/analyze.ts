// Browser-side orchestrator. Walks a video frame by frame, runs MediaPipe and
// the bar tracker, accumulates measurements, and segments reps. Renders the
// annotated overlay onto an output canvas as it goes.

"use client";

import { BarTracker } from "@/core/barTracker";
import { measureFrame } from "@/core/measureFrame";
import { segmentReps } from "@/core/repDetection";
import { KP } from "@/core/types";
import type { AnalysisResult, FrameMeasurement } from "@/core/types";

import { drawOverlay, type JointPixels } from "./draw";
import { detectOnVideo, getPoseLandmarker } from "./pose";
import { captureFrame, estimateFps, loadVideo, seekTo, waitForFrame } from "./video";

export interface RunAnalysisOptions {
  videoUrl: string;
  /** (x, y) in original video pixel coordinates of the bar end. */
  barInit: [number, number];
  /** Canvas to render the annotated output onto (sized to the video). */
  outputCanvas: HTMLCanvasElement;
  /** Called per frame so the UI can show progress. */
  onProgress?: (done: number, total: number) => void;
}

export async function runAnalysis(opts: RunAnalysisOptions): Promise<AnalysisResult> {
  const video = await loadVideo(opts.videoUrl);
  const w = video.videoWidth;
  const h = video.videoHeight;
  const duration = video.duration;

  const fps = await estimateFps(video);
  const totalFrames = Math.max(1, Math.floor(duration * fps));
  const dt = 1 / fps;

  // Configure the output canvas to match the source video.
  opts.outputCanvas.width = w;
  opts.outputCanvas.height = h;
  const outCtx = opts.outputCanvas.getContext("2d")!;

  // Scratch canvas for grabbing ImageData (kept off-screen).
  const scratch = document.createElement("canvas");
  scratch.width = w;
  scratch.height = h;

  const landmarker = await getPoseLandmarker();

  // Seek to time 0 to initialize the tracker on the first frame.
  await seekTo(video, 0);
  await waitForFrame(video);
  const firstImage = captureFrame(video, scratch);
  const tracker = new BarTracker(firstImage, opts.barInit[0], opts.barInit[1]);

  const measurements: FrameMeasurement[] = [];
  let processed = 0;

  for (let i = 0; i < totalFrames; i++) {
    const t = Math.min(i * dt, duration);
    if (i > 0) {
      await seekTo(video, t);
      await waitForFrame(video);
    }

    const img = captureFrame(video, scratch);
    const { x: bx, y: by } = tracker.update(img);

    const pose = detectOnVideo(landmarker, video, w, h);

    let m: FrameMeasurement | null = null;
    let joints: JointPixels | null = null;
    if (pose) {
      m = measureFrame({ frame: i, t, pose, barXY: [bx, by] });
      if (m) {
        measurements.push(m);
        const sideKp = (name: "HIP" | "KNEE" | "ANKLE") =>
          KP[`${m!.side}_${name}` as keyof typeof KP];
        const hipK = pose.keypoints[sideKp("HIP")];
        const kneeK = pose.keypoints[sideKp("KNEE")];
        const ankleK = pose.keypoints[sideKp("ANKLE")];
        if (hipK && kneeK && ankleK) {
          joints = {
            hip: [hipK.x, hipK.y],
            knee: [kneeK.x, kneeK.y],
            ankle: [ankleK.x, ankleK.y],
          };
        }
      }
    }

    // Draw the current frame + overlay onto the output canvas.
    outCtx.drawImage(video, 0, 0, w, h);
    drawOverlay(outCtx, w, h, m, joints, measurements.length);

    processed += 1;
    opts.onProgress?.(processed, totalFrames);

    // Yield to the event loop so the UI can repaint.
    if ((i & 7) === 0) await new Promise((r) => setTimeout(r, 0));
  }

  const reps = segmentReps(measurements, fps);

  return {
    fps,
    framesAnalyzed: totalFrames,
    framesWithPose: measurements.length,
    measurements,
    reps,
  };
}
