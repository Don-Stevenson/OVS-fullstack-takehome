import type { CourseEvaluation, EvaluationState } from "@/lib/types";

const STATE_LABELS: Record<EvaluationState, string> = {
  graded: "Graded",
  submitted_ungraded: "Submitted — Awaiting Grade",
  not_started: "Not Started",
};

const STATE_BADGE_STYLES: Record<EvaluationState, string> = {
  graded:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  submitted_ungraded:
    "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  not_started: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400",
};

function formatScore(evaluation: CourseEvaluation): string {
  if (evaluation.state !== "graded" || evaluation.score === null) return "—";
  return `${evaluation.score} / ${evaluation.out_of}`;
}

/**
 * Per-course evaluation list, gated behind a native <details>/<summary>
 * disclosure. Native elements are keyboard-operable (Tab to focus, Enter/
 * Space to toggle) and expose expand/collapse state to assistive tech for
 * free, so this stays a plain server component — no client JS required.
 */
export default function EvaluationBreakdown({
  evaluations,
}: {
  evaluations: CourseEvaluation[];
}) {
  if (evaluations.length === 0) return null;

  const gradedCount = evaluations.filter((e) => e.state === "graded").length;

  return (
    <details className="group mt-4 border-t border-zinc-100 pt-3 dark:border-zinc-800">
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium text-zinc-700 [&::-webkit-details-marker]:hidden dark:text-zinc-300">
        <span>
          Evaluation breakdown ({gradedCount}/{evaluations.length} graded)
        </span>
        <svg
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-open:rotate-180"
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </summary>

      <ul className="mt-3 flex flex-col gap-2">
        {evaluations.map((evaluation) => (
          <li
            key={evaluation.id}
            className="flex items-center justify-between gap-2 text-sm"
          >
            <div className="min-w-0">
              <p className="truncate text-zinc-700 dark:text-zinc-300">
                {evaluation.name}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-500">
                {formatScore(evaluation)} · {evaluation.weight_percent}% weight
              </p>
            </div>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${STATE_BADGE_STYLES[evaluation.state]}`}
            >
              {STATE_LABELS[evaluation.state]}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
