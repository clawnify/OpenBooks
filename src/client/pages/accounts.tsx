import { useEffect, useState } from "react";
import { CaretDown, CaretRight } from "@phosphor-icons/react";
import { ConfirmButton } from "../notice";
import { Button, Card, Empty, Skeleton, Toolbar } from "../ui";
import { refused } from "../refusal";

interface AccountNode {
  rgs_code: string;
  reknr: string | null;
  parent_code: string | null;
  nivo: number;
  omskort: string;
  omslang: string | null;
  dc: "D" | "C" | null;
  bw: "B" | "W";
  is_leaf: number;
  children: AccountNode[];
}

export function AccountsPage() {
  const [tree, setTree] = useState<AccountNode[]>([]);
  const [loading, setLoading] = useState(false);
  const [count, setCount] = useState<number | null>(null);

  async function load() {
    const res = await fetch("/api/accounts/tree");
    const data: AccountNode[] = await res.json();
    setTree(data);
    setCount(countAll(data));
  }

  useEffect(() => { load(); }, []);

  async function seed() {
    setLoading(true);
    await fetch("/api/accounts/seed", { method: "POST" });
    await load();
    setLoading(false);
  }

  async function clearAll() {
    setLoading(true);
    await refused(await fetch("/api/accounts", { method: "DELETE" }));
    await load();
    setLoading(false);
  }

  return (
    <>
      <Toolbar
        title="Chart of Accounts"
        subtitle={<span className="truncate">RGS &middot; Referentie Grootboekschema{count !== null && count > 0 ? <> &middot; <span className="data">{count} accounts</span></> : null}</span>}
      >
        {count !== null && count > 0 && (
          <ConfirmButton
            prompt="Clear all accounts?"
            detail={`This removes all ${count} accounts from the chart. Reload the starter chart to bring the RGS accounts back.`}
            confirmLabel="Clear"
            onConfirm={clearAll}
            disabled={loading}
          >
            Clear
          </ConfirmButton>
        )}
        <Button variant="primary" onClick={seed} disabled={loading}>
          {count === 0 ? "Load starter chart" : "Reload starter chart"}
        </Button>
      </Toolbar>

      <div className="mx-auto max-w-5xl space-y-4 p-6">
        {count === null ? (
          <Card className="space-y-3 p-5">
            <Skeleton className="h-3 w-48" />
            <Skeleton className="h-3 w-64" />
            <Skeleton className="h-3 w-56" />
          </Card>
        ) : tree.length === 0 ? (
          <Empty
            title="No accounts loaded"
            hint="Load the starter chart to seed the top-level RGS rubrieken."
            action={<Button variant="primary" onClick={seed} disabled={loading}>Load starter chart</Button>}
          />
        ) : (
          <Card className="py-1.5">
            {tree.map((root) => (
              <AccountRow key={root.rgs_code} node={root} depth={0} />
            ))}
          </Card>
        )}

        <p className="text-xs text-muted">
          Starter dataset includes top-level rubrieken (B/W) and principal level-2 groepen only.
          Replace with the canonical ~4000-row RGS export from SBR Nederland for production use.
        </p>
      </div>
    </>
  );
}

function AccountRow({ node, depth }: { node: AccountNode; depth: number }) {
  const [open, setOpen] = useState(depth < 1);
  const hasChildren = node.children.length > 0;
  // Balance and P&L accounts each keep one category family, so the code says which at a glance.
  const tone = node.bw === "B" ? "text-cat-0-text" : "text-cat-7-text";
  return (
    <div>
      <button
        type="button"
        className="mx-1.5 flex h-8 w-[calc(100%-0.75rem)] items-center gap-2 rounded-sm pr-3 text-left transition-colors hover:bg-sunken disabled:cursor-default disabled:hover:bg-transparent"
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
        onClick={() => hasChildren && setOpen(!open)}
        disabled={!hasChildren}
        aria-expanded={hasChildren ? open : undefined}
      >
        <span className="flex w-4 shrink-0 justify-center text-muted">
          {hasChildren ? (open ? <CaretDown size={12} /> : <CaretRight size={12} />) : null}
        </span>
        <span className={`data w-20 shrink-0 text-[0.8125rem] font-medium ${tone}`}>{node.rgs_code}</span>
        <span className="min-w-0 flex-1 truncate text-sm">{node.omskort}</span>
        {node.dc && <span className="data text-xs text-muted">{node.dc}</span>}
        {node.reknr && <span className="data text-xs text-muted">{node.reknr}</span>}
      </button>
      {hasChildren && open && (
        <div>
          {node.children.map((child) => (
            <AccountRow key={child.rgs_code} node={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

function countAll(tree: AccountNode[]): number {
  let n = 0;
  for (const node of tree) n += 1 + countAll(node.children);
  return n;
}
