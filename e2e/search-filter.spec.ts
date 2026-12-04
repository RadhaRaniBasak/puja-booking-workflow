import { expect, test } from '@playwright/test';
import { advanceBy, createBooking, uniqueTag } from './helpers';

test.describe('search and stage filter', () => {
  test('narrows by name, phone and booking id; chips filter by stage; the URL keeps both', async ({ page, request }) => {
    const tag = uniqueTag();
    const alpha = await createBooking(request, { devoteeName: `Alpha ${tag}` });
    const beta = await createBooking(request, { devoteeName: `Beta ${tag}` });
    await advanceBy(request, beta, 1); // beta → Puja Started

    await page.goto('/');
    const search = page.getByRole('searchbox', { name: /Search by booking ID/ });
    const rows = page.getByRole('row').filter({ hasText: tag });
    const chips = page.getByRole('navigation', { name: 'Filter by stage' });

    await search.fill(tag);
    await expect(rows).toHaveCount(2);

    await chips.getByRole('button', { name: /^Started/ }).click();
    await expect(chips.getByRole('button', { name: /^Started/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(`Beta ${tag}`);
    await expect(page).toHaveURL(new RegExp(`[?&]q=${tag}.*status=PUJA_STARTED`));

    // A reload (or a shared link) restores the same view.
    await page.reload();
    await expect(search).toHaveValue(tag);
    await expect(rows).toHaveCount(1);

    await chips.getByRole('button', { name: /^All/ }).click();
    await search.fill(alpha.devotee.phone);
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(`Alpha ${tag}`);

    await search.fill(beta.bookingId);
    await expect(page.getByRole('row').filter({ hasText: beta.bookingId })).toHaveCount(1);
    await expect(page.getByRole('row').filter({ hasText: `Alpha ${tag}` })).toHaveCount(0);
  });

  test('treats regex characters literally and offers a way back from an empty result', async ({ page }) => {
    await page.goto('/');
    const search = page.getByRole('searchbox', { name: /Search by booking ID/ });

    await search.fill('.*');
    await expect(page.getByText('No bookings match')).toBeVisible();

    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(search).toHaveValue('');
    await expect(page).toHaveURL(/\/$/);
  });

  test('caps the search at 64 characters instead of failing the list', async ({ page }) => {
    await page.goto('/');
    const search = page.getByRole('searchbox', { name: /Search by booking ID/ });
    await search.fill('x'.repeat(100));
    await expect(search).toHaveValue('x'.repeat(64));
    await expect(page.getByText('No bookings match')).toBeVisible();
    await expect(page.getByText(/Couldn.t load/)).toHaveCount(0);

    // An over-long shared link opens on results, not the error panel.
    await page.goto(`/?q=${'y'.repeat(100)}`);
    await expect(page.getByText('No bookings match')).toBeVisible();
    await expect(page.getByText(/Couldn.t load/)).toHaveCount(0);
  });
});
