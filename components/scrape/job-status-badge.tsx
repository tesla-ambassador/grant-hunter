import { CheckIcon, ClockIcon, XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import type { JobStatus } from "@/lib/jobs";

const STATUS = {
  queued: { label: "Queued", variant: "outline" },
  running: { label: "Scraping", variant: "secondary" },
  done: { label: "Done", variant: "default" },
  failed: { label: "Failed", variant: "destructive" },
} as const;

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const { label, variant } = STATUS[status];
  return (
    <Badge variant={variant}>
      {status === "queued" && <ClockIcon data-icon="inline-start" />}
      {status === "running" && <Spinner data-icon="inline-start" />}
      {status === "done" && <CheckIcon data-icon="inline-start" />}
      {status === "failed" && <XIcon data-icon="inline-start" />}
      {label}
    </Badge>
  );
}
