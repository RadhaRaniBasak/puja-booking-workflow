import { expect, test } from '@playwright/test';
import { advanceBy, createBooking, currentStep, getDetail, openBooking } from './helpers';

const BAD_LINKS = [
  'http://videos.example.com/puja', // not https
  'javascript:alert(1)', // script URL
  'videos.example.com/puja', // no scheme
  'https://user:pass@videos.example.com/puja', // embedded credentials
];

test('the confirm sheet blocks bad video links before any request is sent', async ({ page, request }) => {
  const booking = await createBooking(request);
  await advanceBy(request, booking, 2); // → Puja Completed
  await openBooking(page, booking._id);

  let advanceCalls = 0;
  page.on('request', (r) => {
    if (r.url().includes('/advance')) advanceCalls += 1;
  });

  await page.getByRole('button', { name: 'Add video and notify' }).click();
  const sheet = page.getByRole('dialog');
  const input = sheet.getByLabel(/Ritual video link/);
  await expect(input).toBeFocused();

  // Submitting empty explains why instead of doing nothing.
  await sheet.getByRole('button', { name: 'Send and update' }).click();
  await expect(sheet.getByRole('alert')).toHaveText(/valid link starting with https:\/\//);
  await expect(input).toHaveAttribute('aria-invalid', 'true');

  for (const link of BAD_LINKS) {
    await input.fill(link);
    await expect(input, link).toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveAttribute('aria-describedby', 'video-url-error');
    await sheet.getByRole('button', { name: 'Send and update' }).click();
    await expect(sheet).toBeVisible();
    await expect(input).toBeFocused();
  }
  expect(advanceCalls).toBe(0);

  await page.keyboard.press('Escape');
  await expect(currentStep(page)).toContainText('Puja Completed');
});

test('the API rejects the same bad links with 422 and changes nothing', async ({ request }) => {
  const booking = await createBooking(request);
  await advanceBy(request, booking, 2);

  for (const videoUrl of [...BAD_LINKS, `https://v.example.com/${'a'.repeat(2048)}`]) {
    const res = await request.post(`/api/bookings/${booking._id}/advance`, {
      data: { expectedStatus: 'PUJA_COMPLETED', videoUrl },
    });
    expect(res.status(), videoUrl.slice(0, 40)).toBe(422);
    expect((await res.json()).error.code).toBe('validation_error');
  }

  const { booking: saved, notifications } = await getDetail(request, booking._id);
  expect(saved.status).toBe('PUJA_COMPLETED');
  expect(saved.videoUrl).toBeUndefined();
  expect(notifications.some((n) => n.stage === 'VIDEO_AVAILABLE')).toBe(false);
});
