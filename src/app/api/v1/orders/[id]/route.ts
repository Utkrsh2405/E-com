import { apiError, apiJson, authenticateApiKey } from "@/lib/api-keys/auth";
import { ID_RE } from "@/lib/api-keys/tokens";
import { getOrder } from "@/lib/api-keys/v1";
import { withApiTiming } from "@/lib/speed/timing";

export const GET = withApiTiming("GET /api/v1/orders/[id]", async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const a = await authenticateApiKey(req, "orders:read");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;
  if (!ID_RE.test(id)) return apiError(404, "not_found", "Order not found");
  const o = await getOrder(a.auth.scopes, id);
  return o ? apiJson({ data: o }) : apiError(404, "not_found", "Order not found");
});
