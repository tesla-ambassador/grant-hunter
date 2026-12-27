"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import type { JobWithChildren } from "@/lib/jobs";
import { JobList, effectiveStatus } from "./job-list";
import { LinkForm } from "./link-form";

const POLL_MS = 2000;

export function ScrapePanel({ initialJobs }: { initialJobs: JobWithChildren[] }) {
  const [jobs, setJobs] = useState(initialJobs);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/jobs", { cache: "no-store" });
      if (res.ok) setJobs(await res.json());
    } catch {
      // Try again on the next tick.
    }
  }, []);

  // Poll only while something is queued or being scraped.
  const active = jobs.some((j) => {
    const s = effectiveStatus(j);
    return s === "queued" || s === "running";
  });
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(refresh, POLL_MS);
    return () => clearInterval(timer);
  }, [active, refresh]);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent>
          <LinkForm onSubmitted={refresh} />
        </CardContent>
      </Card>
      <JobList jobs={jobs} onChange={refresh} />
    </div>
  );
}
