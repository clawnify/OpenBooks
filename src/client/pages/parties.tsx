import { useEffect, useState } from "react";
import { Plus, Trash } from "@phosphor-icons/react";
import { ConfirmButton } from "../notice";
import {
  Button, Chip, Empty, Field, Input, Modal, ModalBody, ModalFooter, SearchInput, Select, SkeletonRows, Toolbar,
  tdClass, thClass,
} from "../ui";

type PartyKind = "customer" | "supplier" | "both";

interface Party {
  id: number;
  kind: PartyKind;
  name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  vat_number: string | null;
  chamber_number: string | null;
  country: string;
  address_line1: string | null;
  postal_code: string | null;
  city: string | null;
  currency: string;
  iban: string | null;
}

const COUNTRIES = ["NL", "BE", "DE", "FR", "IT", "ES", "PT", "AT", "DK", "SE", "FI", "IE", "PL", "GB"];
const CURRENCIES = ["EUR", "USD", "GBP", "CHF", "SEK", "DKK", "NOK", "PLN"];

export function PartiesPage({ kind }: { kind: "customer" | "supplier" }) {
  const [parties, setParties] = useState<Party[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Party | null>(null);
  const [q, setQ] = useState("");

  async function load() {
    const params = new URLSearchParams({ kind });
    if (q) params.set("q", q);
    const res = await fetch(`/api/parties?${params}`);
    setParties(await res.json());
    setLoaded(true);
  }

  useEffect(() => { load(); }, [kind, q]);

  async function remove(id: number) {
    await fetch(`/api/parties/${id}`, { method: "DELETE" });
    load();
  }

  const heading = kind === "customer" ? "Customers" : "Suppliers";
  const addLabel = kind === "customer" ? "Add customer" : "Add supplier";
  const close = () => { setShowForm(false); setEditing(null); };

  return (
    <>
      <Toolbar
        title={heading}
        subtitle={loaded ? <span className="data">{parties.length} {parties.length === 1 ? "party" : "parties"}</span> : null}
      >
        <SearchInput value={q} onChange={setQ} placeholder="Search by name, email, VAT…" />
        <Button variant="primary" onClick={() => { setEditing(null); setShowForm(true); }}>
          <Plus size={16} />
          {addLabel}
        </Button>
      </Toolbar>

      <Modal open={showForm || editing !== null} onClose={close} title={editing ? `Edit ${editing.name}` : addLabel} wide>
        <PartyForm key={editing?.id ?? "new"} kind={kind} initial={editing} onSave={() => { close(); load(); }} onCancel={close} />
      </Modal>

      {loaded && parties.length === 0 ? (
        q ? (
          <Empty
            title={`No ${kind === "customer" ? "customers" : "suppliers"} match “${q}”`}
            action={<Button onClick={() => setQ("")}>Clear search</Button>}
          />
        ) : (
          <Empty
            title={`No ${kind === "customer" ? "customers" : "suppliers"} yet`}
            hint={kind === "customer" ? "People and businesses you invoice." : "Vendors who invoice you."}
            action={<Button variant="primary" onClick={() => setShowForm(true)}><Plus size={16} />{addLabel}</Button>}
          />
        )
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className={thClass}>Name</th>
                <th className={thClass}>Email</th>
                <th className={thClass}>VAT number</th>
                <th className={thClass}>Location</th>
                <th className={thClass}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {!loaded ? <SkeletonRows columns={5} rows={4} /> : parties.map((p) => (
                <tr key={p.id} className="border-b border-rule transition-colors hover:bg-sunken">
                  <td className={tdClass}>
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-medium">{p.name}</span>
                      {p.kind === "both" && <Chip>Customer + supplier</Chip>}
                    </span>
                  </td>
                  <td className={`${tdClass} text-muted`}>{p.email ?? ""}</td>
                  <td className={`${tdClass} data whitespace-nowrap text-muted`}>{p.vat_number ?? ""}</td>
                  <td className={`${tdClass} whitespace-nowrap text-muted`}>{p.city ? `${p.city}, ${p.country}` : p.country}</td>
                  <td className={tdClass}>
                    <span className="flex items-center justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => { setEditing(p); setShowForm(false); }}>Edit</Button>
                      <ConfirmButton
                        prompt={`Delete ${p.name}?`}
                        detail={`This removes ${p.name} from your ${kind === "customer" ? "customers" : "suppliers"}.`}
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

function PartyForm({
  kind,
  initial,
  onSave,
  onCancel,
}: {
  kind: "customer" | "supplier";
  initial: Party | null;
  onSave: () => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState(() => ({
    kind: (initial?.kind ?? kind) as PartyKind,
    name: initial?.name ?? "",
    contact_name: initial?.contact_name ?? "",
    email: initial?.email ?? "",
    phone: initial?.phone ?? "",
    vat_number: initial?.vat_number ?? "",
    chamber_number: initial?.chamber_number ?? "",
    country: initial?.country ?? "NL",
    address_line1: initial?.address_line1 ?? "",
    postal_code: initial?.postal_code ?? "",
    city: initial?.city ?? "",
    currency: initial?.currency ?? "EUR",
    iban: initial?.iban ?? "",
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
    const url = initial ? `/api/parties/${initial.id}` : "/api/parties";
    const method = initial ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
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
            <Select value={form.kind} onChange={(e) => update("kind", e.target.value as PartyKind)}>
              <option value="customer">Customer</option>
              <option value="supplier">Supplier</option>
              <option value="both">Both</option>
            </Select>
          </Field>
          <Field label="Contact name">
            <Input value={form.contact_name} onChange={(e) => update("contact_name", e.target.value)} />
          </Field>
          <Field label="Email">
            <Input type="email" value={form.email} onChange={(e) => update("email", e.target.value)} />
          </Field>
          <Field label="Phone">
            <Input value={form.phone} onChange={(e) => update("phone", e.target.value)} />
          </Field>
          <Field label="VAT number">
            <Input value={form.vat_number} onChange={(e) => update("vat_number", e.target.value)} className="data" placeholder="NL123456789B01" />
          </Field>
          <Field label="Chamber / KVK">
            <Input value={form.chamber_number} onChange={(e) => update("chamber_number", e.target.value)} className="data" />
          </Field>
          <Field label="Address" className="col-span-2">
            <Input value={form.address_line1} onChange={(e) => update("address_line1", e.target.value)} />
          </Field>
          <Field label="Postal code">
            <Input value={form.postal_code} onChange={(e) => update("postal_code", e.target.value)} />
          </Field>
          <Field label="City">
            <Input value={form.city} onChange={(e) => update("city", e.target.value)} />
          </Field>
          <Field label="Country">
            <Select value={form.country} onChange={(e) => update("country", e.target.value)}>
              {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="Currency">
            <Select value={form.currency} onChange={(e) => update("currency", e.target.value)}>
              {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="IBAN" className="col-span-2">
            <Input value={form.iban} onChange={(e) => update("iban", e.target.value)} className="data" />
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
