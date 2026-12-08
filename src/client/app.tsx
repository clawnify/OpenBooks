import { useEffect } from "react";
import { AppNav, reportLocation } from "@clawnify/app/client";
import { Notice } from "./notice";
import { AccountsPage } from "./pages/accounts";
import { HomePage } from "./pages/home";
import { InvoiceEditorPage } from "./pages/invoice-editor";
import { InvoicesPage } from "./pages/invoices";
import { JournalsPage } from "./pages/journals";
import { PartiesPage } from "./pages/parties";
import { ProductsPage } from "./pages/products";
import { ReportsPage } from "./pages/reports";
import { SettingsPage } from "./pages/settings";
import { Link, navigate, usePath } from "./router";
import { Empty, Toolbar, buttonClass } from "./ui";

// One nav: inside the Clawnify workspace the dashboard sidebar draws it;
// anywhere else <AppNav> draws it as the app's own sidebar.
const HOST_NAV = [
  { items: [
    { id: "home", label: "Home", icon: "home", href: "/", home: true },
    { id: "invoices", label: "Invoices", icon: "file-text", href: "/invoices", color: "blue" as const },
    { id: "customers", label: "Customers", icon: "users", href: "/customers", color: "green" as const },
    { id: "suppliers", label: "Suppliers", icon: "truck", href: "/suppliers", color: "orange" as const },
    { id: "products", label: "Products", icon: "package", href: "/products", color: "violet" as const },
    { id: "journals", label: "Journal", icon: "book-open", href: "/journals", color: "sky" as const },
    { id: "reports", label: "Reports", icon: "bar-chart-3", href: "/reports", color: "red" as const },
    { id: "accounts", label: "Accounts", icon: "list", href: "/accounts", color: "amber" as const },
  ] },
  { label: "Admin", items: [
    { id: "settings", label: "Settings", icon: "settings", href: "/settings", color: "pink" as const },
  ] },
];

function activeNavId(path: string): string {
  const section = path.split("/")[1] ?? "";
  return section === "" ? "home" : section;
}

export function App() {
  const path = usePath();

  useEffect(() => {
    reportLocation(path + window.location.search);
  }, [path]);

  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <AppNav title="Books" icon="book-open" groups={HOST_NAV} active={activeNavId(path)}
        onNavigate={(item) => item.href && navigate(item.href)} />
      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">{renderRoute(path)}</main>
      <Notice />
    </div>
  );
}

function renderRoute(path: string) {
  if (path === "/" || path === "") return <HomePage />;
  const invoiceMatch = path.match(/^\/invoices\/(\d+)$/);
  if (invoiceMatch) return <InvoiceEditorPage id={Number(invoiceMatch[1])} />;
  if (path.startsWith("/invoices")) return <InvoicesPage />;
  if (path.startsWith("/customers")) return <PartiesPage kind="customer" />;
  if (path.startsWith("/suppliers")) return <PartiesPage kind="supplier" />;
  if (path.startsWith("/products")) return <ProductsPage />;
  if (path.startsWith("/journals")) return <JournalsPage />;
  if (path.startsWith("/reports")) return <ReportsPage />;
  if (path.startsWith("/accounts")) return <AccountsPage />;
  if (path.startsWith("/settings")) return <SettingsPage />;
  return <NotFound path={path} />;
}

function NotFound({ path }: { path: string }) {
  return (
    <>
      <Toolbar title="Not found" />
      <Empty title={`No page at ${path}`} action={<Link to="/" className={buttonClass()}>Back home</Link>} />
    </>
  );
}
