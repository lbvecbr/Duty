import { parseDateCell } from './dates';
import { normalizePhone } from './phone';
import {
  DATE_COLUMN_HEADER,
  SCHEDULE_COLUMNS,
  emptyForm,
  type FormFieldKey,
  type RecipientOption,
  type Recipients,
  type ScheduleRow,
  type StaffMember,
} from './types';

export type Cell = string | number | boolean | null | undefined;
export type SheetRows = Cell[][];

export class ParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ParseError';
  }
}

/** Lower-cases and collapses whitespace (including non-breaking spaces) for header matching. */
export function normalizeHeader(value: Cell): string {
  return String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function cellText(value: Cell): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\u00a0/g, ' ').trim();
}

function cellFlag(value: Cell): boolean {
  const text = cellText(value).toLowerCase();
  return text === '1' || text === 'true' || text === 'так';
}

function findColumn(
  headers: Cell[],
  accepted: string[],
  sheetName: string,
  required = true,
): number {
  const wanted = accepted.map((item) => normalizeHeader(item));
  const index = headers.findIndex((header) => wanted.includes(normalizeHeader(header)));
  if (index < 0 && required) {
    throw new ParseError(`У аркуші «${sheetName}» не знайдено колонку «${accepted[0]}».`);
  }
  return index;
}

/** Parses the `ООС` reference tab. */
export function parseStaff(rows: SheetRows): StaffMember[] {
  const header = rows[0] ?? [];
  const columns = {
    position: findColumn(header, ['посада'], 'ООС'),
    rank: findColumn(header, ['звання'], 'ООС'),
    fullName: findColumn(header, ['піб'], 'ООС'),
    phone: findColumn(header, ['телефон'], 'ООС'),
    dutyDriver: findColumn(header, ['черговий водій'], 'ООС'),
    reception: findColumn(header, ['ресепшн'], 'ООС'),
    gk: findColumn(header, ['гк'], 'ООС'),
    oberih: findColumn(header, ['оберіг'], 'ООС'),
  };

  const staff: StaffMember[] = [];
  for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex] ?? [];
    const fullName = cellText(row[columns.fullName]);
    if (!fullName) continue;
    staff.push({
      position: cellText(row[columns.position]),
      rank: cellText(row[columns.rank]),
      fullName,
      phone: cellText(row[columns.phone]),
      flags: {
        dutyDriver: cellFlag(row[columns.dutyDriver]),
        reception: cellFlag(row[columns.reception]),
        gk: cellFlag(row[columns.gk]),
        oberih: cellFlag(row[columns.oberih]),
      },
    });
  }
  return staff;
}

function parseSingleColumnList(rows: SheetRows, ignoredHeaders: string[]): string[] {
  const ignored = new Set(ignoredHeaders.map((item) => normalizeHeader(item)));
  const seen = new Set<string>();
  const values: string[] = [];
  for (const row of rows) {
    const text = cellText(row?.[0]);
    if (!text) continue;
    if (ignored.has(normalizeHeader(text))) continue;
    if (seen.has(text)) continue;
    seen.add(text);
    values.push(text);
  }
  return values;
}

/** Parses `Бодікамери` (numbers in column A, no header required). */
export function parseCameras(rows: SheetRows): string[] {
  return parseSingleColumnList(rows, ['Бодікамери', 'Бодікамера', 'Номер', '№']);
}

/** Parses `Авто` (vehicle strings in column A, no header required). */
export function parseVehicles(rows: SheetRows): string[] {
  return parseSingleColumnList(rows, ['Авто', 'Автомобіль', 'Автомобілі', '№']);
}

const RECIPIENT_ORDER_HEADER = 'Наказ на чергування';
const RECIPIENT_DAILY_HEADER = 'Добовий наказ';
const RECIPIENT_NAME_HEADER = /(піб|назв|ім.?я|адресат|name)/i;

