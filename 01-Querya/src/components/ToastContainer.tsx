import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import type { ToastItem } from '../types';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const ICONS = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: AlertCircle,
};

const ICON_STYLES = {
  info: 'text-[#7C3AED] dark:text-[#A78BFA]',
  success: 'text-[#16A34A] dark:text-[#4ADE80]',
  warning: 'text-amber-600 dark:text-amber-400',
  error: 'text-[#DC2626] dark:text-[#F87171]',
};

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const Icon = ICONS[toast.type];
          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-[#E7E3EF] bg-white p-3.5 shadow-lg dark:border-[#2A263A] dark:bg-[#191625]"
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${ICON_STYLES[toast.type]}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-[#171526] dark:text-[#F5F3FA]">
                  {toast.title}
                </p>
                {toast.description && (
                  <p className="mt-0.5 text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
                    {toast.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                aria-label="Dismiss notification"
                className="rounded-lg p-1 text-[#6B7280] transition-colors hover:bg-[#F5F3FA] hover:text-[#171526] dark:hover:bg-[#262138] dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
