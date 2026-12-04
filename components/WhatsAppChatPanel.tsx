'use client';

import { useEffect, useRef } from 'react';
import { formatIstDate, STAGE_LABELS } from '@/lib/workflow';
import type { NotificationDTO } from '@/lib/types';

export function WhatsAppChatPanel({
  devoteeName,
  phone,
  notifications,
  retryingId,
  onRetry,
}: {
  devoteeName: string;
  phone: string;
  notifications: NotificationDTO[];
  retryingId?: string | null;
  onRetry?: (notificationId: string) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Like a chat app: keep the newest message in view when one is added.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [notifications.length]);

  return (
    <section
      aria-label={`WhatsApp messages to ${devoteeName}`}
      className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-xs"
    >
      <div className="flex items-center justify-between gap-3 bg-[var(--wa-header)] px-4 py-3 text-white">
        <div className="min-w-0">
          <h2 id="whatsapp-panel-heading" className="truncate text-sm font-semibold">
            {devoteeName}
          </h2>
          <p className="font-mono text-xs text-emerald-100/90">{phone}</p>
        </div>
        <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium">
          {notifications.length} {notifications.length === 1 ? 'message' : 'messages'}
        </span>
      </div>

      <div
        ref={scrollRef}
        // Focusable so keyboard users can scroll a long history.
        tabIndex={0}
        aria-label="Message history"
        className="flex-1 space-y-3 overflow-y-auto overscroll-contain bg-[var(--wa-canvas)] p-3 min-h-[240px] max-h-[60dvh] sm:p-4 lg:max-h-[540px]"
      >
        {notifications.length === 0 ? (
          <p className="mx-auto max-w-xs rounded-lg bg-white/80 px-3 py-2 text-center text-xs text-[var(--ink-muted)]">
            No messages yet. Each stage update sends one here.
          </p>
        ) : (
          notifications.map((msg) => (
            <article key={msg._id} className="flex justify-end">
              <div
                className={`max-w-[92%] rounded-2xl rounded-tr-sm border bg-[var(--wa-bubble)] px-3.5 py-2.5 shadow-xs ${
                  msg.status === 'FAILED' ? 'border-red-300 ring-1 ring-red-200' : 'border-[var(--wa-bubble-border)]'
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-950/70">
                    {STAGE_LABELS[msg.stage]}
                  </span>
                  {msg.status === 'SENT' ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
                      <span aria-hidden="true">✓✓</span> Sent
                      {msg.attempts && msg.attempts > 1 ? ` (attempt ${msg.attempts})` : ''}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-semibold text-red-800">
                      <span aria-hidden="true">!</span> Not delivered
                    </span>
                  )}
                </div>

                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-stone-900">
                  {msg.body}
                </p>

                {msg.status === 'FAILED' ? (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs text-red-800">
                    <span>{msg.error ?? 'Delivery failed'}</span>
                    {onRetry ? (
                      <button
                        type="button"
                        disabled={retryingId === msg._id}
                        onClick={() => onRetry(msg._id)}
                        className="press min-h-8 rounded-md bg-red-700 px-3 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
                      >
                        {retryingId === msg._id ? 'Retrying…' : 'Retry send'}
                      </button>
                    ) : null}
                  </div>
                ) : null}

                <div className="mt-1.5 flex items-center justify-between gap-3 text-[11px] text-stone-600">
                  <span className="min-w-0 truncate font-mono">
                    {msg.providerMessageId ?? 'No provider ID'}
                  </span>
                  <time dateTime={msg.createdAt} className="whitespace-nowrap">
                    {formatIstDate(msg.createdAt)} IST
                  </time>
                </div>
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
