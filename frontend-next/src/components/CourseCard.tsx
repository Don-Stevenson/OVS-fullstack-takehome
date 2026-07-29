import type { CourseItem, EnrollmentStatus } from '@/lib/types'
import EvaluationBreakdown from '@/components/EvaluationBreakdown'

const STATUS_LABELS: Record<EnrollmentStatus, string> = {
  in_progress: 'In Progress',
  completed: 'Completed',
  withdrawn: 'Withdrawn',
}

const STATUS_BADGE_STYLES: Record<EnrollmentStatus, string> = {
  in_progress:
    'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
  completed:
    'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  withdrawn: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400',
}

function formatMark(mark: number | null): string {
  return mark === null ? 'No grades yet' : `${mark.toFixed(1)}%`
}

function formatCredits(creditValue: number): string {
  return `${creditValue} credit${creditValue === 1 ? '' : 's'}`
}

export default function CourseCard({ course }: { course: CourseItem }) {
  const {
    code,
    title,
    grade,
    credit_value,
    status,
    progress_percent,
    mark,
    evaluations,
  } = course
  const clampedProgress = Math.min(100, Math.max(0, progress_percent))

  return (
    <li className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            {code} · Grade {grade} · {formatCredits(credit_value)}
          </p>
          <h3 className="mt-1 text-lg font-semibold text-zinc-900 dark:text-zinc-50">
            {title}
          </h3>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${STATUS_BADGE_STYLES[status]}`}
        >
          {STATUS_LABELS[status]}
        </span>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between text-sm text-zinc-600 dark:text-zinc-400">
          <span>Progress</span>
          <span>{clampedProgress}%</span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={clampedProgress}
          aria-valuemin={0}
          aria-valuemax={100}
          className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"
        >
          <div
            className="h-full rounded-full bg-blue-600 transition-[width] dark:bg-blue-500"
            style={{ width: `${clampedProgress}%` }}
          />
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 text-sm dark:border-zinc-800">
        <span className="text-zinc-500 dark:text-zinc-400">
          Running grade (based on completed evaluations)
        </span>
        <span
          className={
            mark === null
              ? 'text-zinc-400 italic dark:text-zinc-500'
              : 'font-semibold text-zinc-900 dark:text-zinc-50'
          }
        >
          {formatMark(mark)}
        </span>
      </div>

      <EvaluationBreakdown evaluations={evaluations} />
    </li>
  )
}
