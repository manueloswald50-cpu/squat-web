"use client";

import type { FramingFeedback } from "@/core/framingCheck";

const STYLES: Record<FramingFeedback["quality"], { wrap: string; chip: string; label: string }> = {
  great: {
    wrap: "border-emerald-200 bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/30",
    chip: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200",
    label: "Great angle",
  },
  ok: {
    wrap: "border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/30",
    chip: "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200",
    label: "Slightly off",
  },
  poor: {
    wrap: "border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-950/30",
    chip: "bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200",
    label: "Limits analysis",
  },
};

export function FramingFeedbackCard({ feedback }: { feedback: FramingFeedback }) {
  const s = STYLES[feedback.quality];
  return (
    <div className={`rounded-xl border px-4 py-3 ${s.wrap}`}>
      <div className="flex items-center gap-2">
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${s.chip}`}>
          {s.label}
        </span>
        <span className="text-sm font-medium">{feedback.headline}</span>
      </div>
      {feedback.notes.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-neutral-600 dark:text-neutral-300">
          {feedback.notes.map((n, i) => (
            <li key={i}>· {n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
