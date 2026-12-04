'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { BookingDetailResponse, BookingDTO, NotificationDTO } from '@/lib/types';
import {
  NEXT_ACTION_LABELS,
  STAGE_LABELS,
  STAGES,
  formatIstDate,
  isHttpsUrl,
  isStage,
  next,
  type Stage,
} from '@/lib/workflow';
import { ConfirmAdvanceSheet } from './ConfirmAdvanceSheet';
import { CopyButton } from './CopyButton';
import { LoadErrorPanel } from './LoadErrorPanel';
import { StageBadge } from './StageBadge';
import { Toast, type ToastMessage } from './Toast';
import { WhatsAppChatPanel } from './WhatsAppChatPanel';

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function BookingDetailClient({ id }: { id: string }) {
  const [booking, setBooking] = useState<BookingDTO | null>(null);
  const [notifications, setNotifications] = useState<NotificationDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [hasLoadError, setHasLoadError] = useState(false);
  // Only the newest load may write state, so a slow refetch can't overwrite a fresher advance.
  const loadSeq = useRef(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (text: string, tone: ToastMessage['tone']) => setToast({ id: Date.now(), text, tone });

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  /** Resolves true when fresh data was applied. */
  const loadDetail = useCallback(async (): Promise<boolean> => {
    const seq = ++loadSeq.current;
    try {
      const res = await fetch(`/api/bookings/${id}`, { cache: 'no-store' });
      if (seq !== loadSeq.current) return false;
      if (res.status === 404) {
        setNotFound(true);
        return false;
      }
      if (!res.ok) throw new Error(`Failed to load booking (${res.status})`);

      const data = (await res.json()) as BookingDetailResponse;
      if (seq !== loadSeq.current) return false;
      setBooking(data.booking);
      setNotifications(data.notifications);
      setNotFound(false);
      setHasLoadError(false);
      return true;
    } catch (err) {
      if (seq !== loadSeq.current) return false;
      console.error('Failed to load booking detail', err);
      setHasLoadError(true);
      return false;
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !submitting) {
        loadDetail();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [loadDetail, submitting]);

  const handleConfirmAdvance = async (videoUrl?: string, simulateFailure = false) => {
    if (!booking) return;
    setSubmitting(true);
    loadSeq.current += 1; // invalidate any refetch already in flight

    try {
      const res = await fetch(`/api/bookings/${booking._id}/advance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expectedStatus: booking.status,
          ...(videoUrl ? { videoUrl } : {}),
          ...(simulateFailure ? { simulateFailure: true } : {}),
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 409) {
        setSheetOpen(false);
        const refreshed = await loadDetail();
        const currentStatus: unknown = data.error?.currentStatus;
        const latestLabel =
          typeof currentStatus === 'string' && isStage(currentStatus)
            ? STAGE_LABELS[currentStatus]
            : 'another stage';
        showToast(
          refreshed
            ? `Already moved to ${latestLabel}. Refreshed.`
            : `Already moved to ${latestLabel}, but refreshing failed. Reload the page.`,
          'warning',
        );
        return;
      }

      if (!res.ok) {
        showToast(data.error?.message || `Could not update stage (${res.status}).`, 'error');
        return;
      }

      const updatedBooking = data.booking as BookingDTO;
      const notif = data.notification as NotificationDTO | null;
      const stageLabel = STAGE_LABELS[updatedBooking.status];
      setBooking(updatedBooking);
      if (notif) setNotifications((prev) => [...prev, notif]);
      setSheetOpen(false);
      if (!notif) {
        showToast(`Moved to ${stageLabel}, but the WhatsApp message could not be recorded.`, 'error');
      } else if (notif.status === 'FAILED') {
        showToast(`Moved to ${stageLabel}, but WhatsApp send failed. Use Retry in chat.`, 'warning');
      } else {
        showToast(`Moved to ${stageLabel} and notified devotee.`, 'success');
      }
    } catch {
      showToast('Network error while updating booking.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = async (notificationId: string) => {
    setRetryingId(notificationId);
    try {
      const res = await fetch(`/api/notifications/${notificationId}/retry`, {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error?.message || `Retry failed (${res.status}).`, 'error');
        return;
      }
      const updated = data.notification as NotificationDTO;
      setNotifications((prev) =>
        prev.map((item) => (item._id === updated._id ? updated : item)),
      );
      if (updated.status === 'SENT') showToast('Message resent and marked Sent.', 'success');
      else showToast('Retry attempted, but WhatsApp send failed again.', 'error');
    } catch {
      showToast('Network error while retrying message.', 'error');
    } finally {
      setRetryingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5" role="status" aria-busy="true">
        <span className="sr-only">Loading booking…</span>
        <div className="h-32 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]" />
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="h-72 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] lg:col-span-5" />
          <div className="h-72 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] lg:col-span-7" />
        </div>
      </div>
    );
  }

  if (hasLoadError && !booking) {
    return <LoadErrorPanel what="this booking" onRetry={() => void loadDetail()} />;
  }

  if (notFound || !booking) {
    return (
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-8 text-center">
        <h1 className="text-lg font-bold text-[var(--ink-primary)]">Booking not found</h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          This booking ID does not exist or may have been removed.
        </p>
        <Link
          href="/"
          className="press mt-4 inline-flex rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-hover)]"
        >
          Back to bookings
        </Link>
      </div>
    );
  }

  const currentStageIndex = STAGES.indexOf(booking.status);
  const nextStage = next(booking.status);
  const primaryButtonLabel = NEXT_ACTION_LABELS[booking.status];

  const reachedAtByStage = new Map<Stage, string>(
    booking.statusHistory.map((entry) => [entry.to, entry.at]),
  );

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/"
          className="-my-2 inline-flex items-center gap-1.5 py-2 text-sm font-semibold text-[var(--ink-secondary)] hover:text-[var(--accent)]"
        >
          <span aria-hidden="true">←</span> All bookings
        </Link>
      </div>

      <section
        aria-labelledby="booking-heading"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-xs font-semibold text-[var(--ink-muted)]">
                {booking.bookingId}
              </span>
              <CopyButton label="Copy ID" value={booking.bookingId} />
              <StageBadge stage={booking.status} />
            </div>
            <h1
              id="booking-heading"
              className="mt-1.5 text-xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-2xl"
            >
              {booking.devotee.name}
            </h1>
            <p className="mt-0.5 font-mono text-xs text-[var(--ink-secondary)]">
              {booking.devotee.phone}
              {booking.devotee.gotra ? ` · Gotra: ${booking.devotee.gotra}` : ''}
            </p>
          </div>

          <div className="rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2 text-right">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
              Dakshina / Amount
            </span>
            <span className="font-mono text-base font-bold text-[var(--ink-primary)]">
              {INR_FORMATTER.format(booking.amount)}
            </span>
          </div>
        </div>

        <dl className="mt-4 grid gap-3 border-t border-[var(--border-subtle)] pt-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-[var(--ink-muted)]">Puja</dt>
            <dd className="font-semibold text-[var(--ink-primary)]">{booking.pujaName}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--ink-muted)]">Temple</dt>
            <dd className="font-semibold text-[var(--ink-primary)]">{booking.templeName}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[var(--ink-muted)]">Scheduled (IST)</dt>
            <dd className="font-semibold text-[var(--ink-primary)]">
              {formatIstDate(booking.pujaDate)}
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <section
          aria-labelledby="workflow-heading"
          className="flex min-w-0 flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs lg:col-span-5"
        >
          <div>
            <h2
              id="workflow-heading"
              className="text-sm font-bold uppercase tracking-wide text-[var(--ink-secondary)]"
            >
              Ritual Progress
            </h2>

            <ol className="mt-5 space-y-5">
              {STAGES.map((stage, index) => {
                const reached = index <= currentStageIndex;
                const isCurrent = index === currentStageIndex;
                const reachedAt = reachedAtByStage.get(stage);

                const stepState = isCurrent ? 'current step' : reached ? 'completed' : 'not started';

                return (
                  <li
                    key={stage}
                    aria-current={isCurrent ? 'step' : undefined}
                    className="relative flex gap-3.5"
                  >
                    {index < STAGES.length - 1 ? (
                      <span
                        aria-hidden="true"
                        // Runs to the next circle even when this step's label wraps.
                        className={`absolute top-7 -bottom-5 left-3.5 w-0.5 -translate-x-1/2 ${
                          index < currentStageIndex ? 'bg-[var(--accent)]' : 'bg-[var(--border-subtle)]'
                        }`}
                      />
                    ) : null}

                    <span
                      aria-hidden="true"
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                        reached
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-page)] text-[var(--ink-muted)]'
                      }`}
                    >
                      {reached ? '✓' : index + 1}
                    </span>

                    <div className="min-w-0 pt-0.5">
                      <p
                        className={`text-sm font-semibold ${
                          reached ? 'text-[var(--ink-primary)]' : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        {STAGE_LABELS[stage]}
                        <span className="sr-only">, {stepState}</span>
                        {isCurrent ? (
                          // Visual tag only; the sr-only text above already says "current step".
                          <span aria-hidden="true" className="ml-2 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">
                            Current
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        {reachedAt ? `${formatIstDate(reachedAt)} IST` : 'Pending'}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="mt-6 border-t border-[var(--border-subtle)] pt-5">
            {nextStage && primaryButtonLabel ? (
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                className="press w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white shadow-xs hover:bg-[var(--accent-hover)]"
              >
                {primaryButtonLabel}
              </button>
            ) : (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-emerald-900">
                    Workflow complete · Video shared with devotee
                  </p>
                  {booking.videoUrl ? (
                    <CopyButton label="Copy link" value={booking.videoUrl} />
                  ) : null}
                </div>
                {booking.videoUrl && isHttpsUrl(booking.videoUrl) ? (
                  <a
                    href={booking.videoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 block truncate font-mono text-xs text-emerald-800 underline"
                  >
                    {booking.videoUrl}
                  </a>
                ) : null}
              </div>
            )}
          </div>
        </section>

        <div className="min-w-0 lg:col-span-7">
          <WhatsAppChatPanel
            devoteeName={booking.devotee.name}
            phone={booking.devotee.phone}
            notifications={notifications}
            retryingId={retryingId}
            onRetry={handleRetry}
          />
        </div>
      </div>

      {sheetOpen && nextStage ? (
        <ConfirmAdvanceSheet
          booking={booking}
          targetStage={nextStage}
          submitting={submitting}
          onCancel={() => setSheetOpen(false)}
          onConfirm={handleConfirmAdvance}
        />
      ) : null}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
