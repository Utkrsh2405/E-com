import { Button, Input, Select } from "@/components/ui";
import { COUNTRIES } from "@/lib/markets/countries";

type Addr = { id?: string; line1?: string; line2?: string | null; city?: string; state?: string; postalCode?: string; country?: string; phone?: string | null };

/** Server-renderable address fields shared by add + edit forms (the parent supplies the action). */
export function AddressFields({ a = {}, idPrefix }: { a?: Addr; idPrefix: string }) {
  const f = (n: string) => `${idPrefix}-${n}`;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Input id={f("line1")} name="line1" required maxLength={200} defaultValue={a.line1} placeholder="Address line 1" aria-label="Address line 1" className="sm:col-span-2" />
      <Input id={f("line2")} name="line2" maxLength={200} defaultValue={a.line2 ?? ""} placeholder="Address line 2 (optional)" aria-label="Address line 2" className="sm:col-span-2" />
      <Input id={f("city")} name="city" required maxLength={100} defaultValue={a.city} placeholder="City" aria-label="City" />
      <Input id={f("state")} name="state" required maxLength={100} defaultValue={a.state} placeholder="State / region" aria-label="State" />
      <Input id={f("postalCode")} name="postalCode" required minLength={2} maxLength={12} defaultValue={a.postalCode} placeholder="Postal code" aria-label="Postal code" />
      <Select id={f("country")} name="country" defaultValue={a.country ?? "IN"} aria-label="Country">
        {COUNTRIES.map((c) => <option key={c.iso2} value={c.iso2}>{c.name}</option>)}
      </Select>
      <Input id={f("phone")} name="phone" maxLength={30} defaultValue={a.phone ?? ""} placeholder="Phone (optional)" aria-label="Phone" className="sm:col-span-2" />
    </div>
  );
}

export function SubmitRow({ label }: { label: string }) {
  return <div className="mt-3"><Button type="submit" variant="secondary" size="sm">{label}</Button></div>;
}
