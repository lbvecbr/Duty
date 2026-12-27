import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { addDaysIso, formatDateDots, todayIso, tomorrowIso } from '../domain/dates';
import { getOptionsForField } from '../domain/candidates';
import { formForDate } from '../domain/schedule';
import {
  FIELD_LABELS,
  type FormFieldKey,
  type FormState,
  type FormWarning,
  type OrderRecipientsSettings,
  type StaffFieldKey,
} from '../domain/types';
import { evaluateWarnings, warningsByField } from '../domain/warnings';
import type { LoadedWorkbook } from '../integrations/dataService';
import { userMessage } from '../integrations/errors';
import type { GeneratedOrders } from '../integrations/orderService';
import { ResultsSection } from './ResultsSection';

export interface SchedulePageProps {
  workbook: LoadedWorkbook | null;
  loading: boolean;
  settings: OrderRecipientsSettings;
  initialDate?: string;
  onUpdateSettings: (patch: Partial<OrderRecipientsSettings>) => void | Promise<void>;
  onSave: (dateIso: string, form: FormState) => Promise<void>;
  onGenerate: (dateIso: string, form: FormState) => Promise<GeneratedOrders>;
  onOpenSettings: () => void;
  onRefresh?: () => void | Promise<void>;
}

interface StaffFieldProps {
  field: StaffFieldKey;
  value: string;
  options: string[];
  warnings: FormWarning[];
  optional?: boolean;
  onChange: (value: string) => void;
}

