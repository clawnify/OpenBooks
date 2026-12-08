import { useEffect, useState } from "react";
import { Plus, Trash } from "@phosphor-icons/react";
import { ConfirmButton } from "../notice";
import { refused } from "../refusal";
import { Link, navigate } from "../router";
import {
  Badge, Button, Callout, Chip, Empty, Field, Input, Modal, ModalBody, ModalFooter, Select, SkeletonRows, Toolbar,
  tdClass, thClass, type Tone,
} from "../ui";

type InvoiceStatus = "draft" | "issued" | "sent" | "paid" | "cancelled";
type InvoiceType = "invoice" | "credit_note" | "quote";

interface InvoiceRow {
  id: number;
  number: string | null;
  type: InvoiceType;
  status: InvoiceStatus;
  party_id: number;
  party_name: string;
  party_country: string;
  issue_date: string | null;
  due_date: string | null;
  currency: string;
  total_cents: number;
  reverse_charge: number;
  reference: string | null;
}

interface Party {
  id: number;
  name: string;
  country: string;
  currency: string;
}

export const STATUS_TONE: Record<InvoiceStatus, Tone> = {
  draft: "neutral",
  issued: "info",
  sent: "info",
  paid: "success",
  cancelled: "danger",
};

export const STATUS_LABEL: Record<InvoiceStatus, string> = {
  draft: "Draft",
  issued: "Issued",
  sent: "Sent",
  paid: "Paid",
  cancelled: "Cancelled",
};

export const TYPE_LABEL: Record<InvoiceType, string> = {
  invoice: "Invoice",
  credit_note: "Credit note",
  quote: "Quote",
};

