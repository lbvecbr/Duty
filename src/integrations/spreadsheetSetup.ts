import { scheduleHeaders, type SheetRows } from '../domain/sheetParsers';
import { AppError } from './errors';
import { googleFetch, readErrorDetail } from './http';
import {
  fetchValuesRaw,
  getSpreadsheetInfo,
  parseSettingsRows,
  quoteSheet,
  SHEET_NAMES,
  SHEETS_API,
  writeAppSetting,
} from './sheets';
import { SETTING_KEYS } from './storage';

export const SCHEMA_VERSION = '3';

export const LISTS_HEADERS = ['ГК', 'Оберіг', 'Черговий_водій', 'Ресепшн', 'Загальні'];

export type FormulaSeparator = ',' | ';';

// Locales whose Google Sheets formula argument separator is a comma
// (from the community-compiled locale map; all English locales are commas too).
const COMMA_FORMULA_LOCALES = new Set([
  'es_AR',
  'en_AU',
  'en_CA',
  'zh_CN',
  'ar_EG',
  'zh_HK',
  'hi_IN',
  'bn_IN',
  'gu_IN',
  'kn_IN',
  'ml_IN',
  'mr_IN',
  'pa_IN',
  'ta_IN',
  'vi_VN',
  'en_IE',
  'ja_JP',
  'es_MX',
  'mn_MN',
  'my_MM',
  'fil_PH',
  'ko_KR',
  'de_CH',
  'zh_TW',
  'th_TH',
  'en_GB',
  'cy_GB',
]);

/**
 * Google Sheets parses USER_ENTERED formulas in the spreadsheet locale.
 * Ukrainian/Russian (and most European) locales use `;`, while English and
 * several Asian locales use `,`. Unknown/empty locale defaults to `,`.
 */
export function formulaSeparator(locale: string | undefined): FormulaSeparator {
  const value = (locale ?? '').trim();
  if (!value) return ',';
  if (value.startsWith('en_') || COMMA_FORMULA_LOCALES.has(value)) return ',';
  return ';';
}

export function buildListFormulas(separator: FormulaSeparator = ','): string[] {
  const s = separator;
  return [
    `=FILTER(ООС!D2:D${s}ООС!H2:H=1)`,
    `=FILTER(ООС!D2:D${s}ООС!I2:I=1)`,
    `=FILTER(ООС!D2:D${s}ООС!F2:F=1)`,
    `=FILTER(ООС!D2:D${s}ООС!G2:G=1)`,
    `=FILTER(ООС!D2:D${s}ООС!C2:C<>"Службовець"${s}ООС!D2:D<>"")`,
  ];
}

export const LISTS_FORMULAS = buildListFormulas(',');
export const SETTINGS_HEADERS = ['Ключ', 'Значення'];

function conditionalRuleFormulas(separator: FormulaSeparator) {
  const s = separator;
  return {
    duplicates: `=AND($A2<>""${s}B2<>""${s}COUNTIF($B2:$Q2${s}B2)>1)`,
    cameraYesterday: `=AND($A2<>""${s}L2<>""${s}COUNTIFS($A:$A${s}$A2-1${s}$L:$L${s}L2)>0)`,
    driverYesterday: `=AND($A2<>""${s}I2<>""${s}COUNTIFS($A:$A${s}$A2-1${s}$I:$I${s}I2)>0)`,
    oberih4: `=AND($A2<>""${s}C2<>""${s}COUNTIFS($A:$A${s}$A2-1${s}$C:$C${s}C2)>0${s}COUNTIFS($A:$A${s}$A2-2${s}$C:$C${s}C2)>0${s}COUNTIFS($A:$A${s}$A2-3${s}$C:$C${s}C2)>0)`,
  };
}

export function buildConditionalRules(separator: FormulaSeparator = ',') {
  const formulas = conditionalRuleFormulas(separator);
  return [
    {
      name: 'duplicates',
      formula: formulas.duplicates,
      startColumnIndex: 1,
      endColumnIndex: 17,
    },
    {
      name: 'cameraYesterday',
      formula: formulas.cameraYesterday,
      startColumnIndex: 11,
      endColumnIndex: 12,
    },
    {
      name: 'driverYesterday',
      formula: formulas.driverYesterday,
      startColumnIndex: 8,
      endColumnIndex: 9,
    },
    {
      name: 'oberih4',
      formula: formulas.oberih4,
      startColumnIndex: 2,
      endColumnIndex: 3,
    },
  ] as const;
}

