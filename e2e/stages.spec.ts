import { expect, test } from '@playwright/test';
import { currentStep, getDetail, uniquePhone, uniqueTag } from './helpers';

const VIDEO_URL = 'https://videos.aaradhyasetu.com/puja/e2e';

test('a booking created in the UI moves through all four stages, one WhatsApp message each', async ({ page, request }) => {
  const name = `Stages ${uniqueTag()}`;

  await page.goto('/');
  await page.getByRole('button', { name: /New booking/ }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Devotee name').fill(name);
  await form.getByLabel('WhatsApp phone (+91)').fill(uniquePhone());
  await form.getByLabel('Puja name').fill('Satyanarayan Katha');
  await form.getByLabel('Temple').fill('ISKCON Juhu');
  await form.getByRole('button', { name: 'Create & send confirmation' }).click();

  await expect(page).toHaveURL(/\/bookings\/[a-f0-9]{24}$/);
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(currentStep(page)).toContainText('Booking Confirmed');
  const id = page.url().split('/').pop()!;

  const steps = [
    { action: 'Mark Puja Started', stage: 'Puja Started', preview: 'has begun' },
    { action: 'Mark Puja Completed', stage: 'Puja Completed', preview: 'is complete' },
    { action: 'Add video and notify', stage: 'Video Available', preview: VIDEO_URL, video: true },
  ];

  for (const step of steps) {
    await page.getByRole('button', { name: step.action }).click();
    const sheet = page.getByRole('dialog');
    if (step.video) await sheet.getByLabel(/Ritual video link/).fill(VIDEO_URL);
    // The sheet shows the exact message before anything is sent.
    await expect(sheet.locator('#confirm-preview')).toContainText(step.preview);
    await sheet.getByRole('button', { name: 'Send and update' }).click();

    await expect(page.getByText(`Moved to ${step.stage} and notified devotee.`)).toBeVisible();
    await expect(sheet).toBeHidden();
    await expect(currentStep(page)).toContainText(step.stage);
  }

  await expect(page.getByText(/Workflow complete/)).toBeVisible();
  await expect(page.getByRole('link', { name: VIDEO_URL })).toHaveAttribute('href', VIDEO_URL);
  await expect(page.getByRole('button', { name: /^Mark |Add video/ })).toHaveCount(0);

  const chat = page.getByRole('region', { name: /WhatsApp messages to/ });
  await expect(chat.getByRole('article')).toHaveCount(4);
  await expect(chat.getByText('Sent', { exact: false })).toHaveCount(4);

  const { booking, notifications } = await getDetail(request, id);
  expect(booking.status).toBe('VIDEO_AVAILABLE');
  expect(booking.videoUrl).toBe(VIDEO_URL);
  expect(notifications.map((n) => [n.stage, n.status])).toEqual([
    ['BOOKING_CONFIRMED', 'SENT'],
    ['PUJA_STARTED', 'SENT'],
    ['PUJA_COMPLETED', 'SENT'],
    ['VIDEO_AVAILABLE', 'SENT'],
  ]);
  expect(notifications[3].body).toContain(VIDEO_URL);
});
