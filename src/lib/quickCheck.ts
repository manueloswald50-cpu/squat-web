// Quick pre-analysis: sample 3 frames near the start of the video, run pose
// detection, and return a friendly framing verdict + a suggested bar position
// (the camera-side shoulder) for the bar selector to pre-fill.

"use client";

import { classifyFraming } from "@/core/framingCheck";
import type { FramingFeedback } from "@/core/framingCheck";

import { detectOnVideo, getPoseLandmarker } from "./pose";
import { loadVideo, seekTo, waitForFrame } from "./video";

export interface QuickCheckResult extends FramingFeedback {
  /** A still-image data URL grabbed from the video, suitable for the bar
   *  selector (no need to re-seek). */
  previewDataUrl: string;
  /** Natural video dimensions (matches preview image). */
  videoWidth: number;
  videoHeight: number;
}

const SAMPLE_TIMES = [0.5, 1.0, 1.5]; // seconds — early frames where lifter usually stands still

export async function quickCheck(videoUrl: string): Promise<QuickCheckResult> {
  const video = await loadVideo(videoUrl);
  const w = video.videoWidth;
  const h = video.videoHeight;
  const duration = video.duration;
  const landmarker = await getPoseLandmarker();

  const samples: { pose: ReturnType<typeof detectOnVideo>; height: number }[] = [];
  let previewDataUrl = "";

  // Off-screen scratch canvas used to grab the preview still.
  const scratch = document.createElement("canvas");
  scratch.width = w;
  scratch.height = h;
  const ctx = scratch.getContext("2d", { willReadFrequently: true })!;

  for (let i = 0; i < SAMPLE_TIMES.length; i++) {
    const t = Math.min(SAMPLE_TIMES[i], Math.max(0, duration - 0.05));
    await seekTo(video, t);
    await waitForFrame(video);
    const pose = detectOnVideo(landmarker, video, w, h);
    samples.push({ pose, height: h });
    if (i === 0) {
      ctx.drawImage(video, 0, 0);
      previewDataUrl = scratch.toDataURL("image/png");
    }
  }

  const feedback = classifyFraming(samples);

  return {
    ...feedback,
    previewDataUrl,
    videoWidth: w,
    videoHeight: h,
  };
}