const DEFAULT_RULE_FORMULAS = conditionalRuleFormulas(',');

export const DUPLICATE_RULE_FORMULA = DEFAULT_RULE_FORMULAS.duplicates;
export const CAMERA_RULE_FORMULA = DEFAULT_RULE_FORMULAS.cameraYesterday;
export const DRIVER_RULE_FORMULA = DEFAULT_RULE_FORMULAS.driverYesterday;
export const OBERIH_RULE_FORMULA = DEFAULT_RULE_FORMULAS.oberih4;

export const CONDITIONAL_RULES = buildConditionalRules(',');

const PEOPLE_VALIDATIONS: { columnIndex: number; formula: string }[] = [
  { columnIndex: 1, formula: '=Списки!A2:A' }, // Черговий_ГК -> ГК
  { columnIndex: 2, formula: '=Списки!B2:B' }, // Оберіг
  { columnIndex: 3, formula: '=Списки!E2:E' }, // Старший_групи
  { columnIndex: 4, formula: '=Списки!E2:E' }, // Водій
  { columnIndex: 5, formula: '=Списки!E2:E' }, // Помічник
  { columnIndex: 6, formula: '=Списки!E2:E' }, // Помічник_2
  { columnIndex: 7, formula: '=Списки!E2:E' }, // ЗКП
  { columnIndex: 8, formula: '=Списки!C2:C' }, // Черговий_водій
  { columnIndex: 9, formula: '=Списки!D2:D' }, // Ресепшн
  { columnIndex: 12, formula: '=Списки!E2:E' }, // Старший_БП
  { columnIndex: 13, formula: '=Списки!E2:E' }, // БП_1
  { columnIndex: 14, formula: '=Списки!E2:E' }, // БП_2
  { columnIndex: 15, formula: '=Списки!E2:E' }, // БП_3
  { columnIndex: 16, formula: '=Списки!E2:E' }, // БП_4
];

const STRICT_VALIDATIONS: { columnIndex: number; formula: string }[] = [
  { columnIndex: 10, formula: '=Авто!A2:A' }, // Автомобіль
  { columnIndex: 11, formula: '=Бодікамери!A2:A' }, // Бодікамера
];

export interface SetupSheetIds {
  schedule: number;
  lists: number;
  settings: number;
}

function gridRange(sheetId: number, startRowIndex: number, endRowIndex: number, startColumnIndex: number, endColumnIndex: number) {
  return { sheetId, startRowIndex, endRowIndex, startColumnIndex, endColumnIndex };
}

function validationRequest(
  sheetId: number,
  columnIndex: number,
  formula: string,
  strict: boolean,
): Record<string, unknown> {
  return {
    setDataValidation: {
      range: gridRange(sheetId, 1, 1000, columnIndex, columnIndex + 1),
      rule: {
        condition: {
          type: 'ONE_OF_RANGE',
          values: [{ userEnteredValue: formula }],
        },
        strict,
        showCustomUi: true,
      },
    },
  };
}

/**
 * Pure builder for the formatting / validation / conditional-formatting batchUpdate
 * requests applied to `Чергування` (and headers of the helper tabs).
 */
