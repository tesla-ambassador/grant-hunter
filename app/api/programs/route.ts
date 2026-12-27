import { NextResponse } from "next/server";
import { getPrograms } from "@/lib/programs";

export async function GET(): Promise<NextResponse> {
  return NextResponse.json(await getPrograms());
}
