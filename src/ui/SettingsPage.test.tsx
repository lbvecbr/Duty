import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { LoadedWorkbook } from '../integrations/dataService';
import type { SettingsPageProps } from './SettingsPage';
import { SettingsPage } from './SettingsPage';
import { testReference } from '../test/fixtures';

const workbook: LoadedWorkbook = {
  reference: testReference,
  scheduleRows: [],
  scheduleTabExists: false,
  settings: {},
  sheetTitles: [],
  source: 'network',
  cachedAt: '2026-12-27T10:00:00.000Z',
};

function renderSettings(overrides: Partial<SettingsPageProps> = {}) {
  const props: SettingsPageProps = {
    selection: { workbook: { id: 'w1', name: 'Duty 2027' }, orderTemplate: null, dailyTemplate: null },
    tokenPresent: true,
    workbook,
    loading: false,
    busy: null,
    preparing: false,
    settings: {
      recipientOrder: '+380 50 000 0017',
      recipientDaily: '+380 50 000 0004',
      lastVehicle: 'Renault Duster — № 7747 Б4',
    },
    onSignIn: vi.fn(),
    onPickWorkbook: vi.fn(),
    onPickTemplate: vi.fn(),
    onPrepare: vi.fn(),
    onRefresh: vi.fn(),
    onUpdateSettings: vi.fn(),
    onOpenSchedule: vi.fn(),
    ...overrides,
  };
  const utils = render(<SettingsPage {...props} />);
  return { ...utils, props };
}

describe('SettingsPage', () => {
  it('shows first-run disconnected status and offers sign-in', () => {
    const { props } = renderSettings({
      tokenPresent: false,
      workbook: null,
      selection: { workbook: null, orderTemplate: null, dailyTemplate: null },
    });
    expect(screen.getByTestId('google-status')).toHaveTextContent('Google: не підключено');
    expect(screen.getByTestId('connection-status')).toHaveTextContent('Дані не завантажено');
    fireEvent.click(screen.getByRole('button', { name: 'Увійти через Google' }));
    expect(props.onSignIn).toHaveBeenCalledTimes(1);
  });

  it('shows the picked files and connection status, and triggers pickers', () => {
    const { props } = renderSettings({
      selection: {
        workbook: { id: 'w1', name: 'Duty 2027' },
        orderTemplate: { id: 't1', name: 'duty_3_depart.docx' },
        dailyTemplate: { id: 't2', name: 'daily_order.docx' },
      },
    });
    expect(screen.getByTestId('google-status')).toHaveTextContent('Google: вхід виконано');
    expect(screen.getByTestId('connection-status')).toHaveTextContent('Дані завантажено з таблиці');
    expect(screen.getByText('Duty 2027')).toBeInTheDocument();
    expect(screen.getByText('duty_3_depart.docx')).toBeInTheDocument();
    expect(screen.getByText('daily_order.docx')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Вибрати таблицю' }));
    fireEvent.click(screen.getByRole('button', { name: 'Вибрати шаблон Наказу' }));
    fireEvent.click(screen.getByRole('button', { name: 'Вибрати шаблон Добового' }));
    expect(props.onPickWorkbook).toHaveBeenCalledTimes(1);
    expect(props.onPickTemplate).toHaveBeenNthCalledWith(1, 'order');
    expect(props.onPickTemplate).toHaveBeenNthCalledWith(2, 'daily');
  });

  it('enables «Підготувати таблицю» only with a workbook and Google session', () => {
    const { props, rerender } = renderSettings();
    fireEvent.click(screen.getByRole('button', { name: 'Підготувати таблицю' }));
    expect(props.onPrepare).toHaveBeenCalledTimes(1);

    rerender(
      <SettingsPage
        {...props}
        selection={{ workbook: null, orderTemplate: null, dailyTemplate: null }}
        tokenPresent={false}
      />,
    );
    expect(screen.getByRole('button', { name: 'Підготувати таблицю' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Оновити дані' })).toBeDisabled();
  });

  it('shows cached data status when the workbook comes from the offline cache', () => {
    renderSettings({ workbook: { ...workbook, source: 'cache' } });
    expect(screen.getByTestId('connection-status')).toHaveTextContent('збережені дані');
  });

  it('lets the operator review and change remembered recipients and vehicle defaults', () => {
    const { props } = renderSettings();
    const orderSelect = screen.getByLabelText('Отримувач «Наказу» за замовчуванням') as HTMLSelectElement;
    const dailySelect = screen.getByLabelText('Отримувач «Добового» за замовчуванням') as HTMLSelectElement;
    const vehicleSelect = screen.getByLabelText('Автомобіль за замовчуванням') as HTMLSelectElement;
    expect(orderSelect.value).toBe('+380 50 000 0017');
    expect(dailySelect.value).toBe('+380 50 000 0004');
    expect(vehicleSelect.value).toBe('Renault Duster — № 7747 Б4');
    expect(orderSelect.options[1].textContent).toBe(
      'Синельн. черговий — +380 50 000 0017',
    );
    expect(dailySelect.options[1].textContent).toBe('Артем — +380 50 000 0004');

    fireEvent.change(orderSelect, { target: { value: '+380 50 000 0019' } });
    expect(props.onUpdateSettings).toHaveBeenCalledWith({ recipientOrder: '+380 50 000 0019' });
    fireEvent.change(dailySelect, { target: { value: '+380 50 000 0011' } });
    expect(props.onUpdateSettings).toHaveBeenCalledWith({ recipientDaily: '+380 50 000 0011' });
    fireEvent.change(vehicleSelect, { target: { value: 'Fiat Qubo — AE 4043 KH' } });
    expect(props.onUpdateSettings).toHaveBeenCalledWith({ lastVehicle: 'Fiat Qubo — AE 4043 KH' });
  });

  it('opens the schedule page', () => {
    const { props } = renderSettings();
    fireEvent.click(screen.getByRole('button', { name: 'До графіка' }));
    expect(props.onOpenSchedule).toHaveBeenCalledTimes(1);
  });
});
