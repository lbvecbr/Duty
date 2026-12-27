export const MONTHS_GENITIVE = [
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
] as const;

const MS_PER_DAY = 86_400_000;
const SHEETS_EPOCH_MS = Date.UTC(1899, 11, 30);

export interface DateParts {
  year: number;
  month: number;
  day: number;
}

const pad2 = (value: number) => String(value).padStart(2, '0');

function isoFromParts(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
}

function serialToIso(serial: number): string | null {
  if (!Number.isFinite(serial) || serial <= 0) return null;
  const wholeDays = Math.floor(serial + 1e-9);
  const date = new Date(SHEETS_EPOCH_MS + wholeDays * MS_PER_DAY);
  return isoFromParts(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/**
 * Parses a date coming from Google Sheets (formatted `DD.MM.YYYY`, ISO text,
 * or an unformatted serial number) into an ISO `YYYY-MM-DD` string.
 */
export function parseDateCell(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return isoFromParts(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
  }
  if (typeof value === 'number') return serialToIso(value);
  const text = String(value).trim();
  if (!text) return null;

  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(text);
  if (match) return isoFromParts(Number(match[1]), Number(match[2]), Number(match[3]));

  match = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text);
  if (match) return isoFromParts(Number(match[3]), Number(match[2]), Number(match[1]));

  if (/^\d+(?:[.,]\d+)?$/.test(text)) {
    return serialToIso(Number(text.replace(',', '.')));
  }
  return null;
}

export function parseIsoDate(iso: string): DateParts {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) throw new Error(`Некоректна дата: ${iso}`);
  const parts = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  const check = isoFromParts(parts.year, parts.month, parts.day);
  if (!check) throw new Error(`Некоректна дата: ${iso}`);
  return parts;
}

export function formatDateDots(iso: string): string {
  const { year, month, day } = parseIsoDate(iso);
  return `${pad2(day)}.${pad2(month)}.${year}`;
}

export function formatDay(iso: string): string {
  return String(parseIsoDate(iso).day);
}

export function monthGenitive(iso: string): string {
  return MONTHS_GENITIVE[parseIsoDate(iso).month - 1];
}

export function formatYear(iso: string): string {
  return String(parseIsoDate(iso).year);
}

/** Human date used in order texts: `28 грудня 2026`. */
export function formatDateLong(iso: string): string {
  const { year } = parseIsoDate(iso);
  return `${parseIsoDate(iso).day} ${monthGenitive(iso)} ${year}`;
}

export function dayOfYear(iso: string): number {
  const { year, month, day } = parseIsoDate(iso);
  const current = Date.UTC(year, month - 1, day);
  const start = Date.UTC(year, 0, 0);
  return Math.round((current - start) / MS_PER_DAY);
}

/** Order number suffix used after `№` (template writes `-НР` itself). */
export function formatOrderNumber(iso: string): string {
  return `${dayOfYear(iso)}-НР`;
}

export function addDaysIso(iso: string, delta: number): string {
  const { year, month, day } = parseIsoDate(iso);
  const date = new Date(Date.UTC(year, month - 1, day + delta));
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${pad2(date.getUTCMonth() + 1)}-${pad2(
    date.getUTCDate(),
  )}`;
}

export function todayIso(now: Date = new Date()): string {
  return `${String(now.getFullYear()).padStart(4, '0')}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

/** Tomorrow's local calendar date; the duty order is prepared one day ahead. */
export function tomorrowIso(now: Date = new Date()): string {
  return addDaysIso(todayIso(now), 1);
}
