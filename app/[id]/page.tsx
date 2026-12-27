import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getProgram } from "@/lib/programs";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function ProgramDetailPage({ params }: PageProps) {
  const { id } = await params;
  const program = await getProgram(id);

  if (!program) {
    notFound();
  }

  return (
    <main className="max-w-4xl mx-auto py-32 px-4 space-y-6">
      <Link
        href="/"
        className="text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
      >
        &larr; Back to all grants
      </Link>

      <h1 className="mt-6 text-foreground font-bold text-3xl text-balance">
        {program.name}
      </h1>

      {program.image_url && (
        <img
          src={program.image_url}
          alt=""
          className="w-full max-h-80 rounded-xl border border-border object-cover"
        />
      )}

      <div className="space-y-2">
        <h3 className="text-xl font-semibold">Description</h3>
        <p className="leading-relaxed text-pretty text-muted-foreground">
          {program.short_description ?? "Keine Beschreibung vorhanden"}
        </p>
      </div>

      <div className="rounded-md bg-muted px-4 py-3">
        <strong>Deadline / Application Period:</strong>{" "}
        {program.deadline ?? "Keine Deadline vorhanden"}
      </div>

      <Button
        size="lg"
        className="mt-6"
        nativeButton={false}
        render={
          <a href={program.link} target="_blank" rel="noopener noreferrer" />
        }
      >
        View Original Source
        <ArrowUpRightIcon data-icon="inline-end" />
      </Button>
    </main>
  );
}
