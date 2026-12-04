import { STAGE_LABELS, type Stage } from '@/lib/workflow';

const SHORT_LABELS: Record<Stage, string> = {
  BOOKING_CONFIRMED: 'Confirmed',
  PUJA_STARTED: 'Started',
  PUJA_COMPLETED: 'Completed',
  VIDEO_AVAILABLE: 'Video ready',
};

const STYLES: Record<Stage, string> = {
  BOOKING_CONFIRMED: 'border-amber-200 bg-amber-50 text-amber-900',
  PUJA_STARTED: 'border-orange-200 bg-orange-50 text-orange-900',
  PUJA_COMPLETED: 'border-sky-200 bg-sky-50 text-sky-900',
  VIDEO_AVAILABLE: 'border-emerald-200 bg-emerald-50 text-emerald-900',
};

const DOTS: Record<Stage, string> = {
  BOOKING_CONFIRMED: 'bg-amber-500',
  PUJA_STARTED: 'bg-orange-500',
  PUJA_COMPLETED: 'bg-sky-500',
  VIDEO_AVAILABLE: 'bg-emerald-600',
};

export function StageBadge({
  stage,
  compact = false,
}: {
  stage: Stage;
  compact?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${STYLES[stage]}`}
    >
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${DOTS[stage]}`} />
      {compact ? SHORT_LABELS[stage] : STAGE_LABELS[stage]}
    </span>
  );
}
