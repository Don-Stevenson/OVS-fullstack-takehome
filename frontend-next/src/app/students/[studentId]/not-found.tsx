import Link from "next/link";

export default function StudentNotFound() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
        Student not found
      </h1>
      <p className="mt-2 max-w-md text-sm text-zinc-500 dark:text-zinc-400">
        We couldn&apos;t find a student with that ID. Double-check the URL and
        try again.
      </p>
      <Link
        href="/"
        className="mt-6 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
      >
        Back home
      </Link>
    </main>
  );
}