export function buildStructureRequests(
  ids: SetupSheetIds,
  existingOwnRuleIndexes: number[] = [],
  separator: FormulaSeparator = ',',
): Record<string, unknown>[] {
  const requests: Record<string, unknown>[] = [];

  for (const index of [...existingOwnRuleIndexes].sort((a, b) => b - a)) {
    requests.push({
      deleteConditionalFormatRule: { sheetId: ids.schedule, index },
    });
  }

  requests.push({
    updateSheetProperties: {
      properties: { sheetId: ids.schedule, gridProperties: { frozenRowCount: 1 } },
      fields: 'gridProperties.frozenRowCount',
    },
  });
  requests.push({
    updateSheetProperties: {
      properties: { sheetId: ids.lists, gridProperties: { frozenRowCount: 1 } },
      fields: 'gridProperties.frozenRowCount',
    },
  });

  const headerCell = {
    userEnteredFormat: {
      backgroundColor: { red: 0.122, green: 0.306, blue: 0.471 },
      textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } },
      horizontalAlignment: 'CENTER',
    },
  };
  for (const [sheetId, endColumnIndex] of [
    [ids.schedule, 17],
    [ids.lists, 5],
    [ids.settings, 2],
  ] as const) {
    requests.push({
      repeatCell: {
        range: gridRange(sheetId, 0, 1, 0, endColumnIndex),
        cell: headerCell,
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
      },
    });
  }

  // Date column A formatted as dd.mm.yyyy.
  requests.push({
    repeatCell: {
      range: gridRange(ids.schedule, 1, 1000, 0, 1),
      cell: { userEnteredFormat: { numberFormat: { type: 'DATE', pattern: 'dd.mm.yyyy' } } },
      fields: 'userEnteredFormat.numberFormat',
    },
  });

  // Column widths for readability.
  for (const [startColumnIndex, pixelSize] of [
    [0, 110],
    [1, 180],
    [2, 180],
    [3, 180],
    [4, 180],
    [5, 180],
    [6, 180],
    [7, 180],
    [8, 180],
    [9, 180],
    [10, 220],
    [11, 120],
    [12, 180],
    [13, 180],
    [14, 180],
    [15, 180],
    [16, 180],
  ] as const) {
    // UpdateDimensionPropertiesRequest.range is a DimensionRange (not GridRange).
    requests.push({
      updateDimensionProperties: {
        range: {
          sheetId: ids.schedule,
          dimension: 'COLUMNS',
          startIndex: startColumnIndex,
          endIndex: startColumnIndex + 1,
        },
        properties: { pixelSize },
        fields: 'pixelSize',
      },
    });
  }

  for (const item of PEOPLE_VALIDATIONS) {
    requests.push(validationRequest(ids.schedule, item.columnIndex, item.formula, false));
  }
  for (const item of STRICT_VALIDATIONS) {
    requests.push(validationRequest(ids.schedule, item.columnIndex, item.formula, true));
  }

  for (const rule of buildConditionalRules(separator)) {
    requests.push({
      addConditionalFormatRule: {
        rule: {
          ranges: [gridRange(ids.schedule, 1, 1000, rule.startColumnIndex, rule.endColumnIndex)],
          booleanRule: {
            condition: {
              type: 'CUSTOM_FORMULA',
              values: [{ userEnteredValue: rule.formula }],
            },
            format: { backgroundColor: { red: 0.98, green: 0.8, blue: 0.8 } },
          },
        },
        index: 0,
      },
    });
  }

  return requests;
}

interface SheetDetails {
  sheetId: number;
  title: string;
  conditionalFormats?: {
    booleanRule?: { condition?: { type?: string; values?: { userEnteredValue?: string }[] } };
  }[];
}

interface RawSheetDetails {
  properties?: { sheetId?: number; title?: string };
  conditionalFormats?: SheetDetails['conditionalFormats'];
}

export async function sheetsBatchUpdate(
  spreadsheetId: string,
  token: string,
  requests: Record<string, unknown>[],
  context: string,
): Promise<void> {
  const response = await googleFetch(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requests }),
    },
  );
  if (!response.ok) {
    const detail = await readErrorDetail(response);
    if (response.status === 401) {
      throw new AppError('auth', 'Термін дії сеансу Google минув. Увійдіть знову через Google.');
    }
    if (response.status === 403) {
      throw new AppError('permission', `Немає прав на зміну таблиці (${context}). ${detail}`.trim());
    }
    throw new AppError('api', `Не вдалося оновити таблицю (${context}): ${detail || response.status}`);
  }
}

async function getSheetDetails(spreadsheetId: string, token: string): Promise<SheetDetails[]> {
  const fields = encodeURIComponent('sheets(properties(sheetId,title),conditionalFormats)');
  const response = await googleFetch(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}?fields=${fields}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!response.ok) {
    const detail = await readErrorDetail(response);
    throw new AppError('api', `Не вдалося прочитати структуру таблиці: ${detail || response.status}`);
  }
  // The Sheets API nests grid metadata under `properties` on each sheet.
  const data = (await response.json()) as { sheets?: RawSheetDetails[] };
  return (data.sheets ?? []).flatMap((sheet) => {
    const sheetId = sheet.properties?.sheetId;
    const title = sheet.properties?.title;
    if (typeof sheetId !== 'number' || typeof title !== 'string') return [];
    return [{ sheetId, title, conditionalFormats: sheet.conditionalFormats ?? [] }];
  });
}

