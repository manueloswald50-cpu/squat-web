"use client";

import { useRef, useState } from "react";

const ACCEPTED_TYPES = "video/mp4,video/quicktime,video/x-msvideo,video/*";

function isVideoFile(f: File | undefined | null): f is File {
  return !!f && (f.type.startsWith("video/") || /\.(mp4|mov|m4v|avi|mkv)$/i.test(f.name));
}

export function VideoUploader({ onFile }: { onFile: (file: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (!isVideoFile(f)) {
      setError("That doesn't look like a video file. Try .mp4, .mov, .m4v, .avi, or .mkv.");
      return;
    }
    setError(null);
    onFile(f);
  }

  return (
    <div
      onDragEnter={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        if (!dragOver) setDragOver(true);
      }}
      onDragLeave={(e) => {
        // Only clear when leaving the wrapper itself, not crossing children.
        if (e.currentTarget === e.target) setDragOver(false);
      }}
      onDrop={handleDrop}
      className={`rounded-2xl border-2 border-dashed p-10 text-center transition ${
        dragOver
          ? "border-brand-accent bg-cyan-50 dark:bg-cyan-950/30"
          : "border-neutral-300 dark:border-neutral-700"
      }`}
    >
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-6 w-6"
        >
          <path d="M12 17V3" />
          <path d="m6 11 6-6 6 6" />
          <rect x="3" y="17" width="18" height="4" rx="1" />
        </svg>
      </div>
      <p className="text-base font-medium">Drop your squat video here</p>
      <p className="mt-1 text-sm text-neutral-500">
        or click to choose. Everything runs locally — your video never leaves your device.
      </p>
      <button
        type="button"
        onClick={() => ref.current?.click()}
        className="mt-5 rounded-full bg-neutral-900 px-5 py-2 text-sm font-medium text-white hover:bg-neutral-700 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-300"
      >
        Choose video
      </button>
      <input
        ref={ref}
        type="file"
        accept={ACCEPTED_TYPES}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (isVideoFile(f)) {
            setError(null);
            onFile(f);
          }
        }}
      />
      {error && (
        <p className="mt-3 text-xs text-red-600 dark:text-red-400">{error}</p>
      )}
    </div>
  );
}
