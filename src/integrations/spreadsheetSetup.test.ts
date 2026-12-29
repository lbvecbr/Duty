// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { scheduleHeaders } from '../domain/sheetParsers';
import {
  buildConditionalRules,
  buildStructureRequests,
  CAMERA_RULE_FORMULA,
  DRIVER_RULE_FORMULA,
  DUPLICATE_RULE_FORMULA,
  LISTS_FORMULAS,
  LISTS_HEADERS,
  OBERIH_RULE_FORMULA,
  buildListFormulas,
  formulaSeparator,
  prepareSpreadsheet,
  SCHEMA_VERSION,
} from './spreadsheetSetup';

const IDS = { schedule: 101, lists: 202, settings: 303 };

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('buildStructureRequests', () => {
  const requests = buildStructureRequests(IDS) as any[];

  it('creates data validation for every staff/equipment column using the helper lists', () => {
    const validations = requests.filter((request) => request.setDataValidation);
    expect(validations).toHaveLength(16);

    const byColumn = new Map<number, any>();
    for (const request of validations) {
      expect(request.setDataValidation.range.sheetId).toBe(IDS.schedule);
      expect(request.setDataValidation.range.startRowIndex).toBe(1);
      expect(request.setDataValidation.range.endRowIndex).toBe(1000);
      byColumn.set(request.setDataValidation.range.startColumnIndex, request.setDataValidation);
    }

    expect(byColumn.get(1).rule.condition).toEqual({
      type: 'ONE_OF_RANGE',
      values: [{ userEnteredValue: '=Списки!A2:A' }],
    });
    expect(byColumn.get(2).rule.condition.values[0].userEnteredValue).toBe('=Списки!B2:B');
    expect(byColumn.get(8).rule.condition.values[0].userEnteredValue).toBe('=Списки!C2:C');
    expect(byColumn.get(9).rule.condition.values[0].userEnteredValue).toBe('=Списки!D2:D');
    for (const col of [3, 4, 5, 6, 7, 12, 13, 14, 15, 16]) {
      expect(byColumn.get(col).rule.condition.values[0].userEnteredValue).toBe('=Списки!E2:E');
    }
    expect(byColumn.get(10).rule.condition.values[0].userEnteredValue).toBe('=Авто!A2:A');
    expect(byColumn.get(11).rule.condition.values[0].userEnteredValue).toBe('=Бодікамери!A2:A');

    for (const col of [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16]) {
      expect(byColumn.get(col).rule.strict).toBe(false);
    }
    expect(byColumn.get(10).rule.strict).toBe(true);
    expect(byColumn.get(11).rule.strict).toBe(true);
  });

  it('adds the four conditional formatting warnings with the agreed formulas', () => {
    const rules = requests
      .filter((request) => request.addConditionalFormatRule)
      .map((request) => request.addConditionalFormatRule.rule);
    expect(rules).toHaveLength(4);
    const byFormula = new Map(rules.map((rule: any) => [rule.booleanRule.condition.values[0].userEnteredValue, rule]));

    const duplicates: any = byFormula.get(DUPLICATE_RULE_FORMULA);
    expect(duplicates.ranges[0]).toMatchObject({
      sheetId: IDS.schedule,
      startRowIndex: 1,
      endRowIndex: 1000,
      startColumnIndex: 1,
      endColumnIndex: 17,
    });

    const camera: any = byFormula.get(CAMERA_RULE_FORMULA);
    expect(camera.ranges[0]).toMatchObject({ startColumnIndex: 11, endColumnIndex: 12 });
    const driver: any = byFormula.get(DRIVER_RULE_FORMULA);
    expect(driver.ranges[0]).toMatchObject({ startColumnIndex: 8, endColumnIndex: 9 });
    const oberih: any = byFormula.get(OBERIH_RULE_FORMULA);
    expect(oberih.ranges[0]).toMatchObject({ startColumnIndex: 2, endColumnIndex: 3 });

    expect(DUPLICATE_RULE_FORMULA).toBe('=AND($A2<>"",B2<>"",COUNTIF($B2:$Q2,B2)>1)');
    expect(CAMERA_RULE_FORMULA).toContain('L2<>');
    expect(DRIVER_RULE_FORMULA).toContain('I2<>');
    expect(OBERIH_RULE_FORMULA).toContain('COUNTIFS($A:$A,$A2-3,$C:$C,C2)>0');
  });

  it('localizes conditional formatting formulas for semicolon locales', () => {
    const localized = buildConditionalRules(';');
    expect(localized).toHaveLength(4);
    for (const rule of localized) {
      expect(rule.formula).toContain(';');
      expect(rule.formula).not.toContain(',');
    }
    expect(localized[0].formula).toBe('=AND($A2<>"";B2<>"";COUNTIF($B2:$Q2;B2)>1)');
    expect(localized[3].formula).toContain('COUNTIFS($A:$A;$A2-3;$C:$C;C2)>0');

    const requests = buildStructureRequests(IDS, [], ';') as any[];
    const formulas = requests
      .filter((request) => request.addConditionalFormatRule)
      .map(
        (request) =>
          request.addConditionalFormatRule.rule.booleanRule.condition.values[0].userEnteredValue,
      );
    expect(formulas).toEqual(localized.map((rule) => rule.formula));
  });

  it('formats the date column, freezes headers and sizes columns', () => {
    const dateFormat = requests.find(
      (request) =>
        request.repeatCell?.cell?.userEnteredFormat?.numberFormat?.type === 'DATE',
    );
    expect(dateFormat.repeatCell.range).toEqual({
      sheetId: IDS.schedule,
      startRowIndex: 1,
      endRowIndex: 1000,
      startColumnIndex: 0,
      endColumnIndex: 1,
    });
    expect(dateFormat.repeatCell.cell.userEnteredFormat.numberFormat.pattern).toBe('dd.mm.yyyy');

    const frozen = requests
      .filter((request) => request.updateSheetProperties?.fields === 'gridProperties.frozenRowCount')
      .map((request) => request.updateSheetProperties.properties.sheetId);
    expect(frozen).toEqual(expect.arrayContaining([IDS.schedule, IDS.lists]));
  });

  it('uses DimensionRange (dimension/startIndex/endIndex) for column widths', () => {
    const widthRequests = requests.filter((request) => request.updateDimensionProperties);
    expect(widthRequests).toHaveLength(17);
    for (const request of widthRequests) {
      const dimension = request.updateDimensionProperties;
      expect(dimension.range).toEqual({
        sheetId: IDS.schedule,
        dimension: 'COLUMNS',
        startIndex: expect.any(Number),
        endIndex: expect.any(Number),
      });
      expect(dimension.range.startRowIndex).toBeUndefined();
      expect(dimension.range.startColumnIndex).toBeUndefined();
      expect(dimension.range.endIndex - dimension.range.startIndex).toBe(1);
      expect(dimension.properties.pixelSize).toEqual(expect.any(Number));
      expect(dimension.fields).toBe('pixelSize');
    }
    expect(widthRequests[0].updateDimensionProperties.range).toEqual({
      sheetId: IDS.schedule,
      dimension: 'COLUMNS',
      startIndex: 0,
      endIndex: 1,
    });
    expect(widthRequests[16].updateDimensionProperties.range).toEqual({
      sheetId: IDS.schedule,
      dimension: 'COLUMNS',
      startIndex: 16,
      endIndex: 17,
    });
  });

  it('deletes previously owned conditional-format rules before re-adding them', () => {
    const result = buildStructureRequests(IDS, [0, 2, 5]) as any[];
    expect(result.slice(0, 3)).toEqual([
      { deleteConditionalFormatRule: { sheetId: IDS.schedule, index: 5 } },
      { deleteConditionalFormatRule: { sheetId: IDS.schedule, index: 2 } },
      { deleteConditionalFormatRule: { sheetId: IDS.schedule, index: 0 } },
    ]);
    expect(result.filter((request) => request.addConditionalFormatRule)).toHaveLength(4);
  });

  it('defines the helper lists and schedule headers', () => {
    expect(LISTS_HEADERS).toEqual(['ГК', 'Оберіг', 'Черговий_водій', 'Ресепшн', 'Загальні']);
    expect(LISTS_FORMULAS).toEqual([
      '=FILTER(ООС!D2:D,ООС!H2:H=1)',
      '=FILTER(ООС!D2:D,ООС!I2:I=1)',
      '=FILTER(ООС!D2:D,ООС!F2:F=1)',
      '=FILTER(ООС!D2:D,ООС!G2:G=1)',
      '=FILTER(ООС!D2:D,ООС!C2:C<>"Службовець",ООС!D2:D<>"")',
    ]);
    expect(buildListFormulas(';')).toEqual([
      '=FILTER(ООС!D2:D;ООС!H2:H=1)',
      '=FILTER(ООС!D2:D;ООС!I2:I=1)',
      '=FILTER(ООС!D2:D;ООС!F2:F=1)',
      '=FILTER(ООС!D2:D;ООС!G2:G=1)',
      '=FILTER(ООС!D2:D;ООС!C2:C<>"Службовець";ООС!D2:D<>"")',
    ]);
    expect(scheduleHeaders()).toEqual([
      'Дата',
      'Черговий_ГК',
      'Оберіг',
      'Старший_групи',
      'Водій',
      'Помічник',
      'Помічник_2',
      'ЗКП',
      'Черговий_водій',
      'Ресепшн',
      'Автомобіль',
      'Бодікамера',
      'Старший_БП',
      'БП_1',
      'БП_2',
      'БП_3',
      'БП_4',
    ]);
  });

  it('chooses the formula argument separator from the spreadsheet locale', () => {
    expect(formulaSeparator('ru_RU')).toBe(';');
    expect(formulaSeparator('uk_UA')).toBe(';');
    expect(formulaSeparator('de_DE')).toBe(';');
    expect(formulaSeparator('pl_PL')).toBe(';');
    expect(formulaSeparator('en_US')).toBe(',');
    expect(formulaSeparator('en_GB')).toBe(',');
    expect(formulaSeparator('ja_JP')).toBe(',');
    expect(formulaSeparator('')).toBe(',');
  });
});

