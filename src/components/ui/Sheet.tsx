"use client";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  className?: string;
  /** center it like a dialog instead of a bottom sheet */
  dialog?: boolean;
  testId?: string;
}

export function Sheet({ open, onClose, title, children, className, dialog, testId }: SheetProps) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    panel.current?.focus();
    return () => { document.removeEventListener("keydown", onKey); prev?.focus?.(); };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" data-testid={testId}>
          <motion.div
            className="absolute inset-0 bg-plum/50"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose}
            aria-hidden
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? id : undefined}
            tabIndex={-1}
            initial={{ y: dialog ? 24 : "100%", opacity: dialog ? 0 : 1, scale: dialog ? 0.96 : 1 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: dialog ? 24 : "100%", opacity: dialog ? 0 : 1 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            className={cn(
              "chunky relative z-10 w-full max-w-[480px] bg-paper p-5 outline-none",
              dialog ? "mx-4 mb-[20vh] rounded-3xl" : "max-h-[88dvh] overflow-y-auto rounded-t-3xl border-b-0 pb-[calc(var(--sab)+1.25rem)]",
              className,
            )}
          >
            {title && (
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 id={id} className="font-display text-xl font-semibold">{title}</h2>
                <Button variant="ghost" size="icon" className="-mr-2 h-10 w-10" onClick={onClose} aria-label="Close" quiet>
                  <X className="h-5 w-5" />
                </Button>
              </div>
            )}
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

interface ConfirmProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}

/** Confirmation for destructive actions. */
export function ConfirmDialog({ open, title, message, confirmLabel, onConfirm, onCancel, loading }: ConfirmProps) {
  return (
    <Sheet open={open} onClose={onCancel} dialog testId="confirm-dialog">
      <h2 className="font-display text-xl font-semibold">{title}</h2>
      <p className="mt-2 text-muted">{message}</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={onCancel}>Keep it</Button>
        <Button variant="danger" onClick={onConfirm} loading={loading} data-testid="confirm-yes">{confirmLabel}</Button>
      </div>
    </Sheet>
  );
}
