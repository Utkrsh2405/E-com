import { Badge, Button, Card, CardBody, CardHeader, EmptyState, PageHeader, TableWrap, Table, THead, TBody, Tr, Th, Td } from "@/components/ui";
import { Breadcrumbs, rowAction, rowActionDanger } from "@/components/ui/content";
import { requirePermission } from "@/lib/guard";
import { COUNTRIES } from "@/lib/markets/countries";
import { getOriginState, loadTaxRules } from "@/lib/tax/load";
import { GST_PRESETS } from "@/lib/tax/presets";
import { applyGstPreset, deleteTaxRule, toggleTaxRule } from "./actions";
import RuleForm from "./rule-form";
import TaxTester from "./tax-tester";

const cname = (iso: string) => (iso === "*" ? "Everywhere" : COUNTRIES.find((c) => c.iso2 === iso)?.name ?? iso);

export default async function TaxSettingsPage() {
  await requirePermission("taxes:manage");
  const [rules, origin] = await Promise.all([loadTaxRules(), getOriginState()]);

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Settings", href: "/admin/settings" }, { label: "Taxes" }]} />
      <PageHeader
        title="Taxes"
        description={`The most specific rule wins per product: state + HSN, state, country + HSN, country, then Everywhere. India GST is split into CGST+SGST when the customer is in your origin state (${origin}), otherwise charged as IGST.`}
      />

      <Card>
        <CardHeader title="India GST presets" description="Adds a country-wide, tax-inclusive rule. Add HSN-specific rules below to override a slab for certain products." />
        <CardBody className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {GST_PRESETS.map((g) => (
            <form key={g.rate} action={applyGstPreset} className="flex flex-col rounded-lg border border-border p-3">
              <input type="hidden" name="rate" value={g.rate} />
              <p className="font-medium text-text">{g.label}</p>
              <p className="mt-1 flex-1 text-xs text-muted">{g.examples} (HSN e.g. {g.hsn})</p>
              <Button type="submit" size="sm" className="mt-3">Add</Button>
            </form>
          ))}
        </CardBody>
      </Card>

      {rules.length === 0 ? (
        <EmptyState title="No tax rules" description="Without rules no tax is charged. Add a GST preset above or create a rule below (for example a 20% inclusive VAT rule for GB)." />
      ) : (
        <TableWrap>
          <Table>
            <THead>
              <Tr>
                <Th>Name</Th>
                <Th>Where</Th>
                <Th>Applies to</Th>
                <Th className="text-right">Rate</Th>
                <Th>Mode</Th>
                <Th className="text-right">Actions</Th>
              </Tr>
            </THead>
            <TBody>
              {rules.map((r) => (
                <Tr key={r.id}>
                  <Td>
                    <span className="font-medium">{r.name}</span> {!r.isActive && <Badge tone="warning">Off</Badge>}
                  </Td>
                  <Td>{cname(r.country)}{r.state ? ` / ${r.state}` : ""}</Td>
                  <Td className="text-muted">{[r.hsnPrefix && `HSN ${r.hsnPrefix}*`, r.productType].filter(Boolean).join(", ") || "All products"}</Td>
                  <Td className="text-right tabular-nums">{r.rateBp / 100}%</Td>
                  <Td>{r.inclusive ? "Inclusive" : "Exclusive"}</Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      <form action={toggleTaxRule}>
                        <input type="hidden" name="id" value={r.id!} />
                        <input type="hidden" name="active" value={r.isActive ? "0" : "1"} />
                        <button type="submit" className={rowAction}>{r.isActive ? "Disable" : "Enable"}</button>
                      </form>
                      <form action={deleteTaxRule}>
                        <input type="hidden" name="id" value={r.id!} />
                        <button type="submit" className={rowActionDanger} aria-label={`Delete ${r.name}`}>Delete</button>
                      </form>
                    </div>
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      )}

      {rules.length > 0 && (
        <Card>
          <CardHeader title="Edit a rule" description="Pick a rule to change its details." />
          <CardBody className="space-y-3">
            {rules.map((r) => (
              <details key={r.id} className="rounded-lg border border-border px-4 py-3">
                <summary className="cursor-pointer text-sm font-medium">{r.name}</summary>
                <div className="mt-4">
                  <RuleForm initial={{ ...r, id: r.id! }} />
                </div>
              </details>
            ))}
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title="New tax rule" description="International VAT-style rules: pick a country, a rate and tick 'Prices include this tax'." />
        <CardBody>
          <RuleForm key={rules.length} />
        </CardBody>
      </Card>

      <TaxTester />
    </div>
  );
}
