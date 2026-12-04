'use client';

import { useRef, useState } from 'react';
import { useDialogFocus } from './useDialogFocus';
import type { BookingDTO } from '@/lib/types';
import {
  STAGE_LABELS,
  TEMPLATES,
  buildTemplateVars,
  isHttpsUrl,
  render,
  type Stage,
} from '@/lib/workflow';

interface ConfirmAdvanceSheetProps {
  booking: BookingDTO;
  targetStage: Stage;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: (videoUrl?: string, simulateFailure?: boolean) => void;
}

export function ConfirmAdvanceSheet({
  booking,
  targetStage,
  submitting,
  onCancel,
  onConfirm,
}: ConfirmAdvanceSheetProps) {
  const [videoUrl, setVideoUrl] = useState('');
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const needsVideo = targetStage === 'VIDEO_AVAILABLE';
  const trimmedUrl = videoUrl.trim();
  const urlValid = !needsVideo || isHttpsUrl(trimmedUrl);
  // Show the error once the admin has typed something or tried to submit, not on open.
  const showUrlError = needsVideo && !urlValid && (trimmedUrl.length > 0 || attempted);
  const urlInputRef = useRef<HTMLInputElement>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, onCancel, !submitting);

  const previewText = (() => {
    const vars = buildTemplateVars(
      booking,
      needsVideo ? trimmedUrl || 'https://...' : undefined,
    );
    try {
      return render(TEMPLATES[targetStage], vars);
    } catch (err) {
      return err instanceof Error ? err.message : 'Unable to preview message';
    }
  })();

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (!urlValid) {
      setAttempted(true);
      urlInputRef.current?.focus();
      return;
    }
    onConfirm(needsVideo ? trimmedUrl : undefined, simulateFailure);
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-sheet-title"
      aria-describedby="confirm-preview"
      className="fixed inset-0 z-40 flex items-end justify-center bg-stone-950/45 p-0 outline-none sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) onCancel();
      }}
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl sm:p-6 animate-sheet-up"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
              Next stage · {STAGE_LABELS[targetStage]}
            </p>
            <h2
              id="confirm-sheet-title"
              className="mt-0.5 text-lg font-bold text-[var(--ink-primary)]"
            >
              Confirm update &amp; WhatsApp message
            </h2>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="Close dialog"
            className="-mt-1 -mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
          >
            ✕
          </button>
        </div>

        {needsVideo ? (
          <div className="mt-4">
            <label
              htmlFor="video-url-input"
              className="block text-xs font-semibold text-[var(--ink-secondary)]"
            >
              Ritual video link (must start with https://)
            </label>
            <input
              id="video-url-input"
              ref={urlInputRef}
              type="url"
              inputMode="url"
              required
              autoFocus
              aria-invalid={showUrlError}
              aria-describedby={showUrlError ? 'video-url-error' : undefined}
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://videos.aaradhyasetu.com/puja/as-1042"
              className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-white px-3.5 py-2.5 font-mono text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-orange-200"
            />
            {showUrlError ? (
              <p id="video-url-error" role="alert" className="mt-1.5 text-xs font-medium text-red-700">
                Enter a valid link starting with https://
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-4">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 text-xs text-[var(--ink-secondary)]">
            <span className="font-semibold">Exact message to {booking.devotee.name}</span>
            <span className="font-mono">{booking.devotee.phone}</span>
          </div>
          <div
            id="confirm-preview"
            className="rounded-xl border border-[var(--wa-bubble-border)] bg-[var(--wa-bubble)] p-3.5 text-sm leading-relaxed text-stone-900 break-words">
            {previewText}
          </div>
        </div>

        <label className="mt-4 flex items-center gap-2 text-xs text-[var(--ink-muted)] select-none">
          <input
            type="checkbox"
            checked={simulateFailure}
            onChange={(e) => setSimulateFailure(e.target.checked)}
            className="h-4 w-4 shrink-0 rounded border-[var(--border-subtle)] accent-[var(--accent)]"
          />
          <span>Simulate WhatsApp send failure (tests stage persistence + retry)</span>
        </label>

        <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="rounded-xl border border-[var(--border-subtle)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="press rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Sending…' : 'Send and update'}
          </button>
        </div>
      </form>
    </div>
  );
}
