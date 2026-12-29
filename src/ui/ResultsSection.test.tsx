import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GeneratedOrders } from '../integrations/orderService';
import { sampleForm20261206, testReference } from '../test/fixtures';
import { ResultsSection, type ResultsSectionProps } from './ResultsSection';

const DATE = '2026-12-06';

function makeOrders(): GeneratedOrders {
  const blob = new Blob(['docx-bytes'], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  return {
    nakaz: {
      kind: 'nakaz',
      fileName: '3 відділ Чергування 06.12.2026.docx',
      bytes: new Uint8Array([1, 2, 3]),
      blob,
    },
    dobovyi: {
      kind: 'dobovyi',
      fileName: 'ДОБОВИЙ на 06.12.2026.docx',
      bytes: new Uint8Array([4, 5, 6]),
      blob,
    },
  };
}

function renderResults(overrides: Partial<ResultsSectionProps> = {}) {
  const onUpdateSettings = vi.fn();
  const onGenerate = vi.fn().mockResolvedValue(makeOrders());
  const props: ResultsSectionProps = {
    dateIso: DATE,
    form: sampleForm20261206,
    reference: testReference,
    settings: {
      recipientOrder: '+380 50 000 0017',
      recipientDaily: '+380 50 000 0004',
      lastVehicle: '',
    },
    onUpdateSettings,
    onGenerate,
    ...overrides,
  };
  const utils = render(<ResultsSection {...props} />);
  return { ...utils, onUpdateSettings, onGenerate };
}

describe('ResultsSection', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
    vi.stubGlobal('open', vi.fn());
    Object.defineProperty(URL, 'createObjectURL', {
      value: vi.fn(() => 'blob:mock-url'),
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders both WhatsApp messages and links with prefilled texts', () => {
    renderResults();
    const mobil = screen.getByTestId('mobil-message');
    const nashe = screen.getByTestId('nashe-message');
    expect(mobil.textContent).toContain('_*3 відділ на 06.12.2026*_');
    expect(mobil.textContent).toContain('Ресепшн: КРАВЧУК Д.О.');
    expect(nashe.textContent).toContain('_*Добовий наряд 06.12.2026*_');
    expect(nashe.textContent).toContain('  КУЗЬМЕНКО Ю.М.');

    const mobilLink = screen.getByRole('link', { name: 'Поділитися «Мобіл» у WhatsApp' });
    expect(mobilLink.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(decodeURIComponent(mobilLink.getAttribute('href')!)).toContain(
      '*Черговий ГК* головний сержант ІВАНЕНКО Максим Ігорович 0500000001',
    );
    const nasheLink = screen.getByRole('link', { name: 'Поділитися «Наше» у WhatsApp' });
    expect(decodeURIComponent(nasheLink.getAttribute('href')!)).toContain('*БОДІКАМЕРА* 996461');
  });

  it('copies the exact message markup to the clipboard', async () => {
    renderResults();
    const writeText = navigator.clipboard.writeText as unknown as ReturnType<typeof vi.fn>;
    fireEvent.click(screen.getByRole('button', { name: 'Копіювати «Мобіл»' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText).toHaveBeenCalledWith(screen.getByTestId('mobil-message').textContent);
    expect(await screen.findByText('Скопійовано')).toBeInTheDocument();
  });

  it('offers recipient dropdowns with remembered defaults and reports changes', () => {
    const { onUpdateSettings } = renderResults();
    const orderSelect = screen.getByLabelText('Отримувач «Наказу»') as HTMLSelectElement;
    const dailySelect = screen.getByLabelText('Отримувач «Добового»') as HTMLSelectElement;
    expect(orderSelect.value).toBe('+380 50 000 0017');
    expect(dailySelect.value).toBe('+380 50 000 0004');
    expect(Array.from(orderSelect.options).map((option) => option.value)).toEqual([
      '',
      ...testReference.recipients.order.map((recipient) => recipient.phone),
    ]);
    expect(orderSelect.options[1].textContent).toBe(
      'Синельн. черговий — +380 50 000 0017',
    );
    expect(dailySelect.options[1].textContent).toBe('Артем — +380 50 000 0004');
    fireEvent.change(orderSelect, { target: { value: '+380 50 000 0019' } });
    expect(onUpdateSettings).toHaveBeenCalledWith({ recipientOrder: '+380 50 000 0019' });
    fireEvent.change(dailySelect, { target: { value: '+380 50 000 0011' } });
    expect(onUpdateSettings).toHaveBeenCalledWith({ recipientDaily: '+380 50 000 0011' });
  });

  it('generates both orders on demand and lists file names and send buttons', async () => {
    const { onGenerate } = renderResults();
    expect(screen.queryByTestId('order-nakaz')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Сформувати накази' }));
    expect(await screen.findByTestId('order-nakaz')).toHaveTextContent(
      '3 відділ Чергування 06.12.2026.docx',
    );
    expect(screen.getByTestId('order-dobovyi')).toHaveTextContent('ДОБОВИЙ на 06.12.2026.docx');
    expect(screen.getByRole('button', { name: 'Завантажити Наказ' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Завантажити Добовий' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Надіслати Наказ' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Надіслати Добовий' })).not.toBeInTheDocument();
    expect(onGenerate).toHaveBeenCalledWith(DATE, sampleForm20261206);
  });

  it('shows a readable error and no order cards when generation fails', async () => {
    const onGenerate = vi.fn().mockRejectedValue(new Error('Шаблон «daily_order.docx» не знайдено'));
    renderResults({ onGenerate });
    fireEvent.click(screen.getByRole('button', { name: 'Сформувати накази' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('daily_order.docx');
    expect(screen.queryByTestId('order-nakaz')).not.toBeInTheDocument();
  });

  it('downloads the generated order when clicking the download button', async () => {
    renderResults();
    fireEvent.click(screen.getByRole('button', { name: 'Сформувати накази' }));
    await screen.findByTestId('order-nakaz');
    fireEvent.click(screen.getByRole('button', { name: 'Завантажити Наказ' }));
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);
  });
});
