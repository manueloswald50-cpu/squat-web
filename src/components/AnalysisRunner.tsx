"use client";

import { useEffect, useRef, useState } from "react";

import { runAnalysis } from "@/lib/analyze";
import type { AnalysisResult } from "@/core/types";

export interface AnalysisRunnerProps {
  videoUrl: string;
  barInit: [number, number];
  onDone: (result: AnalysisResult) => void;
}

export function AnalysisRunner({ videoUrl, barInit, onDone }: AnalysisRunnerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    (async () => {
      try {
        const result = await runAnalysis({
          videoUrl,
          barInit,
          outputCanvas: canvasRef.current!,
          onProgress: (done, total) => setProgress(done / Math.max(1, total)),
        });
        onDone(result);
      } catch (err) {
        console.error(err);
        setError(err instanceof Error ? err.message : String(err));
      }
    })();
    // Intentionally only run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div>
      <p className="mb-3 text-sm text-neutral-600 dark:text-neutral-300">
        Running pose estimation and bar tracking — this may take a minute or two
        depending on the length of your clip.
      </p>
      <div className="overflow-hidden rounded-xl bg-black">
        <canvas
          ref={canvasRef}
          className="block h-auto w-full"
          style={{ maxHeight: "70vh", objectFit: "contain" }}
        />
      </div>
      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
        <div
          className="h-full bg-brand-accent transition-[width] duration-100"
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      </div>
      <p className="mt-1 text-xs text-neutral-500">
        {Math.round(progress * 100)}%
      </p>
      {error && (
        <div className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
          Error: {error}
        </div>
      )}
    </div>
  );
}
