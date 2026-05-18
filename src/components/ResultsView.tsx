"use client";

import type { AnalysisResult, CheckResult, RepResult, Verdict } from "@/core/types";

function fmtTime(t: number): string {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m.toString().padStart(2, "0")}:${s.toFixed(2).padStart(5, "0")}`;
}

const VERDICT_STYLES: Record<Verdict, { icon: string; pill: string; note: string }> = {
  great: {
    icon: "✦",
    pill: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
    note: "text-neutral-700 dark:text-neutral-200",
  },
  good: {
    icon: "•",
    pill: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200",
    note: "text-neutral-700 dark:text-neutral-200",
  },
  improve: {
    icon: "→",
    pill: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100",
    note: "text-neutral-700 dark:text-neutral-200",
  },
};

const VERDICT_LABEL: Record<Verdict, string> = {
  great: "Great",
  good: "Good",
  improve: "Can improve",
};

function ObservationRow({
  title,
  result,
}: {
  title: string;
  result: CheckResult;
}) {
  const s = VERDICT_STYLES[result.verdict];
  return (
    <div className="flex items-start gap-3">
      <span
        aria-hidden
        className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${s.pill}`}
      >
        {s.icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">{title}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${s.pill}`}
          >
            {VERDICT_LABEL[result.verdict]}
          </span>
        </div>
        <p className={`mt-0.5 text-sm leading-snug ${s.note}`}>{result.note}</p>
      </div>
    </div>
  );
}

function RepCard({
  r,
  onJumpToTime,
}: {
  r: RepResult;
  onJumpToTime?: (t: number) => void;
}) {
  const verdicts = [r.depth.verdict, r.verticalLine.verdict, r.backAngle.verdict];
  const hasImprove = verdicts.includes("improve");
  const allGreat = verdicts.every((v) => v === "great");

  let summary: string;
  if (allGreat) summary = "All great";
  else if (!hasImprove) summary = "Solid rep";
  else summary = "Room to improve";

  return (
    <details
      className="rounded-xl border border-neutral-200 bg-white p-4 open:shadow-sm dark:border-neutral-800 dark:bg-neutral-900"
      open={hasImprove}
    >
      <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="font-semibold">Rep {r.repIndex}</span>
        <span className="text-neutral-500">{fmtTime(r.startTime)}</span>
        <span className="text-neutral-400">·</span>
        <span className="text-neutral-500">bottom {fmtTime(r.bottomTime)}</span>
        <span className="text-neutral-400">·</span>
        <span className="text-neutral-500">{r.repDuration.toFixed(2)}s</span>
        <span className="ml-auto text-xs font-medium text-neutral-500">{summary}</span>
      </summary>
      <div className="mt-4 grid gap-4">
        <ObservationRow title="Knee depth" result={r.depth} />
        <ObservationRow title="Bar over mid-foot" result={r.verticalLine} />
        <ObservationRow title="Back angle (hip → bar)" result={r.backAngle} />
        {onJumpToTime && (
          <div className="-mb-1 flex justify-end">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                onJumpToTime(r.startTime);
              }}
              className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
            >
              ▸ Watch this rep
            </button>
          </div>
        )}
      </div>
    </details>
  );
}

export function ResultsView({
  result,
  onJumpToTime,
}: {
  result: AnalysisResult;
  onJumpToTime?: (t: number) => void;
}) {
  const reps = result.reps;

  if (reps.length === 0) {
    return (
      <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-900/20 dark:text-amber-100">
        No reps detected. Try a clearer side-view clip, or check that the
        whole body is in frame for the entire set.
      </div>
    );
  }

  const counts = (key: "depth" | "verticalLine" | "backAngle") => {
    const great = reps.filter((r) => r[key].verdict === "great").length;
    const good = reps.filter((r) => r[key].verdict === "good").length;
    const improve = reps.filter((r) => r[key].verdict === "improve").length;
    return { great, good, improve };
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SummaryCard title="Knee depth" counts={counts("depth")} />
        <SummaryCard title="Bar over mid-foot" counts={counts("verticalLine")} />
        <SummaryCard title="Back angle" counts={counts("backAngle")} />
      </div>
      <div className="space-y-2">
        {reps.map((r) => (
          <RepCard key={r.repIndex} r={r} onJumpToTime={onJumpToTime} />
        ))}
      </div>
    </div>
  );
}

function SummaryCard({
  title,
  counts,
}: {
  title: string;
  counts: { great: number; good: number; improve: number };
}) {
  return (
    <div className="rounded-xl border border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="text-xs uppercase tracking-wide text-neutral-500">{title}</div>
      <div className="mt-2 flex items-end gap-3 text-sm">
        <Pip color="emerald" label="Great" n={counts.great} />
        <Pip color="sky" label="Good" n={counts.good} />
        <Pip color="amber" label="Improve" n={counts.improve} />
      </div>
    </div>
  );
}

function Pip({
  color,
  label,
  n,
}: {
  color: "emerald" | "sky" | "amber";
  label: string;
  n: number;
}) {
  const dot = {
    emerald: "bg-emerald-500",
    sky: "bg-sky-500",
    amber: "bg-amber-500",
  }[color];
  return (
    <div className="flex items-center gap-1.5">
      <span className={`inline-block h-2 w-2 rounded-full ${dot}`} aria-hidden />
      <span className="text-neutral-700 dark:text-neutral-200">
        <span className="font-semibold">{n}</span>{" "}
        <span className="text-xs text-neutral-500">{label}</span>
      </span>
    </div>
  );
}