function findRecipientNameColumn(
  header: Cell[],
  phoneColumn: number,
  isPhoneColumn: (index: number) => boolean,
): number | null {
  const headerAt = (index: number) => normalizeHeader(header[index] ?? '');
  // 1. An unnamed column immediately to the left (the operator's layout: names | phones header).
  if (phoneColumn > 0 && !isPhoneColumn(phoneColumn - 1) && headerAt(phoneColumn - 1) === '') {
    return phoneColumn - 1;
  }
  // 2. An explicitly named column immediately to the right ("ПІБ для наказу").
  if (
    phoneColumn + 1 < header.length &&
    !isPhoneColumn(phoneColumn + 1) &&
    RECIPIENT_NAME_HEADER.test(headerAt(phoneColumn + 1))
  ) {
    return phoneColumn + 1;
  }
  // 3. An explicitly named column immediately to the left.
  if (
    phoneColumn > 0 &&
    !isPhoneColumn(phoneColumn - 1) &&
    RECIPIENT_NAME_HEADER.test(headerAt(phoneColumn - 1))
  ) {
    return phoneColumn - 1;
  }
  return null;
}

function lookupStaffNameByPhone(phone: string, staff: StaffMember[]): string {
  const normalized = normalizePhone(phone);
  if (!normalized) return '';
  const match = staff.find((member) => normalizePhone(member.phone) === normalized);
  return match?.fullName ?? '';
}

/**
 * Parses `Телефони для наказів`.
 *
 * Supported layouts:
 * - names in an unnamed column immediately to the left of a phone column
 *   (or a column with a name-like header, e.g. `ПІБ для наказу`);
 * - the legacy layout with only `Наказ на чергування` / `Добовий наказ` phone columns.
 *
 * Missing names fall back to the staff member with the same phone from `ООС`
 * and finally to the phone number itself.
 */
export function parseRecipients(rows: SheetRows, staff: StaffMember[] = []): Recipients {
  const header = rows[0] ?? [];
  const orderCol = findColumn(header, [RECIPIENT_ORDER_HEADER], 'Телефони для наказів');
  const dailyCol = findColumn(header, [RECIPIENT_DAILY_HEADER], 'Телефони для наказів');
  const isPhoneColumn = (index: number) => index === orderCol || index === dailyCol;
  const orderNameCol = findRecipientNameColumn(header, orderCol, isPhoneColumn);
  const dailyNameCol = findRecipientNameColumn(header, dailyCol, isPhoneColumn);

  const collect = (phoneCol: number, nameCol: number | null): RecipientOption[] => {
    const list: RecipientOption[] = [];
    const seen = new Set<string>();
    for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
      const row = rows[rowIndex] ?? [];
      const phone = cellText(row[phoneCol]);
      if (!phone) continue;
      const key = normalizePhone(phone) || phone;
      if (seen.has(key)) continue;
      seen.add(key);
      const configuredName = nameCol !== null ? cellText(row[nameCol]) : '';
      const name = configuredName || lookupStaffNameByPhone(phone, staff) || phone;
      list.push({ name, phone });
    }
    return list;
  };

  return {
    order: collect(orderCol, orderNameCol),
    daily: collect(dailyCol, dailyNameCol),
  };
}

export function scheduleHeaders(): string[] {
  return [DATE_COLUMN_HEADER, ...SCHEDULE_COLUMNS.map((column) => column.header)];
}

/** Parses the `Чергування` tab into schedule rows (one per data row with a valid date). */
export function parseScheduleRows(rows: SheetRows): ScheduleRow[] {
  if (rows.length === 0) return [];
  const header = rows[0] ?? [];
  const dateIndexRaw = header.findIndex(
    (cell) => normalizeHeader(cell) === normalizeHeader(DATE_COLUMN_HEADER),
  );
  const dateIndex = dateIndexRaw >= 0 ? dateIndexRaw : 0;

  const columnIndexes = new Map<FormFieldKey, number>();
  for (const column of SCHEDULE_COLUMNS) {
    const index = header.findIndex(
      (cell) => normalizeHeader(cell) === normalizeHeader(column.header),
    );
    if (index >= 0) columnIndexes.set(column.key, index);
  }

  const result: ScheduleRow[] = [];
  for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex] ?? [];
    const date = parseDateCell(row[dateIndex]);
    if (!date) continue;
    const form = emptyForm();
    for (const [key, index] of columnIndexes) {
      form[key] = cellText(row[index]);
    }
    result.push({ date, ...form });
  }
  return result;
}
