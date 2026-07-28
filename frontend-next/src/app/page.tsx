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
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight text-foreground">
        OVS Takehome
      </h1>

      {loadError ? (
        <p className="mt-8 max-w-md text-center text-sm text-red-600 dark:text-red-400">
          {loadError}
        </p>
      ) : (
        <div className="mt-8 flex flex-col gap-2">
          {students.map(student => (
            <Link
              key={student.id}
              href={`/students/${student.id}`}
              className="rounded-full border border-zinc-200 px-4 py-2 text-center text-sm font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-900"
            >
              View {student.first_name} {student.last_name}&apos;s courses
            </Link>
          ))}
        </div>
      )}
    </main>
  )
}
