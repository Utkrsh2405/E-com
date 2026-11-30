import { NextResponse } from "next/server";
import { audit, requirePermission, ForbiddenError } from "@/lib/guard";
import { limitBy } from "@/lib/rate-limit";
import { getBaseCurrency } from "@/lib/markets";
import { currencyDigits, minorToMajorString } from "@/lib/markets/pricing";
import { filtersToRules, parseCustomerFilters } from "@/lib/customers/filters";
import { listCustomers, listSegments } from "@/lib/customers/queries";
import { csvHeaders, toCsv } from "@/lib/orders/csv";

const MAX_ROWS = 20_000;

export async function GET(req: Request) {
  let user;
  try {
    user = await requirePermission("customers:read");
  } catch (e) {
    return new NextResponse(e instanceof ForbiddenError ? "Forbidden" : "Error", { status: 403 });
  }
  if (!(await limitBy("customer-export", user.id, 10, 600))) return new NextResponse("Too many exports", { status: 429 });
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const f = parseCustomerFilters(sp);
  const currency = await getBaseCurrency();
  const segment = (await listSegments()).find((s) => s.id === f.segment);
  const rules = [...(segment?.rules ?? []), ...filtersToRules(f, currencyDigits(currency))];
  const out: unknown[][] = [];
  for (let page = 1; out.length < MAX_ROWS; page++) {
    const { rows } = await listCustomers({ rules, q: f.q, sort: f.sort, page, pageSize: 1000 });
    for (const c of rows) {
      out.push([c.name, c.email, c.phone, c.marketingConsent ? "yes" : "no", c.orders, minorToMajorString(c.spent, currency), c.aov ? minorToMajorString(c.aov, currency) : "", c.lastOrder?.toISOString().slice(0, 10) ?? "", c.tags.join("|"), c.state, c.country, c.createdAt.toISOString().slice(0, 10)]);
    }
    if (rows.length < 1000) break;
  }
  await audit(user.id, "customer.export", undefined, { rows: out.length });
  const csv = toCsv(["Name", "Email", "Phone", "Marketing consent", "Orders", `Total spent (${currency})`, `AOV (${currency})`, "Last order", "Tags", "State", "Country", "Created"], out);
  return new NextResponse(csv, { headers: csvHeaders(`customers-${new Date().toISOString().slice(0, 10)}.csv`) });
}
