import { useEffect, useState } from "react";
import { openInDashboard } from "@clawnify/app/client";
import { CaretRight, DownloadSimple, Eye, Palette, Plus, Trash, X } from "@phosphor-icons/react";
import { ConfirmButton, notify } from "../notice";
import { refused } from "../refusal";
import { Link, navigate } from "../router";
import {
  Badge, Button, Card, Empty, Field, Input, PageSkeleton, Select, Skeleton, Textarea, Toolbar, Tooltip,
  buttonClass, cellFieldClass, thClass,
} from "../ui";
import { STATUS_LABEL, STATUS_TONE, TYPE_LABEL } from "./invoices";

type InvoiceStatus = "draft" | "issued" | "sent" | "paid" | "cancelled";
type InvoiceType = "invoice" | "credit_note" | "quote";

interface InvoiceLine {
  id: number;
  invoice_id: number;
  position: number;
  product_id: number | null;
  description: string;
  quantity: number;
  unit: string;
  unit_price_cents: number;
  vat_rate: number;
  account_code: string | null;
  subtotal_cents: number;
  vat_cents: number;
  total_cents: number;
}

interface Invoice {
  id: number;
  number: string | null;
  type: InvoiceType;
  status: InvoiceStatus;
  party_id: number;
  issue_date: string | null;
  due_date: string | null;
  currency: string;
  subtotal_cents: number;
  vat_cents: number;
  total_cents: number;
  reverse_charge: number;
  reference: string | null;
  notes: string | null;
  lines: InvoiceLine[];
}

interface Party {
  id: number;
  name: string;
  country: string;
  vat_number: string | null;
  currency: string;
}

interface Product {
  id: number;
  name: string;
  price_cents: number;
  vat_rate: number;
  unit: string;
  income_account: string | null;
  currency: string;
}

interface Account {
  rgs_code: string;
  omskort: string;
  bw: "B" | "W";
}

interface Company {
  name: string;
  country: string;
  vat_number: string | null;
}

