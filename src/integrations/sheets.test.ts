// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { scheduleHeaders } from '../domain/sheetParsers';
import { loadWorkbook, upsertScheduleRow, writeAppSetting } from './sheets';

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function meta(titles: string[]) {
  return json({
    sheets: titles.map((title, index) => ({
      properties: { sheetId: index + 1, title, index },
    })),
  });
}

const staffRows = [
  ['№', 'Посада', 'Звання', 'ПІБ', 'Телефон', 'Черговий  водій', 'Ресепшн', 'ГК', 'Оберіг'],
  ['1', 'ТВО начальника третього відділу', 'Майор', 'КОВАЛЕНКО Геннадій Іваненкоич', '0500000014', '', '', '', ''],
  ['2', 'Водій третього відділу', 'Старший солдат', 'КУЗЬМЕНКО Юрій Миколайович', '0500000018', '1', '', '', ''],
  ['3', 'Оператор відділення', 'Солдат', 'СИДОРЕНКО Дмитро Володимирович', '0500000011', '', '', '', '1'],
];
const cameraRows = [['996461'], ['996428']];
const vehicleRows = [['Renault Duster — № 7747 Б4'], ['Fiat Qubo — AE 4043 KH']];
const recipientRows = [
  ['Наказ на чергування', 'Добовий наказ'],
  ['+380 50 000 0017', '+380 50 000 0004'],
  ['+380 50 000 0019', '+380 50 000 0008'],
];
const scheduleRow = [
  '46384',
  'ІВАНЕНКО Дмитро Геннадійович',
  'САВЧУК Дмитро Миколайович',
  'ЛИТВИНЕНКО Микола Юрійович',
  'ДЕМЧЕНКО Олег Павлович',
  'МОРОЗЕНКО Олег Іваненкоич',
  '',
  'НОСЕНКО Олександр Костянтинович',
  'КУЗЬМЕНКО Юрій Миколайович',
  'КРАВЕЦЬ Анастасія Володимирівна',
  'Renault Duster — № 7747 Б4',
  '996940',
  '',
  '',
  '',
  '',
  '',
];

const ALL_TABS = [
  'ООС',
  'Бодікамери',
  'Авто',
  'Телефони для наказів',
  'Чергування',
  'Налаштування',
];

