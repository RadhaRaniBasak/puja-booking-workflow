'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

type Props = {
  href: string;
  className?: string;
  children: ReactNode;
};

/** Header link that tells assistive tech (and the eye) which section is open. */
export function NavLink({ href, className = '', children }: Props) {
  const pathname = usePathname();
  const isCurrent = href === '/' ? pathname === '/' || pathname.startsWith('/bookings') : pathname.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={isCurrent ? 'page' : undefined}
      className={`${className} aria-[current=page]:bg-[var(--surface-subtle)] aria-[current=page]:text-[var(--ink-primary)]`}
    >
      {children}
    </Link>
  );
}
