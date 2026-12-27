import type { OrderRecipientsSettings } from '../domain/types';
import { recipientLabel, withCurrentRecipient } from '../domain/recipients';
import type { FileSelection } from '../integrations/storage';
import type { LoadedWorkbook } from '../integrations/dataService';
import type { BusyAction } from '../app/useDutyApp';

export interface SettingsPageProps {
  selection: FileSelection;
  tokenPresent: boolean;
  workbook: LoadedWorkbook | null;
  loading: boolean;
  busy: BusyAction;
  preparing: boolean;
  settings: OrderRecipientsSettings;
  onSignIn: () => void | Promise<void>;
  onPickWorkbook: () => void | Promise<void>;
  onPickTemplate: (kind: 'order' | 'daily') => void | Promise<void>;
  onPrepare: () => void | Promise<void>;
  onRefresh: () => void | Promise<void>;
  onUpdateSettings: (patch: Partial<OrderRecipientsSettings>) => void | Promise<void>;
  onOpenSchedule: () => void;
}

function withCurrent(options: string[], current: string): string[] {
  if (current && !options.includes(current)) return [current, ...options];
  return options;
}

export function SettingsPage({
  selection,
  tokenPresent,
  workbook,
  loading,
  busy,
  preparing,
  settings,
  onSignIn,
  onPickWorkbook,
  onPickTemplate,
  onPrepare,
  onRefresh,
  onUpdateSettings,
  onOpenSchedule,
}: SettingsPageProps) {
  const orderRecipients = workbook?.reference.recipients.order ?? [];
  const dailyRecipients = workbook?.reference.recipients.daily ?? [];
  const vehicles = workbook?.reference.vehicles ?? [];

  const connectionText = loading
    ? 'Завантаження…'
    : workbook
      ? workbook.source === 'cache'
        ? 'Показано збережені дані (офлайн-кеш)'
        : 'Дані завантажено з таблиці'
      : 'Дані не завантажено';

  return (
    <section className="page settings-page" aria-labelledby="settings-title">
      <h2 id="settings-title">Налаштування</h2>

      <div className="card">
        <h3>Підключення Google</h3>
        <p className="status-line" data-testid="google-status">
          Google: {tokenPresent ? 'вхід виконано' : 'не підключено'}
        </p>
        <button
          type="button"
          className="button button--primary"
          onClick={() => void onSignIn()}
          disabled={busy === 'signin'}
        >
          {busy === 'signin' ? 'Вхід…' : 'Увійти через Google'}
        </button>
        <p className="hint">
          Вхід потрібен, щоб читати й зберігати дані у вашій Google-таблиці. Доступ мають лише
          акаунти, яким ви відкрили таблицю та шаблони.
        </p>
      </div>

      <div className="card">
        <h3>Джерело даних</h3>
        <dl className="info-list">
          <dt>Таблиця</dt>
          <dd>{selection.workbook ? selection.workbook.name : 'не вибрано'}</dd>
          <dt>Шаблон Наказу</dt>
          <dd>{selection.orderTemplate ? selection.orderTemplate.name : 'не вибрано'}</dd>
          <dt>Шаблон Добового</dt>
          <dd>{selection.dailyTemplate ? selection.dailyTemplate.name : 'не вибрано'}</dd>
          <dt>Стан</dt>
          <dd data-testid="connection-status">{connectionText}</dd>
        </dl>
        <div className="button-row">
          <button
            type="button"
            className="button"
            onClick={() => void onPickWorkbook()}
            disabled={busy === 'workbook'}
          >
            {busy === 'workbook' ? 'Вибір…' : 'Вибрати таблицю'}
          </button>
          <button
            type="button"
            className="button"
            onClick={() => void onPickTemplate('order')}
            disabled={busy === 'template-order'}
          >
            {busy === 'template-order' ? 'Вибір…' : 'Вибрати шаблон Наказу'}
          </button>
          <button
            type="button"
            className="button"
            onClick={() => void onPickTemplate('daily')}
            disabled={busy === 'template-daily'}
          >
            {busy === 'template-daily' ? 'Вибір…' : 'Вибрати шаблон Добового'}
          </button>
        </div>
        <div className="button-row">
          <button
            type="button"
            className="button button--primary"
            onClick={() => void onPrepare()}
            disabled={!selection.workbook || !tokenPresent || preparing}
          >
            {preparing ? 'Підготовка…' : 'Підготувати таблицю'}
          </button>
          <button
            type="button"
            className="button"
            onClick={() => void onRefresh()}
            disabled={!selection.workbook || loading}
          >
            {loading ? 'Оновлення…' : 'Оновити дані'}
          </button>
        </div>
        <p className="hint">
          «Підготувати таблицю» створює аркуші «Чергування», «Списки» та «Налаштування» з
          перевірками й підсвічуванням. Довідники та архів AppSheet не змінюються.
        </p>
      </div>

      <div className="card">
        <h3>Запам’ятовані значення</h3>
        <div className="field">
          <label htmlFor="default-recipient-order">Отримувач «Наказу» за замовчуванням</label>
          <select
            id="default-recipient-order"
            value={settings.recipientOrder}
            onChange={(event) => void onUpdateSettings({ recipientOrder: event.target.value })}
          >
            <option value="">— не вибрано —</option>
            {withCurrentRecipient(orderRecipients, settings.recipientOrder).map((recipient) => (
              <option key={recipient.phone} value={recipient.phone}>
                {recipientLabel(recipient)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="default-recipient-daily">Отримувач «Добового» за замовчуванням</label>
          <select
            id="default-recipient-daily"
            value={settings.recipientDaily}
            onChange={(event) => void onUpdateSettings({ recipientDaily: event.target.value })}
          >
            <option value="">— не вибрано —</option>
            {withCurrentRecipient(dailyRecipients, settings.recipientDaily).map((recipient) => (
              <option key={recipient.phone} value={recipient.phone}>
                {recipientLabel(recipient)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="default-vehicle">Автомобіль за замовчуванням</label>
          <select
            id="default-vehicle"
            value={settings.lastVehicle}
            onChange={(event) => void onUpdateSettings({ lastVehicle: event.target.value })}
          >
            <option value="">— не вибрано —</option>
            {withCurrent(vehicles, settings.lastVehicle).map((vehicle) => (
              <option key={vehicle} value={vehicle}>
                {vehicle}
              </option>
            ))}
          </select>
        </div>
      </div>

      <button type="button" className="button" onClick={onOpenSchedule}>
        До графіка
      </button>
    </section>
  );
}
