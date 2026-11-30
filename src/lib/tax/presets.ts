export type GstPreset = { rate: number; label: string; examples: string; hsn: string };

/** Indicative India GST slabs. HSN examples are guidance only; confirm classification with your accountant. */
export const GST_PRESETS: GstPreset[] = [
  { rate: 0, label: "GST 0%", examples: "Fresh food, books, newspapers", hsn: "4901" },
  { rate: 5, label: "GST 5%", examples: "Apparel under INR 1000, packaged food, footwear under INR 1000", hsn: "6109" },
  { rate: 12, label: "GST 12%", examples: "Apparel above INR 1000, processed food, mobile accessories", hsn: "6204" },
  { rate: 18, label: "GST 18%", examples: "Most goods and services, electronics, cosmetics", hsn: "8517" },
  { rate: 28, label: "GST 28%", examples: "Luxury and sin goods, automobiles, aerated drinks", hsn: "8703" },
];

export const bpFromPct = (pct: number) => Math.round(pct * 100);
export const pctFromBp = (bp: number) => bp / 100;
