import { normalizeName } from './names';
import {
  SCHEDULE_COLUMNS,
  type FormState,
  type ScheduleRow,
} from './types';

/** Returns the form state for a date: either from an existing row or an empty form with the default vehicle. */
export function formForDate(
  dateIso: string,
  scheduleRows: ScheduleRow[],
  defaults: { vehicle?: string } = {},
): { form: FormState; hasRow: boolean } {
  const row = scheduleRows.find((item) => item.date === dateIso);
  if (row) {
    return {
      hasRow: true,
      form: {
        dutyGk: row.dutyGk,
        oberih: row.oberih,
        groupSenior: row.groupSenior,
        driver: row.driver,
        assistant: row.assistant,
        assistant2: row.assistant2,
        zkp: row.zkp,
        dutyDriver: row.dutyDriver,
        reception: row.reception,
        vehicle: row.vehicle,
        bodyCamera: row.bodyCamera,
        bpSenior: row.bpSenior,
        bp1: row.bp1,
        bp2: row.bp2,
        bp3: row.bp3,
        bp4: row.bp4,
      },
    };
  }
  return {
    hasRow: false,
    form: {
      dutyGk: '',
      oberih: '',
      groupSenior: '',
      driver: '',
      assistant: '',
      assistant2: '',
      zkp: '',
      dutyDriver: '',
      reception: '',
      vehicle: defaults.vehicle ?? '',
      bodyCamera: '',
      bpSenior: '',
      bp1: '',
      bp2: '',
      bp3: '',
      bp4: '',
    },
  };
}

/** Applies an updated saved row to the in-memory schedule list (upsert by date). */
export function upsertRowInList(rows: ScheduleRow[], row: ScheduleRow): ScheduleRow[] {
  const index = rows.findIndex((item) => item.date === row.date);
  if (index < 0) return [...rows, row];
  const copy = rows.slice();
  copy[index] = row;
  return copy;
}

/** Compares two form values as person names (case/spacing insensitive). */
export function samePerson(a: string, b: string): boolean {
  return normalizeName(a) === normalizeName(b) && normalizeName(a) !== '';
}

export function rowFromForm(dateIso: string, form: FormState): ScheduleRow {
  return {
    date: dateIso,
    dutyGk: form.dutyGk,
    oberih: form.oberih,
    groupSenior: form.groupSenior,
    driver: form.driver,
    assistant: form.assistant,
    assistant2: form.assistant2,
    zkp: form.zkp,
    dutyDriver: form.dutyDriver,
    reception: form.reception,
    vehicle: form.vehicle,
    bodyCamera: form.bodyCamera,
    bpSenior: form.bpSenior,
    bp1: form.bp1,
    bp2: form.bp2,
    bp3: form.bp3,
    bp4: form.bp4,
  };
}

/** Values for row `A:Q` in the `Чергування` tab: ISO date followed by readable form values. */
export function rowToSheetValues(dateIso: string, form: FormState): string[] {
  return [dateIso, ...SCHEDULE_COLUMNS.map((column) => form[column.key].trim())];
}