async function valuesBatchUpdate(
  spreadsheetId: string,
  token: string,
  data: { range: string; values: SheetRows }[],
): Promise<void> {
  const response = await googleFetch(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data }),
    },
  );
  if (!response.ok) {
    const detail = await readErrorDetail(response);
    if (response.status === 401) {
      throw new AppError('auth', 'Термін дії сеансу Google минув. Увійдіть знову через Google.');
    }
    throw new AppError('api', `Не вдалося заповнити нові аркуші: ${detail || response.status}`);
  }
}

function gridFor(title: string): { rowCount: number; columnCount: number } {
  if (title === SHEET_NAMES.schedule) return { rowCount: 1000, columnCount: 17 };
  if (title === SHEET_NAMES.lists) return { rowCount: 1000, columnCount: 5 };
  return { rowCount: 50, columnCount: 2 };
}

export interface PrepareResult {
  changed: boolean;
  createdTabs: string[];
}

/**
 * Creates missing service tabs, headers, helper lists, validation and conditional
 * formatting. Safe to run repeatedly; never touches reference tabs or schedule rows.
 */
export async function prepareSpreadsheet(
  spreadsheetId: string,
  token: string,
): Promise<PrepareResult> {
  const info = await getSpreadsheetInfo(spreadsheetId, token);
  const locale = info.locale;
  let existingTitles = new Set(info.sheets.map((sheet) => sheet.title));

  let settings: Record<string, string> = {};
  if (existingTitles.has(SHEET_NAMES.settings)) {
    try {
      const rows = await fetchValuesRaw(
        spreadsheetId,
        token,
        `${quoteSheet(SHEET_NAMES.settings)}!A2:B200`,
        { valueRenderOption: 'FORMATTED_VALUE' },
      );
      settings = parseSettingsRows(rows);
    } catch {
      settings = {};
    }
  }

  const needed = [SHEET_NAMES.schedule, SHEET_NAMES.lists, SHEET_NAMES.settings];
  const missing = needed.filter((title) => !existingTitles.has(title));
  if (missing.length === 0 && settings[SETTING_KEYS.schemaVersion] === SCHEMA_VERSION) {
    return { changed: false, createdTabs: [] };
  }

  if (missing.length > 0) {
    await sheetsBatchUpdate(
      spreadsheetId,
      token,
      missing.map((title) => ({
        addSheet: {
          properties: {
            title,
            gridProperties: gridFor(title),
          },
        },
      })),
      'створення службових аркушів',
    );
    existingTitles = new Set([...existingTitles, ...missing]);
  }

  await valuesBatchUpdate(spreadsheetId, token, [
    {
      range: `${quoteSheet(SHEET_NAMES.schedule)}!A1:Q1`,
      values: [scheduleHeaders()],
    },
    {
      range: `${quoteSheet(SHEET_NAMES.lists)}!A1:E2`,
      values: [LISTS_HEADERS, buildListFormulas(formulaSeparator(locale))],
    },
    {
      range: `${quoteSheet(SHEET_NAMES.settings)}!A1:B1`,
      values: [SETTINGS_HEADERS],
    },
  ]);

  const details = await getSheetDetails(spreadsheetId, token);
  const scheduleSheet = details.find((sheet) => sheet.title === SHEET_NAMES.schedule);
  const listsSheet = details.find((sheet) => sheet.title === SHEET_NAMES.lists);
  const settingsSheet = details.find((sheet) => sheet.title === SHEET_NAMES.settings);
  if (!scheduleSheet || !listsSheet || !settingsSheet) {
    throw new AppError('api', 'Не вдалося отримати ідентифікатори службових аркушів.');
  }

  const separator = formulaSeparator(locale);
  const ownFormulas = new Set<string>(buildConditionalRules(separator).map((rule) => rule.formula));
  const existingOwnRuleIndexes: number[] = [];
  (scheduleSheet.conditionalFormats ?? []).forEach((rule, index) => {
    const formula = rule.booleanRule?.condition?.values?.[0]?.userEnteredValue;
    if (formula && ownFormulas.has(formula)) existingOwnRuleIndexes.push(index);
  });

  const requests = buildStructureRequests(
    {
      schedule: scheduleSheet.sheetId,
      lists: listsSheet.sheetId,
      settings: settingsSheet.sheetId,
    },
    existingOwnRuleIndexes,
    separator,
  );
  await sheetsBatchUpdate(spreadsheetId, token, requests, 'налаштування структури аркуша Чергування');

  await writeAppSetting(
    spreadsheetId,
    token,
    SETTING_KEYS.schemaVersion,
    SCHEMA_VERSION,
  );

  return { changed: true, createdTabs: missing };
}
