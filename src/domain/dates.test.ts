// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  addDaysIso,
  dayOfYear,
  formatDateDots,
  formatDateLong,
  formatDay,
  formatOrderNumber,
  formatYear,
  monthGenitive,
  parseDateCell,
  parseIsoDate,
  todayIso,
} from './dates';

describe('date utilities', () => {
  it('parses DD.MM.YYYY, ISO and Google Sheets serial dates', () => {
    expect(parseDateCell('28.12.2026')).toBe('2026-12-28');
    expect(parseDateCell('1.1.2027')).toBe('2027-01-01');
    expect(parseDateCell('2026-12-28')).toBe('2026-12-28');
    expect(parseDateCell('2026-12-28T00:00:00.000Z')).toBe('2026-12-28');
    expect(parseDateCell(46384)).toBe('2026-12-28');
    expect(parseDateCell('46384')).toBe('2026-12-28');
    expect(parseDateCell('31.02.2026')).toBeNull();
    expect(parseDateCell('')).toBeNull();
    expect(parseDateCell(null)).toBeNull();
  });

  it('formats 28.12.2026 in all order formats', () => {
    const iso = '2026-12-28';
    expect(formatDateDots(iso)).toBe('28.12.2026');
    expect(formatDay(iso)).toBe('28');
    expect(monthGenitive(iso)).toBe('грудня');
    expect(formatYear(iso)).toBe('2026');
    expect(formatDateLong(iso)).toBe('28 грудня 2026');
    expect(dayOfYear(iso)).toBe(362);
    expect(formatOrderNumber(iso)).toBe('362-НР');
  });

  it('starts the order number from 1 on 01.01.2027', () => {
    expect(dayOfYear('2027-01-01')).toBe(1);
    expect(formatOrderNumber('2027-01-01')).toBe('1-НР');
    expect(formatDateLong('2027-01-01')).toBe('1 січня 2027');
  });

  it('lists all Ukrainian genitive months', () => {
    const months = Array.from({ length: 12 }, (_, index) =>
      monthGenitive(`2026-${String(index + 1).padStart(2, '0')}-15`),
    );
    expect(months).toEqual([
      'січня',
      'лютого',
      'березня',
      'квітня',
      'травня',
      'червня',
      'липня',
      'серпня',
      'вересня',
      'жовтня',
      'листопада',
      'грудня',
    ]);
  });

  it('adds days across month and year boundaries', () => {
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDaysIso('2026-12-28', -3)).toBe('2026-12-25');
  });

  it('rejects malformed ISO dates', () => {
    expect(() => parseIsoDate('28.12.2026')).toThrow();
    expect(formatDateDots(todayIso(new Date(2026, 11, 28)))).toBe('28.12.2026');
  });
});
