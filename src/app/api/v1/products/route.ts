import { apiError, apiJson, authenticateApiKey } from "@/lib/api-keys/auth";
import { decodeCursor, encodeCursor, parseLimit } from "@/lib/api-keys/tokens";
import { listProducts, paginate } from "@/lib/api-keys/v1";
import { withApiTiming } from "@/lib/speed/timing";

export const GET = withApiTiming("GET /api/v1/products", async (req: Request) => {
  const a = await authenticateApiKey(req, "products:read");
  if (!a.ok) return a.response;
  const sp = new URL(req.url).searchParams;
  const cursor = decodeCursor(sp.get("cursor"));
  if (cursor === "invalid") return apiError(400, "invalid_cursor", "Invalid cursor");
  const take = parseLimit(sp.get("limit"));
  const rows = await listProducts({ take, cursor, status: sp.get("status") ?? undefined, q: sp.get("q")?.slice(0, 100) || undefined });
  return apiJson(paginate(rows, take, encodeCursor));
});
