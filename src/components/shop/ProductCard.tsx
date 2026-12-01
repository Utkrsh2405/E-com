import Link from "next/link";
import type { ProductCardData } from "@/lib/shop/data";
import { formatINR } from "@/lib/shop/format";
import { ProductImage } from "./ProductImage";

export function ProductCard({ product }: { product: ProductCardData }) {
  return (
    <Link href={`/products/${product.slug}`} className="group block">
      <ProductImage image={product.image} className="aspect-square w-full rounded-md" />
      <h3 className="mt-2 text-sm font-medium group-hover:underline">{product.title}</h3>
      <p className="text-sm text-neutral-700">
        {product.fromPaise === null ? (
          "Unavailable"
        ) : (
          <>
            {formatINR(product.fromPaise)}
            {product.comparePaise && product.comparePaise > product.fromPaise && (
              <s className="ml-2 text-neutral-400">{formatINR(product.comparePaise)}</s>
            )}
          </>
        )}
        {!product.inStock && <span className="ml-2 text-xs text-red-600">Sold out</span>}
      </p>
    </Link>
  );
}
