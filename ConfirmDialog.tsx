import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'neutral';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          aria-describedby="confirm-dialog-desc"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            onClick={() => !busy && onCancel()}
            className="fixed inset-0 bg-black/65"
            aria-hidden="true"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 4 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md rounded-xl border border-[#D8DBD2] bg-white p-6 shadow-2xl dark:border-[#343A31] dark:bg-[#191C18]"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                {tone === 'danger' && (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#BE123C] dark:text-[#E47D83]" />
                )}
                <h2 id="confirm-dialog-title" className="text-base font-semibold text-[#161814] dark:text-[#F1F0E9]">
                  {title}
                </h2>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onCancel}
                aria-label="Close dialog"
                className="rounded p-1 text-[#585C52] hover:bg-[#E7E9E1] dark:text-[#9A9D93] dark:hover:bg-[#22261F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p id="confirm-dialog-desc" className="mt-3 text-sm leading-relaxed text-[#585C52] dark:text-[#9A9D93]">
              {description}
            </p>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={onCancel}
                className="rounded-lg border border-[#D8DBD2] bg-transparent px-4 py-2 text-xs font-medium text-[#161814] transition-colors hover:bg-[#F0F1EC] disabled:opacity-50 dark:border-[#343A31] dark:text-[#F1F0E9] dark:hover:bg-[#22261F]"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onConfirm}
                className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
                  tone === 'danger'
                    ? 'bg-[#E47D83] text-[#10120F] hover:bg-[#ec959a]'
                    : 'bg-[#D6F379] text-[#10120F] hover:bg-[#e1f79a]'
                }`}
              >
                {busy ? 'Processing...' : confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