function StaffField({ field, value, options, warnings, optional, onChange }: StaffFieldProps) {
  const id = `field-${field}`;
  const warningText = warnings.map((warning) => warning.message).join('; ');
  return (
    <div className={`field${warnings.length > 0 ? ' field--warning' : ''}`} data-field={field}>
      {warnings.length > 0 && (
        <p className="field-warning" id={`${id}-warning`} role="status">
          {warningText}
        </p>
      )}
      <label htmlFor={id}>
        {FIELD_LABELS[field]}
        {optional ? ' (необов’язково)' : ''}
      </label>
      <input
        id={id}
        type="text"
        list={`${id}-options`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Почніть вводити прізвище…"
        autoComplete="off"
        aria-invalid={warnings.length > 0 || undefined}
        aria-describedby={warnings.length > 0 ? `${id}-warning` : undefined}
      />
      <datalist id={`${id}-options`}>
        {options.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
    </div>
  );
}

interface SelectFieldProps {
  field: FormFieldKey;
  value: string;
  options: string[];
  warnings: FormWarning[];
  onChange: (value: string) => void;
}

function SelectField({ field, value, options, warnings, onChange }: SelectFieldProps) {
  const id = `field-${field}`;
  const warningText = warnings.map((warning) => warning.message).join('; ');
  const allOptions = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <div className={`field${warnings.length > 0 ? ' field--warning' : ''}`} data-field={field}>
      {warnings.length > 0 && (
        <p className="field-warning" id={`${id}-warning`} role="status">
          {warningText}
        </p>
      )}
      <label htmlFor={id}>{FIELD_LABELS[field]}</label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={warnings.length > 0 || undefined}
        aria-describedby={warnings.length > 0 ? `${id}-warning` : undefined}
      >
        <option value="">— не вибрано —</option>
        {allOptions.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}

export function SchedulePage({
  workbook,
  loading,
  settings,
  initialDate,
  onUpdateSettings,
  onSave,
  onGenerate,
  onOpenSettings,
  onRefresh,
}: SchedulePageProps) {
  const [dateIso, setDateIso] = useState(() => initialDate ?? tomorrowIso());
  const [form, setForm] = useState<FormState>(
    () =>
      formForDate(dateIso, workbook?.scheduleRows ?? [], { vehicle: settings.lastVehicle }).form,
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    const next = formForDate(dateIso, workbook?.scheduleRows ?? [], {
      vehicle: settings.lastVehicle,
    }).form;
    setForm(next);
  }, [dateIso, workbook?.scheduleRows, settings.lastVehicle]);

  useEffect(() => {
    setSaveError(null);
    setSaveSuccess(false);
    setSaving(false);
  }, [dateIso]);

  const warnings = useMemo(
    () =>
      workbook ? evaluateWarnings(dateIso, form, workbook.scheduleRows, workbook.reference) : [],
    [dateIso, form, workbook],
  );
  const warningMap = useMemo(() => warningsByField(warnings), [warnings]);

  if (!workbook) {
    return (
      <section className="page schedule-page" aria-labelledby="schedule-title">
        <h2 id="schedule-title">Графік чергування</h2>
        <div className="card">
          <p>
            {loading
              ? 'Завантаження даних…'
              : 'Дані ще не завантажено. Увійдіть через Google і виберіть таблицю в налаштуваннях.'}
          </p>
          <div className="button-row">
            <button type="button" className="button button--primary" onClick={onOpenSettings}>
              Перейти до налаштувань
            </button>
            {onRefresh && (
              <button type="button" className="button" onClick={() => void onRefresh()}>
                Оновити дані
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  const { reference } = workbook;
  const hasRow = workbook.scheduleRows.some((row) => row.date === dateIso);

  const updateField = (field: FormFieldKey, value: string) => {
    setForm((previous) => ({ ...previous, [field]: value }));
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(false);
    try {
      await onSave(dateIso, form);
      setSaveSuccess(true);
    } catch (error) {
      setSaveError(userMessage(error));
    } finally {
      setSaving(false);
    }
  }

  const errorFor = (field: FormFieldKey): FormWarning[] => warningMap[field] ?? [];

  const renderStaffField = (field: StaffFieldKey, optional = false) => (
    <StaffField
      key={field}
      field={field}
      value={form[field]}
      options={getOptionsForField(reference, field)}
      warnings={errorFor(field)}
      optional={optional}
      onChange={(value) => updateField(field, value)}
    />
  );

  const renderSelectField = (field: 'vehicle' | 'bodyCamera') => (
    <SelectField
      key={field}
      field={field}
      value={form[field]}
      options={getOptionsForField(reference, field)}
      warnings={errorFor(field)}
      onChange={(value) => updateField(field, value)}
    />
  );

  return (
    <section className="page schedule-page" aria-labelledby="schedule-title">
      <div className="page-header">
        <h2 id="schedule-title">Графік чергування</h2>
        <span className="badge" data-testid="row-status">
          {hasRow ? 'Рядок існує' : 'Новий день'}
        </span>
      </div>

      <div className="date-controls">
        <button
          type="button"
          className="button"
          aria-label="Попередній день"
          onClick={() => setDateIso(addDaysIso(dateIso, -1))}
        >
          ←
        </button>
        <div className="field field--date">
          <label htmlFor="duty-date">Дата</label>
          <input
            id="duty-date"
            type="date"
            value={dateIso}
            onChange={(event) => {
              if (event.target.value) setDateIso(event.target.value);
            }}
          />
        </div>
        <button
          type="button"
          className="button"
          aria-label="Наступний день"
          onClick={() => setDateIso(addDaysIso(dateIso, 1))}
        >
          →
        </button>
        <button type="button" className="button" onClick={() => setDateIso(todayIso())}>
          Сьогодні
        </button>
        <button type="button" className="button" onClick={() => setDateIso(tomorrowIso())}>
          Завтра
        </button>
        <span className="date-label">{formatDateDots(dateIso)}</span>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <fieldset className="form-section">
          <legend>Чергові та група оповіщення</legend>
          <div className="fields-grid">
            {renderStaffField('dutyGk')}
            {renderStaffField('oberih')}
            {renderStaffField('groupSenior')}
            {renderStaffField('driver')}
            {renderStaffField('assistant')}
            {renderStaffField('assistant2', true)}
          </div>
        </fieldset>

        <fieldset className="form-section">
          <legend>ЗКП, водій, ресепшн, автомобіль</legend>
          <div className="fields-grid">
            {renderStaffField('zkp')}
            {renderStaffField('dutyDriver')}
            {renderStaffField('reception')}
            {renderSelectField('vehicle')}
            {renderSelectField('bodyCamera')}
          </div>
        </fieldset>

        <fieldset className="form-section">
          <legend>Блок пост (необов’язково)</legend>
          <div className="fields-grid">
            {renderStaffField('bpSenior', true)}
            {renderStaffField('bp1', true)}
            {renderStaffField('bp2', true)}
            {renderStaffField('bp3', true)}
            {renderStaffField('bp4', true)}
          </div>
        </fieldset>

        <div className="save-row">
          <button type="submit" className="button button--primary" disabled={saving}>
            {saving ? 'Збереження…' : 'Зберегти'}
          </button>
          {saveSuccess && (
            <span className="save-success" role="status">
              Збережено
            </span>
          )}
          {saveError && (
            <p className="form-error" role="alert">
              {saveError}
            </p>
          )}
        </div>
      </form>

      <ResultsSection
        dateIso={dateIso}
        form={form}
        reference={reference}
        settings={settings}
        onUpdateSettings={onUpdateSettings}
        onGenerate={onGenerate}
      />
    </section>
  );
}
