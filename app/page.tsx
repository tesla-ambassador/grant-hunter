import ChromaticImageProductHeroDemo from "@/components/chromatic-image-product-hero-demo";
import { ProgramTable } from "@/components/program-table";
import { getPrograms } from "@/lib/programs";
import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";

export default async function ProgramListPage() {
  const programs = await getPrograms();

  return (
    <main className="min-h-screen bg-background">
      <ChromaticImageProductHeroDemo />

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        {programs.length === 0 ? (
          <Empty className="mt-32 border border-dashed">
            <EmptyHeader>
              <EmptyTitle>No programs yet</EmptyTitle>
              <EmptyDescription>
                Paste links to funding programs and the worker will scrape them.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button nativeButton={false} render={<Link href="/scrape" />}>
                <PlusIcon data-icon="inline-start" />
                Add links
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <div className="w-full flex flex-col gap-6 mt-32">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2>Programs List ({programs.length})</h2>
              <Button nativeButton={false} render={<Link href="/scrape" />}>
                <PlusIcon data-icon="inline-start" />
                Add links
              </Button>
            </div>
            <ProgramTable programs={programs} />
          </div>
        )}
      </section>
    </main>
  );
}
