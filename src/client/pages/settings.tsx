import { useEffect, useState } from "react";
import { Button, Card, Field, Input, PageSkeleton, Select, Toolbar } from "../ui";

interface Company {
  id: number;
  name: string;
  vat_number: string | null;
  chamber_number: string | null;
  country: string;
  address_line1: string | null;
  postal_code: string | null;
  city: string | null;
  email: string | null;
  iban: string | null;
  default_currency: string;
  default_due_days: number;
  updated_at: string;
}

const COUNTRIES = ["NL", "BE", "DE", "FR", "IT", "ES", "PT", "AT", "DK", "SE", "FI", "IE", "PL", "GB", "LU"];
const CURRENCIES = ["EUR", "USD", "GBP", "CHF", "SEK", "DKK", "NOK", "PLN"];

export function SettingsPage() {
  const [company, setCompany] = useState<Company | null>(null);
  const [form, setForm] = useState<Partial<Company>>({});
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/company");
    const data: Company = await res.json();
    setCompany(data);
    setForm(data);
  }

  useEffect(() => { load(); }, []);

  function update<K extends keyof Company>(key: K, value: Company[K]) {
    setForm({ ...form, [key]: value });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name?.trim()) { setError("Company name is required"); return; }
    setSaving(true);
    setError(null);
    const res = await fetch("/api/company", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setSaving(false);
    if (!res.ok) {
      setError("Failed to save");
      return;
    }
    const next: Company = await res.json();
    setCompany(next);
    setForm(next);
    setSavedAt(new Date().toISOString());
    setTimeout(() => setSavedAt(null), 2500);
  }

  if (!company) return (
    <>
      <Toolbar title="Settings" />
      <PageSkeleton />
    </>
  );

  const dirty = JSON.stringify(form) !== JSON.stringify(company);

  return (
    <>
      <Toolbar title="Settings" subtitle={savedAt ? <span className="text-success">Saved</span> : null} />
      <div className="mx-auto max-w-3xl p-6">
        <p className="mb-6 text-sm text-muted">
          Your company details. These appear on every invoice (HTML preview, PDF, UBL export) and are used to
          compute cross-border VAT logic — e.g., a buyer in a different EU country with a VAT id triggers reverse charge.
        </p>

        <form onSubmit={save} className="space-y-4">
          <Section title="Company" subtitle="Identity shown on invoices.">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Legal name *" className="col-span-2">
                <Input value={form.name ?? ""} onChange={(e) => update("name", e.target.value)}  required />
              </Field>
              <Field label="VAT number">
                <Input value={form.vat_number ?? ""} onChange={(e) => update("vat_number", e.target.value || null)} className="data" placeholder="NL864312001B01" />
              </Field>
              <Field label="Chamber / KVK / CoC">
                <Input value={form.chamber_number ?? ""} onChange={(e) => update("chamber_number", e.target.value || null)} className="data" />
              </Field>
              <Field label="Country">
                <Select value={form.country ?? "NL"} onChange={(e) => update("country", e.target.value)}>
                  {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
              </Field>
              <Field label="Email">
                <Input type="email" value={form.email ?? ""} onChange={(e) => update("email", e.target.value || null)}  placeholder="hello@yourcompany.example" />
              </Field>
              <Field label="Address" className="col-span-2">
                <Input value={form.address_line1 ?? ""} onChange={(e) => update("address_line1", e.target.value || null)} />
              </Field>
              <Field label="Postal code">
                <Input value={form.postal_code ?? ""} onChange={(e) => update("postal_code", e.target.value || null)} />
              </Field>
              <Field label="City">
                <Input value={form.city ?? ""} onChange={(e) => update("city", e.target.value || null)} />
              </Field>
            </div>
          </Section>

          <Section title="Banking" subtitle="Shown in the payment block on invoices.">
            <div className="grid grid-cols-2 gap-3">
              <Field label="IBAN" className="col-span-2">
                <Input value={form.iban ?? ""} onChange={(e) => update("iban", e.target.value || null)} className="data" placeholder="NL12RABO0123456789" />
              </Field>
            </div>
          </Section>

          <Section title="Defaults" subtitle="Applied to new invoices unless overridden.">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Default currency">
                <Select value={form.default_currency ?? "EUR"} onChange={(e) => update("default_currency", e.target.value)}>
                  {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
              </Field>
              <Field label="Default payment terms (days)">
                <Input type="number" min={0} value={form.default_due_days ?? 30} onChange={(e) => update("default_due_days", Number(e.target.value))} />
              </Field>
            </div>
          </Section>

          {error && <p className="text-sm text-danger">{error}</p>}

          <div className="sticky bottom-0 -mx-6 flex items-center gap-3 border-t border-border bg-background px-6 py-3" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
            <Button type="submit" variant="primary" disabled={saving || !dirty}>
              {saving ? "Saving…" : "Save changes"}
            </Button>
            {dirty && !saving && <span className="text-sm text-warning">Unsaved changes</span>}
            {!dirty && (
              <span className="data ml-auto text-xs text-muted">
                Last updated {company.updated_at}
              </span>
            )}
          </div>
        </form>
      </div>
    </>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <Card className="p-5">
      <h2 className="card-title">{title}</h2>
      {subtitle && <p className="mb-4 mt-0.5 text-sm text-muted">{subtitle}</p>}
      {children}
    </Card>
  );
}

