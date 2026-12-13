import { NextResponse } from "next/server";
import { fetchJdjsPublicCatalog } from "@/lib/jdjs/connected-site";

export async function GET() {
  const result = await fetchJdjsPublicCatalog();

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      {
        status: result.status,
        headers: { "Cache-Control": "private, no-store" },
      }
    );
  }

  return NextResponse.json(result.data, {
    status: 200,
    headers: { "Cache-Control": "private, no-store" },
  });
}
