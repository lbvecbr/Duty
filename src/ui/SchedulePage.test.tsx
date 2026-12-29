import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { LoadedWorkbook } from '../integrations/dataService';
import { rowWith, sampleForm20261228, testReference } from '../test/fixtures';
import { SchedulePage } from './SchedulePage';

function makeWorkbook(rows = [rowWith('2026-12-28', sampleForm20261228)], overrides: Partial<LoadedWorkbook> = {}): LoadedWorkbook {
  return {
    reference: testReference,
    scheduleRows: rows,
    scheduleTabExists: true,
    settings: {},
    sheetTitles: [],
    source: 'network',
    ...overrides,
  };
}

function renderPage(options: {
  workbook?: LoadedWorkbook | null;
  initialDate?: string;
  settings?: { recipientOrder: string; recipientDaily: string; lastVehicle: string };
} = {}) {
  const onSave = vi.fn().mockResolvedValue(undefined);
  const onGenerate = vi.fn();
  const onUpdateSettings = vi.fn();
  const onOpenSettings = vi.fn();
  const settings = options.settings ?? { recipientOrder: '', recipientDaily: '', lastVehicle: '' };
  const utils = render(
    <SchedulePage
      workbook={options.workbook === undefined ? makeWorkbook() : options.workbook}
      loading={false}
      settings={settings}
      initialDate={options.initialDate ?? '2026-12-28'}
      onUpdateSettings={onUpdateSettings}
      onSave={onSave}
      onGenerate={onGenerate}
      onOpenSettings={onOpenSettings}
    />,
  );
  return { ...utils, onSave, onGenerate, onUpdateSettings, onOpenSettings };
}

function datalistValues(container: HTMLElement, field: string): string[] {
  const input = container.querySelector(`#field-${field}`) as HTMLInputElement;
  fireEvent.focus(input);
  const values = Array.from(
    container.querySelectorAll(`[data-field="${field}"] [role="option"]`),
  ).map((option) => option.getAttribute('data-value') ?? option.textContent ?? '');
  fireEvent.blur(input);
  return values;
}

