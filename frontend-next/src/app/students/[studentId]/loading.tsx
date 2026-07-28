export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <div className="h-4 w-16 animate-pulse rounded bg-zinc-100 dark:bg-zinc-900" />
      <div className="mt-2 h-8 w-48 animate-pulse rounded bg-zinc-100 dark:bg-zinc-900" />
      <div className="mt-6 h-9 w-72 animate-pulse rounded-full bg-zinc-100 dark:bg-zinc-900" />
      <div className="mt-6 grid gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="h-36 animate-pulse rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900"
          />
        ))}
      </div>
    </main>
  );
}
