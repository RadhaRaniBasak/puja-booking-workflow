type Props = {
  what: string;
  onRetry: () => void;
};

/** Shown in place of a list when its data could not be loaded, so a failure never reads as "no results". */
export function LoadErrorPanel({ what, onRetry }: Props) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-red-200 bg-red-50 px-6 py-10 text-center"
    >
      <p className="text-base font-semibold text-red-900">Couldn&apos;t load {what}</p>
      <p className="mt-1 text-sm text-red-800">
        The server didn&apos;t respond. Nothing was changed. Check the database connection, then try again.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="press mt-4 min-h-10 rounded-xl bg-red-800 px-4 text-sm font-semibold text-white hover:bg-red-900"
      >
        Try again
      </button>
    </div>
  );
}
