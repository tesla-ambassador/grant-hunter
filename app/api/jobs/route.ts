import { NextResponse, connection } from "next/server";
import { listJobs } from "@/lib/jobs";

export async function GET(): Promise<NextResponse> {
  await connection();
  return NextResponse.json(await listJobs());
}