describe('SchedulePage', () => {
  it('prefills fields from an existing schedule row', () => {
    renderPage();
    expect(screen.getByTestId('row-status')).toHaveTextContent('Рядок існує');
    expect(screen.getByLabelText('Дата')).toHaveValue('2026-12-28');
    expect(screen.getByLabelText('Черговий ГК')).toHaveValue('ІВАНЕНКО Дмитро Геннадійович');
    expect(screen.getByLabelText('Оберіг')).toHaveValue('САВЧУК Дмитро Миколайович');
    expect(screen.getByLabelText('Старший групи')).toHaveValue('ЛИТВИНЕНКО Микола Юрійович');
    expect(screen.getByLabelText('ЗКП')).toHaveValue('НОСЕНКО Олександр Костянтинович');
    expect(screen.getByLabelText('Черговий водій')).toHaveValue('КУЗЬМЕНКО Юрій Миколайович');
  });

  it('selects the whole value on focus for a filled text field only', () => {
    renderPage({ initialDate: '2026-12-30' });
    const filled = screen.getByLabelText('Черговий ГК') as HTMLInputElement;
    fireEvent.change(filled, { target: { value: 'ІВАНЕНКО Максим Ігорович' } });
    fireEvent.focus(filled);
    expect(filled.selectionStart).toBe(0);
    expect(filled.selectionEnd).toBe('ІВАНЕНКО Максим Ігорович'.length);

    const empty = screen.getByLabelText('Водій') as HTMLInputElement;
    fireEvent.focus(empty);
    expect(empty.selectionStart).toBe(0);
    expect(empty.selectionEnd).toBe(0);
  });

  it('inserts the highlighted suggestion into the field with Tab', () => {
    renderPage({ initialDate: '2026-12-30' });
    const input = screen.getByLabelText('Черговий ГК') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'ЛЕВЧЕНКО' } });
    fireEvent.keyDown(input, { key: 'Tab' });
    expect(input).toHaveValue('ЛЕВЧЕНКО Максиміліан Анатолійович');
  });

  it('opens an empty form for a date without a row and applies the default vehicle', () => {
    renderPage({
      initialDate: '2026-12-30',
      settings: { recipientOrder: '', recipientDaily: '', lastVehicle: 'Fiat Qubo — AE 4043 KH' },
    });
    expect(screen.getByTestId('row-status')).toHaveTextContent('Новий день');
    expect(screen.getByLabelText('Черговий ГК')).toHaveValue('');
    expect(screen.getByLabelText('Водій')).toHaveValue('');
    expect(screen.getByLabelText('Автомобіль')).toHaveValue('Fiat Qubo — AE 4043 KH');
  });

  it('loads a past date and allows regenerating its messages', () => {
    const past = rowWith('2026-12-25', {
      dutyGk: 'ІВАНЕНКО Максим Ігорович',
      driver: 'ДЕМЧЕНКО Олег Павлович',
    });
    renderPage({ initialDate: '2026-12-25', workbook: makeWorkbook([past]) });
    expect(screen.getByTestId('row-status')).toHaveTextContent('Рядок існує');
    expect(screen.getByLabelText('Черговий ГК')).toHaveValue('ІВАНЕНКО Максим Ігорович');
    expect(screen.getByTestId('mobil-message')).toHaveTextContent(
      '_*3 відділ на 25.12.2026*_',
    );
  });

  it('navigates between dates with previous/next buttons and the date input', () => {
    const rows = [
      rowWith('2026-12-27', { driver: 'ЛИТВИНЕНКО Микола Юрійович' }),
      rowWith('2026-12-28', { driver: 'ДЕМЧЕНКО Олег Павлович' }),
    ];
    renderPage({ initialDate: '2026-12-28', workbook: makeWorkbook(rows) });
    fireEvent.click(screen.getByLabelText('Попередній день'));
    expect(screen.getByLabelText('Дата')).toHaveValue('2026-12-27');
    expect(screen.getByLabelText('Водій')).toHaveValue('ЛИТВИНЕНКО Микола Юрійович');
    fireEvent.click(screen.getByLabelText('Наступний день'));
    expect(screen.getByLabelText('Дата')).toHaveValue('2026-12-28');
    expect(screen.getByLabelText('Водій')).toHaveValue('ДЕМЧЕНКО Олег Павлович');
    fireEvent.change(screen.getByLabelText('Дата'), { target: { value: '2026-12-30' } });
    expect(screen.getByLabelText('Дата')).toHaveValue('2026-12-30');
    expect(screen.getByTestId('row-status')).toHaveTextContent('Новий день');
  });

  it('shows the week strip around the selected day and switches date on day click', () => {
    renderPage({ initialDate: '2026-12-28' });
    const nextDay = screen.getByRole('button', { name: 'Вт, 29.12.2026' });
    expect(screen.getByRole('button', { name: 'Пн, 28.12.2026' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(nextDay);
    expect(screen.getByLabelText('Дата')).toHaveValue('2026-12-29');
    expect(nextDay).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('row-status')).toHaveTextContent('Новий день');
  });

  it('builds searchable candidate lists per role and dropdowns for equipment', () => {
    const { container } = renderPage();
    const gk = datalistValues(container, 'dutyGk');
    expect(gk).toContain('ЛЕВЧЕНКО Максиміліан Анатолійович');
    expect(gk).not.toContain('КОВАЛЕНКО Геннадій Іваненкоич');

    const oberih = datalistValues(container, 'oberih');
    expect(oberih).toEqual([
      'СИДОРЕНКО Дмитро Володимирович',
      'КОРНІЄНКО Олег Михайлович',
      'САВЧУК Дмитро Миколайович',
    ]);

    const zkp = datalistValues(container, 'zkp');
    expect(zkp).toContain('ЛЕВЧЕНКО Максиміліан Анатолійович');
    expect(zkp).not.toContain('КРАВЕЦЬ Анастасія Володимирівна');

    const bp = datalistValues(container, 'bp1');
    expect(bp).toContain('ДЕМЧЕНКО Олег Павлович');
    expect(bp).not.toContain('МЕЛЬНИК Олег Вячеславович');

    const gkInput = screen.getByLabelText('Черговий ГК');
    fireEvent.focus(gkInput);
    const gkOption = container.querySelector(
      '[data-field="dutyGk"] [role="option"][data-value="ІВАНЕНКО Дмитро Геннадійович"]',
    );
    expect(gkOption?.getAttribute('data-value')).toBe('ІВАНЕНКО Дмитро Геннадійович');
    expect(gkOption?.textContent).toBe('ІВАНЕНКО Д.Г.');
    fireEvent.click(gkOption!);
    expect(gkInput).toHaveValue('ІВАНЕНКО Дмитро Геннадійович');

    const vehicleOptions = Array.from(
      (screen.getByLabelText('Автомобіль') as HTMLSelectElement).options,
    ).map((option) => option.value);
    expect(vehicleOptions).toEqual(['', ...testReference.vehicles]);
    const cameraOptions = Array.from(
      (screen.getByLabelText('Бодікамера') as HTMLSelectElement).options,
    ).map((option) => option.value);
    expect(cameraOptions).toEqual(['', ...testReference.cameras]);
  });

  it('shows a red warning with a small text line above each duplicated field and still saves', async () => {
    const { container, onSave } = renderPage({ initialDate: '2026-12-30' });
    fireEvent.change(screen.getByLabelText('Черговий ГК'), {
      target: { value: 'ІВАНЕНКО Максим Ігорович' },
    });
    fireEvent.change(screen.getByLabelText('Водій'), {
      target: { value: 'іваненко  максим ігорович' },
    });

    const gkField = container.querySelector('[data-field="dutyGk"]') as HTMLElement;
    const driverField = container.querySelector('[data-field="driver"]') as HTMLElement;
    expect(gkField).toHaveClass('field--warning');
    expect(driverField).toHaveClass('field--warning');
    expect(within(gkField).getByRole('status')).toHaveTextContent('Дублікат');
    expect(within(driverField).getByRole('status')).toHaveTextContent('Дублікат');
    expect(screen.getByLabelText('Черговий ГК')).toHaveAttribute('aria-invalid', 'true');
    // The warning text is rendered before the input element (above the field).
    const warning = within(gkField).getByRole('status');
    const input = within(gkField).getByLabelText('Черговий ГК');
    expect(warning.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const save = screen.getByRole('button', { name: 'Зберегти' });
    expect(save).toBeEnabled();
    fireEvent.click(save);
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Збережено')).toBeInTheDocument();
  });

  it("warns about yesterday's camera, yesterday's duty driver and a 4th consecutive Оберіг day", () => {
    const rows = [
      rowWith('2026-12-25', { oberih: 'САВЧУК Дмитро Миколайович' }),
      rowWith('2026-12-26', { oberih: 'САВЧУК Дмитро Миколайович' }),
      rowWith('2026-12-27', {
        oberih: 'САВЧУК Дмитро Миколайович',
        bodyCamera: '996461',
        dutyDriver: 'КУЗЬМЕНКО Юрій Миколайович',
      }),
    ];
    const { container } = renderPage({
      initialDate: '2026-12-28',
      workbook: makeWorkbook(rows),
    });
    fireEvent.change(screen.getByLabelText('Оберіг'), {
      target: { value: 'САВЧУК Дмитро Миколайович' },
    });
    fireEvent.change(screen.getByLabelText('Бодікамера'), { target: { value: '996461' } });
    fireEvent.change(screen.getByLabelText('Черговий водій'), {
      target: { value: 'КУЗЬМЕНКО Юрій Миколайович' },
    });

    expect(within(container.querySelector('[data-field="oberih"]') as HTMLElement).getByRole('status')).toHaveTextContent(
      '4-й день підряд',
    );
    expect(
      within(container.querySelector('[data-field="bodyCamera"]') as HTMLElement).getByRole('status'),
    ).toHaveTextContent('уже була вчора');
    expect(
      within(container.querySelector('[data-field="dutyDriver"]') as HTMLElement).getByRole('status'),
    ).toHaveTextContent('уже був черговим водієм учора');
    for (const field of ['oberih', 'bodyCamera', 'dutyDriver']) {
      expect(container.querySelector(`[data-field="${field}"]`)).toHaveClass('field--warning');
    }
  });

  it('does not warn about yesterday when the previous day row is missing', () => {
    const { container } = renderPage({
      initialDate: '2026-12-30',
      workbook: makeWorkbook([]),
    });
    fireEvent.change(screen.getByLabelText('Бодікамера'), { target: { value: '996461' } });
    fireEvent.change(screen.getByLabelText('Черговий водій'), {
      target: { value: 'КУЗЬМЕНКО Юрій Миколайович' },
    });
    expect(container.querySelector('[data-field="bodyCamera"]')).not.toHaveClass('field--warning');
    expect(container.querySelector('[data-field="dutyDriver"]')).not.toHaveClass('field--warning');
  });

  it('keeps entered values and shows a readable error when saving fails', async () => {
    const onSave = vi.fn().mockRejectedValue(new Error('Немає з’єднання з інтернетом. Зміни не збережено'));
    render(
      <SchedulePage
        workbook={makeWorkbook([])}
        loading={false}
        settings={{ recipientOrder: '', recipientDaily: '', lastVehicle: '' }}
        initialDate="2026-12-30"
        onUpdateSettings={vi.fn()}
        onSave={onSave}
        onGenerate={vi.fn()}
        onOpenSettings={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText('Водій'), { target: { value: 'ДЕМЧЕНКО Олег Павлович' } });
    fireEvent.click(screen.getByRole('button', { name: 'Зберегти' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Немає з’єднання');
    expect(screen.getByLabelText('Водій')).toHaveValue('ДЕМЧЕНКО Олег Павлович');
    expect(screen.getByRole('button', { name: 'Зберегти' })).toBeEnabled();
  });

  it('defaults to tomorrow and has a «Завтра» shortcut', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 11, 27, 10, 0, 0));
      const { workbook } = { workbook: makeWorkbook([]) };
      render(
        <SchedulePage
          workbook={workbook}
          loading={false}
          settings={{ recipientOrder: '', recipientDaily: '', lastVehicle: '' }}
          onUpdateSettings={vi.fn()}
          onSave={vi.fn()}
          onGenerate={vi.fn()}
          onOpenSettings={vi.fn()}
        />,
      );
      expect(screen.getByLabelText('Дата')).toHaveValue('2026-12-28');
      fireEvent.click(screen.getByRole('button', { name: 'Сьогодні' }));
      expect(screen.getByLabelText('Дата')).toHaveValue('2026-12-27');
      fireEvent.click(screen.getByRole('button', { name: 'Завтра' }));
      expect(screen.getByLabelText('Дата')).toHaveValue('2026-12-28');
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows an empty-state card when no workbook is loaded', () => {
    const { onOpenSettings } = renderPage({ workbook: null });
    expect(screen.getByText(/Дані ще не завантажено/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Перейти до налаштувань' }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });
});
