import { FIELDS } from "./columns";
import { stringifyCsv, type CsvValue } from "./csv";

export const TEMPLATE_HEADERS: string[] = FIELDS.map((f) => f.label);

export function marketHeaders(handles: string[]): string[] {
  return handles.flatMap((h) => [`Price ${h}`, `Compare ${h}`]);
}

const col = (name: string) => TEMPLATE_HEADERS.indexOf(name);

function row(headers: string[], values: Record<string, CsvValue>): CsvValue[] {
  const out: CsvValue[] = headers.map(() => "");
  for (const [k, v] of Object.entries(values)) {
    const i = headers.indexOf(k);
    if (i >= 0) out[i] = v;
  }
  return out;
}

export type TemplateKind = "full" | "minimal" | "sample";

/** Builds a template CSV. `markets` are market handles to add as "Price <handle>" / "Compare <handle>" columns. */
export function buildTemplate(kind: TemplateKind, markets: string[] = []): string {
  if (kind === "minimal") {
    const headers = ["Handle", "Title", "Variant SKU", "Variant Price", "Variant Inventory Qty"];
    return stringifyCsv([headers, ["classic-mug", "Classic Mug", "MUG-001", "499.00", 25]]);
  }
  const headers = [...TEMPLATE_HEADERS, ...marketHeaders(markets)];
  if (kind === "full") return stringifyCsv([headers]);

  // Sample: a size x colour product (2 sizes x 2 colours = 4 variants) and a simple product.
  const tee = (opt1: string, opt2: string, sku: string, qty: number, first: boolean): CsvValue[] =>
    row(headers, {
      Handle: "cotton-tshirt",
      ...(first
        ? {
            Title: "Cotton T-Shirt",
            Body: "Soft 100% cotton tee. Pre-shrunk, regular fit.",
            Vendor: "Acme Apparel",
            Type: "T-Shirts",
            Tags: "summer, cotton, bestseller",
            Status: "active",
            "Option1 Name": "Size",
            "Option2 Name": "Color",
            Collection: "new-arrivals, mens",
            "SEO Title": "Cotton T-Shirt | Acme Apparel",
            "SEO Description": "Soft pre-shrunk cotton tee in four variations.",
            HSN: "6109",
            PID: "",
          }
        : {}),
      "Option1 Value": opt1,
      "Option2 Value": opt2,
      "Variant SKU": sku,
      "Variant Barcode": "",
      "Variant Price": "799.00",
      "Variant Compare At Price": "999.00",
      "Variant Cost": "320.00",
      "Variant Inventory Qty": qty,
      "Variant Weight (g)": 180,
    });
  const sampleRows: CsvValue[][] = [
    headers,
    tee("S", "Black", "TEE-S-BLK", 20, true),
    tee("S", "White", "TEE-S-WHT", 15, false),
    tee("M", "Black", "TEE-M-BLK", 30, false),
    tee("M", "White", "TEE-M-WHT", 0, false),
    row(headers, {
      Handle: "classic-mug",
      Title: "Classic Mug",
      Body: "350 ml ceramic mug.",
      Vendor: "Acme Home",
      Type: "Mugs",
      Tags: "kitchen, gift",
      Status: "draft",
      "Variant SKU": "",
      "Variant Price": "499.00",
      "Variant Inventory Qty": 40,
      Collection: "kitchen",
    }),
  ];
  void col;
  return stringifyCsv(sampleRows);
}
