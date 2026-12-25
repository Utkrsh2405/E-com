import { apiError, apiJson, authenticateApiKey } from "@/lib/api-keys/auth";
import { ID_RE } from "@/lib/api-keys/tokens";
import { getProduct } from "@/lib/api-keys/v1";
import { withApiTiming } from "@/lib/speed/timing";

export const GET = withApiTiming("GET /api/v1/products/[id]", async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const a = await authenticateApiKey(req, "products:read");
  if (!a.ok) return a.response;
  const { id } = await ctx.params;
  if (!ID_RE.test(id)) return apiError(404, "not_found", "Product not found");
  const p = await getProduct(id);
  return p ? apiJson({ data: p }) : apiError(404, "not_found", "Product not found");
});
