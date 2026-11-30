const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

/** Format integer paise as INR. */
export const formatINR = (paise: number) => inr.format(paise / 100);

/** Guards cache tags/keys against oversized or odd slugs from the URL. */
export const isValidSlug = (s: string) => s.length > 0 && s.length <= 128 && /^[A-Za-z0-9_-]+$/.test(s);
