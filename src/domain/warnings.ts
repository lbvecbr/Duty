import { addDaysIso } from './dates';
import { findStaff, normalizeName } from './names';
import {
  STAFF_FIELD_KEYS,
  type FormFieldKey,
  type FormState,
  type FormWarning,
  type ReferenceData,
  type ScheduleRow,
  type StaffFieldKey,
} from './types';

export function findScheduleRow(rows: ScheduleRow[], dateIso: string): ScheduleRow | undefined {
  return rows.find((row) => row.date === dateIso);
}

/**
 * Evaluates all non-blocking warnings for a date/form:
 * duplicates within one day, yesterday's camera, yesterday's duty driver,
 * Оберіг on the 4th consecutive day, and unresolved names.
 */
export function evaluateWarnings(
  dateIso: string,
  form: FormState,
  scheduleRows: ScheduleRow[],
  reference: Pick<ReferenceData, 'staff'>,
): FormWarning[] {
  const warnings: FormWarning[] = [];

  // 1. Duplicate person within the same day (all staff role fields).
  const byPerson = new Map<string, StaffFieldKey[]>();
  for (const field of STAFF_FIELD_KEYS) {
    const value = form[field].trim();
    if (!value) continue;
    const key = normalizeName(value);
    const list = byPerson.get(key) ?? [];
    list.push(field);
    byPerson.set(key, list);
  }
  for (const [key, fields] of byPerson) {
    if (fields.length < 2) continue;
    for (const field of fields) {
      const raw = form[field].trim();
      warnings.push({
        field,
        rule: 'duplicate',
        message: `Дублікат: ${raw} уже призначено на іншу роль цього дня`,
      });
    }
    // keep TS aware that key is used
    void key;
  }

  // 2. Yesterday's camera and duty driver.
  const yesterday = findScheduleRow(scheduleRows, addDaysIso(dateIso, -1));
  if (yesterday) {
    const camera = form.bodyCamera.trim();
    if (camera && yesterday.bodyCamera.trim() === camera) {
      warnings.push({
        field: 'bodyCamera',
        rule: 'cameraYesterday',
        message: `Бодікамера №${camera} уже була вчора`,
      });
    }
    const dutyDriver = form.dutyDriver.trim();
    if (dutyDriver && yesterday.dutyDriver.trim() && normalizeName(yesterday.dutyDriver) === normalizeName(dutyDriver)) {
      warnings.push({
        field: 'dutyDriver',
        rule: 'driverYesterday',
        message: `${dutyDriver} уже був черговим водієм учора`,
      });
    }
  }

  // 3. Оберіг same person on the 4th consecutive day.
  const oberih = form.oberih.trim();
  if (oberih) {
    const prevDates = [-1, -2, -3].map((offset) => addDaysIso(dateIso, offset));
    const previousRows = prevDates.map((prevDate) => findScheduleRow(scheduleRows, prevDate));
    const sameAll = previousRows.every(
      (row) => row && row.oberih.trim() && normalizeName(row.oberih) === normalizeName(oberih),
    );
    if (sameAll) {
      warnings.push({
        field: 'oberih',
        rule: 'oberih4',
        message: `${oberih} уже 4-й день підряд оператор «Оберіг»`,
      });
    }
  }

  // 4. Unresolved names/IDs in staff fields.
  for (const field of STAFF_FIELD_KEYS) {
    const value = form[field].trim();
    if (!value) continue;
    if (!findStaff(reference, value)) {
      warnings.push({
        field,
        rule: 'unresolved',
        message: `«${value}» не знайдено в довіднику ООС`,
      });
    }
  }

  return warnings;
}

export function warningsByField(warnings: FormWarning[]): Partial<Record<FormFieldKey, FormWarning[]>> {
  const result: Partial<Record<FormFieldKey, FormWarning[]>> = {};
  for (const warning of warnings) {
    const list = result[warning.field] ?? [];
    list.push(warning);
    result[warning.field] = list;
  }
  return result;
}
