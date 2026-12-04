'use client';

import { useRef, useState } from 'react';
import { useDialogFocus } from './useDialogFocus';
import { isIndianPhone } from '@/lib/workflow';
import type { BookingDTO } from '@/lib/types';

const LABEL_CLASS = 'block text-xs font-semibold text-[var(--ink-secondary)]';
const INPUT_CLASS =
  'mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--accent)]';

function defaultIstDateTimeLocal(): string {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}T07:00`;
}

export function CreateBookingModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (booking: BookingDTO) => void;
}) {
  const [devoteeName, setDevoteeName] = useState('');
  const [phone, setPhone] = useState('+91');
  const [gotra, setGotra] = useState('');
  const [pujaName, setPujaName] = useState('Rudrabhishek');
  const [templeName, setTempleName] = useState('Kashi Vishwanath');
  const [pujaDate, setPujaDate] = useState(defaultIstDateTimeLocal);
  const [amount, setAmount] = useState('2100');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, onClose, !submitting);
  const errorField = error?.includes('+91') ? 'phone' : error?.includes('whole rupees') ? 'amount' : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isIndianPhone(phone)) {
      setError('Enter a valid +91 mobile number (e.g. +919876543210).');
      return;
    }

    const parsedAmount = Number.parseInt(amount, 10);
    if (!Number.isInteger(parsedAmount) || parsedAmount < 0) {
      setError('Amount must be whole rupees.');
      return;
    }

    setSubmitting(true);
    try {
      const isoIst = `${pujaDate}:00+05:30`;
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          devoteeName,
          phone,
          gotra,
          pujaName,
          templeName,
          pujaDate: new Date(isoIst).toISOString(),
          amount: parsedAmount,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error?.message || `Could not create booking (${res.status}).`);
        return;
      }

      onCreated(data.booking as BookingDTO);
    } catch {
      setError('Network error while creating booking.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-booking-title"
      className="fixed inset-0 z-40 flex items-end justify-center bg-stone-950/45 outline-none sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xl sm:rounded-2xl sm:p-6 animate-sheet-up"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
              Booking Confirmed + WhatsApp
            </p>
            <h2
              id="create-booking-title"
              className="mt-0.5 text-lg font-bold text-[var(--ink-primary)]"
            >
              Create new puja booking
            </h2>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="-mt-1 -mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="cb-name" className={LABEL_CLASS}>
              Devotee name
            </label>
            <input
              id="cb-name"
              maxLength={120}
              required
              autoFocus
              value={devoteeName}
              onChange={(e) => setDevoteeName(e.target.value)}
              placeholder="Aarav Sharma"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="cb-phone" className={LABEL_CLASS}>
              WhatsApp phone (+91)
            </label>
            <input
              id="cb-phone"
              required
              aria-invalid={errorField === 'phone'}
              aria-describedby={errorField === 'phone' ? 'cb-error' : undefined}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+919876543210"
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>

          <div>
            <label htmlFor="cb-gotra" className={LABEL_CLASS}>
              Gotra (optional)
            </label>
            <input
              id="cb-gotra"
              maxLength={60}
              value={gotra}
              onChange={(e) => setGotra(e.target.value)}
              placeholder="Kashyap"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="cb-puja" className={LABEL_CLASS}>
              Puja name
            </label>
            <input
              id="cb-puja"
              maxLength={120}
              required
              value={pujaName}
              onChange={(e) => setPujaName(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="cb-temple" className={LABEL_CLASS}>
              Temple
            </label>
            <input
              id="cb-temple"
              maxLength={120}
              required
              value={templeName}
              onChange={(e) => setTempleName(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="cb-date" className={LABEL_CLASS}>
              Puja date &amp; time (IST)
            </label>
            <input
              id="cb-date"
              type="datetime-local"
              required
              value={pujaDate}
              onChange={(e) => setPujaDate(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="cb-amount" className={LABEL_CLASS}>
              Amount (INR)
            </label>
            <input
              id="cb-amount"
              aria-invalid={errorField === 'amount'}
              aria-describedby={errorField === 'amount' ? 'cb-error' : undefined}
              type="number"
              min={0}
              step={1}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>
        </div>

        {error ? (
          <p id="cb-error" role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </p>
        ) : null}

        <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-xl border border-[var(--border-subtle)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="press rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            {submitting ? 'Creating...' : 'Create & send confirmation'}
          </button>
        </div>
      </form>
    </div>
  );
}
