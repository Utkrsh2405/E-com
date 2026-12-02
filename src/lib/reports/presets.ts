// 50 ready-made report presets. Pure data: every preset resolves to a normal ReportDefinition
// (validated by parseDefinition in the tests), so presets are just "pre-filled builders" the user can tweak.
import {
  lastDaysRange,
  type ChartType,
  type DimensionId,
  type MetricId,
  RANGE_PRESETS,
} from "./catalog";
import type { ReportDefinition } from "./schema";

export type PresetCategory = "Sales" | "Products" | "Time patterns" | "Marketing" | "Customers & places" | "Payments & ops" | "Profit & returns";

export const PRESET_CATEGORIES: { id: PresetCategory; icon: string; blurb: string }[] = [
  { id: "Sales", icon: "💰", blurb: "Revenue over time" },
  { id: "Products", icon: "📦", blurb: "What sells" },
  { id: "Time patterns", icon: "🕒", blurb: "When people buy" },
  { id: "Marketing", icon: "📣", blurb: "Where sales come from" },
  { id: "Customers & places", icon: "🗺️", blurb: "Who and where" },
  { id: "Payments & ops", icon: "💳", blurb: "Payments and fulfilment" },
  { id: "Profit & returns", icon: "📈", blurb: "Margins and refunds" },
];

export interface ReportPreset {
  id: string;
  name: string;
  description: string;
  category: PresetCategory;
  icon: string;
  days: (typeof RANGE_PRESETS)[number];
  metrics: MetricId[];
  dimensions: DimensionId[];
  chart: ChartType;
  includeCancelled?: boolean;
  limit?: number;
}

type P = Omit<ReportPreset, "category">;
const cat = (category: PresetCategory, list: P[]): ReportPreset[] => list.map((p) => ({ ...p, category }));