describe('prepareSpreadsheet orchestration', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('creates missing tabs, writes headers/lists, applies rules, writes the marker and is idempotent', async () => {
    let added = false;
    let schemaWritten = false;
    const batchUpdates: any[][] = [];
    const valuesUpdates: any[] = [];
    const appended: any[] = [];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = decodeURIComponent(String(input));
      const method = init?.method ?? 'GET';

      if (url.includes('/values:batchUpdate')) {
        valuesUpdates.push(JSON.parse(String(init?.body ?? '{}')));
        return json({});
      }
      if (url.includes(':append')) {
        const body = JSON.parse(String(init?.body ?? '{}'));
        appended.push(body);
        if (body.values.flat().includes('schema_version')) schemaWritten = true;
        return json({});
      }
      if (url.includes('/values/') && method === 'GET') {
        if (url.includes("/values/'Налаштування'!A2:B200")) {
          return json({ values: schemaWritten ? [['schema_version', SCHEMA_VERSION]] : [] });
        }
        return json({});
      }
      if (url.includes(':batchUpdate')) {
        const requests = JSON.parse(String(init?.body ?? '{}')).requests;
        batchUpdates.push(requests);
        if (requests.some((request: any) => request.addSheet)) added = true;
        return json({});
      }
      if (url.includes('conditionalFormats')) {
        return json({
          sheets: [
            { properties: { sheetId: 101, title: 'Чергування' }, conditionalFormats: [] },
            { properties: { sheetId: 202, title: 'Списки' } },
            { properties: { sheetId: 303, title: 'Налаштування' } },
          ],
        });
      }
      if (url.includes('fields=')) {
        const sheets = ['ООС', 'Бодікамери', 'Авто', 'Телефони для наказів'].map((title, index) => ({
          sheetId: index + 1,
          title,
          index,
        }));
        if (added) {
          sheets.push(
            { sheetId: 101, title: 'Чергування', index: 10 },
            { sheetId: 202, title: 'Списки', index: 11 },
            { sheetId: 303, title: 'Налаштування', index: 12 },
          );
        }
        // group back into the Sheets metadata shape with a Ukrainian locale
        return json({
          properties: { locale: 'uk_UA' },
          sheets: sheets.map((properties) => ({ properties })),
        });
      }
      throw new Error(`Unexpected URL: ${url} ${method}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = await prepareSpreadsheet('sheet-id', 'token');
    expect(first).toEqual({
      changed: true,
      createdTabs: ['Чергування', 'Списки', 'Налаштування'],
    });

    expect(batchUpdates).toHaveLength(2);
    expect(batchUpdates[0].map((request) => request.addSheet.properties.title)).toEqual([
      'Чергування',
      'Списки',
      'Налаштування',
    ]);
    const structureRequests = batchUpdates[1];
    expect(structureRequests.filter((request) => request.setDataValidation)).toHaveLength(16);
    const conditionalRules = structureRequests.filter(
      (request) => request.addConditionalFormatRule,
    );
    expect(conditionalRules).toHaveLength(4);
    for (const request of conditionalRules) {
      const formula = request.addConditionalFormatRule.rule.booleanRule.condition.values[0]
        .userEnteredValue as string;
      expect(formula).toContain(';');
      expect(formula).not.toContain(',');
    }

    expect(valuesUpdates[0].valueInputOption).toBe('USER_ENTERED');
    const data = valuesUpdates[0].data;
    expect(data).toHaveLength(3);
    expect(data[0]).toEqual({
      range: "'Чергування'!A1:Q1",
      values: [scheduleHeaders()],
    });
    expect(data[1]).toEqual({
      range: "'Списки'!A1:E2",
      values: [LISTS_HEADERS, buildListFormulas(';')],
    });
    expect(data[2]).toEqual({
      range: "'Налаштування'!A1:B1",
      values: [['Ключ', 'Значення']],
    });
    expect(appended.some((body) => JSON.stringify(body.values).includes('schema_version'))).toBe(true);

    // Second run: tabs exist and the schema marker matches -> no changes, no extra requests.
    const batchCountBefore = batchUpdates.length;
    const valuesCountBefore = valuesUpdates.length;
    const second = await prepareSpreadsheet('sheet-id', 'token');
    expect(second).toEqual({ changed: false, createdTabs: [] });
    expect(batchUpdates).toHaveLength(batchCountBefore);
    expect(valuesUpdates).toHaveLength(valuesCountBefore);
  });
});