export function InvoicesPage() {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [parties, setParties] = useState<Party[]>([]);
  const [partiesLoaded, setPartiesLoaded] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [statusFilter, setStatusFilter] = useState<InvoiceStatus | "">("");
  const [typeFilter, setTypeFilter] = useState<InvoiceType | "">("");

  async function load() {
    const params = new URLSearchParams();
    if (statusFilter) params.set("status", statusFilter);
    if (typeFilter) params.set("type", typeFilter);
    const res = await fetch(`/api/invoices?${params}`);
    setInvoices(await res.json());
    setLoaded(true);
  }

  async function loadParties() {
    const res = await fetch("/api/parties?kind=customer");
    setParties(await res.json());
    setPartiesLoaded(true);
  }

  useEffect(() => { loadParties(); }, []);
  useEffect(() => { load(); }, [statusFilter, typeFilter]);

  async function issue(id: number) {
    await fetch(`/api/invoices/${id}/issue`, { method: "POST" });
    load();
  }

  async function setStatus(id: number, status: InvoiceStatus) {
    await fetch(`/api/invoices/${id}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    load();
  }

  async function remove(id: number) {
    const res = await fetch(`/api/invoices/${id}`, { method: "DELETE" });
    if (await refused(res)) return;
    load();
  }

  const filtered = statusFilter !== "" || typeFilter !== "";
  const noCustomers = partiesLoaded && parties.length === 0;

  return (
    <>
      <Toolbar
        title="Invoices"
        subtitle={loaded ? <span className="data">{invoices.length} {invoices.length === 1 ? "invoice" : "invoices"}</span> : null}
      >
        <Select view aria-label="Type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as InvoiceType | "")}>
          <option value="">All types</option>
          <option value="invoice">Invoice</option>
          <option value="credit_note">Credit note</option>
          <option value="quote">Quote</option>
        </Select>
        <Select view aria-label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as InvoiceStatus | "")}>
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="issued">Issued</option>
          <option value="sent">Sent</option>
          <option value="paid">Paid</option>
          <option value="cancelled">Cancelled</option>
        </Select>
        <Button variant="primary" onClick={() => setShowNew(true)} disabled={parties.length === 0}>
          <Plus size={16} />
          Create draft
        </Button>
      </Toolbar>

      <Modal open={showNew} onClose={() => setShowNew(false)} title="Create draft invoice">
        <NewDraftForm
          parties={parties}
          onCancel={() => setShowNew(false)}
          onCreated={() => { setShowNew(false); load(); }}
        />
      </Modal>

      {noCustomers && (
        <div className="px-6 pt-4">
          <Callout>
            No customers yet. <Link to="/customers" className="link">Add one</Link> before creating an invoice.
          </Callout>
        </div>
      )}

      {loaded && invoices.length === 0 ? (
        filtered ? (
          <Empty
            title="No invoices match these filters"
            hint={[typeFilter && TYPE_LABEL[typeFilter], statusFilter && STATUS_LABEL[statusFilter]].filter(Boolean).join(" · ")}
            action={<Button onClick={() => { setStatusFilter(""); setTypeFilter(""); }}>Clear filters</Button>}
          />
        ) : (
          <Empty
            title="No invoices yet"
            hint="A draft takes its lines, then gets its number when you issue it."
            action={parties.length > 0 ? <Button variant="primary" onClick={() => setShowNew(true)}><Plus size={16} />Create draft</Button> : null}
          />
        )
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[46rem] border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className={thClass}>Number</th>
                <th className={thClass}>Customer</th>
                <th className={thClass}>Status</th>
                <th className={thClass}>Issued</th>
                <th className={thClass}>Reference</th>
                <th className={`${thClass} text-right`}>Total</th>
                <th className={thClass}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {!loaded ? <SkeletonRows columns={7} rows={3} /> : invoices.map((inv) => (
                <tr key={inv.id} className="border-b border-rule transition-colors hover:bg-sunken">
                  <td className={`${tdClass} whitespace-nowrap`}>
                    <Link to={`/invoices/${inv.id}`} className="data font-medium hover:underline">
                      {inv.number ?? <span className="font-normal text-muted">Draft #{inv.id}</span>}
                    </Link>
                  </td>
                  <td className={tdClass}>
                    <span className="flex min-w-0 items-center gap-2">
                      <Link to={`/invoices/${inv.id}`} className="truncate hover:underline">{inv.party_name}</Link>
                      <span className="shrink-0 text-muted">{inv.party_country}</span>
                      {inv.type !== "invoice" && <Chip>{TYPE_LABEL[inv.type]}</Chip>}
                      {inv.reverse_charge ? <Chip>Reverse charge</Chip> : null}
                    </span>
                  </td>
                  <td className={tdClass}><Badge tone={STATUS_TONE[inv.status]}>{STATUS_LABEL[inv.status]}</Badge></td>
                  <td className={`${tdClass} data whitespace-nowrap text-muted`}>{inv.issue_date ?? ""}</td>
                  <td className={`${tdClass} whitespace-nowrap text-muted`}>{inv.reference ?? ""}</td>
                  <td className={`${tdClass} data whitespace-nowrap text-right font-medium`}>
                    {formatMoney(inv.total_cents, inv.currency)}
                  </td>
                  <td className={tdClass}>
                    <span className="flex items-center justify-end gap-1">
                      {inv.status === "draft" && (
                        <Button size="sm" onClick={() => issue(inv.id)}>Issue</Button>
                      )}
                      {inv.status === "issued" && (
                        <Button size="sm" onClick={() => setStatus(inv.id, "paid")}>Mark paid</Button>
                      )}
                      {inv.status === "draft" && (
                        <ConfirmButton
                          prompt={`Delete draft #${inv.id}?`}
                          detail={`This deletes the draft to ${inv.party_name} and its lines.`}
                          onConfirm={() => remove(inv.id)}
                          size="sm"
                          title="Delete draft"
                        >
                          <Trash size={14} />
                        </ConfirmButton>
                      )}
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

function NewDraftForm({
  parties,
  onCancel,
  onCreated,
}: {
  parties: Party[];
  onCancel: () => void;
  onCreated: () => void;
}) {
  const [partyId, setPartyId] = useState(String(parties[0]?.id ?? ""));
  const [type, setType] = useState<InvoiceType>("invoice");
  const [reference, setReference] = useState("");
  const [saving, setSaving] = useState(false);
  const selectedParty = parties.find((p) => String(p.id) === partyId);
  const currency = selectedParty?.currency ?? "EUR";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!partyId) return;
    setSaving(true);
    const res = await fetch("/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type,
        party_id: Number(partyId),
        currency,
        reference: reference || null,
      }),
    });
    setSaving(false);
    const created = await res.json();
    if (created?.id) {
      navigate(`/invoices/${created.id}`);
    } else {
      onCreated();
    }
  }

  return (
    <form onSubmit={submit}>
      <ModalBody>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Customer" className="col-span-2">
            <Select autoFocus value={partyId} onChange={(e) => setPartyId(e.target.value)}>
              {parties.map((p) => (
                <option key={p.id} value={p.id}>{p.name} · {p.country}</option>
              ))}
            </Select>
          </Field>
          <Field label="Type">
            <Select value={type} onChange={(e) => setType(e.target.value as InvoiceType)}>
              <option value="invoice">Invoice</option>
              <option value="credit_note">Credit note</option>
              <option value="quote">Quote</option>
            </Select>
          </Field>
          <Field label="Reference (optional)">
            <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="PO-1234" />
          </Field>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Creating…" : "Create draft"}
        </Button>
      </ModalFooter>
    </form>
  );
}

function formatMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(cents / 100);
}

