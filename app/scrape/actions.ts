"use server";

import { clearFinishedJobs, enqueueJobs, retryJob, type JobMode } from "@/lib/jobs";

const MAX_LINKS = 25;
const MODES: JobMode[] = ["auto", "single", "listing"];

export interface SubmitState {
  status: "idle" | "ok" | "error";
  message?: string;
  /** Bumped on every successful submit so the client knows to refresh. */
  submittedAt?: number;
  /** The pasted text, sent back on errors so it isn't lost when the form resets. */
  urls?: string;
}

export async function submitLinks(
  _prev: SubmitState,
  formData: FormData,
): Promise<SubmitState> {
  const raw = String(formData.get("urls") ?? "");
  const mode = String(formData.get("mode") ?? "auto") as JobMode;
  if (!MODES.includes(mode)) return { status: "error", message: "Unknown mode.", urls: raw };

  const entries = raw.split(/[\s,]+/).filter(Boolean);
  if (!entries.length) {
    return { status: "error", message: "Paste at least one link." };
  }

  const valid = new Set<string>();
  const invalid: string[] = [];
  for (const entry of entries) {
    try {
      const url = new URL(/^https?:\/\//i.test(entry) ? entry : `https://${entry}`);
      if (!url.hostname.includes(".")) throw new Error();
      valid.add(url.toString());
    } catch {
      invalid.push(entry);
    }
  }

  if (invalid.length) {
    return {
      status: "error",
      message: `These don't look like links: ${invalid.slice(0, 3).join(", ")}${invalid.length > 3 ? "…" : ""}`,
      urls: raw,
    };
  }
  if (valid.size > MAX_LINKS) {
    return { status: "error", message: `Add at most ${MAX_LINKS} links at a time.`, urls: raw };
  }

  await enqueueJobs([...valid], mode);
  return {
    status: "ok",
    message: `Queued ${valid.size} ${valid.size === 1 ? "link" : "links"}.`,
    submittedAt: Date.now(),
  };
}

export async function retryJobAction(id: string) {
  await retryJob(id);
}

export async function clearFinishedAction() {
  await clearFinishedJobs();
}
