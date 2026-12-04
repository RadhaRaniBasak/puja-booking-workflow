'use client';

import { useState } from 'react';

export function CopyButton({
  value,
  label = 'Copy',
}: {
  value: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={`${label}: ${value}`}
      className="press hit-area inline-flex min-h-7 items-center rounded-md border border-[var(--border-subtle)] bg-white px-2.5 py-1 font-sans text-[11px] font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
    >
      {copied ? 'Copied' : label}
    </button>
  );
}
