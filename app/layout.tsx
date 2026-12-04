import type { Metadata } from 'next';
import Link from 'next/link';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { NavLink } from '@/components/NavLink';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Aaradhya Setu · Puja Operations',
  description: 'Puja booking workflow and devotee WhatsApp notifications',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${jetbrains.variable}`}>
      <body className="min-h-screen flex flex-col">
        <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]/95 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-sm font-bold text-white shadow-xs"
              >
                AS
              </span>
              <div className="leading-tight">
                <span className="block text-sm font-bold tracking-tight text-[var(--ink-primary)]">
                  Aaradhya Setu
                </span>
                <span className="block text-[11px] font-medium text-[var(--ink-muted)]">
                  Puja Operations
                </span>
              </div>
            </Link>

            <nav aria-label="Primary" className="flex items-center gap-2 sm:gap-3">
              <NavLink
                href="/"
                className="inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
              >
                Bookings
              </NavLink>
              <NavLink
                href="/notifications"
                className="inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
              >
                Notifications Log
              </NavLink>
              <span className="hidden rounded-full border border-amber-200 bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-amber-900 sm:inline-block">
                Mock WhatsApp Active
              </span>
            </nav>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </body>
    </html>
  );
}