describe('Google Sheets client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads and maps reference tabs, schedule rows and settings', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = decodeURIComponent(String(input));
      if (url.includes('/values:batchGet?')) {
        expect(url).toContain("ranges='ООС'!A1:I");
        expect(url).toContain("ranges='Телефони для наказів'!A1:H");
        return json({
          valueRanges: [
            { range: 'ООС', values: staffRows },
            { range: 'Бодікамери', values: cameraRows },
            { range: 'Авто', values: vehicleRows },
            { range: 'Телефони для наказів', values: recipientRows },
          ],
        });
      }
      if (url.includes("/values/'Чергування'!A1:Q?")) {
        expect(url).toContain('valueRenderOption=UNFORMATTED_VALUE');
        expect(url).toContain('dateTimeRenderOption=SERIAL_NUMBER');
        return json({ values: [scheduleHeaders(), scheduleRow] });
      }
      if (url.includes("/values/'Налаштування'!A2:B200?")) {
        return json({
          values: [
            ['schema_version', '1'],
            ['recipient_order', '+380 50 000 0017'],
          ],
        });
      }
      if (url.includes('fields=')) return meta(ALL_TABS);
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const data = await loadWorkbook('sheet-id', 'token');
    expect(data.sheetTitles).toEqual(ALL_TABS);
    expect(data.reference.staff).toHaveLength(3);
    expect(data.reference.staff[1].flags.dutyDriver).toBe(true);
    expect(data.reference.cameras).toEqual(['996461', '996428']);
    expect(data.reference.vehicles).toEqual(['Renault Duster — № 7747 Б4', 'Fiat Qubo — AE 4043 KH']);
    expect(data.reference.recipients.order).toEqual([
      { name: '+380 50 000 0017', phone: '+380 50 000 0017' },
      { name: '+380 50 000 0019', phone: '+380 50 000 0019' },
    ]);
    expect(data.reference.recipients.daily).toEqual([
      { name: '+380 50 000 0004', phone: '+380 50 000 0004' },
      { name: '+380 50 000 0008', phone: '+380 50 000 0008' },
    ]);
    expect(data.scheduleRows).toHaveLength(1);
    expect(data.scheduleRows[0]).toMatchObject({
      date: '2026-12-28',
      dutyGk: 'ІВАНЕНКО Дмитро Геннадійович',
      bodyCamera: '996940',
      vehicle: 'Renault Duster — № 7747 Б4',
    });
    expect(data.scheduleTabExists).toBe(true);
    expect(data.settings).toEqual({ schema_version: '1', recipient_order: '+380 50 000 0017' });
  });

  it('reports a missing reference tab by name', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => meta(['ООС', 'Бодікамери', 'Авто'])),
    );
    await expect(loadWorkbook('sheet-id', 'token')).rejects.toMatchObject({
      code: 'missing-tab',
      message: expect.stringContaining('Телефони для наказів'),
    });
  });

  it('works before the schedule tab is prepared', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = decodeURIComponent(String(input));
      if (url.includes('/values:batchGet?')) {
        return json({
          valueRanges: [
            { values: staffRows },
            { values: cameraRows },
            { values: vehicleRows },
            { values: recipientRows },
          ],
        });
      }
      if (url.includes('fields=')) {
        return meta(['ООС', 'Бодікамери', 'Авто', 'Телефони для наказів']);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    const data = await loadWorkbook('sheet-id', 'token');
    expect(data.scheduleTabExists).toBe(false);
    expect(data.scheduleRows).toEqual([]);
    expect(data.settings).toEqual({});
  });

  it('maps an expired Google session to an auth error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ error: { message: 'Request is missing required authentication' } }, 401)),
    );
    await expect(loadWorkbook('sheet-id', 'token')).rejects.toMatchObject({
      code: 'auth',
      message: expect.stringContaining('сеансу Google'),
    });
  });

  it('upserts an existing date in place and appends a new one', async () => {
    const calls: { url: string; method: string; body?: string }[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = decodeURIComponent(String(input));
      const method = init?.method ?? 'GET';
      calls.push({ url, method, body: init?.body as string | undefined });
      if (url.includes("values/'Чергування'!A2:A100000")) {
        return json({ values: [['28.12.2026'], ['29.12.2026']] });
      }
      if (method === 'PUT' || url.includes(':append?')) return json({});
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    const values = Array.from({ length: 17 }, (_, index) => `v${index}`);

    await expect(upsertScheduleRow('sheet-id', 'token', '2026-12-29', values)).resolves.toBe('updated');
    expect(calls[1].method).toBe('PUT');
    expect(calls[1].url).toContain("/values/'Чергування'!A3:Q3?valueInputOption=USER_ENTERED");
    expect(JSON.parse(calls[1].body!).values).toEqual([values]);

    calls.length = 0;
    await expect(upsertScheduleRow('sheet-id', 'token', '2026-12-30', values)).resolves.toBe('appended');
    expect(calls[1].method).toBe('POST');
    expect(calls[1].url).toContain(
      "/values/'Чергування'!A:Q:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS",
    );
    expect(JSON.parse(calls[1].body!).values).toEqual([values]);
  });

  it('updates a manually created row by date instead of duplicating it', async () => {
    const calls: { url: string; method: string }[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = decodeURIComponent(String(input));
      const method = init?.method ?? 'GET';
      calls.push({ url, method });
      if (url.includes("values/'Чергування'!A2:A100000")) {
        return json({ values: [['2026-12-30'], ['2026-12-31']] });
      }
      if (method === 'PUT') return json({});
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    const values = Array.from({ length: 17 }, () => 'x');
    await expect(upsertScheduleRow('sheet-id', 'token', '2026-12-31', values)).resolves.toBe('updated');
    expect(calls.some((call) => call.url.includes(':append'))).toBe(false);
    expect(calls[1].url).toContain('!A3:Q3');
  });

  it('updates or appends Налаштування keys', async () => {
    const calls: { url: string; method: string; body?: string }[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = decodeURIComponent(String(input));
      const method = init?.method ?? 'GET';
      calls.push({ url, method, body: init?.body as string | undefined });
      if (url.includes("values/'Налаштування'!A2:B200")) {
        return json({
          values: [
            ['recipient_order', 'old'],
            ['schema_version', '1'],
          ],
        });
      }
      return json({});
    });
    vi.stubGlobal('fetch', fetchMock);

    await writeAppSetting('sheet-id', 'token', 'recipient_order', '+380 50 000 0017');
    expect(calls[1].method).toBe('PUT');
    expect(calls[1].url).toContain("/values/'Налаштування'!B2?valueInputOption=RAW");
    expect(JSON.parse(calls[1].body!).values).toEqual([['+380 50 000 0017']]);

    calls.length = 0;
    await writeAppSetting('sheet-id', 'token', 'last_vehicle', 'Renault Duster');
    expect(calls[1].method).toBe('POST');
    expect(calls[1].url).toContain("/values/'Налаштування'!A:B:append?valueInputOption=RAW");
    expect(JSON.parse(calls[1].body!).values).toEqual([['last_vehicle', 'Renault Duster']]);
  });
});
