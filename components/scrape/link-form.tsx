"use client";

import { useActionState, useEffect, useState } from "react";
import { SendIcon } from "lucide-react";
import { submitLinks, type SubmitState } from "@/app/scrape/actions";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { JobMode } from "@/lib/jobs";

const MODE_HELP: Record<JobMode, string> = {
  auto: "Each page is checked: if it lists several programs, every program is scraped; otherwise the page itself is saved.",
  single: "Every link is saved as one program page.",
  listing: "Every link is treated as a list or search page. The program links on it (and its next pages) are scraped.",
};

export function LinkForm({ onSubmitted }: { onSubmitted: () => void }) {
  const [state, formAction, pending] = useActionState<SubmitState, FormData>(
    submitLinks,
    { status: "idle" },
  );
  const [mode, setMode] = useState<JobMode>("auto");
  const invalid = state.status === "error";

  useEffect(() => {
    if (state.submittedAt) onSubmitted();
  }, [state.submittedAt, onSubmitted]);

  return (
    <form action={formAction}>
      <FieldGroup>
        <Field data-invalid={invalid || undefined}>
          <FieldLabel htmlFor="urls">Links</FieldLabel>
          <Textarea
            id="urls"
            name="urls"
            rows={5}
            required
            defaultValue={state.urls ?? ""}
            aria-invalid={invalid || undefined}
            placeholder={
              "https://www.aktion-mensch.de/foerderung/foerderangebote\nhttps://www.example.org/foerderprogramm"
            }
          />
          {invalid ? (
            <FieldError>{state.message}</FieldError>
          ) : (
            <FieldDescription>
              One link per line (up to 25).
              {state.status === "ok" && ` ${state.message}`}
            </FieldDescription>
          )}
        </Field>

        <Field>
          <FieldTitle id="mode-label">How to read these links</FieldTitle>
          <input type="hidden" name="mode" value={mode} />
          <ToggleGroup
            aria-labelledby="mode-label"
            variant="outline"
            spacing={2}
            value={[mode]}
            onValueChange={(value) => {
              if (value[0]) setMode(value[0] as JobMode);
            }}
            className="flex-wrap"
          >
            <ToggleGroupItem value="auto">Auto-detect</ToggleGroupItem>
            <ToggleGroupItem value="single">Single program</ToggleGroupItem>
            <ToggleGroupItem value="listing">Listing or search page</ToggleGroupItem>
          </ToggleGroup>
          <FieldDescription>{MODE_HELP[mode]}</FieldDescription>
        </Field>

        <Field orientation="horizontal">
          <Button type="submit" disabled={pending}>
            {pending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <SendIcon data-icon="inline-start" />
            )}
            Scrape links
          </Button>
        </Field>
      </FieldGroup>
    </form>
  );
}
