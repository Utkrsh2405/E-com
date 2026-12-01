import { NextResponse, type NextRequest } from "next/server";
import { getRedirectMap } from "@/lib/seo/data";
import { REDIRECT_TOKEN_HEADER, tokenMatches } from "@/lib/seo/token";

/** Internal endpoint for src/proxy.ts. Returns the cached redirect map; requires the HMAC header. */
export async function GET(request: NextRequest) {
  if (!tokenMatches(request.headers.get(REDIRECT_TOKEN_HEADER))) {
    return new NextResponse(null, { status: 404 });
  }
  const map = await getRedirectMap();
  return NextResponse.json(map, { headers: { "cache-control": "private, no-store" } });
}
