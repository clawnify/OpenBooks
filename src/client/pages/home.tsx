import { TileIcon } from "@clawnify/app/client";
import { Link } from "../router";
import { Toolbar } from "../ui";

// Each tile wears its section's sidebar tile, so the page and the nav read as one system.
const tiles: { to: string; title: string; subtitle: string; icon: string; color: "blue" | "green" | "orange" | "violet" | "amber" }[] = [
  { to: "/invoices", title: "Invoices", subtitle: "Drafts, issued, paid", icon: "file-text", color: "blue" },
  { to: "/customers", title: "Customers", subtitle: "Who you invoice", icon: "users", color: "green" },
  { to: "/suppliers", title: "Suppliers", subtitle: "Who invoices you", icon: "truck", color: "orange" },
  { to: "/products", title: "Products & Services", subtitle: "Catalogue", icon: "package", color: "violet" },
  { to: "/accounts", title: "Chart of Accounts", subtitle: "RGS-mapped Dutch reference chart", icon: "list", color: "amber" },
];

export function HomePage() {
  return (
    <>
      <Toolbar title="Welcome" subtitle="EU-compliance-first, agent-native bookkeeping." />
      <div className="mx-auto max-w-5xl p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tiles.map((t) => (
            <Link
              key={t.to}
              to={t.to}
              className="flex items-start gap-3 rounded-md bg-surface p-4 shadow-edge transition-colors hover:bg-sunken"
            >
              <TileIcon icon={t.icon} color={t.color} size={28} />
              <span className="min-w-0">
                <span className="block text-[0.9375rem] font-semibold">{t.title}</span>
                <span className="mt-0.5 block text-sm text-muted">{t.subtitle}</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
