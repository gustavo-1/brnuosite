import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { describeError } from '../lib/errors';

interface ToastAction {
  label: string;
  onClick: () => void;
}

interface Toast {
  id: number;
  message: string;
  tone: 'info' | 'error';
  action?: ToastAction;
}

interface ToastApi {
  show: (message: string, options?: { action?: ToastAction; tone?: 'info' | 'error' }) => void;
  /** Mostra um erro amigável se a Promise falhar (escritas no Firestore). */
  track: (promise: Promise<unknown>, context?: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const show = useCallback<ToastApi['show']>(
    (message, { action, tone = 'info' } = {}) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-2), { id, message, tone, action }]);
      setTimeout(() => dismiss(id), action ? 6000 : tone === 'error' ? 6000 : 3500);
    },
    [dismiss],
  );

  const track = useCallback<ToastApi['track']>(
    (promise, context) => {
      promise.catch((error: unknown) => {
        console.error(context ?? 'Falha ao salvar', error);
        show(`${context ? `${context}: ` : ''}${describeError(error)}`, { tone: 'error' });
      });
    },
    [show],
  );

  const api = useMemo(() => ({ show, track }), [show, track]);

  // Como popover, os avisos ficam na camada superior: aparecem mesmo por cima
  // de um painel (<dialog>) aberto. Reabrir garante que fiquem no topo.
  const region = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = region.current;
    if (!el || typeof el.showPopover !== 'function') return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (toasts.length > 0) el.showPopover();
  }, [toasts]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div ref={region} className="toasts" role="status" aria-live="polite" popover="manual">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast ${toast.tone === 'error' ? 'toast-error' : ''}`}>
            <span>{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  toast.action!.onClick();
                  dismiss(toast.id);
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast precisa do <ToastProvider>');
  return api;
}
