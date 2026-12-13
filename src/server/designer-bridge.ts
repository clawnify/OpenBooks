// Invoice design handoff to OpenInvoice (any workspace app declaring
// "invoice-design" in clawnify.json `app.provides`). Uses the same platform
// directory + app-proxy contract as OpenVideo <-> OpenMotion:
//   - GET  https://provision.clawnify.com/v1/apps/directory
//   - POST https://provision.clawnify.com/v1/apps/:appId/proxy/api/designs
//   - POST https://provision.clawnify.com/v1/apps/:appId/proxy/api/render/html
// Falls back seamlessly to OpenBooks' built-in renderInvoiceHTML whenever no
// designer app is installed or reachable.

import { get, run } from "./db";
import type { Company } from "./domain/company";
import type { Invoice, InvoiceLine } from "./domain/invoices";
import type { Party } from "./domain/parties";

export const CAPABILITY = "invoice-design";
export const DESIGN_ID_RE = /^[A-Za-z0-9_-]{4,120}$/;

export function isValidDesignId(id: string | undefined | null): id is string {
  return typeof id === "string" && DESIGN_ID_RE.test(id);
}

/** Verify that a caller-supplied app id is a live invoice-design app in this workspace. */
export async function resolveInvoiceDesignerById(
  env: DesignerEnv,
  selfOrigin: string,
  appId: string,
): Promise<DesignerAppInfo | null> {
  const all = await listDirectory(env);
  const match = all.find(
    (a) =>
      a.id === appId &&
      a.url !== selfOrigin &&
      Array.isArray(a.provides) &&
      a.provides.includes(CAPABILITY),
  );
  return match ? { id: match.id, slug: match.slug, name: match.name } : null;
}

export interface DesignerEnv {
  CLAWNIFY_TOKEN?: string;
  /** Off-platform only: local stand-in for https://provision.clawnify.com. */
  CLAWNIFY_API_URL?: string;
}

export interface DesignerAppInfo {
  id: string;
  slug: string;
  name: string;
}

interface DirectoryApp extends DesignerAppInfo {
  url: string;
  provides?: string[];
}

export interface InvoiceDesignLink {
  designerAppId: string;
  designerSlug: string;
  designId: string;
}

function platformBase(env: DesignerEnv): string {
  return (env.CLAWNIFY_API_URL || "https://provision.clawnify.com").replace(/\/+$/, "");
}

