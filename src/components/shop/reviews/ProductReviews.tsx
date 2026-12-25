import { getReviewSummary, getReviews } from "@/lib/reviews/data";
import { barPercent } from "@/lib/reviews/validate";
import { ReviewForm } from "./ReviewForm";
import { ReviewList } from "./ReviewList";
import { Stars } from "./Stars";

/** Reviews section: summary bars, first page of approved reviews (load more), write-a-review form. */
export async function ProductReviews({ productId, defaultName = "" }: { productId: string; defaultName?: string }) {
  const [summary, first] = await Promise.all([getReviewSummary(productId), getReviews(productId, 1)]);
  return (
    <section id="reviews" aria-labelledby="reviews-h" className="scroll-mt-20 border-t border-border py-10">
      <h2 id="reviews-h" className="mb-6 text-2xl font-semibold">Customer reviews</h2>
      <div className="grid grid-cols-1 gap-8 md:grid-cols-[18rem_1fr]">
        <div>
          {summary.count > 0 ? (
            <>
              <div className="flex items-baseline gap-2">
                <span className="text-4xl font-semibold tabular-nums">{summary.average.toFixed(1)}</span>
                <span className="text-sm text-muted">out of 5</span>
              </div>
              <Stars value={summary.average} count={summary.count} size={18} className="mt-1" />
              <ul className="mt-4 space-y-1.5" aria-label="Rating breakdown">
                {([5, 4, 3, 2, 1] as const).map((s) => (
                  <li key={s} className="flex items-center gap-2 text-sm">
                    <span className="w-8 tabular-nums">{s} ★</span>
                    <span className="h-2 flex-1 overflow-hidden rounded bg-surface-muted" role="img" aria-label={`${barPercent(summary, s)}% gave ${s} stars`}>
                      <span className="block h-full bg-warning" style={{ width: `${barPercent(summary, s)}%` }} />
                    </span>
                    <span className="w-8 text-right text-xs text-muted tabular-nums">{summary.distribution[s]}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-muted">No reviews yet. Be the first to share your experience.</p>
          )}
          <ReviewForm productId={productId} defaultName={defaultName} />
        </div>
        <ReviewList productId={productId} initial={first} total={summary.count} />
      </div>
    </section>
  );
}
