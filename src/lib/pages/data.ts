import { getActiveProducts, getCollectionBySlug, type ProductCardData } from "@/lib/shop/data";
import { isValidSlug } from "@/lib/shop/format";
import { parseBlockProps, type Block, type RenderCtx } from "@/components/blocks/registry";
import { flatten } from "@/components/blocks/tree";

/** Resolves product data for blocks that need it (CollectionCarousel, ProductGrid) using the cached shop reads. Walks nested containers. */
export async function resolveBlockData(blocks: Block[]): Promise<RenderCtx> {
  const products: Record<string, ProductCardData[]> = {};
  await Promise.all(
    flatten(blocks).map(async (b) => {
      if (b.type !== "CollectionCarousel" && b.type !== "ProductGrid") return;
      const props = parseBlockProps(b.type, b.props);
      if (!props) return;
      const slug = String(props.collectionSlug ?? "");
      const limit = Number(props.limit ?? 8);
      if (slug) {
        if (!isValidSlug(slug)) return;
        const c = await getCollectionBySlug(slug);
        if (c) products[b.id] = c.products.slice(0, limit);
      } else if (b.type === "ProductGrid") {
        products[b.id] = (await getActiveProducts(limit)).slice(0, limit);
      }
    }),
  );
  return { products };
}
