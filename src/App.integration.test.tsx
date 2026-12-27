import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { scheduleHeaders } from './domain/sheetParsers';
import { closeCache, clearCache } from './integrations/cache';
import { clearTokenCache } from './integrations/googleAuth';
import { testReference } from './test/fixtures';

const SPREADSHEET_ID = 'sheet-integration';
const ORDER_ID = 'order-template-id';
const DAILY_ID = 'daily-template-id';

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function createGoogleMock() {
  const tabs = ['ООС', 'Бодікамери', 'Авто', 'Телефони для наказів', 'Архів AppSheet'];
  const sheetIds: Record<string, number> = {
    'ООС': 1,
    'Бодікамери': 2,
    'Авто': 3,
    'Телефони для наказів': 4,
    'Архів AppSheet': 5,
  };
  let nextSheetId = 100;

  const scheduleRows: string[][] = [];
  const settingsRows: string[][] = [];

  const staffRows = [
    ['№', 'Посада', 'Звання', 'ПІБ', 'Телефон', 'Черговий  водій', 'Ресепшн', 'ГК', 'Оберіг'],
    ...testReference.staff.map((member, index) => [
      String(index + 1),
      member.position,
      member.rank,
      member.fullName,
      member.phone,
      member.flags.dutyDriver ? '1' : '',
      member.flags.reception ? '1' : '',
      member.flags.gk ? '1' : '',
      member.flags.oberih ? '1' : '',
    ]),
  ];
  const cameraRows = testReference.cameras.map((camera) => [camera]);
  const vehicleRows = testReference.vehicles.map((vehicle) => [vehicle]);
  const orderRecipients = testReference.recipients.order;
  const dailyRecipients = testReference.recipients.daily;
  const recipientRows: string[][] = [
    ['', 'Наказ на чергування', '', 'Добовий наказ'],
    ...Array.from(
      { length: Math.max(orderRecipients.length, dailyRecipients.length) },
      (_, index) => [
        orderRecipients[index]?.name ?? '',
        orderRecipients[index]?.phone ?? '',
        dailyRecipients[index]?.name ?? '',
        dailyRecipients[index]?.phone ?? '',
      ],
    ),
  ];

  const pickerQueue: any[] = [
    { action: 'picked', docs: [{ id: SPREADSHEET_ID, name: 'Duty 2027' }] },
    { action: 'picked', docs: [{ id: ORDER_ID, name: 'duty_3_depart.docx' }] },
    { action: 'picked', docs: [{ id: DAILY_ID, name: 'daily_order.docx' }] },
  ];

  class DocsView {
    mimeTypes?: string;
    mode?: string;
    setMimeTypes(value: string) {
      this.mimeTypes = value;
      return this;
    }
    setIncludeFolders() {
      return this;
    }
    setMode(mode: string) {
      this.mode = mode;
      return this;
    }
  }

  class PickerBuilder {
    private callback?: (data: any) => void;
    addView() {
      return this;
    }
    setOAuthToken() {
      return this;
    }
    setDeveloperKey() {
      return this;
    }
    setAppId() {
      return this;
    }
    setCallback(callback: (data: any) => void) {
      this.callback = callback;
      return this;
    }
    build() {
      const callback = this.callback;
      return {
        setVisible: () => {
          const response = pickerQueue.shift();
          queueMicrotask(() => callback?.(response));
        },
      };
    }
  }

  const google = {
    accounts: {
      oauth2: {
        initTokenClient: vi.fn((config: any) => ({
          requestAccessToken: () => {
            queueMicrotask(() =>
              config.callback({ access_token: 'test-token', expires_in: 3600 }),
            );
          },
        })),
        revoke: vi.fn(),
      },
    },
    picker: {
      DocsView,
      PickerBuilder,
      ViewId: { SPREADSHEETS: 'spreadsheets', DOCS: 'docs' },
      DocsViewMode: { LIST: 'list', GRID: 'grid' },
      Action: { PICKED: 'picked', CANCEL: 'cancel' },
    },
  };

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = decodeURIComponent(String(input));
    const method = init?.method ?? 'GET';

    if (url.startsWith('https://sheets.googleapis.com/v4/spreadsheets/')) {
      if (url.includes(':batchUpdate') && !url.includes('/values')) {
        const requests = (JSON.parse(String(init?.body ?? '{}')).requests ?? []) as any[];
        for (const request of requests) {
          if (request.addSheet) {
            const title = request.addSheet.properties.title as string;
            if (!tabs.includes(title)) {
              tabs.push(title);
              sheetIds[title] = nextSheetId;
              nextSheetId += 1;
            }
          }
        }
        return json({});
      }
      if (url.includes('/values:batchGet?')) {
        return json({
          valueRanges: [
            { range: 'ООС', values: staffRows },
            { range: 'Бодікамери', values: cameraRows },
            { range: 'Авто', values: vehicleRows },
            { range: 'Телефони для наказів', values: recipientRows },
          ],
        });
      }
      if (url.includes('/values:batchUpdate')) return json({});
      if (url.includes(':append')) {
        const body = JSON.parse(String(init?.body ?? '{}'));
        if (url.includes("'Чергування'")) scheduleRows.push(body.values[0]);
        else if (url.includes("'Налаштування'")) settingsRows.push(body.values[0]);
        return json({});
      }
      if (url.includes('/values/') && method === 'PUT') {
        const body = JSON.parse(String(init?.body ?? '{}')).values[0] as string[];
        if (url.includes("'Чергування'")) {
          const match = /!A(\d+):Q/.exec(url);
          scheduleRows[Number(match![1]) - 2] = body;
        } else if (url.includes("'Налаштування'")) {
          const match = /!B(\d+)/.exec(url);
          settingsRows[Number(match![1]) - 2][1] = body[0];
        }
        return json({});
      }
      if (url.includes('/values/') && method === 'GET') {
        if (url.includes("'Чергування'!A1:Q")) {
          return json({ values: [scheduleHeaders(), ...scheduleRows] });
        }
        if (url.includes("'Чергування'!A2:A100000")) {
          return json({ values: scheduleRows.map((row) => [row[0]]) });
        }
        if (url.includes("'Налаштування'!A2:B200")) {
          if (!tabs.includes('Налаштування')) {
            return json(
              { error: { message: 'Unable to parse range: Налаштування!A2:B200' } },
              400,
            );
          }
          return json({ values: settingsRows });
        }
        return json({ values: [] });
      }
      if (url.includes('conditionalFormats')) {
        return json({
          sheets: ['Чергування', 'Списки', 'Налаштування']
            .filter((title) => tabs.includes(title))
            .map((title) => ({
              properties: { sheetId: sheetIds[title], title },
              conditionalFormats: [],
            })),
        });
      }
      if (url.includes('fields=')) {
        return json({
          sheets: tabs.map((title, index) => ({
            properties: { sheetId: sheetIds[title], title, index },
          })),
        });
      }
    }

    if (url.startsWith('https://www.googleapis.com/drive/v3/files/')) {
      const id = /files\/([^/?]+)/.exec(url)![1];
      if (url.includes('alt=media') || url.includes('/export?')) {
        const file = id === ORDER_ID ? 'duty_3_depart.docx' : 'daily_order.docx';
        const data = readFileSync(resolve(process.cwd(), 'tests', 'fixtures', file));
        return new Response(new Uint8Array(data).buffer, { status: 200 });
      }
      return json({
        id,
        name: id === ORDER_ID ? 'duty_3_depart.docx' : 'daily_order.docx',
        mimeType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
    }

    throw new Error(`Unexpected fetch: ${method} ${url}`);
  });

  return { tabs, scheduleRows, settingsRows, google, fetchMock };
}

