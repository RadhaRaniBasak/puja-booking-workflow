'use client';

type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface ToastMessage {
  id: number;
  text: string;
  tone: ToastTone;
}

const TONE_STYLES: Record<ToastTone, string> = {
  info: 'border-stone-300 bg-stone-900 text-white',
  success: 'border-emerald-700 bg-emerald-900 text-emerald-50',
  warning: 'border-amber-400 bg-amber-950 text-amber-50',
  error: 'border-red-400 bg-red-950 text-red-50',
};

export function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastMessage | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;

  return (
    <div
      // Errors and warnings interrupt; confirmations wait politely.
      role={toast.tone === 'error' || toast.tone === 'warning' ? 'alert' : 'status'}
      // Top on phones so the toast never covers the primary action at the bottom.
      className="fixed top-16 left-1/2 z-50 sm:top-auto sm:bottom-4 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 animate-sheet-up"
    >
      <div
        className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${TONE_STYLES[toast.tone]}`}
      >
        <span>{toast.text}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="min-h-10 shrink-0 rounded px-2.5 text-xs opacity-80 transition-opacity hover:opacity-100"
        >
          Close
        </button>
      </div>
    </div>
  );
}
