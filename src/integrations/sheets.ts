import { parseDateCell } from '../domain/dates';
import {
  cellText,
  parseCameras,
  parseRecipients,
  parseScheduleRows,
  parseStaff,
  parseVehicles,
  ParseError,
  type Cell,
} from '../domain/sheetParsers';
import type { ReferenceData, ScheduleRow } from '../domain/types';
import { AppError } from './errors';
import { googleFetch, readErrorDetail } from './http';

export const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';

export const SHEET_NAMES = {
  staff: 'ООС',
  cameras: 'Бодікамери',
  vehicles: 'Авто',
  recipients: 'Телефони для наказів',
  schedule: 'Чергування',
  lists: 'Списки',
  settings: 'Налаштування',
} as const;

export const REQUIRED_REFERENCE_TABS = [
  SHEET_NAMES.staff,
  SHEET_NAMES.cameras,
  SHEET_NAMES.vehicles,
  SHEET_NAMES.recipients,
] as const;

export interface SheetMeta {
  sheetId: number;
  title: string;
  index: number;
}

export interface WorkbookData {
  reference: ReferenceData;
  scheduleRows: ScheduleRow[];
  scheduleTabExists: boolean;
  settings: Record<string, string>;
  sheetTitles: string[];
}

export interface ValueRequestOptions {
  valueRenderOption?: 'FORMATTED_VALUE' | 'UNFORMATTED_VALUE' | 'FORMULA';
  dateTimeRenderOption?: 'SERIAL_NUMBER' | 'FORMATTED_STRING';
}

export function quoteSheet(sheetName: string): string {
  return `'${sheetName.replace(/'/g, "''")}'`;
}

function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

async function fail(response: Response, context: string): Promise<never> {
  const detail = await readErrorDetail(response);
  if (response.status === 401) {
    throw new AppError('auth', 'Термін дії сеансу Google минув. Увійдіть знову через Google.');
  }
  if (response.status === 403) {
    throw new AppError('permission', `Немає доступу до таблиці (${context}). ${detail}`.trim());
  }
  if (response.status === 404) {
    throw new AppError('permission', 'Таблицю не знайдено або немає доступу до неї.');
  }
  if (response.status === 400 && /unable to parse range|not found/i.test(detail)) {
    throw new AppError(
      'missing-tab',
      `У таблиці немає потрібного аркуша (${context}). ${detail}`.trim(),
    );
  }
  throw new AppError(
    'api',
    `Помилка Google Sheets (${context}): ${detail || response.statusText || response.status}`,
  );
}

export function parseSettingsRows(rows: Cell[][]): Record<string, string> {
  const settings: Record<string, string> = {};
  for (const row of rows) {
    const key = cellText(row?.[0]);
    if (!key) continue;
    settings[key] = cellText(row?.[1]);
  }
  return settings;
}

export async function getSpreadsheetInfo(
  spreadsheetId: string,
  token: string,
): Promise<{ sheets: SheetMeta[]; locale: string }> {
  const fields = encodeURIComponent(
    'sheets(properties(sheetId,title,index)),properties(locale)',
  );
  const response = await googleFetch(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}?fields=${fields}`,
    { headers: authHeaders(token) },
  );
  if (!response.ok) await fail(response, 'отримання структури');
  const data = (await response.json()) as {
    sheets?: { properties?: SheetMeta }[];
    properties?: { locale?: string };
  };
  return {
    sheets: (data.sheets ?? [])
      .map((sheet) => sheet.properties)
      .filter(
        (props): props is SheetMeta =>
          Boolean(
            props && typeof props.sheetId === 'number' && typeof props.title === 'string',
          ),
      ),
    locale: data.properties?.locale ?? '',
  };
}

export async function getSpreadsheetMeta(
  spreadsheetId: string,
  token: string,
): Promise<SheetMeta[]> {
  return (await getSpreadsheetInfo(spreadsheetId, token)).sheets;
}

export async function fetchValuesRaw(
  spreadsheetId: string,
  token: string,
  range: string,
  options: ValueRequestOptions = {},
): Promise<Cell[][]> {
  const params = new URLSearchParams({
    majorDimension: 'ROWS',
    valueRenderOption: options.valueRenderOption ?? 'FORMATTED_VALUE',
  });
  if (options.dateTimeRenderOption) {
    params.set('dateTimeRenderOption', options.dateTimeRenderOption);
  }
  const response = await googleFetch(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?${params.toString()}`,
    { headers: authHeaders(token) },
  );
  if (!response.ok) await fail(response, `читання ${range}`);
  const data = (await response.json()) as { values?: Cell[][] };
  return data.values ?? [];
}

