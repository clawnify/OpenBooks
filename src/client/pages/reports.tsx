import { useEffect, useState } from "react";
import { Callout, Card, Skeleton, Toolbar, viewInputClass } from "../ui";

interface ReportLine {
  account_code: string;
  name: string;
  amount_cents: number;
}

interface ProfitLoss {
  period: { from: string | null; to: string | null };
  revenue: ReportLine[];
  expenses: ReportLine[];
  total_revenue_cents: number;
  total_expenses_cents: number;
  profit_cents: number;
}

interface BalanceSheet {
  as_of: string;
  assets: ReportLine[];
  liabilities: ReportLine[];
  equity: ReportLine[];
  profit_ytd_cents: number;
  total_assets_cents: number;
  total_liabilities_equity_cents: number;
  difference_cents: number;
}

export function ReportsPage() {
  const today = new Date().toISOString().slice(0, 10);
  const yearStart = today.slice(0, 4) + "-01-01";

  const [from, setFrom] = useState(yearStart);
  const [to, setTo] = useState(today);
  const [asOf, setAsOf] = useState(today);
  const [pl, setPl] = useState<ProfitLoss | null>(null);
  const [bs, setBs] = useState<BalanceSheet | null>(null);

  async function loadPl() {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const res = await fetch(`/api/reports/profit-loss?${params}`);
    setPl(await res.json());
  }

  async function loadBs() {
    const params = new URLSearchParams();
    if (asOf) params.set("as_of", asOf);
    const res = await fetch(`/api/reports/balance-sheet?${params}`);
    setBs(await res.json());
  }

  useEffect(() => { loadPl(); }, [from, to]);
  useEffect(() => { loadBs(); }, [asOf]);

  return (
    <>
      <Toolbar title="Reports" subtitle="Derived from posted journal entries" />

      <div className="mx-auto max-w-5xl space-y-6 p-6">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-6 py-3">
            <h2 className="card-title flex-1">Profit &amp; Loss</h2>
            <label className="flex items-center gap-1.5 text-[0.8125rem] text-muted">
              From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={viewInputClass} />
            </label>
            <label className="flex items-center gap-1.5 text-[0.8125rem] text-muted">
              To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={viewInputClass} />
            </label>
          </div>
          {pl ? (
            <>
              <SectionRows title="Revenue" lines={pl.revenue} total={pl.total_revenue_cents} />
              <SectionRows title="Expenses" lines={pl.expenses} total={pl.total_expenses_cents} />
              <div className="flex items-baseline px-6 py-3">
                <span className="font-semibold">Net profit</span>
                <span className={`data ml-auto font-semibold ${pl.profit_cents >= 0 ? "text-success" : "text-danger"}`}>
                  {formatMoney(pl.profit_cents)}
                </span>
              </div>
            </>
          ) : <ReportSkeleton />}
        </Card>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 className="card-title flex-1">Balance Sheet</h2>
            <label className="flex items-center gap-1.5 text-[0.8125rem] text-muted">
              As of <input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} className={viewInputClass} />
            </label>
          </div>
          {bs ? (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Card className="overflow-hidden">
                  <h3 className="section-label border-b border-border px-6 py-2.5">Assets</h3>
                  <Lines lines={bs.assets} />
                  <TotalRow label="Total assets" amount={bs.total_assets_cents} />
                </Card>
                <Card className="overflow-hidden">
                  <h3 className="section-label border-b border-border px-6 py-2.5">Liabilities &amp; Equity</h3>
                  <Lines lines={bs.liabilities} />
                  <Lines lines={bs.equity} />
                  {bs.profit_ytd_cents !== 0 && (
                    <div className="flex h-8 items-center border-b border-rule px-6 text-[0.8125rem]">
                      <span className="w-20 text-muted">—</span>
                      <span className="italic">Profit YTD</span>
                      <span className="data ml-auto">{formatMoney(bs.profit_ytd_cents)}</span>
                    </div>
                  )}
                  <TotalRow label="Total liab. &amp; equity" amount={bs.total_liabilities_equity_cents} />
                </Card>
              </div>
              <Callout tone={bs.difference_cents === 0 ? "success" : "danger"}>
                {bs.difference_cents === 0
                  ? `Balanced. Assets = Liabilities + Equity = ${formatMoney(bs.total_assets_cents)}`
                  : `Imbalanced by ${formatMoney(Math.abs(bs.difference_cents))} — investigate before relying on these numbers.`}
              </Callout>
            </>
          ) : (
            <Card><ReportSkeleton /></Card>
          )}
        </section>
      </div>
    </>
  );
}

function ReportSkeleton() {
  return (
    <div className="space-y-3 px-6 py-4">
      <Skeleton className="h-3 w-40" />
      <Skeleton className="h-3 w-72 max-w-full" />
      <Skeleton className="h-3 w-56 max-w-full" />
    </div>
  );
}

function SectionRows({ title, lines, total }: { title: string; lines: ReportLine[]; total: number }) {
  return (
    <div className="border-b border-border">
      <h3 className="section-label px-6 pb-1 pt-3">{title}</h3>
      {lines.length === 0 ? (
        <p className="px-6 py-2 text-[0.8125rem] text-muted">No activity in this period</p>
      ) : (
        <Lines lines={lines} />
      )}
      <div className="flex h-9 items-center px-6">
        <span className="text-[0.8125rem] font-medium text-muted">Total {title.toLowerCase()}</span>
        <span className="data ml-auto text-sm font-medium">{formatMoney(total)}</span>
      </div>
    </div>
  );
}

function Lines({ lines }: { lines: ReportLine[] }) {
  if (lines.length === 0) return null;
  return (
    <>
      {lines.map((line) => (
        <div key={line.account_code} className="flex h-8 items-center border-b border-rule px-6 text-[0.8125rem]">
          <span className="data w-20 shrink-0 text-muted">{line.account_code}</span>
          <span className="min-w-0 truncate">{line.name}</span>
          <span className="data ml-auto pl-3">{formatMoney(line.amount_cents)}</span>
        </div>
      ))}
    </>
  );
}

function TotalRow({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="flex h-10 items-center px-6">
      <span className="text-sm font-semibold">{label}</span>
      <span className="data ml-auto text-sm font-semibold">{formatMoney(amount)}</span>
    </div>
  );
}

function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR" }).format(cents / 100);
}
