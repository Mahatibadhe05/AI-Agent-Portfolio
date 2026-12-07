import { useCallback, useState } from 'react';
import type { ToastItem, ToastType } from '../types';
import { generateId } from '../utils/formatters';

export function useToast() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (title: string, options?: { description?: string; type?: ToastType; durationMs?: number }) => {
      const id = generateId('toast');
      const item: ToastItem = {
        id,
        title,
        description: options?.description,
        type: options?.type ?? 'info',
      };
      setToasts((prev) => [...prev.slice(-2), item]);
      const duration = options?.durationMs ?? 4200;
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    },
    []
  );

  return { toasts, showToast, dismissToast };
}
