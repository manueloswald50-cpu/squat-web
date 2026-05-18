// Video utilities: load a video into an offscreen <video> element, step through
// it frame by frame, and grab ImageData from each frame.

"use client";

import type { ImageDataLike } from "@/core/barTracker";

/** Resolve once the video has metadata loaded so width/height/duration are valid. */
export function loadVideo(src: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.preload = "auto";
    v.muted = true;
    v.playsInline = true;
    v.crossOrigin = "anonymous";
    v.src = src;
    v.onloadedmetadata = () => resolve(v);
    v.onerror = () => reject(new Error("Failed to load video"));
  });
}

/**
 * Seek the video to a specific time and wait for the seek to complete.
 *
 * - If the video is already at that time, resolves immediately (some browsers
 *   don't fire `seeked` when the requested time matches the current one).
 * - Has a 3-second watchdog so a missed `seeked` event can't hang the pipeline.
 */
export function seekTo(video: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve) => {
    if (Math.abs(video.currentTime - t) < 0.001) {
      resolve();
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.removeEventListener("seeked", finish);
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, 3000);
    video.addEventListener("seeked", finish);
    video.currentTime = t;
  });
}

/**
 * After a seek, the `seeked` event sometimes fires before the new frame is
 * actually composited. This yields to the next paint so drawImage(video, …)
 * is guaranteed to read the new frame.
 *
 * We deliberately do NOT use requestVideoFrameCallback here: that callback
 * only fires for frames being sent to the compositor for playback, and our
 * video is paused. It would never resolve on a paused video.
 */
export function waitForFrame(video: HTMLVideoElement): Promise<void> {
  return new Promise<void>((resolve) => {
    const yieldToPaint = () => {
      // Two RAFs is paranoid but cheap (~32ms total) and rock-solid across
      // browsers — first frame settles layout, second frame guarantees paint.
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    };
    if (video.readyState >= 2) {
      yieldToPaint();
      return;
    }
    const handler = () => {
      video.removeEventListener("loadeddata", handler);
      yieldToPaint();
    };
    video.addEventListener("loadeddata", handler);
  });
}

/** Capture the current video frame to a freshly allocated ImageData. */
export function captureFrame(
  video: HTMLVideoElement,
  scratch: HTMLCanvasElement,
): ImageDataLike {
  if (scratch.width !== video.videoWidth) scratch.width = video.videoWidth;
  if (scratch.height !== video.videoHeight) scratch.height = video.videoHeight;
  const ctx = scratch.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(video, 0, 0);
  return ctx.getImageData(0, 0, scratch.width, scratch.height);
}

/** Estimate fps. The HTMLVideoElement API doesn't expose this directly, so
 *  we infer it from the requestVideoFrameCallback timestamps if available,
 *  else assume 30. */
export async function estimateFps(video: HTMLVideoElement): Promise<number> {
  const anyVideo = video as unknown as {
    requestVideoFrameCallback?: (
      cb: (now: number, meta: { mediaTime: number }) => void,
    ) => number;
  };
  if (typeof anyVideo.requestVideoFrameCallback !== "function") return 30;

  return new Promise<number>((resolve) => {
    const samples: number[] = [];
    let last: number | null = null;
    let count = 0;
    const MAX_SAMPLES = 6;

    const cb = (_now: number, meta: { mediaTime: number }) => {
      if (last !== null) {
        const dt = meta.mediaTime - last;
        if (dt > 0) samples.push(dt);
      }
      last = meta.mediaTime;
      count += 1;
      if (samples.length >= MAX_SAMPLES) {
        video.pause();
        const median = samples.slice().sort((a, b) => a - b)[Math.floor(samples.length / 2)];
        resolve(median > 0 ? Math.round(1 / median) : 30);
      } else {
        anyVideo.requestVideoFrameCallback!(cb);
      }
    };

    anyVideo.requestVideoFrameCallback!(cb);
    video.play().catch(() => resolve(30));

    // Safety net — if for some reason we never get enough callbacks.
    setTimeout(() => {
      if (count < MAX_SAMPLES) {
        video.pause();
        resolve(30);
      }
    }, 2000);
  });
}
