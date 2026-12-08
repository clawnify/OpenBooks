import { useEffect, useState } from "react";
import { ArrowsClockwise } from "@phosphor-icons/react";
import { notify } from "../notice";
import { Badge, Button, Card, Empty, Skeleton, Toolbar, tdClass, thClass } from "../ui";

interface JournalLine {
  id: number;
  position: number;
  account_code: string;
  description: string | null;
  debit_cents: number;
  credit_cents: number;
}

interface JournalEntry {
  id: number;
  reference: string;
  description: string | null;
  date: string;
  source_type: string | null;
  source_id: number | null;
  status: string;
  reverses_entry_id: number | null;
  reversed_by_entry_id: number | null;
  posted_at: string;
  lines: JournalLine[];
  total_debit_cents: number;
  total_credit_cents: number;
}

interface TrialBalanceRow {
  account_code: string;
  debit_cents: number;
  credit_cents: number;
  balance_cents: number;
}

export function JournalsPage() {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [trial, setTrial] = useState<TrialBalanceRow[]>([]);
  const [backfilling, setBackfilling] = useState(false);
  const [loaded, setLoaded] = useState(false);

  async function load() {
    const [entriesRes, trialRes] = await Promise.all([
      fetch("/api/journals"),
      fetch("/api/reports/trial-balance"),
    ]);
    setEntries(await entriesRes.json());
    setTrial(await trialRes.json());
    setLoaded(true);
  }

  useEffect(() => { load(); }, []);

  async function backfill() {
    setBackfilling(true);
    const res = await fetch("/api/journals/backfill", { method: "POST" });
    const data: { created: number } = await res.json();
    setBackfilling(false);
    if (data.created > 0) await load();
    notify(`Backfilled ${data.created} journal ${data.created === 1 ? "entry" : "entries"}.`);
  }

  const totalDebit = trial.reduce((s, r) => s + r.debit_cents, 0);
  const totalCredit = trial.reduce((s, r) => s + r.credit_cents, 0);
  const balanced = totalDebit === totalCredit;

  return (
    <>
      <Toolbar
        title="Journal"
        subtitle={loaded ? <span className="data">{entries.length} {entries.length === 1 ? "entry" : "entries"}</span> : null}
      >
        <Button onClick={backfill} disabled={backfilling}>
          <ArrowsClockwise size={16} />
          {backfilling ? "Backfilling…" : "Backfill from invoices"}
        </Button>
      </Toolbar>

      <div className="mx-auto max-w-5xl space-y-6 p-6">
        <p className="max-w-3xl text-sm text-muted">
          Double-entry ledger. Auto-posted from issued invoices and credit notes; debits and credits must balance.
          A posted entry is never edited or deleted &mdash; a correction is a second, mirror-image entry, and both stay on the record.
          Backfill posts entries for already-issued invoices that don't yet have one.
        </p>

        {!loaded ? (
          <Card className="space-y-3 p-5">
            <Skeleton className="h-3 w-64" />
            <Skeleton className="h-3 w-96 max-w-full" />
            <Skeleton className="h-3 w-80 max-w-full" />
          </Card>
        ) : entries.length === 0 ? (
          <Empty
            title="No journal entries yet"
            hint="Issuing an invoice posts its entry. Backfill posts entries for invoices issued before."
            action={<Button onClick={backfill} disabled={backfilling}><ArrowsClockwise size={16} />Backfill from invoices</Button>}
          />
        ) : (
          <div className="space-y-3">
            {entries.map((entry) => (
              <EntryCard key={entry.id} entry={entry} />
            ))}
          </div>
        )}

        {loaded && (
          <section>
            <h2 className="card-title mb-3">Trial balance</h2>
            {trial.length === 0 ? (
              <p className="text-sm text-muted">No postings yet. The trial balance fills in as entries are posted.</p>
            ) : (
              <Card className="overflow-x-auto">
                <table className="w-full min-w-[32rem] border-collapse">
                  <thead>
                    <tr className="border-b border-rule">
                      <th className={thClass}>Account</th>
                      <th className={`${thClass} text-right`}>Debit</th>
                      <th className={`${thClass} text-right`}>Credit</th>
                      <th className={`${thClass} text-right`}>Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trial.map((row) => (
                      <tr key={row.account_code} className="border-b border-rule">
                        <td className={`${tdClass} data`}>{row.account_code}</td>
                        <td className={`${tdClass} data text-right`}>{row.debit_cents > 0 ? formatMoney(row.debit_cents) : ""}</td>
                        <td className={`${tdClass} data text-right`}>{row.credit_cents > 0 ? formatMoney(row.credit_cents) : ""}</td>
                        <td className={`${tdClass} data text-right`}>
                          {formatMoney(Math.abs(row.balance_cents))}{row.balance_cents < 0 ? " Cr" : row.balance_cents > 0 ? " Dr" : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="font-medium">
                      <td className={tdClass}>Total</td>
                      <td className={`${tdClass} data text-right`}>{formatMoney(totalDebit)}</td>
                      <td className={`${tdClass} data text-right`}>{formatMoney(totalCredit)}</td>
                      <td className={`${tdClass} text-right`}>
                        <Badge tone={balanced ? "success" : "danger"}>
                          {balanced ? "Balanced" : `Off by ${formatMoney(Math.abs(totalDebit - totalCredit))}`}
                        </Badge>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </Card>
            )}
          </section>
        )}
      </div>
    </>
  );
}

function EntryCard({ entry }: { entry: JournalEntry }) {
  const balanced = entry.total_debit_cents === entry.total_credit_cents;
  const isReversal = entry.reverses_entry_id !== null;
  const wasReversed = entry.reversed_by_entry_id !== null;
  return (
    <Card className="overflow-x-auto">
      <div className="flex min-w-[32rem] items-center gap-3 border-b border-border px-6 py-2.5">
        <span className="data text-[0.8125rem] text-muted">{entry.date}</span>
        <span className="data text-[0.8125rem] font-medium">{entry.reference}</span>
        <span className={`min-w-0 flex-1 truncate text-sm ${wasReversed ? "text-muted line-through" : ""}`}>
          {entry.description ?? ""}
        </span>
        {wasReversed && <Badge tone="warning">Reversed by #{entry.reversed_by_entry_id}</Badge>}
        {isReversal && <Badge tone="info">Reverses #{entry.reverses_entry_id}</Badge>}
        <Badge tone={balanced ? "success" : "danger"}>{balanced ? capitalize(entry.status) : "Imbalanced"}</Badge>
      </div>
      <table className="w-full min-w-[32rem] border-collapse">
        <tbody>
          {entry.lines.map((line) => (
            <tr key={line.id} className="border-b border-rule last:border-b-0">
              <td className={`${tdClass} data w-24 text-muted`}>{line.account_code}</td>
              <td className={tdClass}>{line.description}</td>
              <td className={`${tdClass} data w-28 text-right`}>{line.debit_cents > 0 ? formatMoney(line.debit_cents) : ""}</td>
              <td className={`${tdClass} data w-28 text-right`}>{line.credit_cents > 0 ? formatMoney(line.credit_cents) : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR" }).format(cents / 100);
}
