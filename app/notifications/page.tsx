'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { NotificationLogItemDTO, NotificationLogResponse } from '@/lib/types';
import { STAGE_LABELS, STAGES, formatIstDate, type Stage } from '@/lib/workflow';
import { LoadErrorPanel } from '@/components/LoadErrorPanel';
import { Toast, type ToastMessage } from '@/components/Toast';

type DeliveryFilter = 'ALL' | 'SENT' | 'FAILED';

export default function NotificationsLogPage() {
  const [statusFilter, setStatusFilter] = useState<DeliveryFilter>('ALL');
  const [stageFilter, setStageFilter] = useState<'ALL' | Stage>('ALL');
  const [items, setItems] = useState<NotificationLogItemDTO[]>([]);
  const [counts, setCounts] = useState({ ALL: 0, SENT: 0, FAILED: 0 });
  const [loading, setLoading] = useState(true);
  const [hasLoadError, setHasLoadError] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const loadLog = useCallback(async () => {
    // Abort the previous load so a slow response for an old filter can't overwrite this one.
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (stageFilter !== 'ALL') params.set('stage', stageFilter);

      const res = await fetch(`/api/notifications?${params.toString()}`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Load failed (${res.status})`);
      const data = (await res.json()) as NotificationLogResponse;
      setItems(data.notifications);
      setCounts(data.counts);
      setHasLoadError(false);
    } catch (err) {
      if (controller.signal.aborted) return;
      console.error('Failed to load notifications', err);
      setHasLoadError(true);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [statusFilter, stageFilter]);

  useEffect(() => {
    loadLog();
    return () => abortRef.current?.abort();
  }, [loadLog]);

  const notify = (text: string, tone: ToastMessage['tone']) => setToast({ id: Date.now(), text, tone });

  const handleRetry = async (notificationId: string) => {
    setRetryingId(notificationId);
    try {
      const res = await fetch(`/api/notifications/${notificationId}/retry`, {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(data.error?.message || `Retry failed (${res.status}).`, 'error');
        return;
      }
      await loadLog();
      if (data.notification?.status === 'SENT') notify('Notification resent successfully.', 'success');
      else notify('Retry attempted, but WhatsApp send failed again.', 'error');
    } catch {
      notify('Network error while retrying.', 'error');
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
          WhatsApp Delivery Log
        </h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          Audit trail of every rendered devotee message across bookings.
        </p>
      </div>

      <section
        aria-label="Filter notifications"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs"
      >
        <div className="flex flex-wrap gap-2">
          {(['ALL', 'SENT', 'FAILED'] as DeliveryFilter[]).map((key) => {
            const active = statusFilter === key;
            const label = key === 'ALL' ? 'All' : key === 'SENT' ? 'Sent' : 'Failed';
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(key)}
                className={`press hit-area inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                    : 'border-[var(--border-subtle)] bg-white text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]'
                }`}
              >
                <span>{label}</span>
                <span className="rounded-full bg-black/10 px-1.5 py-0.5 font-mono text-[11px]">
                  {counts[key]}
                </span>
              </button>
            );
          })}
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-secondary)]">
          <span>Stage</span>
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as 'ALL' | Stage)}
            className="rounded-xl border border-[var(--border-subtle)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
          >
            <option value="ALL">All stages</option>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {STAGE_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
      </section>

      {loading ? (
        <div className="space-y-3" role="status" aria-busy="true">
          <span className="sr-only">Loading messages…</span>
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]"
            />
          ))}
        </div>
      ) : hasLoadError ? (
        <LoadErrorPanel what="the delivery log" onRetry={loadLog} />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-card)] px-6 py-12 text-center">
          <p className="text-base font-semibold text-[var(--ink-primary)]">
            No notifications match
          </p>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Try switching the delivery status or stage filter.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={item._id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {item.bookingRef ? (
                    <Link
                      href={`/bookings/${item.bookingRef._id}`}
                      className="font-mono text-xs font-bold text-[var(--accent)] hover:underline"
                    >
                      {item.bookingRef.bookingId}
                    </Link>
                  ) : null}
                  <span className="text-sm font-semibold text-[var(--ink-primary)]">
                    {item.bookingRef?.devoteeName ?? item.to}
                  </span>
                  <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--ink-secondary)]">
                    {STAGE_LABELS[item.stage]}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <time
                    dateTime={item.createdAt}
                    className="text-xs text-[var(--ink-muted)]"
                  >
                    {formatIstDate(item.createdAt)} IST
                  </time>
                  {item.status === 'SENT' ? (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                      ✓✓ Sent
                    </span>
                  ) : (
                    <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-800">
                      Failed
                    </span>
                  )}
                </div>
              </div>

              <p className="mt-2.5 rounded-xl border border-[var(--wa-bubble-border)] bg-[var(--wa-bubble)] px-3.5 py-2.5 text-sm text-stone-900">
                {item.body}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
                <span className="font-mono">
                  {item.to}
                  {item.providerMessageId ? ` · ${item.providerMessageId}` : ''}
                  {item.error ? ` · ${item.error}` : ''}
                </span>

                {item.status === 'FAILED' ? (
                  <button
                    type="button"
                    disabled={retryingId === item._id}
                    onClick={() => handleRetry(item._id)}
                    className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
                  >
                    {retryingId === item._id ? 'Retrying...' : 'Retry send'}
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
