import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import app from "../src/server/index";

function makeDbEnv(extra: Record<string, unknown> = {}) {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../src/server/schema.sql", import.meta.url), "utf8"));
  const env = {
    STORAGE: {
      query: async (sql: string, params: any[] = []) => {
        const statement = db.prepare(sql);
        let rows: any[] = [];
        let changes = 0;
        if (statement.columns().length) rows = statement.all(...params);
        else changes = Number(statement.run(...params).changes);
        return { rows, meta: { changes } };
      },
    },
    ...extra,
  };
  return { db, env };
}

test("OpenBooks discovers invoice-design app, opens designer, renders via proxy, and falls back when unreachable", async () => {
  const { db, env } = makeDbEnv({
    CLAWNIFY_TOKEN: "clw_test_token",
    CLAWNIFY_API_URL: "https://provision.test",
  });

  const calls: Array<{ url: string; method: string; body?: string }> = [];
  let proxyShouldFail = false;

  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? init.body : undefined;
    calls.push({ url, method, body });

    if (url === "https://provision.test/v1/apps/directory") {
      return new Response(
        JSON.stringify({
          apps: [
            { id: "self-id", slug: "accounting", name: "Accounting", url: "https://books.example", provides: [] },
            { id: "designer-uuid-1", slug: "invoice-designer", name: "Invoice Designer", url: "https://designer.example", provides: ["invoice-design"] },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    if (url === "https://provision.test/v1/apps/designer-uuid-1/proxy/api/designs" && method === "POST") {
      return new Response(
        JSON.stringify({ design: { id: "design-abc-123" } }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      );
    }

    if (url === "https://provision.test/v1/apps/designer-uuid-1/proxy/api/render/html" && method === "POST") {
      if (proxyShouldFail) return new Response("offline", { status: 503 });
      const parsed = body ? (JSON.parse(body) as { designId?: string }) : {};
      return new Response(
        JSON.stringify({ html: `<!DOCTYPE html><html><body>CUSTOM OPENINVOICE RENDER:${parsed.designId ?? "none"}</body></html>` }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    return new Response("unexpected url: " + url, { status: 404 });
  }) as typeof fetch;

  try {
    // Seed a party and draft invoice
    const partyRes = await app.request(
      "https://books.example/api/parties",
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "customer", name: "Skale Inc.", country: "US" }) },
      env as any,
    );
    assert.equal(partyRes.status, 201);
    const party = (await partyRes.json()) as { id: number };

    const invRes = await app.request(
      "https://books.example/api/invoices",
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ party_id: party.id, currency: "EUR" }) },
      env as any,
    );
    assert.equal(invRes.status, 201);
    const inv = (await invRes.json()) as { id: number };

    // 1. Discover designer
    const discRes = await app.request("https://books.example/api/invoice-designer", {}, env as any);
    assert.equal(discRes.status, 200);
    assert.deepEqual(await discRes.json(), {
      designer: { id: "designer-uuid-1", slug: "invoice-designer", name: "Invoice Designer" },
      selfSlug: "accounting",
      defaultDesign: null,
    });

    // 2. Preview before linking uses built-in OpenBooks HTML
    const defaultPreview = await app.request(`https://books.example/api/invoices/${inv.id}/preview`, {}, env as any);
    assert.equal(defaultPreview.status, 200);
    const defaultHtml = await defaultPreview.text();
    assert.match(defaultHtml, /Skale Inc\./);
    assert.doesNotMatch(defaultHtml, /CUSTOM OPENINVOICE RENDER/);

    // 3. Open designer pushes payload through app proxy by app UUID and stores link
    const openRes = await app.request(`https://books.example/api/invoices/${inv.id}/open-designer`, { method: "POST" }, env as any);
    assert.equal(openRes.status, 200);
    assert.deepEqual(await openRes.json(), {
      id: "designer-uuid-1",
      slug: "invoice-designer",
      designId: "design-abc-123",
      selfSlug: "accounting",
    });

    // 4. Preview now renders via OpenInvoice proxy
    const customPreview = await app.request(`https://books.example/api/invoices/${inv.id}/preview`, {}, env as any);
    assert.equal(customPreview.status, 200);
    assert.match(await customPreview.text(), /CUSTOM OPENINVOICE RENDER:design-abc-123/);

    // 5. Reject linking an arbitrary non-designer sibling app id
    const badDefRes = await app.request(
      "https://books.example/api/invoice-designer/default",
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          designerAppId: "self-id",
          designId: "workspace-default-tpl",
        }),
      },
      env as any,
    );
    assert.equal(badDefRes.status, 400);

    // 6. Workspace default template applies automatically to a brand-new invoice
    const setDefRes = await app.request(
      "https://books.example/api/invoice-designer/default",
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          designerAppId: "designer-uuid-1",
          designId: "workspace-default-tpl",
        }),
      },
      env as any,
    );
    assert.equal(setDefRes.status, 200);

    const inv2Res = await app.request(
      "https://books.example/api/invoices",
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ party_id: party.id, currency: "EUR" }) },
      env as any,
    );
    const inv2 = (await inv2Res.json()) as { id: number };
    const inv2Preview = await app.request(`https://books.example/api/invoices/${inv2.id}/preview`, {}, env as any);
    assert.match(await inv2Preview.text(), /CUSTOM OPENINVOICE RENDER:workspace-default-tpl/);

    // Per-invoice override still wins over workspace default
    const inv1Preview = await app.request(`https://books.example/api/invoices/${inv.id}/preview`, {}, env as any);
    assert.match(await inv1Preview.text(), /CUSTOM OPENINVOICE RENDER:design-abc-123/);

    // 6. Fallback to built-in renderInvoiceHTML if designer is unreachable
    proxyShouldFail = true;
    const fallbackPreview = await app.request(`https://books.example/api/invoices/${inv2.id}/preview`, {}, env as any);
    assert.equal(fallbackPreview.status, 200);
    const fallbackHtml = await fallbackPreview.text();
    assert.match(fallbackHtml, /Skale Inc\./);
    assert.doesNotMatch(fallbackHtml, /CUSTOM OPENINVOICE RENDER/);
  } finally {
    globalThis.fetch = origFetch;
    db.close();
  }
});