describe('App integration smoke flow', () => {
  beforeEach(async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'test-client-id');
    vi.stubEnv('VITE_GOOGLE_API_KEY', 'test-api-key');
    clearTokenCache();
    localStorage.clear();
    await clearCache();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete (window as any).google;
  });

  afterAll(async () => {
    await closeCache();
  });

  it('sets up, selects a date, fills and saves the schedule, then generates orders and messages', async () => {
    const mock = createGoogleMock();
    (window as any).google = mock.google;
    vi.stubGlobal('fetch', mock.fetchMock);

    render(<App />);

    // First run: empty schedule page points to settings.
    fireEvent.click(screen.getByRole('button', { name: 'Перейти до налаштувань' }));
    expect(screen.getByTestId('google-status')).toHaveTextContent('не підключено');
    // No automatic token popup on page load: the operator must press the sign-in button explicitly.
    expect(mock.google.accounts.oauth2.initTokenClient).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Увійти через Google' }));
    await waitFor(() =>
      expect(screen.getByTestId('google-status')).toHaveTextContent('вхід виконано'),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Вибрати таблицю' }));
    await waitFor(() => expect(screen.getByText('Duty 2027')).toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByTestId('connection-status')).toHaveTextContent(
        'Дані завантажено з таблиці',
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Вибрати шаблон Наказу' }));
    await waitFor(() => expect(screen.getByText('duty_3_depart.docx')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Вибрати шаблон Добового' }));
    await waitFor(() => expect(screen.getByText('daily_order.docx')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Підготувати таблицю' }));
    await waitFor(() =>
      expect(screen.getByTestId('notice-banner')).toHaveTextContent('Таблицю підготовлено'),
    );
    expect(mock.tabs).toEqual(
      expect.arrayContaining(['Чергування', 'Списки', 'Налаштування']),
    );

    fireEvent.click(screen.getByRole('button', { name: 'До графіка' }));
    const dateInput = await screen.findByLabelText('Дата');
    fireEvent.change(dateInput, { target: { value: '2026-12-28' } });

    fireEvent.change(screen.getByLabelText('Черговий ГК'), {
      target: { value: 'ІВАНЕНКО Дмитро Геннадійович' },
    });
    fireEvent.change(screen.getByLabelText('Оберіг'), {
      target: { value: 'САВЧУК Дмитро Миколайович' },
    });
    fireEvent.change(screen.getByLabelText('Старший групи'), {
      target: { value: 'ЛИТВИНЕНКО Микола Юрійович' },
    });
    fireEvent.change(screen.getByLabelText('Водій'), {
      target: { value: 'ДЕМЧЕНКО Олег Павлович' },
    });
    fireEvent.change(screen.getByLabelText('Помічник'), {
      target: { value: 'МОРОЗЕНКО Олег Іваненкоич' },
    });
    fireEvent.change(screen.getByLabelText('ЗКП'), {
      target: { value: 'НОСЕНКО Олександр Костянтинович' },
    });
    fireEvent.change(screen.getByLabelText('Черговий водій'), {
      target: { value: 'КУЗЬМЕНКО Юрій Миколайович' },
    });
    fireEvent.change(screen.getByLabelText('Ресепшн'), {
      target: { value: "КРАВЧУК Дар'я Олександрівна" },
    });
    fireEvent.change(screen.getByLabelText('Автомобіль'), {
      target: { value: 'Renault Duster — № 7747 Б4' },
    });
    fireEvent.change(screen.getByLabelText('Бодікамера'), { target: { value: '996940' } });

    fireEvent.click(screen.getByRole('button', { name: 'Зберегти' }));
    expect(await screen.findByText('Збережено')).toBeInTheDocument();

    expect(mock.scheduleRows).toHaveLength(1);
    const savedActorRow = mock.scheduleRows[0];
    expect(savedActorRow[0]).toBe('2026-12-28');
    expect(savedActorRow).toContain('ІВАНЕНКО Дмитро Геннадійович');
    expect(savedActorRow).toContain('Renault Duster — № 7747 Б4');
    expect(savedActorRow).toContain('996940');
    expect(savedActorRow.join(' ')).not.toContain('0500000001');

    expect(screen.getByTestId('mobil-message').textContent).toContain(
      '_*3 відділ на 28.12.2026*_',
    );
    expect(screen.getByTestId('mobil-message').textContent).toContain(
      '*Черговий ГК* старший сержант ІВАНЕНКО Дмитро Геннадійович 0500000019',
    );
    expect(screen.getByTestId('mobil-message').textContent).toContain('Ресепшн: КРАВЧУК Д.О.');
    expect(screen.getByTestId('nashe-message').textContent).toContain(
      '_*Добовий наряд* _*28.12.2026*_',
    );
    expect(screen.getByTestId('nashe-message').textContent).toContain(
      'ЛИТВИНЕНКО М.Ю. ДЕМЧЕНКО О.П. МОРОЗЕНКО О.І.',
    );
    const recipientOrderSelect = screen.getByLabelText('Отримувач «Наказу»') as HTMLSelectElement;
    expect(Array.from(recipientOrderSelect.options).map((option) => option.textContent)).toContain(
      'Синельн. черговий — +380 50 000 0017',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Сформувати накази' }));
    expect(await screen.findByTestId('order-nakaz')).toHaveTextContent(
      '3 відділ Чергування 28.12.2026.docx',
    );
    expect(screen.getByTestId('order-dobovyi')).toHaveTextContent(
      'ДОБОВИЙ на 28.12.2026.docx',
    );
  });
});
