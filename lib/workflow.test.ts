import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  STAGES,
  TEMPLATES,
  buildTemplateVars,
  escapeRegex,
  formatIstDate,
  isHttpsUrl,
  isIndianPhone,
  next,
  normalizeStatusParam,
  render,
} from './workflow';

describe('normalizeStatusParam', () => {
  it('keeps known stages and falls back to ALL', () => {
    assert.equal(normalizeStatusParam('PUJA_STARTED'), 'PUJA_STARTED');
    assert.equal(normalizeStatusParam('bogus'), 'ALL');
    assert.equal(normalizeStatusParam(undefined), 'ALL');
  });
});

const SAMPLE_BOOKING = {
  bookingId: 'AS-1042',
  devotee: { name: 'Ananya Sharma' },
  pujaName: 'Rudrabhishek',
  templeName: 'Kashi Vishwanath',
  pujaDate: '2026-12-12T01:30:00.000Z', // 12 Dec 2026, 7:00 AM IST
};

describe('workflow state transitions', () => {
  it('advances strictly one stage at a time', () => {
    assert.equal(next('BOOKING_CONFIRMED'), 'PUJA_STARTED');
    assert.equal(next('PUJA_STARTED'), 'PUJA_COMPLETED');
    assert.equal(next('PUJA_COMPLETED'), 'VIDEO_AVAILABLE');
  });

  it('blocks moves past the final stage or from unknown stages', () => {
    assert.equal(next('VIDEO_AVAILABLE'), undefined);
    assert.equal(next('CANCELLED'), undefined);
    assert.equal(next(''), undefined);
  });
});

describe('template rendering', () => {
  it('renders every stage template with real values', () => {
    const vars = buildTemplateVars(SAMPLE_BOOKING, 'https://videos.aaradhyasetu.com/as-1042');

    for (const stage of STAGES) {
      const text = render(TEMPLATES[stage], vars);
      assert.ok(!text.includes('{{'), `Unresolved placeholder in ${stage}`);
      assert.ok(text.includes('Ananya Sharma'));
      assert.ok(text.includes('AS-1042'));
    }

    const confirmed = render(TEMPLATES.BOOKING_CONFIRMED, vars);
    assert.ok(confirmed.includes('12 Dec 2026, 7:00 AM'));
  });

  it('throws on missing or blank placeholder values', () => {
    assert.throws(
      () => render(TEMPLATES.PUJA_STARTED, { devoteeName: '', pujaName: 'Rudrabhishek' }),
      /Missing devoteeName/,
    );

    const varsWithoutVideo = buildTemplateVars(SAMPLE_BOOKING);
    assert.throws(
      () => render(TEMPLATES.VIDEO_AVAILABLE, varsWithoutVideo),
      /Missing videoUrl/,
    );
  });
});

describe('validators, regex escaping, and IST formatting', () => {
  it('accepts only clean https:// URLs', () => {
    assert.equal(isHttpsUrl('https://cdn.aaradhyasetu.com/video/1042.mp4'), true);
    assert.equal(isHttpsUrl('  https://videos.aaradhyasetu.com/v.mp4  '), true);
    assert.equal(isHttpsUrl('http://cdn.aaradhyasetu.com/video/1042.mp4'), false);
    assert.equal(isHttpsUrl('https://user:pass@videos.aaradhyasetu.com/v.mp4'), false);
    assert.equal(isHttpsUrl('javascript:alert(1)'), false);
    assert.equal(isHttpsUrl('not-a-url'), false);
    assert.equal(isHttpsUrl('   '), false);
    assert.equal(isHttpsUrl(''), false);
  });

  it('validates +91 mobile numbers', () => {
    assert.equal(isIndianPhone('+919876543210'), true);
    assert.equal(isIndianPhone('9876543210'), false);
    assert.equal(isIndianPhone('+911234567890'), false);
  });

  it('formats UTC timestamps in IST including midnight rollover', () => {
    assert.equal(formatIstDate('2026-12-12T01:30:00.000Z'), '12 Dec 2026, 7:00 AM');
    assert.equal(formatIstDate('2026-12-11T19:00:00.000Z'), '12 Dec 2026, 12:30 AM');
  });

  it('escapes regex metacharacters safely for search queries', () => {
    const pattern = new RegExp(escapeRegex('AS-1042 (test).*+?^${}|[]\\'), 'i');
    assert.equal(pattern.test('AS-1042 (test).*+?^${}|[]\\'), true);
    assert.equal(pattern.test('AS-1042 XtestX'), false);
  });
});
