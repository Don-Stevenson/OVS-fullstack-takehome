import Link from 'next/link'
import { ApiError, getStudents } from '@/lib/api'
import type { Student } from '@/lib/types'

export default async function Home() {
  let students: Student[]
  let loadError: string | null = null

  try {
    students = (await getStudents()).students
  } catch (error) {
    students = []
    loadError =
      error instanceof ApiError
        ? error.message
        : 'Failed to load students. Please try again.'
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
          Students
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          OVS Takehome
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Select a student to view their courses.
        </p>
      </div>

      {loadError ? (
        <p className="mt-8 text-sm text-red-600 dark:text-red-400">
          {loadError}
        </p>
      ) : students.length === 0 ? (
        <p className="mt-8 text-sm text-zinc-500 dark:text-zinc-400">
          No students found.
        </p>
      ) : (
        <ul className="mt-8 flex flex-col gap-3">
          {students.map(student => (
            <li key={student.id}>
              <Link
                href={`/students/${student.id}`}
                className="block rounded-xl border border-zinc-200 bg-white p-5 shadow-sm transition-shadow hover:border-zinc-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700"
              >
                <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  Student
                </p>
                <h2 className="mt-1 text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                  {student.first_name} {student.last_name}
                </h2>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                  {student.email}
                </p>
                <p className="mt-3 text-sm font-medium text-blue-600 dark:text-blue-400">
                  View courses →
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
