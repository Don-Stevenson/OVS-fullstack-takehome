export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight text-foreground">
        OVS Takehome
      </h1>
      <p className="mt-3 max-w-md text-center text-base text-zinc-600 dark:text-zinc-400">
        LMS frontend — wire this up to the PHP API for students, courses, and
        enrollments.
      </p>
    </main>
  );
}