async function listDirectory(env: DesignerEnv): Promise<DirectoryApp[]> {
  if (!env.CLAWNIFY_TOKEN) return [];
  try {
    const res = await fetch(`${platformBase(env)}/v1/apps/directory`, {
      headers: { Authorization: `Bearer ${env.CLAWNIFY_TOKEN}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { apps?: DirectoryApp[] };
    return data.apps ?? [];
  } catch {
    return [];
  }
}

export async function discoverInvoiceDesigner(
  env: DesignerEnv,
  selfOrigin: string,
): Promise<{ designer: DesignerAppInfo | null; selfSlug: string | null }> {
  const all = await listDirectory(env);
  const match = all.find(
    (a) => a.url !== selfOrigin && Array.isArray(a.provides) && a.provides.includes(CAPABILITY),
  );
  const selfSlug = all.find((a) => a.url === selfOrigin)?.slug ?? null;
  return {
    designer: match ? { id: match.id, slug: match.slug, name: match.name } : null,
    selfSlug,
  };
}

export function mapOpenBooksToDesignerPayload(
  company: Company,
  party: Party,
  invoice: Invoice,
  lines: InvoiceLine[],
  originSlug?: string | null,
) {
  const companyAddr = [
    company.address_line1,
    company.address_line2,
    [company.postal_code, company.city].filter(Boolean).join(" "),
    company.country,
  ]
    .filter(Boolean)
    .join("\n");
  const partyAddr = [
    party.address_line1,
    party.address_line2,
    [party.postal_code, party.city].filter(Boolean).join(" "),
    party.country,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    title: `${party.name} — ${invoice.number ?? `#${invoice.id}`}`,
    docType: invoice.type,
    invoiceNumber: invoice.number ?? `DRAFT-${invoice.id}`,
    issueDate: invoice.issue_date ?? "",
    dueDate: invoice.due_date ?? "",
    currency: invoice.currency,
    status: invoice.status === "cancelled" ? "draft" : invoice.status,
    seller: {
      name: company.name,
      address: companyAddr,
      email: company.email ?? "",
      website: company.website ?? "",
      vatNumber: company.vat_number ?? "",
      registrationNumber: company.chamber_number ?? "",
    },
    client: {
      name: party.name,
      contactName: party.contact_name ?? "",
      address: partyAddr,
      email: party.email ?? "",
      vatNumber: party.vat_number ?? "",
    },
    lines: lines.map((l) => ({
      id: String(l.id),
      description: l.description,
      quantity: l.quantity,
      unit: l.unit,
      unitPriceCents: l.unit_price_cents,
      vatRate: l.vat_rate,
    })),
    payment: {
      iban: company.iban ?? "",
      bic: "",
      bankName: "",
      reference: invoice.reference ?? invoice.number ?? "",
      qrPayload: "",
    },
    notes: invoice.notes ?? "",
    vatExemptionNote: invoice.reverse_charge ? "Reverse charge — Art. 196 EU VAT Directive" : "",
    sourceAppSlug: originSlug ?? null,
    sourceInvoiceId: String(invoice.id),
  };
}

export async function createDesignInDesigner(
  env: DesignerEnv,
  designerAppId: string,
  payload: ReturnType<typeof mapOpenBooksToDesignerPayload>,
): Promise<string | null> {
  if (!env.CLAWNIFY_TOKEN) return null;
  try {
    const res = await fetch(
      `${platformBase(env)}/v1/apps/${encodeURIComponent(designerAppId)}/proxy/api/designs`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.CLAWNIFY_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { design?: { id: string } };
    return data.design?.id ?? null;
  } catch {
    return null;
  }
}

export async function renderWithDesigner(
  env: DesignerEnv,
  designerAppId: string,
  designId: string,
  payload: ReturnType<typeof mapOpenBooksToDesignerPayload>,
): Promise<string | null> {
  if (!env.CLAWNIFY_TOKEN) return null;
  try {
    const res = await fetch(
      `${platformBase(env)}/v1/apps/${encodeURIComponent(designerAppId)}/proxy/api/render/html`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.CLAWNIFY_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ...payload, designId }),
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { html?: string };
    return typeof data.html === "string" && data.html.length > 0 ? data.html : null;
  } catch {
    return null;
  }
}

/** Sentinel invoice_id in invoice_design_links for the workspace-wide default template. */
export const DEFAULT_TEMPLATE_INVOICE_ID = 0;

export async function getInvoiceDesignLink(invoiceId: number): Promise<InvoiceDesignLink | null> {
  const row = await get<{
    designer_app_id: string;
    designer_slug: string;
    design_id: string;
  }>(
    `SELECT designer_app_id, designer_slug, design_id FROM invoice_design_links WHERE invoice_id = ?`,
    [invoiceId],
  );
  return row
    ? {
        designerAppId: row.designer_app_id,
        designerSlug: row.designer_slug,
        designId: row.design_id,
      }
    : null;
}

export async function getDefaultDesignLink(): Promise<InvoiceDesignLink | null> {
  return getInvoiceDesignLink(DEFAULT_TEMPLATE_INVOICE_ID);
}

/** Per-invoice override wins; otherwise fall back to the workspace default template. */
export async function getEffectiveDesignLink(invoiceId: number): Promise<InvoiceDesignLink | null> {
  const specific = await getInvoiceDesignLink(invoiceId);
  if (specific) return specific;
  return getDefaultDesignLink();
}

export async function saveInvoiceDesignLink(
  invoiceId: number,
  designerAppId: string,
  designerSlug: string,
  designId: string,
): Promise<void> {
  await run(
    `INSERT INTO invoice_design_links (invoice_id, designer_app_id, designer_slug, design_id)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(invoice_id) DO UPDATE SET
       designer_app_id = excluded.designer_app_id,
       designer_slug = excluded.designer_slug,
       design_id = excluded.design_id,
       updated_at = datetime('now')`,
    [invoiceId, designerAppId, designerSlug, designId],
  );
}

export async function saveDefaultDesignLink(
  designerAppId: string,
  designerSlug: string,
  designId: string,
): Promise<void> {
  await saveInvoiceDesignLink(DEFAULT_TEMPLATE_INVOICE_ID, designerAppId, designerSlug, designId);
}

export async function clearDefaultDesignLink(): Promise<void> {
  await run(`DELETE FROM invoice_design_links WHERE invoice_id = ?`, [DEFAULT_TEMPLATE_INVOICE_ID]);
}
