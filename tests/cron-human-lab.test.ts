import { describe, expect, it } from 'vitest';
import {
  describeCronExpression,
  getNextRunsInZone,
  parseCronExpression,
} from '../src/tools/cron-human-lab/cron-engine';
import { buildTimezoneOptions } from '../src/tools/cron-human-lab/index';

describe('cron-human-lab pure cron & CRON_TZ engine', () => {
  it('parses standard 5-field expressions, ranges, steps, lists, and named months/weekdays', () => {
    const weekdayMorning = parseCronExpression('0 9 * * 1-5');
    expect(weekdayMorning.ok).toBe(true);
    if (!weekdayMorning.ok) return;
    expect(weekdayMorning.timezone).toBe('UTC');
    expect(weekdayMorning.hasEmbeddedTz).toBe(false);
    expect(weekdayMorning.fields.minute.values).toEqual([0]);
    expect(weekdayMorning.fields.hour.values).toEqual([9]);
    expect(weekdayMorning.fields.dayOfWeek.values).toEqual([1, 2, 3, 4, 5]);

    const everyFifteen = parseCronExpression('*/15 * * * *');
    expect(everyFifteen.ok).toBe(true);
    if (!everyFifteen.ok) return;
    expect(everyFifteen.fields.minute.values).toEqual([0, 15, 30, 45]);

    const complex = parseCronExpression('5,35 8-16/2 1,15 JAN-MAR MON,WED,FRI,7');
    expect(complex.ok).toBe(true);
    if (!complex.ok) return;
    expect(complex.fields.minute.values).toEqual([5, 35]);
    expect(complex.fields.hour.values).toEqual([8, 10, 12, 14, 16]);
    expect(complex.fields.dayOfMonth.values).toEqual([1, 15]);
    expect(complex.fields.month.values).toEqual([1, 2, 3]);
    expect(complex.fields.dayOfWeek.values).toEqual([0, 1, 3, 5]);
  });

  it('parses CRON_TZ prefix in inline and multi-line forms', () => {
    const inline = parseCronExpression('CRON_TZ=Asia/Tokyo 0 9 * * 1-5');
    expect(inline.ok).toBe(true);
    if (inline.ok) {
      expect(inline.timezone).toBe('Asia/Tokyo');
      expect(inline.hasEmbeddedTz).toBe(true);
      expect(inline.expression).toBe('0 9 * * 1-5');
    }

    const multiline = parseCronExpression('CRON_TZ="America/New_York"\n30 9 * * 1-5');
    expect(multiline.ok).toBe(true);
    if (multiline.ok) {
      expect(multiline.timezone).toBe('America/New_York');
      expect(multiline.hasEmbeddedTz).toBe(true);
      expect(multiline.expression).toBe('30 9 * * 1-5');
    }
  });

  it('produces clear human-readable English descriptions', () => {
    const d1 = describeCronExpression('CRON_TZ=Asia/Tokyo 0 9 * * 1-5');
    expect(d1.ok).toBe(true);
    if (d1.ok) {
      expect(d1.timezone).toBe('Asia/Tokyo');
      expect(d1.summary).toMatch(/09:00/);
      expect(d1.summary).toMatch(/Monday/i);
      expect(d1.summary).toMatch(/Friday/i);
    }

    const d2 = describeCronExpression('*/15 * * * *');
    expect(d2.ok).toBe(true);
    if (d2.ok) {
      expect(d2.summary).toMatch(/15 minutes/i);
    }
  });

  it('computes accurate next-N timestamps in Asia/Tokyo and skips weekends', () => {
    // 2026-12-16T00:00:00Z is 2026-12-16 09:00:00 JST (Wednesday).
    // Next runs strictly after `from` should start Thu Dec 17, Fri Dec 18, then Mon Dec 21.
    const result = getNextRunsInZone('CRON_TZ=Asia/Tokyo 0 9 * * 1-5', {
      count: 4,
      from: new Date('2026-12-16T00:00:00.000Z'),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.timezone).toBe('Asia/Tokyo');
    expect(result.runs.map((r) => r.isoUtc)).toEqual([
      '2026-12-17T00:00:00.000Z',
      '2026-12-18T00:00:00.000Z',
      '2026-12-21T00:00:00.000Z',
      '2026-12-22T00:00:00.000Z',
    ]);
    expect(result.runs[0].zoneDateTime).toBe('2026-12-17 09:00');
    expect(result.runs[0].utcDateTime).toBe('2026-12-17 00:00');
    expect(result.runs[0].zoneWeekday).toBe('Thu');
  });

  it('tracks DST shifts and non-integer UTC offsets accurately via Intl.DateTimeFormat', () => {
    // America/New_York springs forward on Sunday 2026-03-08 at 02:00 -> 03:00 EDT.
    // 09:00 America/New_York shifts from 14:00Z (EST) to 13:00Z (EDT).
    const nySpring = getNextRunsInZone('0 9 * * *', {
      count: 3,
      timezone: 'America/New_York',
      from: new Date('2026-03-07T12:00:00.000Z'),
    });
    expect(nySpring.ok).toBe(true);
    if (nySpring.ok) {
      expect(nySpring.runs.map((r) => r.isoUtc)).toEqual([
        '2026-03-07T14:00:00.000Z',
        '2026-03-08T13:00:00.000Z',
        '2026-03-09T13:00:00.000Z',
      ]);
    }

    // 02:30 America/New_York does not exist on 2026-03-08 (skipped hour).
    const nySkippedHour = getNextRunsInZone('30 2 * * *', {
      count: 3,
      timezone: 'America/New_York',
      from: new Date('2026-03-07T06:00:00.000Z'),
    });
    expect(nySkippedHour.ok).toBe(true);
    if (nySkippedHour.ok) {
      expect(nySkippedHour.runs.map((r) => r.isoUtc)).toEqual([
        '2026-03-07T07:30:00.000Z',
        '2026-03-09T06:30:00.000Z',
        '2026-03-10T06:30:00.000Z',
      ]);
    }

    // Half-hour offset: Asia/Kolkata (UTC+05:30) 09:30 -> 04:00Z
    const kolkata = getNextRunsInZone('30 9 * * *', {
      count: 2,
      timezone: 'Asia/Kolkata',
      from: new Date('2026-12-16T00:00:00.000Z'),
    });
    expect(kolkata.ok).toBe(true);
    if (kolkata.ok) {
      expect(kolkata.runs[0].isoUtc).toBe('2026-12-16T04:00:00.000Z');
      expect(kolkata.runs[0].zoneDateTime).toBe('2026-12-16 09:30');
    }
  });

  it('defaults to 10 runs and handles OR semantics when both day-of-month and day-of-week are restricted', () => {
    const defaultTen = getNextRunsInZone('*/15 * * * *', {
      from: new Date('2026-12-16T00:00:00.000Z'),
    });
    expect(defaultTen.ok).toBe(true);
    if (defaultTen.ok) {
      expect(defaultTen.runs).toHaveLength(10);
      expect(defaultTen.runs[0].isoUtc).toBe('2026-12-16T00:15:00.000Z');
    }

    // In 2026-12, Dec 1 is Tue (DOW 2), Dec 4 is Fri (DOW 5), Dec 11 is Fri, Dec 15 is Tue.
    // Standard cron ORs DOM=15 with DOW=5 when both are non-wildcard.
    const domOrDow = getNextRunsInZone('0 12 15 * 5', {
      count: 3,
      timezone: 'UTC',
      from: new Date('2026-12-01T00:00:00.000Z'),
    });
    expect(domOrDow.ok).toBe(true);
    if (domOrDow.ok) {
      expect(domOrDow.runs.map((r) => r.isoUtc)).toEqual([
        '2026-12-04T12:00:00.000Z',
        '2026-12-11T12:00:00.000Z',
        '2026-12-15T12:00:00.000Z',
      ]);
    }
  });

  it('returns graceful error objects without throwing on invalid cron syntax, invalid timezones, or impossible dates', () => {
    const badInputs = [
      '',
      '* * *',
      '* * * * * *',
      '60 * * * *',
      '0 25 * * *',
      '0 0 32 * *',
      '0 0 * 13 *',
      '0 0 * * 8',
      '*/0 * * * *',
      '0 10-5 * * *',
      'not-a-cron * * * *',
      'CRON_TZ=Mars/Olympus_Mons 0 9 * * *',
    ];

    for (const bad of badInputs) {
      expect(() => parseCronExpression(bad)).not.toThrow();
      const parsed = parseCronExpression(bad);
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) {
        expect(parsed.error.length).toBeGreaterThan(0);
      }

      expect(() => describeCronExpression(bad)).not.toThrow();
      expect(describeCronExpression(bad).ok).toBe(false);

      expect(() => getNextRunsInZone(bad)).not.toThrow();
      expect(getNextRunsInZone(bad).ok).toBe(false);
    }

    const badTzArg = getNextRunsInZone('0 9 * * *', { timezone: 'Invalid/Timezone' });
    expect(badTzArg.ok).toBe(false);

    // Feb 31 never exists — must terminate gracefully with an error, never hang.
    const impossible = getNextRunsInZone('0 0 31 2 *', {
      from: new Date('2026-01-01T00:00:00.000Z'),
    });
    expect(impossible.ok).toBe(false);
  });

  it('supports weekday ranges ending in Sunday like MON-SUN while still rejecting invalid reverse weekday ranges like FRI-TUE', () => {
    const monSun = parseCronExpression('0 9 * * MON-SUN');
    expect(monSun.ok).toBe(true);
    if (monSun.ok) {
      expect(monSun.fields.dayOfWeek.values).toEqual([0, 1, 2, 3, 4, 5, 6]);
    }

    const friSun = parseCronExpression('0 9 * * FRI-SUN');
    expect(friSun.ok).toBe(true);
    if (friSun.ok) {
      expect(friSun.fields.dayOfWeek.values).toEqual([0, 5, 6]);
    }

    const monZero = parseCronExpression('0 9 * * 1-0');
    expect(monZero.ok).toBe(true);
    if (monZero.ok) {
      expect(monZero.fields.dayOfWeek.values).toEqual([0, 1, 2, 3, 4, 5, 6]);
    }

    const monSunStep = parseCronExpression('0 9 * * MON-SUN/2');
    expect(monSunStep.ok).toBe(true);
    if (monSunStep.ok) {
      expect(monSunStep.fields.dayOfWeek.values).toEqual([0, 1, 3, 5]);
    }

    const sunSun = parseCronExpression('0 9 * * SUN-SUN');
    expect(sunSun.ok).toBe(true);
    if (sunSun.ok) {
      expect(sunSun.fields.dayOfWeek.values).toEqual([0]);
    }

    expect(parseCronExpression('0 9 * * FRI-TUE').ok).toBe(false);
    expect(parseCronExpression('0 9 * * 5-2').ok).toBe(false);
  });

  it('includes valid shared-link timezones not in COMMON_TIMEZONES while excluding invalid zones in buildTimezoneOptions', () => {
    const withShared = buildTimezoneOptions(null, 'Pacific/Auckland');
    expect(withShared).toContain('Pacific/Auckland');
    expect(withShared).toContain('UTC');

    const withBoth = buildTimezoneOptions('Pacific/Honolulu', 'Pacific/Auckland');
    expect(withBoth).toContain('Pacific/Honolulu');
    expect(withBoth).toContain('Pacific/Auckland');

    const withInvalid = buildTimezoneOptions(null, 'Mars/Olympus_Mons');
    expect(withInvalid).not.toContain('Mars/Olympus_Mons');
  });
});
