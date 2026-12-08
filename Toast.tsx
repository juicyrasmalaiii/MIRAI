import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import type { ToastMessage } from '../types/analytics';

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}

const TONE_COLOR: Record<ToastMessage['tone'], string> = {
  emerald: 'border-[#B5E48C]/40 text-[#B5E48C]',
  violet: 'border-[#B8A1E3]/40 text-[#B8A1E3]',
  orange: 'border-[#F2A65A]/40 text-[#F2A65A]',
};

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-5 bottom-5 z-50 flex flex-col gap-2"
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={`pointer-events-auto flex items-center gap-3 rounded-lg border bg-[#191B18] px-4 py-2.5 text-xs shadow-xl ${TONE_COLOR[t.tone]}`}
          >
            <span className="text-[#F2F0E8]">{t.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-[#9B9D95] hover:text-[#F2F0E8]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
