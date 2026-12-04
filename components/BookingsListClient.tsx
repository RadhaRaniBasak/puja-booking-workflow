'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { BookingCounts, BookingDTO, BookingListResponse } from '@/lib/types';
import { SEARCH_MAX_LENGTH, formatIstDate, type FilterStatus } from '@/lib/workflow';
import { CreateBookingModal } from './CreateBookingModal';
import { LoadErrorPanel } from './LoadErrorPanel';
import { StageBadge } from './StageBadge';

const FILTER_CHIPS: { value: FilterStatus; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'BOOKING_CONFIRMED', label: 'Confirmed' },
  { value: 'PUJA_STARTED', label: 'Started' },
  { value: 'PUJA_COMPLETED', label: 'Completed' },
  { value: 'VIDEO_AVAILABLE', label: 'Video ready' },
];

const EMPTY_COUNTS: BookingCounts = {
  ALL: 0,
  BOOKING_CONFIRMED: 0,
  PUJA_STARTED: 0,
  PUJA_COMPLETED: 0,
  VIDEO_AVAILABLE: 0,
};

export function BookingsListClient({
  initialQuery,
  initialStatus,
}: {
  initialQuery: string;
  initialStatus: FilterStatus;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [status, setStatus] = useState<FilterStatus>(initialStatus);
  const [bookings, setBookings] = useState<BookingDTO[]>([]);
  const [counts, setCounts] = useState<BookingCounts>(EMPTY_COUNTS);
  const [loading, setLoading] = useState(true);
  const [hasLoadError, setHasLoadError] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (event.key === '/' && !isTyping) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 200);
    return () => clearTimeout(timer);
  }, [query]);

  const search = useMemo(() => {
    const params = new URLSearchParams();
    if (debouncedQuery) params.set('q', debouncedQuery);
    if (status !== 'ALL') params.set('status', status);
    return params.toString();
  }, [debouncedQuery, status]);

  useEffect(() => {
    window.history.replaceState(null, '', search ? `/?${search}` : '/');
  }, [search]);

  const fetchBookings = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);

    try {
      const res = await fetch(`/api/bookings?${search}`, {
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('Could not load bookings');

      const data = (await res.json()) as BookingListResponse;
      setBookings(data.bookings);
      setCounts(data.counts);
      setHasLoadError(false);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setHasLoadError(true);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    fetchBookings();
    return () => abortRef.current?.abort();
  }, [fetchBookings]);

  const clearFilters = () => {
    setQuery('');
    setDebouncedQuery('');
    setStatus('ALL');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
            Puja Bookings
          </h1>
          <p className="text-sm text-[var(--ink-secondary)]">
            Advance each ritual stage and send devotee WhatsApp updates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="press self-start rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[var(--accent-hover)] sm:self-auto"
        >
          + New booking
        </button>
      </div>

      <section
        aria-label="Filter bookings"
        className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs"
      >
        <div className="relative">
          <label htmlFor="booking-search" className="sr-only">
            Search by booking ID, devotee name, phone, or puja
          </label>
          <input
            ref={searchInputRef}
            id="booking-search"
            type="search"
            maxLength={SEARCH_MAX_LENGTH}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by Booking ID, devotee, phone, or puja (press /)"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-page)] px-4 py-2.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--accent)] focus:bg-white focus:ring-2 focus:ring-orange-200"
          />
        </div>

        <nav aria-label="Filter by stage" className="flex flex-wrap gap-x-2 gap-y-2.5">
          {FILTER_CHIPS.map((chip) => {
            const active = status === chip.value;
            return (
              <button
                key={chip.value}
                type="button"
                aria-pressed={active}
                onClick={() => setStatus(chip.value)}
                className={`press hit-area inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-xs'
                    : 'border-[var(--border-subtle)] bg-white text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]'
                }`}
              >
                <span>{chip.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] ${
                    active ? 'bg-black/25 text-white' : 'bg-[var(--surface-subtle)] text-[var(--ink-muted)]'
                  }`}
                >
                  {counts[chip.value]}
                </span>
              </button>
            );
          })}
        </nav>
      </section>

      {loading ? (
        <div className="space-y-3" role="status" aria-busy="true">
          <span className="sr-only">Loading bookings…</span>
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="h-16 animate-pulse rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)]"
            />
          ))}
        </div>
      ) : hasLoadError ? (
        <LoadErrorPanel what="bookings" onRetry={fetchBookings} />
      ) : bookings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-card)] px-6 py-12 text-center">
          <p className="text-base font-semibold text-[var(--ink-primary)]">No bookings match</p>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Try another booking ID, devotee name, or stage filter.
          </p>
          {query || status !== 'ALL' ? (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-white px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
            >
              Clear filters
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-xs md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-xs font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
                <tr>
                  <th className="px-4 py-3">Booking ID</th>
                  <th className="px-4 py-3">Devotee</th>
                  <th className="px-4 py-3">Puja</th>
                  <th className="px-4 py-3">Temple</th>
                  <th className="px-4 py-3">Puja Date (IST)</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {bookings.map((b) => (
                  <tr key={b._id} className="transition-colors hover:bg-[var(--surface-page)]">
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[var(--ink-primary)]">
                      <Link href={`/bookings/${b._id}`} className="hover:text-[var(--accent)]">
                        {b.bookingId}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-[var(--ink-primary)]">
                      {b.devotee.name}
                    </td>
                    <td className="px-4 py-3.5 text-[var(--ink-secondary)]">{b.pujaName}</td>
                    <td className="px-4 py-3.5 text-[var(--ink-secondary)]">{b.templeName}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-xs text-[var(--ink-secondary)]">
                      {formatIstDate(b.pujaDate)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StageBadge stage={b.status} compact />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Link
                        href={`/bookings/${b._id}`}
                        className="press hit-area inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {bookings.map((b) => (
              <li key={b._id}>
                <Link
                  href={`/bookings/${b._id}`}
                  className="block rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs transition-colors active:bg-[var(--surface-subtle)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[var(--ink-muted)]">
                      {b.bookingId}
                    </span>
                    <StageBadge stage={b.status} compact />
                  </div>
                  <p className="mt-1.5 text-base font-bold text-[var(--ink-primary)]">
                    {b.devotee.name}
                  </p>
                  <p className="text-sm text-[var(--ink-secondary)]">
                    {b.pujaName} · {b.templeName}
                  </p>
                  <p className="mt-2 text-xs font-medium text-[var(--ink-muted)]">
                    {formatIstDate(b.pujaDate)} IST
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {createOpen ? (
        <CreateBookingModal
          onClose={() => setCreateOpen(false)}
          onCreated={(booking) => {
            setCreateOpen(false);
            router.push(`/bookings/${booking._id}`);
          }}
        />
      ) : null}
    </div>
  );
}
