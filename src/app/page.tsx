"use client";

import { useEffect, useRef, useState } from "react";

import { AnalysisRunner } from "@/components/AnalysisRunner";
import { AnnotatedReplay, type AnnotatedReplayHandle } from "@/components/AnnotatedReplay";
import { BarSelector } from "@/components/BarSelector";
import { FramingFeedbackCard } from "@/components/FramingFeedbackCard";
import { ResultsView } from "@/components/ResultsView";
import { VideoUploader } from "@/components/VideoUploader";
import type { AnalysisResult } from "@/core/types";
import { quickCheck, type QuickCheckResult } from "@/lib/quickCheck";

type Stage = "upload" | "preparing" | "select" | "running" | "done";

export default function Page() {
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [check, setCheck] = useState<QuickCheckResult | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [barInit, setBarInit] = useState<[number, number] | null>(null);
  const [stage, setStage] = useState<Stage>("upload");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const replayRef = useRef<AnnotatedReplayHandle>(null);

  // Manage the blob URL lifecycle.
  useEffect(() => {
    if (!videoFile) return;
    const url = URL.createObjectURL(videoFile);
    setVideoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [videoFile]);

  // Whenever a new video is loaded, run the quick framing check.
  useEffect(() => {
    if (!videoUrl) return;
    let cancelled = false;
    setStage("preparing");
    setCheck(null);
    setCheckError(null);
    setBarInit(null);
    setResult(null);
    (async () => {
      try {
        const r = await quickCheck(videoUrl);
        if (cancelled) return;
        setCheck(r);
        setStage("select");
      } catch (err) {
        if (cancelled) return;
        console.error(err);
        setCheckError(err instanceof Error ? err.message : String(err));
        setStage("select");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [videoUrl]);

  function reset() {
    setVideoFile(null);
    setVideoUrl(null);
    setCheck(null);
    setCheckError(null);
    setBarInit(null);
    setResult(null);
    setStage("upload");
  }

  function handleFile(f: File) {
    setVideoFile(f);
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
      <header className="mb-8">
        <h1 className="text-2xl font-bold sm:text-3xl">Squat Form Analyzer</h1>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
          Side-view biomechanics analysis. Runs entirely in your browser; your
          video is never uploaded anywhere.
        </p>
      </header>

      <ol className="mb-6 flex flex-wrap gap-2 text-xs">
        <Step active={stage === "upload"} done={stage !== "upload"}>1. Upload video</Step>
        <Step
          active={stage === "preparing" || stage === "select"}
          done={stage === "running" || stage === "done"}
        >
          2. Confirm bar position
        </Step>
        <Step active={stage === "running"} done={stage === "done"}>3. Analyze</Step>
        <Step active={stage === "done"} done={false}>4. Review</Step>
      </ol>

      {stage === "upload" && <VideoUploader onFile={handleFile} />}

      {stage === "preparing" && (
        <div className="rounded-xl border border-neutral-200 bg-white p-6 text-sm text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300">
          Checking framing and pose detection on a few sample frames…
        </div>
      )}

      {stage === "select" && videoUrl && (
        <div className="space-y-4">
          {check && <FramingFeedbackCard feedback={check} />}
          {checkError && (
            <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-200">
              Couldn&apos;t pre-check the video: {checkError}. You can still
              continue, but the bar suggestion won&apos;t be available.
            </div>
          )}
          {check && (
            <BarSelector
              previewDataUrl={check.previewDataUrl}
              videoWidth={check.videoWidth}
              videoHeight={check.videoHeight}
              suggestion={check.suggestedBar}
              value={barInit}
              onPick={setBarInit}
            />
          )}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={reset}
              className="text-sm text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200"
            >
              ← Use a different video
            </button>
            <button
              type="button"
              disabled={!barInit}
              onClick={() => setStage("running")}
              className="rounded-full bg-neutral-900 px-5 py-2 text-sm font-medium text-white hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-300"
            >
              Analyze video
            </button>
          </div>
        </div>
      )}

      {stage === "running" && videoUrl && barInit && (
        <AnalysisRunner
          videoUrl={videoUrl}
          barInit={barInit}
          onDone={(r) => {
            setResult(r);
            setStage("done");
          }}
        />
      )}

      {stage === "done" && result && videoUrl && (
        <div className="space-y-6">
          <div>
            <h2 className="mb-2 text-lg font-semibold">Annotated video</h2>
            <p className="mb-3 text-sm text-neutral-600 dark:text-neutral-300">
              Play, pause, and scrub through the analysis. The skeleton, bar
              line and the bar→mid-foot vertical reference stay in sync with
              the video.
            </p>
            <AnnotatedReplay ref={replayRef} videoUrl={videoUrl} result={result} />
          </div>
          <div>
            <h2 className="mb-2 text-lg font-semibold">Per-rep observations</h2>
            <ResultsView
              result={result}
              onJumpToTime={(t) => {
                replayRef.current?.seekTo(t);
                // Bring the video back into view if the user scrolled past it.
                if (typeof window !== "undefined") {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
            />
          </div>
          <div>
            <button
              type="button"
              onClick={reset}
              className="rounded-full border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-900"
            >
              Analyze another video
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

function Step({
  children,
  active,
  done,
}: {
  children: React.ReactNode;
  active: boolean;
  done: boolean;
}) {
  return (
    <li
      className={`rounded-full px-3 py-1 ${
        active
          ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
          : done
            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
            : "bg-neutral-100 text-neutral-500 dark:bg-neutral-900 dark:text-neutral-400"
      }`}
    >
      {children}
    </li>
  );
}
