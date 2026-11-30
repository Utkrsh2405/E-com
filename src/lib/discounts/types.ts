/** Pure (DB-free) shapes used by the discount calculation core. */

export type DiscountTypeName = "PERCENTAGE" | "FIXED_AMOUNT" | "FREE_SHIPPING" | "BUY_X_GET_Y";
export type DiscountScopeName = "ALL" | "PRODUCTS" | "COLLECTIONS";
export type DiscountMethodName = "CODE" | "AUTOMATIC";

export type Tier = { minSubtotalPaise: number; valueBp: number };
export type DiscountConfig = {
  /** BUY_X_GET_Y */
  buyQty?: number;
  getQty?: number;
  /** discount on the "get" units in basis points (10000 = free) */
  getPercentBp?: number;
  /** TIERED: replaces valueBp with the highest tier reached by the eligible subtotal */
  tiers?: Tier[];
  /** FIXED_AMOUNT on products: apply value per eligible unit instead of once */
  perItem?: boolean;
};

export type DiscountRule = {
  id: string;
  title: string;
  method: DiscountMethodName;
  code: string | null;
  type: DiscountTypeName;
  valueBp: number;
  scope: DiscountScopeName;
  productIds: string[];
  collectionIds: string[];
  minSubtotalPaise: number | null;
  minQuantity: number | null;
  maxDiscountPaise: number | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  usedCount: number;
  customerEmails: string[];
  customerTags: string[];
  countries: string[];
  firstOrderOnly: boolean;
  combinesWithOrder: boolean;
  combinesWithProduct: boolean;
  combinesWithShip: boolean;
  config: DiscountConfig | null;
  startsAt: Date | null;
  endsAt: Date | null;
  isActive: boolean;
};

export type EvalLine = {
  variantId: string;
  productId: string;
  collectionIds: string[];
  unitPaise: number;
  quantity: number;
};

export type EvalInput = {
  lines: EvalLine[];
  subtotalPaise: number;
  shippingPaise: number;
  customerEmail?: string | null;
  customerTags?: string[];
  country?: string | null;
  codes: string[];
  isFirstOrder?: boolean;
  now?: Date;
  /**
   * Market minor units per 1 BASE-currency minor unit (1 when the order is in the base currency). Discount thresholds,
   * caps and fixed amounts are configured in base minor units and are scaled by this before evaluation.
   */
  moneyScale?: number;
};

export type DiscountTarget = "order" | "shipping" | "lines";

export type AppliedDiscount = {
  discountId: string;
  code: string | null;
  title: string;
  type: string;
  amountPaise: number;
  target: DiscountTarget;
};

export type EvalResult = {
  applied: AppliedDiscount[];
  rejected: { code: string; reason: string }[];
  /** Total reduction of the merchandise subtotal (line + order discounts). Equals the sum of lineDiscounts. */
  orderDiscountPaise: number;
  shippingDiscountPaise: number;
  /** Allocation of orderDiscountPaise per variantId (largest-remainder, sums exactly). */
  lineDiscounts: Record<string, number>;
};

/** Per-customer redemption counts keyed by discount id (injected so the core stays pure). */
export type UsageContext = { customerUsage: Record<string, number> };

export class DiscountLimitError extends Error {
  constructor(msg = "Discount usage limit reached") {
    super(msg);
    this.name = "DiscountLimitError";
  }
}
