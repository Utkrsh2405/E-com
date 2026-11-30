import type { RateType } from "./match";

type PresetRate = {
  name: string;
  type: RateType;
  pricePaise: number;
  currency?: string;
  freeOverPaise?: number;
  etaMinDays?: number;
  etaMaxDays?: number;
  codAvailable: boolean;
  codFeePaise: number;
};

export type ShippingPreset = {
  key: string;
  label: string;
  description: string;
  zone: { name: string; countries: string[] };
  rates: PresetRate[];
};

export const PRESETS: ShippingPreset[] = [
  {
    key: "india",
    label: "India standard + express",
    description: "Standard INR 60 (free over INR 999, 4-7 days) and Express INR 150 (1-3 days), COD from INR 40.",
    zone: { name: "India", countries: ["IN"] },
    rates: [
      { name: "Standard", type: "FLAT", pricePaise: 6000, freeOverPaise: 99900, etaMinDays: 4, etaMaxDays: 7, codAvailable: true, codFeePaise: 4000 },
      { name: "Express", type: "FLAT", pricePaise: 15000, etaMinDays: 1, etaMaxDays: 3, codAvailable: true, codFeePaise: 4000 },
    ],
  },
  {
    key: "international",
    label: "International flat rate",
    description: "Rest of world: USD 25 flat, 7-14 days, no COD.",
    zone: { name: "International", countries: ["*"] },
    rates: [{ name: "International shipping", type: "FLAT", pricePaise: 2500, currency: "USD", etaMinDays: 7, etaMaxDays: 14, codAvailable: false, codFeePaise: 0 }],
  },
];
