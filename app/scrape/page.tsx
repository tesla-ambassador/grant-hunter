import Link from "next/link";
import { connection } from "next/server";
import { listJobs } from "@/lib/jobs";
import { ScrapePanel } from "@/components/scrape/scrape-panel";

export const metadata = { title: "Add links · Grant Hunter" };

export default async function ScrapePage() {
  await connection();
  const jobs = await listJobs();

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-24">
      <Link
        href="/"
        className="w-fit rounded-sm text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        &larr; Back to all grants
      </Link>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold text-balance">Add funding links</h1>
        <p className="text-pretty text-muted-foreground">
          Paste links to funding programs, or to pages that list several. Each
          site is checked for how it&apos;s built (plain HTML, a CMS like
          WordPress, or a JavaScript app that needs a browser) and scraped
          accordingly.
        </p>
      </div>
      <ScrapePanel initialJobs={jobs} />
    </main>
  );
}
