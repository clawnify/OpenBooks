import { useEffect, useState } from "react";
import { X } from "@phosphor-icons/react";
import { Button, Modal, ModalFooter } from "./ui";

/**
 * In-page messages.
 *
 * Native alert() and confirm() are blocked when the app runs inside the
 * Clawnify workspace iframe, so a message shown that way silently never
 * appears. `notify` shows it in the page instead.
 */
const EVENT = "clw:notice";

export function notify(message: string) {
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: message }));
}

export function Notice() {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    const onNotice = (e: Event) => setMessage((e as CustomEvent<string>).detail);
    window.addEventListener(EVENT, onNotice);
    return () => window.removeEventListener(EVENT, onNotice);
  }, []);
  if (!message) return null;
  return (
    <div
      role="status"
      className="fixed bottom-4 left-1/2 z-40 flex w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 items-start gap-2 rounded-md bg-surface py-2 pl-3 pr-2 text-sm shadow-float"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-warning-solid" />
      <p className="flex-1">{message}</p>
      <Button variant="ghost" size="sm" title="Dismiss" onClick={() => setMessage(null)}>
        <X size={14} />
      </Button>
    </div>
  );
}

/**
 * A destructive button that confirms in a dialog naming the object and what is
 * lost, before acting.
 */
export function ConfirmButton({
  prompt,
  detail,
  confirmLabel = "Delete",
  onConfirm,
  variant = "ghost",
  size = "md",
  title,
  disabled,
  children,
}: {
  prompt: string;
  detail?: string;
  confirmLabel?: string;
  onConfirm: () => void;
  variant?: "secondary" | "ghost" | "danger";
  size?: "md" | "sm";
  /** For an icon-only trigger: its accessible name, shown as a tooltip. */
  title?: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button variant={variant} size={size} title={title} disabled={disabled} onClick={() => setAsking(true)}>
        {children}
      </Button>
      <Modal open={asking} onClose={() => setAsking(false)} title={prompt} description={detail}>
        <ModalFooter>
          <Button variant="ghost" onClick={() => setAsking(false)}>Cancel</Button>
          <Button variant="danger" onClick={() => { setAsking(false); onConfirm(); }}>{confirmLabel}</Button>
        </ModalFooter>
      </Modal>
    </>
  );
}
