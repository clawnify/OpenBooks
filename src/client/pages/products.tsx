import { useEffect, useState } from "react";
import { Plus, Trash } from "@phosphor-icons/react";
import { ConfirmButton } from "../notice";
import {
  Button, Chip, Empty, Field, Input, Modal, ModalBody, ModalFooter, SearchInput, Select, SkeletonRows, Textarea, Toolbar,
  tdClass, thClass,
} from "../ui";

type ProductKind = "good" | "service";

interface Product {
  id: number;
  kind: ProductKind;
  sku: string | null;
  name: string;
  description: string | null;
  price_cents: number;
  currency: string;
  vat_rate: number;
  unit: string;
  income_account: string | null;
  active: number;
}

interface Account {
  rgs_code: string;
  omskort: string;
  bw: "B" | "W";
}

const CURRENCIES = ["EUR", "USD", "GBP", "CHF"];
const UNITS = ["unit", "hour", "day", "kg", "m", "m²", "month", "license"];

export function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [q, setQ] = useState("");
  const [accounts, setAccounts] = useState<Account[]>([]);

  async function load() {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    const res = await fetch(`/api/products?${params}`);
    setProducts(await res.json());
    setLoaded(true);
  }

  async function loadAccounts() {
    const res = await fetch("/api/accounts");
    const all: Account[] = await res.json();
    setAccounts(all.filter((a) => a.bw === "W"));
  }

  useEffect(() => { loadAccounts(); }, []);
  useEffect(() => { load(); }, [q]);

  async function remove(id: number) {
    await fetch(`/api/products/${id}`, { method: "DELETE" });
    load();
  }

  const close = () => { setShowForm(false); setEditing(null); };

  return (
    <>
      <Toolbar
        title="Products & Services"
        subtitle={loaded ? <span className="data">{products.length} {products.length === 1 ? "item" : "items"}</span> : null}
      >
        <SearchInput value={q} onChange={setQ} placeholder="Search by name, SKU, description…" />
        <Button variant="primary" onClick={() => { setEditing(null); setShowForm(true); }}>
          <Plus size={16} />
          Add product
        </Button>
      </Toolbar>

      <Modal open={showForm || editing !== null} onClose={close} title={editing ? `Edit ${editing.name}` : "Add product"} wide>
        <ProductForm key={editing?.id ?? "new"} initial={editing} accounts={accounts} onSave={() => { close(); load(); }} onCancel={close} />
      </Modal>

      {loaded && products.length === 0 ? (
        q ? (
          <Empty title={`No products match “${q}”`} action={<Button onClick={() => setQ("")}>Clear search</Button>} />
        ) : (
          <Empty
            title="No products yet"
            hint="The catalogue of what you sell. A product fills an invoice line with its price, VAT rate and income account."
            action={<Button variant="primary" onClick={() => setShowForm(true)}><Plus size={16} />Add product</Button>}
          />
        )
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[48rem] border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className={thClass}>Name</th>
                <th className={thClass}>Type</th>
                <th className={thClass}>SKU</th>
                <th className={`${thClass} text-right`}>Price</th>
                <th className={`${thClass} text-right`}>VAT</th>
                <th className={thClass}>Income account</th>
                <th className={thClass}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {!loaded ? <SkeletonRows columns={7} rows={4} /> : products.map((p) => (
                <tr key={p.id} className="border-b border-rule transition-colors hover:bg-sunken">
                  <td className={`${tdClass} font-medium`}>{p.name}</td>
                  <td className={tdClass}><Chip>{p.kind === "service" ? "Service" : "Good"}</Chip></td>
                  <td className={`${tdClass} data whitespace-nowrap text-muted`}>{p.sku ?? ""}</td>
                  <td className={`${tdClass} data whitespace-nowrap text-right`}>
                    {formatMoney(p.price_cents, p.currency)} <span className="text-muted">/ {p.unit}</span>
                  </td>
                  <td className={`${tdClass} data whitespace-nowrap text-right`}>{p.vat_rate}%</td>
                  <td className={`${tdClass} data whitespace-nowrap text-muted`}>{p.income_account ?? ""}</td>
                  <td className={tdClass}>
                    <span className="flex items-center justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => { setEditing(p); setShowForm(false); }}>Edit</Button>
                      <ConfirmButton
                        prompt={`Delete ${p.name}?`}
                        detail={`This removes ${p.name} from the catalogue.`}
                        onConfirm={() => remove(p.id)}
                        size="sm"
                        title="Delete"
                      >
                        <Trash size={14} />
                      </ConfirmButton>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function ProductForm({
  initial,
  accounts,
  onSave,
  onCancel,
}: {
  initial: Product | null;
  accounts: Account[];
  onSave: () => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState(() => ({
    kind: (initial?.kind ?? "service") as ProductKind,
    sku: initial?.sku ?? "",
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    price: initial ? (initial.price_cents / 100).toFixed(2) : "0.00",
    currency: initial?.currency ?? "EUR",
    vat_rate: String(initial?.vat_rate ?? 21),
    unit: initial?.unit ?? "unit",
    income_account: initial?.income_account ?? "",
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function update<K extends keyof typeof form>(key: K, value: typeof form[K]) {
    setForm({ ...form, [key]: value });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) { setError("Name is required"); return; }
    setSaving(true);
    setError(null);
    const payload = {
      ...form,
      sku: form.sku || null,
      description: form.description || null,
      income_account: form.income_account || null,
      price_cents: Math.round(parseFloat(form.price || "0") * 100),
      vat_rate: parseFloat(form.vat_rate || "0"),
    };
    const url = initial ? `/api/products/${initial.id}` : "/api/products";
    const method = initial ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Failed to save");
      return;
    }
    onSave();
  }

  return (
    <form onSubmit={submit}>
      <ModalBody>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name *" className="col-span-2">
            <Input autoFocus value={form.name} onChange={(e) => update("name", e.target.value)} required />
          </Field>
          <Field label="Type">
            <Select value={form.kind} onChange={(e) => update("kind", e.target.value as ProductKind)}>
              <option value="service">Service</option>
              <option value="good">Good</option>
            </Select>
          </Field>
          <Field label="SKU">
            <Input value={form.sku} onChange={(e) => update("sku", e.target.value)} className="data" />
          </Field>
          <Field label="Description" className="col-span-2">
            <Textarea value={form.description} onChange={(e) => update("description", e.target.value)} className="h-16 resize-y" />
          </Field>
          <Field label="Unit price">
            <Input type="number" step="0.01" value={form.price} onChange={(e) => update("price", e.target.value)} />
          </Field>
          <Field label="Currency">
            <Select value={form.currency} onChange={(e) => update("currency", e.target.value)}>
              {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="VAT rate (%)">
            <Input type="number" step="0.1" value={form.vat_rate} onChange={(e) => update("vat_rate", e.target.value)} />
          </Field>
          <Field label="Unit">
            <Select value={form.unit} onChange={(e) => update("unit", e.target.value)}>
              {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
            </Select>
          </Field>
          <Field label="Income account (RGS)" className="col-span-2">
            <Select value={form.income_account} onChange={(e) => update("income_account", e.target.value)}>
              <option value="">(none)</option>
              {accounts.map((a) => (
                <option key={a.rgs_code} value={a.rgs_code}>{a.rgs_code} — {a.omskort}</option>
              ))}
            </Select>
          </Field>
        </div>
        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
      </ModalBody>
      <ModalFooter>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Saving…" : initial ? "Save changes" : "Create"}
        </Button>
      </ModalFooter>
    </form>
  );
}

function formatMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(cents / 100);
}

