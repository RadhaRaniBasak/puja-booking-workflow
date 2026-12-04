import { expect, test } from '@playwright/test';
import { createBooking, currentStep, getDetail, openBooking } from './helpers';

test('two tabs advancing the same booking at once: one wins, the other gets a 409, exactly one message', async ({ browser, request }) => {
  const booking = await createBooking(request);

  // Two separate browser contexts = two admins (or two tabs) with their own state.
  const [ctxA, ctxB] = await Promise.all([browser.newContext(), browser.newContext()]);
  const [tabA, tabB] = await Promise.all([ctxA.newPage(), ctxB.newPage()]);
  await Promise.all([openBooking(tabA, booking._id), openBooking(tabB, booking._id)]);

  // Both admins open the confirm sheet while the booking is still at Booking Confirmed.
  for (const tab of [tabA, tabB]) {
    await tab.getByRole('button', { name: 'Mark Puja Started' }).click();
    await expect(tab.getByRole('dialog')).toBeVisible();
  }

  const advanceStatus = (tab: typeof tabA) =>
    tab.waitForResponse((r) => r.url().endsWith(`/api/bookings/${booking._id}/advance`)).then((r) => r.status());
  const statusesPromise = Promise.all([advanceStatus(tabA), advanceStatus(tabB)]);
  await Promise.all([
    tabA.getByRole('button', { name: 'Send and update' }).click(),
    tabB.getByRole('button', { name: 'Send and update' }).click(),
  ]);
  const statuses = await statusesPromise;
  expect([...statuses].sort()).toEqual([200, 409]);

  const [winner, loser] = statuses[0] === 200 ? [tabA, tabB] : [tabB, tabA];
  await expect(winner.getByText('Moved to Puja Started and notified devotee.')).toBeVisible();
  await expect(loser.getByText('Already moved to Puja Started. Refreshed.')).toBeVisible();

  // Both tabs end on the same, real state.
  for (const tab of [winner, loser]) {
    await expect(tab.getByRole('dialog')).toBeHidden();
    await expect(currentStep(tab)).toContainText('Puja Started');
    await expect(tab.getByRole('region', { name: /WhatsApp messages to/ }).getByRole('article')).toHaveCount(2);
  }

  const { booking: saved, notifications } = await getDetail(request, booking._id);
  expect(saved.status).toBe('PUJA_STARTED');
  expect(notifications.filter((n) => n.stage === 'PUJA_STARTED')).toHaveLength(1);
  expect(notifications).toHaveLength(2);

  await Promise.all([ctxA.close(), ctxB.close()]);
});
