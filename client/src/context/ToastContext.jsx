import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertTriangle, Info, X, ShieldAlert } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((message, type = 'info', duration = 4000) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-4), { id, message, type }]);
    if (duration > 0) {
      setTimeout(() => removeToast(id), duration);
    }
    return id;
  }, [removeToast]);

  const value = {
    toast: addToast,
    success: (msg, d) => addToast(msg, 'success', d),
    error: (msg, d) => addToast(msg, 'error', d),
    warning: (msg, d) => addToast(msg, 'warning', d),
    info: (msg, d) => addToast(msg, 'info', d),
  };

  const styles = {
    success: 'border-[#00D09C]/40 bg-[#0d1f26] text-white',
    error: 'border-[#EF4444]/40 bg-[#23121a] text-white',
    warning: 'border-[#F59E0B]/40 bg-[#241b11] text-white',
    info: 'border-[#38BDF8]/40 bg-[#101e33] text-white',
  };

  const icons = {
    success: <CheckCircle2 className="h-4 w-4 shrink-0 text-[#00D09C]" />,
    error: <ShieldAlert className="h-4 w-4 shrink-0 text-[#EF4444]" />,
    warning: <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B]" />,
    info: <Info className="h-4 w-4 shrink-0 text-[#38BDF8]" />,
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed right-3 top-16 z-50 flex w-[calc(100vw-1.5rem)] max-w-sm flex-col gap-2 sm:right-5 sm:top-5"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`animate-slide-up pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm shadow-2xl backdrop-blur-md ${styles[t.type] || styles.info}`}
          >
            <div className="mt-0.5">{icons[t.type] || icons.info}</div>
            <p className="flex-1 leading-snug text-slate-100">{t.message}</p>
            <button
              type="button"
              onClick={() => removeToast(t.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