export async function batchGetValues(
  spreadsheetId: string,
  token: string,
  ranges: string[],
): Promise<Cell[][][]> {
  const query = ranges.map((range) => `ranges=${encodeURIComponent(range)}`).join('&');
  const response = await googleFetch(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${query}&majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`,
    { headers: authHeaders(token) },
  );
  if (!response.ok) await fail(response, 'читання довідників');
  const data = (await response.json()) as {
    valueRanges?: { range: string; values?: Cell[][] }[];
  };
  return (data.valueRanges ?? []).map((item) => item.values ?? []);
}

async function readSettingsSafe(
  spreadsheetId: string,
  token: string,
  titles: string[],
): Promise<Record<string, string>> {
  if (!titles.includes(SHEET_NAMES.settings)) return {};
  try {
    const rows = await fetchValuesRaw(
      spreadsheetId,
      token,
      `${quoteSheet(SHEET_NAMES.settings)}!A2:B200`,
      { valueRenderOption: 'FORMATTED_VALUE' },
    );
    return parseSettingsRows(rows);
  } catch (error) {
    if (error instanceof AppError && error.code === 'missing-tab') return {};
    throw error;
  }
}

export async function loadWorkbook(
  spreadsheetId: string,
  token: string,
): Promise<WorkbookData> {
  const meta = await getSpreadsheetMeta(spreadsheetId, token);
  const sheetTitles = meta.map((sheet) => sheet.title);
  const missing = REQUIRED_REFERENCE_TABS.filter((tab) => !sheetTitles.includes(tab));
  if (missing.length > 0) {
    throw new AppError(
      'missing-tab',
      `У таблиці немає обов’язкового аркуша «${missing[0]}». Відновіть його назву або вміст.`,
    );
  }

  const [staffRows, cameraRows, vehicleRows, recipientRows] = await batchGetValues(
    spreadsheetId,
    token,
    [
      `${quoteSheet(SHEET_NAMES.staff)}!A1:I`,
      `${quoteSheet(SHEET_NAMES.cameras)}!A1:A`,
      `${quoteSheet(SHEET_NAMES.vehicles)}!A1:A`,
      // Includes the name columns on either side of the phone columns (A..H).
      `${quoteSheet(SHEET_NAMES.recipients)}!A1:H`,
    ],
  );

  let reference: ReferenceData;
  try {
    const staff = parseStaff(staffRows ?? []);
    reference = {
      staff,
      cameras: parseCameras(cameraRows ?? []),
      vehicles: parseVehicles(vehicleRows ?? []),
      recipients: parseRecipients(recipientRows ?? [], staff),
    };
  } catch (error) {
    if (error instanceof ParseError) throw new AppError('parse', error.message);
    throw error;
  }

  const scheduleTabExists = sheetTitles.includes(SHEET_NAMES.schedule);
  let scheduleRows: ScheduleRow[] = [];
  if (scheduleTabExists) {
    const scheduleValues = await fetchValuesRaw(
      spreadsheetId,
      token,
      `${quoteSheet(SHEET_NAMES.schedule)}!A1:Q`,
      { valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'SERIAL_NUMBER' },
    );
    scheduleRows = parseScheduleRows(scheduleValues);
  }

  const settings = await readSettingsSafe(spreadsheetId, token, sheetTitles);
  return { reference, scheduleRows, scheduleTabExists, settings, sheetTitles };
}

export async function upsertScheduleRow(
  spreadsheetId: string,
  token: string,
  dateIso: string,
  rowValues: string[],
): Promise<'updated' | 'appended'> {
  const table = quoteSheet(SHEET_NAMES.schedule);
  const dateRows = await fetchValuesRaw(spreadsheetId, token, `${table}!A2:A100000`, {
    valueRenderOption: 'UNFORMATTED_VALUE',
    dateTimeRenderOption: 'SERIAL_NUMBER',
  });

  let rowNumber = -1;
  for (let index = 0; index < dateRows.length; index += 1) {
    if (parseDateCell(dateRows[index]?.[0]) === dateIso) {
      rowNumber = index + 2;
      break;
    }
  }

  const headers = {
    ...authHeaders(token),
    'Content-Type': 'application/json',
  };

  if (rowNumber > 0) {
    const range = `${table}!A${rowNumber}:Q${rowNumber}`;
    const response = await googleFetch(
      `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
      { method: 'PUT', headers, body: JSON.stringify({ values: [rowValues] }) },
    );
    if (!response.ok) await fail(response, 'оновлення рядка графіка');
    return 'updated';
  }

  const range = `${table}!A:Q`;
  const response = await googleFetch(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    { method: 'POST', headers, body: JSON.stringify({ values: [rowValues] }) },
  );
  if (!response.ok) await fail(response, 'додавання рядка графіка');
  return 'appended';
}

export async function writeAppSetting(
  spreadsheetId: string,
  token: string,
  key: string,
  value: string,
): Promise<void> {
  const table = quoteSheet(SHEET_NAMES.settings);
  const rows = await fetchValuesRaw(spreadsheetId, token, `${table}!A2:B200`, {
    valueRenderOption: 'FORMATTED_VALUE',
  });
  let rowNumber = -1;
  for (let index = 0; index < rows.length; index += 1) {
    if (cellText(rows[index]?.[0]) === key) {
      rowNumber = index + 2;
      break;
    }
  }
  const headers = {
    ...authHeaders(token),
    'Content-Type': 'application/json',
  };
  if (rowNumber > 0) {
    const range = `${table}!B${rowNumber}`;
    const response = await googleFetch(
      `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
      { method: 'PUT', headers, body: JSON.stringify({ values: [[value]] }) },
    );
    if (!response.ok) await fail(response, 'збереження налаштування');
    return;
  }
  const response = await googleFetch(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${table}!A:B`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    { method: 'POST', headers, body: JSON.stringify({ values: [[key, value]] }) },
  );
  if (!response.ok) await fail(response, 'збереження налаштування');
}
