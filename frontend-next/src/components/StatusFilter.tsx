"use client";

import { useCallback, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { EnrollmentStatus } from "@/lib/types";

const STATUS_OPTIONS: Array<{ value: EnrollmentStatus | "all"; label: string }> = [
  { value: "all", label: "All" },
  { value: "in_progress", label: "In Progress" },
  { value: "completed", label: "Completed" },
  { value: "withdrawn", label: "Withdrawn" },
];

/**
 * Segmented control bound to the `status` query param. Updating it calls
 * router.replace(), which re-runs the server-rendered page for the new
 * search params via a client-side transition (no full page reload) and
 * leaves no extra entries in the browser history stack.
 */
export default function StatusFilter() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const activeStatus = searchParams.get("status") ?? "all";

  const handleChange = useCallback(
    (value: string) => {
      if (value === activeStatus) return;

      const params = new URLSearchParams(searchParams.toString());
      if (value === "all") {
        params.delete("status");
      } else {
        params.set("status", value);
      }

      const query = params.toString();
      const href = query ? `${pathname}?${query}` : pathname;

      startTransition(() => {
        router.replace(href, { scroll: false });
      });
    },
    [activeStatus, pathname, router, searchParams]
  );

  return (
    <div
      role="radiogroup"
      aria-label="Filter courses by status"
      className={`inline-flex flex-wrap gap-1 rounded-full border border-zinc-200 bg-zinc-50 p-1 transition-opacity dark:border-zinc-800 dark:bg-zinc-900 ${
        isPending ? "opacity-60" : ""
      }`}
    >
      {STATUS_OPTIONS.map((option) => {
        const isActive = activeStatus === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => handleChange(option.value)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
              isActive
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-white"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
