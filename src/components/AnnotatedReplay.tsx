"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

import type { AnalysisResult, FrameMeasurement } from "@/core/types";
import { drawOverlay, type JointPixels } from "@/lib/draw";

export interface AnnotatedReplayHandle {
  seekTo: (t: number) => void;
}

export interface AnnotatedReplayProps {
  videoUrl: string;
  result: AnalysisResult;
}

/**
 * Plays the original video with the analyzer's overlay (skeleton + bar line)
 * drawn on top in real time. Re-uses the per-frame measurements from the
 * analysis — no second pose-detection pass.
 *
 * Uses a forwarded ref to expose seekTo(time), so the per-rep cards in
 * ResultsView can jump the playhead to that rep.
 */
export const AnnotatedReplay = forwardRef<AnnotatedReplayHandle, AnnotatedReplayProps>(
  function AnnotatedReplay({ videoUrl, result }, ref) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const rafRef = useRef<number | null>(null);
    const [aspect, setAspect] = useState<number | null>(null);

    // Pick up the video's natural aspect ratio so the wrapper sizes correctly
    // for both landscape and portrait clips and the canvas overlay aligns.
    useEffect(() => {
      const video = videoRef.current;
      if (!video) return;
      const update = () => {
        if (video.videoWidth && video.videoHeight) {
          setAspect(video.videoWidth / video.videoHeight);
        }
      };
      video.addEventListener("loadedmetadata", update);
      update();
      return () => video.removeEventListener("loadedmetadata", update);
    }, [videoUrl]);

    useImperativeHandle(ref, () => ({
      seekTo: (t: number) => {
        const video = videoRef.current;
        if (!video) return;
        video.currentTime = Math.max(0, Math.min(t, video.duration || t));
        // Pause on jump so the user can study the position.
        video.pause();
      },
    }));

    useEffect(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) return;

      // Find the measurement closest in time to `t`. Linear scan — fine for
      // the few hundred frames in a typical set.
      const findMeasurement = (t: number): FrameMeasurement | null => {
        const ms = result.measurements;
        if (ms.length === 0) return null;
        let best = ms[0];
        let bestDiff = Math.abs(best.t - t);
        for (let i = 1; i < ms.length; i++) {
          const d = Math.abs(ms[i].t - t);
          if (d < bestDiff) {
            best = ms[i];
            bestDiff = d;
          }
        }
        // If the closest measurement is far away (e.g. pose detection failed
        // around this time), don't show stale overlay.
        return bestDiff < 0.2 ? best : null;
      };

      const draw = () => {
        const w = video.videoWidth;
        const h = video.videoHeight;
        if (!w || !h) return;
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.clearRect(0, 0, w, h);

        const t = video.currentTime;
        const m = findMeasurement(t);
        const joints: JointPixels | null = m
          ? {
              hip: [m.hipX, m.hipY],
              knee: [m.kneeX, m.kneeY],
              ankle: [m.ankleX, m.ankleY],
            }
          : null;
        const repCount = result.reps.filter((r) => r.bottomTime <= t).length;
        drawOverlay(ctx, w, h, m, joints, repCount);
      };

      const loop = () => {
        draw();
        rafRef.current = requestAnimationFrame(loop);
      };

      const startLoop = () => {
        if (rafRef.current === null) loop();
      };
      const stopLoop = () => {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        // One more draw so the paused frame is rendered correctly.
        draw();
      };

      const onPlay = () => startLoop();
      const onPause = () => stopLoop();
      const onSeeked = () => draw();
      const onLoadedData = () => draw();

      video.addEventListener("play", onPlay);
      video.addEventListener("pause", onPause);
      video.addEventListener("seeked", onSeeked);
      video.addEventListener("loadeddata", onLoadedData);

      // Initial paint — covers the case where the video is already buffered.
      if (video.readyState >= 2) draw();

      return () => {
        stopLoop();
        video.removeEventListener("play", onPlay);
        video.removeEventListener("pause", onPause);
        video.removeEventListener("seeked", onSeeked);
        video.removeEventListener("loadeddata", onLoadedData);
      };
    }, [result, videoUrl]);

    // The wrapper is sized via aspect-ratio so the canvas overlay can use
    // inset-0 + 100% sizing and align pixel-for-pixel with the video.
    // maxHeight + computed maxWidth keep the video on-screen for portrait
    // clips without breaking the aspect ratio.
    const a = aspect ?? 16 / 9;
    const wrapperStyle: React.CSSProperties = {
      aspectRatio: `${a}`,
      maxHeight: "70vh",
      maxWidth: `${70 * a}vh`,
    };

    return (
      <div className="flex w-full justify-center">
        <div
          className="relative w-full overflow-hidden rounded-xl bg-black"
          style={wrapperStyle}
        >
          <video
            ref={videoRef}
            src={videoUrl}
            controls
            playsInline
            className="absolute inset-0 h-full w-full"
          />
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />
        </div>
      </div>
    );
  },
);
