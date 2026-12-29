import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  addDaysIso,
  formatDateDots,
  parseIsoDate,
  todayIso,
  tomorrowIso,
} from '../domain/dates';
import { getOptionsForField } from '../domain/candidates';
import { formForDate } from '../domain/schedule';
import { toShortName } from '../domain/names';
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

const WEEKDAY_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'] as const;

function weekDaysFor(iso: string): { iso: string; label: string; day: string }[] {
  const { year, month, day } = parseIsoDate(iso);
  const weekday = (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
  const monday = addDaysIso(iso, -weekday);
  return WEEKDAY_SHORT.map((label, index) => {
    const dayIso = addDaysIso(monday, index);
    return { iso: dayIso, label, day: String(parseIsoDate(dayIso).day).padStart(2, '0') };
  });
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
  const keepSelectionOnClick = useRef(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const query = value.trim().toLowerCase();
  const exactMatch = options.some((option) => option.trim().toLowerCase() === query);
  const filteredOptions =
    !query || exactMatch
      ? options
      : options.filter((option) => option.toLowerCase().includes(query));
  const showSuggestions = open && filteredOptions.length > 0;
  const listId = `${id}-suggestions`;

  const selectOption = (option: string) => {
    onChange(option);
    setOpen(false);
    setActiveIndex(-1);
  };

  return (
    <div
      className={`field field--staff${warnings.length > 0 ? ' field--warning' : ''}`}
      data-field={field}
    >
      {warnings.length > 0 && (
        <p className="field-warning" id={`${id}-warning`} role="status" title={warningText}>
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
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showSuggestions}
        aria-controls={listId}
        aria-activedescendant={
          showSuggestions && activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined
        }
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onFocus={(event) => {
          if (event.currentTarget.value) {
            event.currentTarget.select();
            keepSelectionOnClick.current = true;
          } else {
            keepSelectionOnClick.current = false;
          }
          setOpen(true);
        }}
        onMouseUp={(event) => {
          if (keepSelectionOnClick.current) {
            event.preventDefault();
            keepSelectionOnClick.current = false;
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
            setActiveIndex((index) => Math.min(index + 1, filteredOptions.length - 1));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActiveIndex((index) => Math.max(index - 1, -1));
          } else if (event.key === 'Enter' && showSuggestions && activeIndex >= 0) {
            event.preventDefault();
            const option = filteredOptions[activeIndex];
            if (option) selectOption(option);
          } else if (event.key === 'Tab' && showSuggestions) {
            const index =
              activeIndex >= 0 ? activeIndex : filteredOptions.length === 1 ? 0 : -1;
            const option = index >= 0 ? filteredOptions[index] : undefined;
            if (option) selectOption(option);
          } else if (event.key === 'Escape' && showSuggestions) {
            event.preventDefault();
            setOpen(false);
            setActiveIndex(-1);
          }
        }}
        onBlur={() => {
          keepSelectionOnClick.current = false;
          setOpen(false);
          setActiveIndex(-1);
        }}
        placeholder="Почніть вводити прізвище…"
        autoComplete="off"
        aria-invalid={warnings.length > 0 || undefined}
        aria-describedby={warnings.length > 0 ? `${id}-warning` : undefined}
      />
      {showSuggestions && (
        <ul className="staff-suggestions" id={listId} role="listbox" aria-label="Підказки ПІБ">
          {filteredOptions.map((option, index) => (
            <li
              key={option}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              data-value={option}
              className={`staff-suggestion${index === activeIndex ? ' staff-suggestion--active' : ''}`}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => selectOption(option)}
            >
              {toShortName(option)}
            </li>
          ))}
        </ul>
      )}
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
        <p className="field-warning" id={`${id}-warning`} role="status" title={warningText}>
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
  const weekDays = weekDaysFor(dateIso);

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

      <div className="datebar">
        <button
          type="button"
          className="date-arrow date-arrow--prev"
          aria-label="Попередній день"
          onClick={() => setDateIso(addDaysIso(dateIso, -1))}
        >
          ‹
        </button>
        <div className="date-display">
          <label className="sr-only" htmlFor="duty-date">
            Дата
          </label>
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
          className="date-arrow date-arrow--next"
          aria-label="Наступний день"
          onClick={() => setDateIso(addDaysIso(dateIso, 1))}
        >
          ›
        </button>
        <div className="date-week" role="group" aria-label="Дні тижня">
          {weekDays.map((item) => (
            <button
              key={item.iso}
              type="button"
              className={`week-day${item.iso === dateIso ? ' week-day--active' : ''}`}
              aria-label={`${item.label}, ${formatDateDots(item.iso)}`}
              aria-pressed={item.iso === dateIso}
              onClick={() => setDateIso(item.iso)}
            >
              <span className="week-day__name">{item.label}</span>
              <strong className="week-day__day">{item.day}</strong>
            </button>
          ))}
        </div>
        <div className="date-actions">
          <button type="button" className="date-chip" onClick={() => setDateIso(todayIso())}>
            Сьогодні
          </button>
          <button type="button" className="date-chip" onClick={() => setDateIso(tomorrowIso())}>
            Завтра
          </button>
        </div>
      </div>

      <div className="schedule-layout">
        <form className="schedule-form" onSubmit={handleSubmit} noValidate>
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
            <button
              type="button"
              className="button"
              onClick={() => void onRefresh?.()}
              disabled={!onRefresh || loading}
            >
              {loading ? 'Оновлення…' : 'Оновити дані'}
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
            <span className="save-hint">Дані зберігаються у Google-таблиці</span>
          </div>
        </form>

        <aside className="schedule-results">
          <ResultsSection
            dateIso={dateIso}
            form={form}
            reference={reference}
            settings={settings}
            onUpdateSettings={onUpdateSettings}
            onGenerate={onGenerate}
          />
        </aside>
      </div>
    </section>
  );
}
