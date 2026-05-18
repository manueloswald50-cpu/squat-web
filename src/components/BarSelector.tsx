"use client";

import { useEffect, useRef, useState } from "react";

export interface BarSelectorProps {
  /** Already-decoded preview image (data URL) from quickCheck — avoids
   *  re-loading the video just to grab a still. */
  previewDataUrl: string;
  videoWidth: number;
  videoHeight: number;
  /** Suggested bar position to pre-fill (camera-side shoulder). */
  suggestion?: [number, number] | null;
  /** Currently selected bar position, if any. */
  value?: [number, number] | null;
  /** Callback fires with bar position in original-video pixel coordinates. */
  onPick: (xy: [number, number]) => void;
}

/**
 * Show the still and let the user click the bar end. We draw the still once
 * (when the image loads) and overlay the marker on every render — no
 * second seek, no chance of a black canvas.
 */
export function BarSelector({
  previewDataUrl,
  videoWidth,
  videoHeight,
  suggestion,
  value,
  onPick,
}: BarSelectorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgReady, setImgReady] = useState(false);

  // We deliberately do NOT pre-fill the value with the suggestion. The
  // suggested point is the camera-side shoulder, which is at the body — the
  // bar end (silver collar) is offset to the side by a distance we can't
  // know without seeing the bar geometry. Better to make the user click
  // exactly where the bar is than to fight a wrong default.

  // Decode the preview image.
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setImgReady(true);
    };
    img.src = previewDataUrl;
  }, [previewDataUrl]);

  // Draw still + marker each render once the image is ready.
  useEffect(() => {
    const cvs = canvasRef.current;
    if (!cvs || !imgReady || !imgRef.current) return;
    cvs.width = videoWidth;
    cvs.height = videoHeight;
    const ctx = cvs.getContext("2d")!;
    ctx.drawImage(imgRef.current, 0, 0);

    const drawMarker = (xy: [number, number], color: string, label: string) => {
      const r = Math.max(10, Math.min(videoWidth, videoHeight) * 0.012);
      ctx.lineWidth = 4;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(xy[0], xy[1], r, 0, Math.PI * 2);
      ctx.stroke();
      // Crosshair through the center for precision.
      ctx.beginPath();
      ctx.moveTo(xy[0] - r * 1.6, xy[1]);
      ctx.lineTo(xy[0] - r * 0.6, xy[1]);
      ctx.moveTo(xy[0] + r * 0.6, xy[1]);
      ctx.lineTo(xy[0] + r * 1.6, xy[1]);
      ctx.moveTo(xy[0], xy[1] - r * 1.6);
      ctx.lineTo(xy[0], xy[1] - r * 0.6);
      ctx.moveTo(xy[0], xy[1] + r * 0.6);
      ctx.lineTo(xy[0], xy[1] + r * 1.6);
      ctx.stroke();
      // Label above.
      ctx.font = `${Math.max(12, r * 1.4) | 0}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textBaseline = "bottom";
      ctx.textAlign = "center";
      const padX = 6;
      const labelY = xy[1] - r * 2 - 4;
      const tw = ctx.measureText(label).width + padX * 2;
      const th = (Math.max(12, r * 1.4) | 0) + 4;
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillRect(xy[0] - tw / 2, labelY - th, tw, th);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(label, xy[0], labelY - 4);
    };

    // Show the user's pick if any. Hint the suggested-shoulder position
    // faintly when nothing is picked yet, just to draw the eye toward the
    // lifter — but it's clearly labeled as a hint, not a default.
    if (value) {
      drawMarker(value, "#10b981", "bar end");
    } else if (suggestion) {
      drawMarker(suggestion, "rgba(6,182,212,0.55)", "shoulder (click bar end)");
    }
  }, [imgReady, videoWidth, videoHeight, value, suggestion]);

  function handleClick(e: React.MouseEvent<HTMLCanvasElement>) {
    const cvs = canvasRef.current;
    if (!cvs) return;
    const rect = cvs.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * videoWidth) / rect.width;
    const y = ((e.clientY - rect.top) * videoHeight) / rect.height;
    onPick([Math.round(x), Math.round(y)]);
  }

  return (
    <div>
      <p className="mb-3 text-sm text-neutral-600 dark:text-neutral-300">
        Click the silver collar at the very end of the barbell — the round
        metal sleeve right next to the plates on the camera-facing side. The
        template tracker follows that point through every frame. The faint
        hint shown on the lifter&apos;s shoulder is just there to point you
        toward the right area; the actual bar end is offset to the side.
      </p>
      <div className="relative w-full overflow-hidden rounded-xl bg-neutral-200 dark:bg-neutral-800">
        <canvas
          ref={canvasRef}
          onClick={handleClick}
          className="block h-auto w-full cursor-crosshair"
          style={{ maxHeight: "70vh", objectFit: "contain" }}
        />
        {!imgReady && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-neutral-500">
            Loading preview…
          </div>
        )}
      </div>
      {value ? (
        <p className="mt-2 text-xs text-neutral-500">
          Bar end set at ({value[0]}, {value[1]}). Click anywhere else to adjust.
        </p>
      ) : (
        <p className="mt-2 text-xs text-neutral-500">
          Click the silver collar at the end of the bar to place the tracker.
        </p>
      )}
    </div>
  );
}