export function InvoiceEditorPage({ id }: { id: number }) {
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [party, setParty] = useState<Party | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [designer, setDesigner] = useState<{ id: string; slug: string; name: string } | null>(null);
  const [openingDesigner, setOpeningDesigner] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    const res = await fetch(`/api/invoices/${id}`);
    if (!res.ok) {
      setError("Invoice not found");
      return;
    }
    const inv: Invoice = await res.json();
    setInvoice(inv);
    const partyRes = await fetch(`/api/parties/${inv.party_id}`);
    if (partyRes.ok) setParty(await partyRes.json());
  }

  useEffect(() => {
    reload();
    fetch("/api/company").then((r) => r.json()).then(setCompany);
    fetch("/api/products?active=true").then((r) => r.json()).then(setProducts);
    fetch("/api/accounts").then((r) => r.json()).then((a: Account[]) => setAccounts(a.filter((x) => x.bw === "W")));
    fetch("/api/invoice-designer")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: {
        designer: { id: string; slug: string; name: string } | null;
        defaultDesign?: { designId: string } | null;
      } | null) => {
        const found = d?.designer ?? null;
        setDesigner(found);
        const sp = new URLSearchParams(window.location.search);
        const returnedDesignId = sp.get("invoice_design_id");
        if (returnedDesignId && found) {
          const setAsDefault = !d?.defaultDesign;
          void fetch(`/api/invoices/${id}/design`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              designerAppId: found.id,
              designerSlug: found.slug,
              designId: returnedDesignId,
              setAsDefault,
            }),
          }).then(() => {
            notify(
              setAsDefault
                ? "Invoice design saved as default template for future invoices."
                : "Invoice design linked.",
            );
            sp.delete("invoice_design_id");
            const qs = sp.toString();
            window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
          });
        }
      })
      .catch(() => {});
  }, [id]);

  if (error) return (
    <>
      <Toolbar title={<Crumb>Invoice</Crumb>} />
      <Empty title={error} action={<Link to="/invoices" className={buttonClass()}>Back to invoices</Link>} />
    </>
  );
  if (!invoice) return (
    <>
      <Toolbar title={<Crumb>Invoice</Crumb>} />
      <PageSkeleton />
    </>
  );

  const editable = invoice.status === "draft";

  async function patchInvoice(body: Partial<Invoice>) {
    const res = await fetch(`/api/invoices/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) reload();
  }

  async function addBlankLine() {
    await fetch(`/api/invoices/${id}/lines`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: "", quantity: 1, unit_price_cents: 0, vat_rate: 21 }),
    });
    reload();
  }

  async function addLineFromProduct(productId: number) {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    await fetch(`/api/invoices/${id}/lines`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product_id: product.id,
        description: product.name,
        quantity: 1,
        unit: product.unit,
        unit_price_cents: product.price_cents,
        vat_rate: product.vat_rate,
        account_code: product.income_account,
      }),
    });
    reload();
  }

  async function patchLine(lineId: number, body: Partial<InvoiceLine>) {
    await fetch(`/api/lines/${lineId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    reload();
  }

  async function removeLine(lineId: number) {
    const res = await fetch(`/api/lines/${lineId}`, { method: "DELETE" });
    if (await refused(res)) return;
    reload();
  }

  async function issue() {
    if (invoice!.lines.length === 0) {
      notify("Add at least one line before issuing.");
      return;
    }
    const res = await fetch(`/api/invoices/${id}/issue`, { method: "POST" });
    if (await refused(res)) return;
    reload();
  }

  async function setStatus(status: InvoiceStatus) {
    const res = await fetch(`/api/invoices/${id}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (await refused(res)) return;
    reload();
  }

  async function remove() {
    const res = await fetch(`/api/invoices/${id}`, { method: "DELETE" });
    if (await refused(res)) return;
    navigate("/invoices");
  }

  const title = invoice.number ?? `Draft invoice #${invoice.id}`;

  return (
    <>
      <Toolbar
        title={<Crumb>{title}</Crumb>}
        subtitle={<><Badge tone={STATUS_TONE[invoice.status]}>{STATUS_LABEL[invoice.status]}</Badge><span>{TYPE_LABEL[invoice.type]}</span></>}
      />

      <div className="mx-auto max-w-5xl space-y-6 p-6">
        <div className="flex flex-wrap items-center gap-2">
          {invoice.status === "draft" && (
            <Button variant="primary" onClick={issue}>Issue invoice</Button>
          )}
          {invoice.status === "issued" && (
            <>
              <Button variant="primary" onClick={() => setStatus("sent")}>Mark sent</Button>
              <Button onClick={() => setStatus("paid")}>Mark paid</Button>
            </>
          )}
          {invoice.status === "sent" && (
            <Button variant="primary" onClick={() => setStatus("paid")}>Mark paid</Button>
          )}
          <a href={`/api/invoices/${invoice.id}/preview`} target="_blank" rel="noopener noreferrer" className={buttonClass()}>
            <Eye size={16} />
            Preview
          </a>
          <a href={`/api/invoices/${invoice.id}/pdf`} className={buttonClass()}>
            <DownloadSimple size={16} />
            Download PDF
          </a>
          {designer && (
            <Button
              disabled={openingDesigner}
              onClick={async () => {
                setOpeningDesigner(true);
                try {
                  const res = await fetch(`/api/invoices/${invoice.id}/open-designer`, { method: "POST" });
                  if (!res.ok) {
                    notify("Could not open invoice designer.");
                    return;
                  }
                  const data = (await res.json()) as {
                    slug: string;
                    designId: string | null;
                    selfSlug: string | null;
                  };
                  const qs = new URLSearchParams({
                    invoice_id: String(invoice.id),
                    return_path: `/invoices/${invoice.id}`,
                  });
                  if (data.selfSlug) qs.set("origin", data.selfSlug);
                  if (data.designId) qs.set("design", data.designId);
                  openInDashboard({ kind: "app", slug: data.slug, path: `/?${qs.toString()}` });
                } finally {
                  setOpeningDesigner(false);
                }
              }}
            >
              <Palette size={16} />
              {openingDesigner ? "Opening…" : "Customize design"}
            </Button>
          )}
          {invoice.type !== "quote" && (
            <Tooltip label="Peppol BIS Billing 3.0 UBL XML">
              <a href={`/api/invoices/${invoice.id}/ubl`} className={buttonClass()}>
                <DownloadSimple size={16} />
                Download UBL
              </a>
            </Tooltip>
          )}
          {invoice.status !== "cancelled" && invoice.status !== "paid" && invoice.status !== "draft" && (
            <Button variant="ghost" onClick={() => setStatus("cancelled")}>Cancel invoice</Button>
          )}
          {invoice.status === "draft" && (
            <span className="ml-auto">
              <ConfirmButton
                prompt={`Delete draft invoice #${invoice.id}?`}
                detail={`This deletes the draft${party ? ` to ${party.name}` : ""} and its ${invoice.lines.length} ${invoice.lines.length === 1 ? "line" : "lines"}.`}
                onConfirm={remove}
                variant="danger"
              >
                <Trash size={16} />
                Delete
              </ConfirmButton>
            </span>
          )}
        </div>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Card className="p-4">
            <p className="section-label mb-1">From</p>
            {company ? (
              <>
                <p className="font-medium">{company.name}</p>
                <p className="text-sm text-muted">{company.country}{company.vat_number ? ` · ${company.vat_number}` : ""}</p>
              </>
            ) : <Skeleton className="mt-2 h-3 w-40" />}
          </Card>
          <Card className="p-4">
            <p className="section-label mb-1">To</p>
            {party ? (
              <>
                <p className="font-medium">{party.name}</p>
                <p className="text-sm text-muted">{party.country}{party.vat_number ? ` · ${party.vat_number}` : ""}</p>
              </>
            ) : <Skeleton className="mt-2 h-3 w-40" />}
          </Card>
        </section>

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Issue date">
            <Input
              type="date"
              value={invoice.issue_date ?? ""}
              disabled={!editable}
              onChange={(e) => setInvoice({ ...invoice, issue_date: e.target.value })}
              onBlur={(e) => patchInvoice({ issue_date: e.target.value || null } as Partial<Invoice>)}
            />
          </Field>
          <Field label="Due date">
            <Input
              type="date"
              value={invoice.due_date ?? ""}
              disabled={!editable}
              onChange={(e) => setInvoice({ ...invoice, due_date: e.target.value })}
              onBlur={(e) => patchInvoice({ due_date: e.target.value || null } as Partial<Invoice>)}
            />
          </Field>
          <Field label="Reference">
            <Input
              value={invoice.reference ?? ""}
              disabled={!editable}
              onChange={(e) => setInvoice({ ...invoice, reference: e.target.value })}
              onBlur={(e) => patchInvoice({ reference: e.target.value || null } as Partial<Invoice>)}
              placeholder="PO-1234"
            />
          </Field>
        </section>

        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-6 py-3">
            <h2 className="card-title flex-1">
              Lines <span className="data ml-1 text-[0.8125rem] font-normal text-muted">{invoice.lines.length}</span>
            </h2>
            {editable && products.length > 0 && (
              <Select
                view
                aria-label="Add a line from a product"
                className="max-w-full"
                onChange={(e) => { if (e.target.value) { addLineFromProduct(Number(e.target.value)); e.target.value = ""; } }}
              >
                <option value="">Add from product…</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} — {formatMoney(p.price_cents, p.currency)}</option>
                ))}
              </Select>
            )}
            {editable && (
              <Button onClick={addBlankLine}><Plus size={16} />Blank line</Button>
            )}
          </div>
          {invoice.lines.length === 0 ? (
            <Empty
              title="No lines yet"
              hint={editable ? "Add a line from a product, or a blank line to type in." : undefined}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] border-collapse">
                <thead>
                  <tr className="border-b border-rule">
                    <th className={`${thClass} w-7/12`}>Description</th>
                    <th className={`${thClass} text-right`}>Qty</th>
                    <th className={`${thClass} text-right`}>Price</th>
                    <th className={`${thClass} text-right`}>VAT %</th>
                    <th className={`${thClass} text-right`}>Total</th>
                    <th className={thClass}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.lines.map((line) => (
                    <LineRow
                      key={line.id}
                      line={line}
                      currency={invoice.currency}
                      accounts={accounts}
                      editable={editable}
                      onPatch={(body) => patchLine(line.id, body)}
                      onDelete={() => removeLine(line.id)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="border-t border-border px-6 py-4">
            <div className="ml-auto w-full max-w-72 space-y-1 text-sm">
              <Row label="Subtotal" value={formatMoney(invoice.subtotal_cents, invoice.currency)} />
              <Row label="VAT" value={formatMoney(invoice.vat_cents, invoice.currency)} />
              <Row label="Total" value={formatMoney(invoice.total_cents, invoice.currency)} bold />
              {invoice.reverse_charge ? (
                <p className="pt-2 text-xs text-warning">
                  Reverse charge applies — VAT to be accounted for by recipient (Art. 196 EU VAT Directive).
                </p>
              ) : null}
            </div>
          </div>
        </Card>

        <Field label="Notes">
          <Textarea
            value={invoice.notes ?? ""}
            disabled={!editable}
            onChange={(e) => setInvoice({ ...invoice, notes: e.target.value })}
            onBlur={(e) => patchInvoice({ notes: e.target.value || null } as Partial<Invoice>)}
            className="h-20 resize-y"
          />
        </Field>
      </div>
    </>
  );
}

/** Invoices › this invoice: the way back rides in the title. */
function Crumb({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <Link to="/invoices" className="font-medium text-muted hover:text-foreground">Invoices</Link>
      <CaretRight size={12} className="shrink-0 text-faint" aria-hidden="true" />
      <span className="truncate">{children}</span>
    </span>
  );
}

function LineRow({
  line,
  currency,
  accounts,
  editable,
  onPatch,
  onDelete,
}: {
  line: InvoiceLine;
  currency: string;
  accounts: Account[];
  editable: boolean;
  onPatch: (body: Partial<InvoiceLine>) => void;
  onDelete: () => void;
}) {
  const [local, setLocal] = useState(line);
  useEffect(() => setLocal(line), [line]);
  const reverseCharge = line.subtotal_cents > 0 && line.vat_cents === 0 && line.vat_rate > 0;

  return (
    <tr className="border-b border-rule last:border-b-0">
      <td className="py-1 pl-4.5 pr-1.5 align-top">
        <input
          aria-label="Description"
          value={local.description}
          disabled={!editable}
          onChange={(e) => setLocal({ ...local, description: e.target.value })}
          onBlur={() => local.description !== line.description && onPatch({ description: local.description })}
          className={`h-7 ${cellFieldClass}`}
        />
        {editable && (
          <select
            aria-label="Account"
            value={local.account_code ?? ""}
            onChange={(e) => { const v = e.target.value || null; setLocal({ ...local, account_code: v }); onPatch({ account_code: v }); }}
            className={`mt-0.5 h-6 ${cellFieldClass} text-xs text-muted`}
          >
            <option value="">no account</option>
            {accounts.map((a) => (
              <option key={a.rgs_code} value={a.rgs_code}>{a.rgs_code} — {a.omskort}</option>
            ))}
          </select>
        )}
      </td>
      <td className="px-1.5 py-1 align-top text-right">
        <input
          aria-label="Quantity"
          type="number"
          step="0.01"
          value={local.quantity}
          disabled={!editable}
          onChange={(e) => setLocal({ ...local, quantity: Number(e.target.value) })}
          onBlur={() => local.quantity !== line.quantity && onPatch({ quantity: local.quantity })}
          className={`h-7 ${cellFieldClass} data w-16 text-right`}
        />
      </td>
      <td className="px-1.5 py-1 align-top text-right">
        <input
          aria-label="Price"
          type="number"
          step="0.01"
          value={(local.unit_price_cents / 100).toFixed(2)}
          disabled={!editable}
          onChange={(e) => setLocal({ ...local, unit_price_cents: Math.round(Number(e.target.value) * 100) })}
          onBlur={() => local.unit_price_cents !== line.unit_price_cents && onPatch({ unit_price_cents: local.unit_price_cents })}
          className={`h-7 ${cellFieldClass} data w-24 text-right`}
        />
      </td>
      <td className="px-1.5 py-1 align-top text-right">
        <input
          aria-label="VAT %"
          type="number"
          step="0.1"
          value={local.vat_rate}
          disabled={!editable}
          onChange={(e) => setLocal({ ...local, vat_rate: Number(e.target.value) })}
          onBlur={() => local.vat_rate !== line.vat_rate && onPatch({ vat_rate: local.vat_rate })}
          className={`h-7 ${cellFieldClass} data w-16 text-right`}
        />
        {reverseCharge && <div className="mt-0.5 pr-1.5 text-xs text-warning">Reverse charge</div>}
      </td>
      <td className="data h-9 whitespace-nowrap px-3 py-1 align-top text-right text-[0.8125rem] font-medium leading-7">
        {formatMoney(line.total_cents, currency)}
      </td>
      <td className="py-1 pl-1 pr-4 align-top text-right">
        {editable && (
          <Button variant="ghost" size="sm" title="Remove line" onClick={onDelete} className="mt-0.5">
            <X size={14} />
          </Button>
        )}
      </td>
    </tr>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "mt-1 border-t border-border pt-2 font-semibold text-foreground" : "text-muted"}`}>
      <span>{label}</span>
      <span className="data">{value}</span>
    </div>
  );
}

function formatMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(cents / 100);
}

