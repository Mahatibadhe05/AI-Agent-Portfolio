import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmationModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmationModal({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  onConfirm,
  onCancel,
}: ConfirmationModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onCancel}
            className="fixed inset-0 bg-[#171526]/40 backdrop-blur-[2px] dark:bg-black/60"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md rounded-2xl border border-[#E7E3EF] bg-white p-6 shadow-xl dark:border-[#2A263A] dark:bg-[#171422]"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    variant === 'danger'
                      ? 'bg-[#FEE2E2] text-[#DC2626] dark:bg-[#3A1922] dark:text-[#F87171]'
                      : 'bg-[#EDE9FE] text-[#7C3AED] dark:bg-[#261D3E] dark:text-[#A78BFA]'
                  }`}
                >
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3
                    id="confirm-modal-title"
                    className="text-base font-semibold text-[#171526] dark:text-[#F5F3FA]"
                  >
                    {title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
                    {description}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCancel}
                aria-label="Close dialog"
                className="rounded-lg p-1.5 text-[#6B7280] transition-colors hover:bg-[#F5F3FA] hover:text-[#171526] dark:hover:bg-[#231F33] dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-xl border border-[#E7E3EF] bg-white px-4 py-2 text-sm font-medium text-[#171526] transition-colors hover:bg-[#F5F3FA] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7C3AED] dark:border-[#2A263A] dark:bg-[#1E1A2D] dark:text-[#E5E1F2] dark:hover:bg-[#28233A]"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className={`rounded-xl px-4 py-2 text-sm font-medium text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  variant === 'danger'
                    ? 'bg-[#DC2626] hover:bg-[#B91C1C] focus-visible:outline-[#DC2626]'
                    : 'bg-[#7C3AED] hover:bg-[#6D28D9] focus-visible:outline-[#7C3AED]'
                }`}
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
