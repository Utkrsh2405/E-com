import { formatMoney } from "@/lib/markets/pricing";

type Props = {
  /** A ResolvedPrice from resolveVariantPrice()/getVariantPricesForMarket(), or any {pricePaise, comparePaise, currency}. */
  price: { pricePaise: number; comparePaise?: number | null; currency: string };
  /** Pass market.includesTax to render the "incl. tax" label; leave undefined to hide it. */
  taxIncluded?: boolean;
  /** Prefix such as "From". */
  prefix?: string;
  /** Show a "-20%" badge next to the compare price. */
  showDiscount?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
  locale?: string;
};

const SIZE = { sm: "text-sm", md: "text-base", lg: "text-[28px]" } as const;

/** Server-safe (no hooks) price renderer with strike-through compare price and optional tax label. */
export function Price({ price, taxIncluded, prefix, showDiscount, size = "md", className, locale }: Props) {
  const { pricePaise, comparePaise, currency } = price;
  const onSale = comparePaise != null && comparePaise > pricePaise;
  const pct = onSale ? Math.round(((comparePaise - pricePaise) / comparePaise) * 100) : 0;
  return (
    <span className={`inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5 ${SIZE[size]} ${className ?? ""}`}>
      {prefix && <span className="text-sm text-muted">{prefix}</span>}
      <span className="font-semibold tabular-nums">
        <span className="sr-only">{onSale ? "Sale price " : "Price "}</span>
        {formatMoney(pricePaise, currency, locale)}
      </span>
      {onSale && (
        <s className="text-[0.85em] tabular-nums text-muted">
          <span className="sr-only">Regular price </span>
          {formatMoney(comparePaise, currency, locale)}
        </s>
      )}
      {onSale && showDiscount && pct > 0 && <span className="rounded-full bg-offer px-2 py-0.5 text-xs font-medium text-offer-foreground">-{pct}%</span>}
      {taxIncluded !== undefined && <span className="text-xs text-muted">{taxIncluded ? "incl. tax" : "excl. tax"}</span>}
    </span>
  );
}
