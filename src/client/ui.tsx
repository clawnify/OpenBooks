// The shared parts, on the platform app design system. Chips are facts;
// badges are signals: the two are deliberately different shapes so a glance
// tells you which you're reading.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { MagnifyingGlass } from "@phosphor-icons/react";

/** A card's title row: sentence case (heading-2), its count riding beside it. */
export function CardTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="card-title">{children}</h2>
      {right ? <div className="flex shrink-0 items-center gap-2">{right}</div> : null}
    </div>
  );
}

/** A card's edge is an inset ring, not a painted border. */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-md bg-surface shadow-edge ${className}`}>{children}</div>;
}

/** Enumerable fact: a type, a flag. Quiet gray, 4px corners. */
export function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-xs bg-sunken px-2 text-[0.8125rem] leading-5 text-muted">
      {children}
    </span>
  );
}

export type Tone = "success" | "warning" | "danger" | "info" | "neutral";

const TONES: Record<Tone, string> = {
  success: "bg-success-tint text-success",
  warning: "bg-warning-tint text-warning",
  danger: "bg-danger-tint text-danger",
  info: "bg-info-tint text-info",
  neutral: "bg-sunken text-muted",
};

/** Status that wants attention: a tint fill with same-hue text, no border. */
export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[0.8125rem] font-medium leading-5 ${TONES[tone]}`}>
      {children}
    </span>
  );
}

/** A message in the page: a tint fill with same-hue text, no border. */
export function Callout({ tone = "warning", children }: { tone?: Tone; children: ReactNode }) {
  return <div className={`rounded-md px-3 py-2 text-sm ${TONES[tone]}`}>{children}</div>;
}

/**
 * The visible twin of an icon-only control's aria-label. Drawn in a portal at
 * the trigger, so a row's tooltip is never clipped by a scrolling column, and
 * shown on keyboard focus as well as hover (the native title is neither).
 */
export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const show = () => {
    const rect = ref.current?.getBoundingClientRect();
    if (rect) setAt({ x: rect.left + rect.width / 2, y: rect.top });
  };
  const hide = () => setAt(null);
  return (
    <span ref={ref} className="inline-flex" onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}>
      {children}
      {at
        ? createPortal(
            <span
              role="tooltip"
              className="pointer-events-none fixed z-[60] -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-sm bg-surface px-2 py-1 text-xs text-foreground shadow-float"
              style={{ left: at.x, top: at.y - 6 }}
            >
              {label}
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}

type Variant = "primary" | "secondary" | "ghost" | "danger";

// 28px (24px in a row), 8px corners, never a pill. shrink-0 + whitespace-nowrap:
// a label must never wrap; in a fixed-height toolbar a wrapped label overflows.
const BUTTON_BASE =
  "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50";
const BUTTON_SIZES = { md: "h-7", sm: "h-6" };
const BUTTON_VARIANTS: Record<Variant, string> = {
  // Ink, exactly one per screen.
  primary: "bg-primary px-2 text-on-primary has-[>svg:first-child]:pl-1.5 shadow-solid hover:bg-primary-hover",
  // White with a raised shadow ring, not a border.
  secondary: "bg-surface px-2 text-foreground has-[>svg:first-child]:pl-1.5 shadow-raised hover:bg-sunken",
  ghost: "px-2 text-muted hover:bg-sunken hover:text-foreground",
  danger: "bg-danger-tint px-2 text-danger hover:bg-danger-solid hover:text-on-accent",
};

export function buttonClass(variant: Variant = "secondary", size: "md" | "sm" = "md") {
  return `${BUTTON_BASE} ${BUTTON_SIZES[size]} ${BUTTON_VARIANTS[variant]}`;
}

export function Button({
  children,
  onClick,
  variant = "secondary",
  size = "md",
  disabled,
  type = "button",
  title,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: Variant;
  size?: "md" | "sm";
  disabled?: boolean;
  type?: "button" | "submit";
  /** For an icon-only button: its accessible name, shown as a tooltip. */
  title?: string;
  className?: string;
}) {
  const button = (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-label={title}
      className={`${buttonClass(variant, size)} ${title ? `${size === "sm" ? "w-6" : "w-7"} px-0 has-[>svg:first-child]:pl-0` : ""} ${className}`}
    >
      {children}
    </button>
  );
  return title ? <Tooltip label={title}>{button}</Tooltip> : button;
}

// Fields: 32px, white with an inset ring, 8px corners; focus thickens the
// ring to ink and adds a soft halo, so nothing shifts by a pixel.
export const fieldClass =
  "w-full rounded-sm bg-surface text-[0.9375rem] text-foreground shadow-edge transition-shadow placeholder:text-faint focus:shadow-[inset_0_0_0_1px_var(--ring),0_0_0_3px_var(--ring-halo)] focus:outline-none disabled:bg-sunken disabled:text-muted";

/** A value edited in place: no chrome at rest, a sunken fill on hover, the ring on focus. */
export const cellFieldClass =
  "w-full rounded-sm bg-transparent px-1.5 text-[0.8125rem] text-foreground transition-shadow hover:bg-sunken focus:bg-surface focus:shadow-[inset_0_0_0_1px_var(--ring),0_0_0_3px_var(--ring-halo)] focus:outline-none disabled:hover:bg-transparent disabled:text-muted";

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`h-8 px-3 ${fieldClass} ${props.className ?? ""}`} />;
}

