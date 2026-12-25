import { apiError, apiJson, authenticateApiKey } from "@/lib/api-keys/auth";
import { decodeCursor, encodeCursor, parseLimit } from "@/lib/api-keys/tokens";
import { listOrders, paginate } from "@/lib/api-keys/v1";
import { withApiTiming } from "@/lib/speed/timing";

export const GET = withApiTiming("GET /api/v1/orders", async (req: Request) => {
  const a = await authenticateApiKey(req, "orders:read");
  if (!a.ok) return a.response;
  const sp = new URL(req.url).searchParams;
  const cursor = decodeCursor(sp.get("cursor"));
  if (cursor === "invalid") return apiError(400, "invalid_cursor", "Invalid cursor");
  const take = parseLimit(sp.get("limit"));
  const rows = await listOrders(a.auth.scopes, { take, cursor, status: sp.get("status")?.toUpperCase() });
  return apiJson(paginate(rows as { id: string }[], take, encodeCursor));
});
