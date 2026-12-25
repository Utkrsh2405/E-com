import { db } from "@/lib/db";
import { requirePermission } from "@/lib/guard";
import { countExport } from "@/lib/import/export";
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";

export default async function ExportPage() {
  await requirePermission("import:run");
  const [collections, vendors, nProducts, nCustomers, nOrders, nVariants, nDiscounts] = await Promise.all([
    db.collection.findMany({ select: { slug: true, title: true }, orderBy: { title: "asc" }, take: 500 }),
    db.product.findMany({ where: { vendor: { not: null } }, distinct: ["vendor"], select: { vendor: true }, orderBy: { vendor: "asc" }, take: 500 }),
    countExport("products"),
    countExport("customers"),
    countExport("orders"),
    countExport("inventory"),
    countExport("discounts"),
  ]);
  const n = (x: number) => x.toLocaleString("en-US");

  return (
    <div>
      <PageHeader
        title="Export data"
        description="Download CSV files you can open in Excel or Google Sheets. Product exports use the import format, so you can edit and re-import them."
        actions={
          <ButtonLink href="/admin/import" variant="secondary">
            Import products
          </ButtonLink>
        }
      />
      <Alert tone="info" className="mb-6">
        Exports contain customer and order data. Handle the files carefully. Every download is recorded in the audit log, and cells that start with = + - or @ are prefixed with an apostrophe to prevent spreadsheet formula injection.
      </Alert>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader title="Products and variants" description={`${n(nProducts)} products in the catalog. Leave filters empty to export everything.`} />
          <CardBody>
            <form method="get" action="/api/admin/import/export/products" className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <Field label="Search" htmlFor="p-q" hint="Title, handle or SKU">
                <Input id="p-q" name="q" maxLength={100} />
              </Field>
              <Field label="Status" htmlFor="p-status">
                <Select id="p-status" name="status" defaultValue="">
                  <option value="">Any</option>
                  <option value="ACTIVE">Active</option>
                  <option value="DRAFT">Draft</option>
                  <option value="ARCHIVED">Archived</option>
                </Select>
              </Field>
              <Field label="Vendor" htmlFor="p-vendor">
                <Select id="p-vendor" name="vendor" defaultValue="">
                  <option value="">Any</option>
                  {vendors.map((v) => (
                    <option key={v.vendor} value={v.vendor!}>
                      {v.vendor}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Collection" htmlFor="p-col">
                <Select id="p-col" name="collection" defaultValue="">
                  <option value="">Any</option>
                  {collections.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.title}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="md:col-span-3">
                <Field label="Only these product IDs" htmlFor="p-ids" hint="Optional. Comma-separated internal ids (selected products); overrides nothing else, filters combine.">
                  <Textarea id="p-ids" name="ids" rows={2} maxLength={20000} />
                </Field>
              </div>
              <div className="flex items-end justify-end">
                <Button type="submit">Download products CSV</Button>
              </div>
            </form>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Orders" description={`${n(nOrders)} orders. One row per line item, with order totals repeated.`} />
          <CardBody>
            <form method="get" action="/api/admin/import/export/orders" className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="From" htmlFor="o-from">
                <Input id="o-from" name="from" type="date" />
              </Field>
              <Field label="To" htmlFor="o-to">
                <Input id="o-to" name="to" type="date" />
              </Field>
              <div className="sm:col-span-2 flex justify-end">
                <Button type="submit">Download orders CSV</Button>
              </div>
            </form>
          </CardBody>
        </Card>

        <ExportCard title="Customers" text={`${n(nCustomers)} customers with tags, consent and order counts.`} kind="customers" />
        <ExportCard title="Inventory" text={`${n(nVariants)} variants with on-hand stock, cost and price.`} kind="inventory" />
        <ExportCard title="Discounts" text={`${n(nDiscounts)} discount codes and automatic discounts.`} kind="discounts" />
      </div>
    </div>
  );
}

function ExportCard({ title, text, kind }: { title: string; text: string; kind: string }) {
  return (
    <Card>
      <CardHeader title={title} description={text} />
      <CardBody>
        <form method="get" action={`/api/admin/import/export/${kind}`} className="flex justify-end">
          <Button type="submit">Download {title.toLowerCase()} CSV</Button>
        </form>
      </CardBody>
    </Card>
  );
}