/** The toolbar's search: a 28px field with a leading icon. */
export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="relative block w-44 sm:w-64">
      <MagnifyingGlass size={14} aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
      <input
        type="search"
        aria-label="Search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`h-7 pl-8 pr-2.5 ${fieldClass.replace("text-[0.9375rem]", "text-sm")}`}
      />
    </label>
  );
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`px-3 py-2 ${fieldClass} ${props.className ?? ""}`} />;
}

/**
 * A select that sets a field's value takes the input's shape. A select that
 * changes what the page shows (`view`) is the raised button shape, hugging
 * its value.
 */
export function Select({ view, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { view?: boolean }) {
  const shape = view
    ? "h-7 rounded-sm bg-surface pl-2 pr-1 text-sm font-medium text-foreground shadow-raised transition-colors hover:bg-sunken focus:outline-none focus-visible:shadow-[inset_0_0_0_1px_var(--ring),0_0_0_3px_var(--ring-halo)]"
    : `h-8 px-2.5 ${fieldClass}`;
  return <select {...props} className={`${shape} ${props.className ?? ""}`} />;
}

/** A date or value input that changes what the page shows: the view select's raised shape. */
export const viewInputClass =
  "h-7 rounded-sm bg-surface px-2 text-sm text-foreground shadow-raised transition-colors hover:bg-sunken focus:outline-none focus-visible:shadow-[inset_0_0_0_1px_var(--ring),0_0_0_3px_var(--ring-halo)]";

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="section-label mb-1.5 block">{label}</span>
      {children}
    </label>
  );
}

/**
 * Never inside a card's frame of its own: an empty bordered box reads as a
 * component that failed to load. One line, and the way forward.
 */
export function Empty({ title, hint, action }: { title: string; hint?: ReactNode; action?: ReactNode }) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="text-[0.9375rem] font-medium">{title}</p>
      {hint ? <p className="mx-auto mt-1 max-w-md text-sm text-muted">{hint}</p> : null}
      {action ? <div className="mt-4 flex justify-center gap-2">{action}</div> : null}
    </div>
  );
}

/** Loading is the shape of the answer: bars where the rows will be. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`skeleton block rounded-full ${className}`} />;
}

/** Table rows while a list loads: one bar per column, at the real row height. */
export function SkeletonRows({ columns, rows = 5 }: { columns: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, row) => (
        <tr key={row} className="border-b border-rule">
          {Array.from({ length: columns }, (_, col) => (
            <td key={col} className="h-8 px-3 first:pl-6 last:pr-6">
              <Skeleton className={`h-2.5 ${col === 0 ? "w-32" : "w-16"} ${col > 0 && col === columns - 1 ? "ml-auto" : ""}`} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

/** A page's own skeleton while its record loads. */
export function PageSkeleton() {
  return (
    <div className="space-y-3 p-6" aria-busy="true">
      <Skeleton className="h-3 w-48" />
      <Skeleton className="h-3 w-80" />
      <Skeleton className="h-3 w-64" />
    </div>
  );
}

/**
 * The page toolbar: 40px, the title at 14px / 600 with its count beside it,
 * actions at the right. h-10 matches the sidebar brand row so the two bottom
 * borders form one line. On a phone the actions wrap under the title.
 */
export function Toolbar({ title, subtitle, children }: { title: ReactNode; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-10 flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-border bg-background px-4 py-1.5 md:h-10 md:flex-nowrap md:py-0">
      <div className="flex min-w-0 items-center gap-2">
        <h1 className="truncate text-sm font-semibold">{title}</h1>
        {subtitle ? <div className="flex min-w-0 items-center gap-2 truncate text-[0.8125rem] text-muted">{subtitle}</div> : null}
      </div>
      {children ? <div className="flex min-w-0 flex-wrap items-center gap-1.5 md:flex-nowrap">{children}</div> : null}
    </header>
  );
}

/** Column header and cell: 32px rows, 13px text, rules between rows. */
export const thClass = "h-8 whitespace-nowrap px-3 text-left text-[0.8125rem] font-medium text-muted first:pl-6 last:pr-6";
export const tdClass = "h-8 px-3 text-[0.8125rem] first:pl-6 last:pr-6";

/**
 * Modal: the overlay is the scroll container. Hard-centring a dialog taller
 * than the viewport clips its first field AND its footer with no way to reach
 * either, and a form grows the moment somebody adds a field.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[var(--overlay)]" onClick={onClose}>
      <div className="flex min-h-full items-center justify-center p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className={`w-full min-w-0 ${wide ? "max-w-xl" : "max-w-md"} rounded-lg bg-surface shadow-float`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-5 pt-5">
            <h2 className="text-[0.9375rem] font-semibold">{title}</h2>
            {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
          </div>
          <div className="min-w-0">{children}</div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** A dialog's body and footer: fields, then a ghost Cancel and the one ink action. */
export function ModalBody({ children }: { children: ReactNode }) {
  return <div className="px-5 pt-4">{children}</div>;
}

export function ModalFooter({ children }: { children: ReactNode }) {
  return <div className="flex justify-end gap-2 px-5 pb-5 pt-5">{children}</div>;
}