export const REPORT_PRESETS: ReportPreset[] = [
  ...cat("Sales", [
    { id: "daily-sales-30", icon: "📅", name: "Daily sales, last 30 days", description: "Gross and net sales plus order count, day by day.", days: 30, metrics: ["gross_sales", "net_sales", "orders"], dimensions: ["date"], chart: "area" },
    { id: "last-7-days", icon: "⚡", name: "This week at a glance", description: "Revenue, orders and units for the last 7 days.", days: 7, metrics: ["gross_sales", "orders", "units"], dimensions: ["date"], chart: "bar" },
    { id: "weekly-revenue-90", icon: "🗓️", name: "Weekly revenue, 90 days", description: "How each week performed over the quarter.", days: 90, metrics: ["gross_sales", "orders"], dimensions: ["week"], chart: "bar" },
    { id: "monthly-revenue-year", icon: "📆", name: "Monthly revenue, 12 months", description: "Gross, net sales and orders per month.", days: 365, metrics: ["gross_sales", "net_sales", "orders"], dimensions: ["month"], chart: "bar" },
    { id: "today-hourly", icon: "☀️", name: "Today, hour by hour", description: "Sales and orders for today so far.", days: 1, metrics: ["gross_sales", "orders"], dimensions: ["hour"], chart: "bar" },
    { id: "aov-trend", icon: "🛒", name: "Basket size trend", description: "Average order value and units per order over 60 days.", days: 60, metrics: ["aov", "units_per_order"], dimensions: ["date"], chart: "line" },
    { id: "order-volume", icon: "🔢", name: "Order volume and buyers", description: "Orders and distinct customers per day.", days: 30, metrics: ["orders", "customers"], dimensions: ["date"], chart: "line" },
    { id: "net-vs-gross-90", icon: "🧮", name: "Gross vs net vs refunds", description: "What you sold, what you kept, what went back.", days: 90, metrics: ["gross_sales", "net_sales", "refunds"], dimensions: ["date"], chart: "area" },
    { id: "quarter-snapshot", icon: "🎯", name: "Quarter snapshot", description: "Every headline number for the last 90 days, with change vs the previous period.", days: 90, metrics: ["gross_sales", "net_sales", "orders", "units", "aov", "customers"], dimensions: [], chart: "auto" },
    { id: "year-snapshot", icon: "🏁", name: "Year snapshot", description: "Full-year totals for the last 365 days.", days: 365, metrics: ["gross_sales", "net_sales", "orders", "units", "aov", "customers", "refund_rate"], dimensions: [], chart: "auto" },
  ]),
  ...cat("Products", [
    { id: "top-products-revenue", icon: "🏆", name: "Top products by revenue", description: "Your best earners over 30 days.", days: 30, metrics: ["gross_sales", "units"], dimensions: ["product"], chart: "hbar", limit: 15 },
    { id: "top-products-units", icon: "📦", name: "Top products by units", description: "Most-shipped products over 30 days.", days: 30, metrics: ["units", "gross_sales"], dimensions: ["product"], chart: "bar", limit: 12 },
    { id: "best-skus", icon: "🏷️", name: "Best-selling SKUs", description: "Variant-level winners for the quarter.", days: 90, metrics: ["gross_sales", "units"], dimensions: ["sku"], chart: "hbar", limit: 20 },
    { id: "product-types", icon: "🧩", name: "Sales by product type", description: "Share of revenue per product type.", days: 90, metrics: ["gross_sales", "orders"], dimensions: ["product_type"], chart: "donut" },
    { id: "vendors", icon: "🏭", name: "Sales by vendor", description: "Revenue share per vendor or brand.", days: 90, metrics: ["gross_sales", "units"], dimensions: ["vendor"], chart: "donut" },
    { id: "collections", icon: "🗂️", name: "Collection performance", description: "Which collections earn the most.", days: 90, metrics: ["gross_sales", "orders"], dimensions: ["collection"], chart: "hbar" },
    { id: "collection-by-month", icon: "🌈", name: "Collections over the year", description: "Monthly revenue split by collection.", days: 365, metrics: ["gross_sales"], dimensions: ["month", "collection"], chart: "line", limit: 300 },
    { id: "product-basket", icon: "🛍️", name: "Basket size by product", description: "Average order value and units per order for each product.", days: 90, metrics: ["aov", "units_per_order"], dimensions: ["product"], chart: "hbar", limit: 15 },
  ]),
  ...cat("Time patterns", [
    { id: "hourly-pattern", icon: "🕐", name: "Busiest hours", description: "Orders by hour of day over 30 days.", days: 30, metrics: ["orders", "gross_sales"], dimensions: ["hour"], chart: "bar" },
    { id: "weekday-pattern", icon: "📊", name: "Best days of the week", description: "Revenue by weekday over the quarter.", days: 90, metrics: ["gross_sales", "orders"], dimensions: ["weekday"], chart: "bar" },
    { id: "weekday-hour", icon: "🔥", name: "Weekday and hour combos", description: "The hottest weekday and hour slots for orders.", days: 30, metrics: ["orders"], dimensions: ["weekday", "hour"], chart: "bar", limit: 200 },
    { id: "weekly-orders", icon: "📈", name: "Weekly order trend", description: "Orders per week over six months.", days: 180, metrics: ["orders", "units"], dimensions: ["week"], chart: "line" },
    { id: "monthly-customers", icon: "👥", name: "Monthly active buyers", description: "Distinct customers per month.", days: 365, metrics: ["customers", "orders"], dimensions: ["month"], chart: "line" },
    { id: "daily-units", icon: "📦", name: "Units sold per day", description: "Quantity moving out the door.", days: 30, metrics: ["units", "sku_count"], dimensions: ["date"], chart: "area" },
    { id: "monthly-aov", icon: "💹", name: "Average order value by month", description: "Is your basket growing?", days: 365, metrics: ["aov", "avg_unit_price"], dimensions: ["month"], chart: "line" },
  ]),
  ...cat("Marketing", [
    { id: "utm-source", icon: "🔗", name: "Revenue by traffic source", description: "Which UTM sources convert into sales.", days: 30, metrics: ["gross_sales", "orders"], dimensions: ["utm_source"], chart: "donut" },
    { id: "utm-campaign", icon: "🚀", name: "Top campaigns", description: "Campaign revenue for the quarter.", days: 90, metrics: ["gross_sales", "orders", "aov"], dimensions: ["utm_campaign"], chart: "hbar", limit: 15 },
    { id: "source-over-time", icon: "🌊", name: "Sources over time", description: "Daily revenue split by traffic source.", days: 30, metrics: ["gross_sales"], dimensions: ["date", "utm_source"], chart: "area", limit: 300 },
    { id: "campaign-source", icon: "🧭", name: "Campaign x source", description: "Every source and campaign combination.", days: 90, metrics: ["gross_sales", "orders"], dimensions: ["utm_source", "utm_campaign"], chart: "hbar", limit: 25 },
    { id: "discount-codes", icon: "🎟️", name: "Discount code performance", description: "Revenue and orders per code.", days: 90, metrics: ["orders", "gross_sales", "aov"], dimensions: ["discount_code"], chart: "hbar", limit: 15 },
    { id: "discount-trend", icon: "🏷️", name: "Discount codes over time", description: "Daily orders by code.", days: 30, metrics: ["orders"], dimensions: ["date", "discount_code"], chart: "line", limit: 300 },
    { id: "order-source", icon: "🖥️", name: "Web vs draft vs API orders", description: "Where orders get created.", days: 90, metrics: ["orders", "gross_sales"], dimensions: ["order_source"], chart: "donut" },
  ]),
  ...cat("Customers & places", [
    { id: "sales-by-state", icon: "📍", name: "Sales by state", description: "Top shipping states by revenue.", days: 90, metrics: ["gross_sales", "orders"], dimensions: ["state"], chart: "hbar", limit: 20 },
    { id: "sales-by-city", icon: "🏙️", name: "Sales by city", description: "Top shipping cities by revenue.", days: 90, metrics: ["gross_sales", "orders"], dimensions: ["city"], chart: "hbar", limit: 20 },
    { id: "sales-by-country", icon: "🌍", name: "Sales by country", description: "Revenue by shipping country over a year.", days: 365, metrics: ["gross_sales", "orders"], dimensions: ["country"], chart: "donut" },
    { id: "state-by-month", icon: "🗺️", name: "States over the year", description: "Monthly revenue per state.", days: 365, metrics: ["gross_sales"], dimensions: ["month", "state"], chart: "line", limit: 300 },
    { id: "customers-by-state", icon: "🧑‍🤝‍🧑", name: "Customers by state", description: "Where your buyers live.", days: 180, metrics: ["customers", "orders"], dimensions: ["state"], chart: "hbar", limit: 20 },
    { id: "city-aov", icon: "🧾", name: "Basket size by city", description: "Where people spend the most per order.", days: 180, metrics: ["aov", "orders"], dimensions: ["city"], chart: "hbar", limit: 20 },
    { id: "state-weekday", icon: "🗓️", name: "State x weekday", description: "Which weekdays win in each state.", days: 90, metrics: ["orders"], dimensions: ["state", "weekday"], chart: "hbar", limit: 40 },
    { id: "state-units", icon: "📮", name: "Units shipped by state", description: "Volume going to each state.", days: 90, metrics: ["units", "gross_sales"], dimensions: ["state"], chart: "bar", limit: 15 },
  ]),
  ...cat("Payments & ops", [
    { id: "payment-methods", icon: "💳", name: "Payment method mix", description: "Revenue by how customers pay.", days: 90, metrics: ["gross_sales", "orders"], dimensions: ["payment_method"], chart: "donut" },
    { id: "payment-trend", icon: "💸", name: "Payment methods over time", description: "Daily revenue by payment method.", days: 30, metrics: ["gross_sales"], dimensions: ["date", "payment_method"], chart: "area", limit: 300 },
    { id: "payment-aov", icon: "🧮", name: "Basket size by payment method", description: "Do COD buyers spend less?", days: 90, metrics: ["aov", "orders"], dimensions: ["payment_method"], chart: "bar" },
    { id: "status-mix", icon: "🚦", name: "Order status mix", description: "Pending, paid, fulfilled, refunded, cancelled.", days: 90, metrics: ["orders", "gross_sales"], dimensions: ["order_status"], chart: "donut", includeCancelled: true },
    { id: "fulfilment-monthly", icon: "🚚", name: "Fulfilment by month", description: "Fulfilled vs still-pending orders per month.", days: 180, metrics: ["orders", "fulfilled_orders", "pending_orders"], dimensions: ["month"], chart: "bar" },
    { id: "cancellations-monthly", icon: "🛑", name: "Cancellations by month", description: "How many orders get cancelled.", days: 180, metrics: ["cancelled_orders", "orders"], dimensions: ["month"], chart: "bar", includeCancelled: true },
  ]),
  ...cat("Profit & returns", [
    { id: "refunds-trend", icon: "↩️", name: "Refund trend", description: "Refunded value and refund rate over 90 days.", days: 90, metrics: ["refunds", "refund_rate"], dimensions: ["date"], chart: "line" },
    { id: "product-refund-rate", icon: "🧯", name: "Products with most refunds", description: "Spot products that come back.", days: 180, metrics: ["refund_rate", "refunds", "refunded_orders"], dimensions: ["product"], chart: "hbar", limit: 15 },
    { id: "profit-by-product", icon: "💎", name: "Profit by product", description: "Gross profit and margin (needs cost prices on variants).", days: 90, metrics: ["profit", "margin"], dimensions: ["product"], chart: "hbar", limit: 15 },
    { id: "margin-by-collection", icon: "🧁", name: "Margin by collection", description: "Which collections are most profitable.", days: 90, metrics: ["profit", "margin"], dimensions: ["collection"], chart: "bar" },
  ]),
];

export function getPreset(id: string | null | undefined): ReportPreset | undefined {
  return id ? REPORT_PRESETS.find((p) => p.id === id) : undefined;
}

export function presetToDefinition(p: ReportPreset, now = new Date()): ReportDefinition {
  return {
    dateRange: lastDaysRange(p.days, now),
    metrics: p.metrics,
    dimensions: p.dimensions,
    filters: { excludeCancelled: !p.includeCancelled, paymentMethods: [], collectionSlugs: [], utmSources: [] },
    limit: p.limit ?? 100,
    chart: p.chart,
    preset: p.days,
  };
}
