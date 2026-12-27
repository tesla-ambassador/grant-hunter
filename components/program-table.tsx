"use client";

import Link from "next/link";
import { ArrowUpRightIcon } from "lucide-react";
import { createColumnHelper } from "@tanstack/react-table";
import type { GrantProgram } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/data-table/data-table";
import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header";
import type { DataTableFeatures } from "@/components/data-table/features";

function sourceOf(program: GrantProgram) {
  return program.source ?? new URL(program.link).hostname.replace(/^www\./, "");
}

const MONTHS = [
  "januar", "februar", "märz", "april", "mai", "juni",
  "juli", "august", "september", "oktober", "november", "dezember",
];

/**
 * Turns free-text deadlines ("01.01. – 15.02.2027", "1. September 2022")
 * into a timestamp of the last date mentioned, so they sort by date.
 */
function deadlineTime(deadline: string | null): number | undefined {
  if (!deadline) return undefined;
  const year = deadline.match(/\d{4}(?!.*\d{4})/)?.[0];
  const numeric = [...deadline.matchAll(/(\d{1,2})\.\s?(\d{1,2})\./g)].pop();
  const named = deadline.match(/(\d{1,2})\.\s?([A-Za-zäÄ]+)\s+\d{4}/);
  if (!year) return undefined;
  if (numeric) return Date.UTC(+year, +numeric[2] - 1, +numeric[1]);
  const month = named ? MONTHS.indexOf(named[2].toLowerCase()) : -1;
  if (named && month >= 0) return Date.UTC(+year, month, +named[1]);
  return Date.UTC(+year, 0, 1);
}

const helper = createColumnHelper<DataTableFeatures, GrantProgram>();

const columns = helper.columns([
  helper.accessor("name", {
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Program" />
    ),
    cell: ({ row }) => (
      <Link
        href={`/${row.original.id}`}
        className="line-clamp-2 font-medium whitespace-normal text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
      >
        {row.original.name}
      </Link>
    ),
    sortFn: "text",
    enableHiding: false,
  }),
  helper.accessor((row) => sourceOf(row), {
    id: "source",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Source" />
    ),
    cell: ({ getValue }) => (
      <Badge variant="secondary" className="max-w-40" title={getValue()}>
        <span className="truncate">{getValue()}</span>
      </Badge>
    ),
    sortFn: "text",
  }),
  helper.accessor((row) => row.short_description ?? "", {
    id: "description",
    header: "Description",
    cell: ({ getValue }) => (
      <p className="line-clamp-2 min-w-60 whitespace-normal text-muted-foreground">
        {getValue() || "–"}
      </p>
    ),
    enableSorting: false,
  }),
  helper.accessor((row) => row.deadline ?? undefined, {
    id: "deadline",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Deadline" />
    ),
    cell: ({ getValue }) => (
      <span className="text-muted-foreground">{getValue() ?? "–"}</span>
    ),
    // Sort by the real date; programs without a deadline stay last
    // in both directions.
    sortUndefined: "last",
    sortFn: (a, b) => {
      const x = deadlineTime(a.original.deadline) ?? Infinity;
      const y = deadlineTime(b.original.deadline) ?? Infinity;
      return x === y ? 0 : x < y ? -1 : 1;
    },
  }),
  helper.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row }) => (
      <div className="flex justify-end">
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href={`/${row.original.id}`} />}
        >
          View
          <ArrowUpRightIcon data-icon="inline-end" />
        </Button>
      </div>
    ),
    enableHiding: false,
  }),
]);

const columnLabels = {
  source: "Source",
  description: "Description",
  deadline: "Deadline",
};

export function ProgramTable({ programs }: { programs: GrantProgram[] }) {
  return (
    <DataTable
      columns={columns}
      data={programs}
      searchPlaceholder="Search programs…"
      columnLabels={columnLabels}
    />
  );
}
