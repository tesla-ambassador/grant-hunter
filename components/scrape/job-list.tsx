"use client";

import Link from "next/link";
import { useTransition } from "react";
import {
  ChevronDownIcon,
  ExternalLinkIcon,
  RotateCcwIcon,
  Trash2Icon,
} from "lucide-react";
import { clearFinishedAction, retryJobAction } from "@/app/scrape/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item";
import type { JobStatus, JobWithChildren, ScrapeJob } from "@/lib/jobs";
import { JobStatusBadge } from "./job-status-badge";

const isActive = (s: JobStatus) => s === "queued" || s === "running";

/** A listing stays "Scraping" until all its program links are finished. */
export function effectiveStatus(job: JobWithChildren): JobStatus {
  if (job.status === "done" && job.children.some((c) => isActive(c.status))) {
    return "running";
  }
  return job.status;
}

function shortUrl(url: string) {
  const u = new URL(url);
  return `${u.host.replace(/^www\./, "")}${decodeURI(u.pathname)}${u.search}`;
}

function SiteBadges({ job }: { job: ScrapeJob }) {
  return (
    <>
      {job.framework && <Badge variant="outline">{job.framework}</Badge>}
      {job.rendering && (
        <Badge variant="outline">
          {job.rendering === "client" ? "Rendered in browser" : "Server-rendered"}
        </Badge>
      )}
      {job.page_kind && (
        <Badge variant="secondary">
          {job.page_kind === "listing" ? "Listing" : "Program"}
        </Badge>
      )}
    </>
  );
}

function JobMessage({ job }: { job: ScrapeJob }) {
  if (job.status === "done" && job.program_id) {
    return (
      <Link href={`/${job.program_id}`} className="text-foreground hover:underline">
        Saved: {job.message}
      </Link>
    );
  }
  if (job.message) {
    return (
      <span className={job.status === "failed" ? "text-destructive" : undefined}>
        {job.message}
      </span>
    );
  }
  return job.status === "queued" ? "Waiting for the worker…" : "Working on it…";
}

function RetryButton({ job, onChange }: { job: ScrapeJob; onChange: () => void }) {
  const [pending, start] = useTransition();
  if (job.status !== "failed") return null;
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await retryJobAction(job.id);
          onChange();
        })
      }
    >
      <RotateCcwIcon data-icon="inline-start" />
      Retry
    </Button>
  );
}

function ChildJobs({ job, onChange }: { job: JobWithChildren; onChange: () => void }) {
  const counts = countStatuses(job.children);
  const finished = counts.done + counts.failed;
  return (
    <Collapsible className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>
          {finished} of {job.children.length} scraped
          {counts.failed > 0 && ` · ${counts.failed} failed`}
        </span>
        <CollapsibleTrigger
          render={<Button variant="ghost" size="sm" className="group/trigger" />}
        >
          Show links
          <ChevronDownIcon
            data-icon="inline-end"
            className="transition-transform group-data-[panel-open]/trigger:rotate-180"
          />
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent>
        <ItemGroup className="rounded-xl border border-border">
          {job.children.map((child) => (
            <Item key={child.id} size="xs">
              <ItemContent className="min-w-0">
                <ItemTitle className="w-full min-w-0">
                  <JobStatusBadge status={child.status} />
                  <span className="truncate font-normal text-muted-foreground">
                    {shortUrl(child.url)}
                  </span>
                </ItemTitle>
                <ItemDescription className="line-clamp-1">
                  <JobMessage job={child} />
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <RetryButton job={child} onChange={onChange} />
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      </CollapsibleContent>
    </Collapsible>
  );
}

function countStatuses(jobs: ScrapeJob[]) {
  const counts = { queued: 0, running: 0, done: 0, failed: 0 };
  for (const j of jobs) counts[j.status]++;
  return counts;
}

export function JobList({
  jobs,
  onChange,
}: {
  jobs: JobWithChildren[];
  onChange: () => void;
}) {
  const [clearing, startClear] = useTransition();
  const all = countStatuses(jobs.flatMap((j) => [j, ...j.children]));
  const canClear = jobs.some((j) => !isActive(effectiveStatus(j)));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Scrape jobs</CardTitle>
        <CardDescription className="flex flex-wrap gap-2 pt-1">
          {(["running", "queued", "done", "failed"] as const)
            .filter((s) => all[s] > 0)
            .map((s) => (
              <span key={s} className="flex items-center gap-1">
                <JobStatusBadge status={s} />
                <span className="tabular-nums">{all[s]}</span>
              </span>
            ))}
          {jobs.length === 0 && "Nothing yet."}
        </CardDescription>
        <CardAction>
          <Button
            variant="outline"
            size="sm"
            disabled={!canClear || clearing}
            onClick={() =>
              startClear(async () => {
                await clearFinishedAction();
                onChange();
              })
            }
          >
            <Trash2Icon data-icon="inline-start" />
            Clear finished
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {jobs.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>No links yet</EmptyTitle>
              <EmptyDescription>
                Links you add show up here with their progress.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ItemGroup>
            {jobs.map((job) => (
              <Item key={job.id} variant="outline" className="flex-col items-stretch">
                <div className="flex w-full items-start gap-3">
                  <ItemContent className="min-w-0">
                    <ItemTitle className="w-full min-w-0 flex-wrap">
                      <JobStatusBadge status={effectiveStatus(job)} />
                      <a
                        href={job.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-w-0 items-center gap-1 hover:underline"
                      >
                        <span className="truncate">{shortUrl(job.url)}</span>
                        <ExternalLinkIcon className="size-3.5 shrink-0 text-muted-foreground" />
                      </a>
                    </ItemTitle>
                    <ItemDescription className="flex flex-wrap items-center gap-2">
                      <SiteBadges job={job} />
                      <JobMessage job={job} />
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <RetryButton job={job} onChange={onChange} />
                  </ItemActions>
                </div>
                {job.children.length > 0 && <ChildJobs job={job} onChange={onChange} />}
              </Item>
            ))}
          </ItemGroup>
        )}
      </CardContent>
    </Card>
  );
}
