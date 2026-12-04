import { BookingsListClient } from '@/components/BookingsListClient';
import { SEARCH_MAX_LENGTH, normalizeStatusParam } from '@/lib/workflow';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const params = await searchParams;
  // Trim a shared link's query to what the API accepts, so it never opens on an error.
  const initialQuery = typeof params.q === 'string' ? params.q.slice(0, SEARCH_MAX_LENGTH) : '';
  const initialStatus = normalizeStatusParam(
    typeof params.status === 'string' ? params.status : undefined,
  );

  return (
    <BookingsListClient
      initialQuery={initialQuery}
      initialStatus={initialStatus}
    />
  );
}
