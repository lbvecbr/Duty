import {
  dayOfYear,
  formatDateDots,
  formatDay,
  formatYear,
  monthGenitive,
} from './dates';
import { renderDocx } from './docx';
import {
  formatDailyOrderPerson,
  formatOrderPositionByValue,
} from './names';
import type { FormState, ReferenceData } from './types';

export const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

type StaffLookup = Pick<ReferenceData, 'staff'>;

export function nakazValues(
  dateIso: string,
  form: FormState,
  reference: StaffLookup,
): Record<string, string> {
  return {
    Дата: formatDateDots(dateIso),
    Н_Нак: String(dayOfYear(dateIso)),
    День: formatDay(dateIso),
    Місяць: monthGenitive(dateIso),
    Рік: formatYear(dateIso),
    Черговий_ЗКП: formatOrderPositionByValue(form.zkp, reference),
    Черговий_Оберіг: formatOrderPositionByValue(form.oberih, reference),
    Черговий_водій: formatOrderPositionByValue(form.dutyDriver, reference),
  };
}

export function dobovyiValues(
  dateIso: string,
  form: FormState,
  reference: StaffLookup,
): Record<string, string> {
  return {
    Дата: formatDateDots(dateIso),
    День: formatDay(dateIso),
    Місяць: monthGenitive(dateIso),
    Рік: formatYear(dateIso),
    Старший_Добовий: formatDailyOrderPerson(form.groupSenior, reference),
    Водій_Добовий: formatDailyOrderPerson(form.driver, reference),
    Помічник_Добовий: formatDailyOrderPerson(form.assistant, reference),
    Помічник2_Добовий: form.assistant2.trim()
      ? formatDailyOrderPerson(form.assistant2, reference)
      : '',
    Бодікамера: form.bodyCamera.trim(),
    Авто: form.vehicle.trim(),
  };
}

/** Text of the `Блок пост` paragraph inserted after the main group in the Добовий order. */
export function buildBlockPostParagraph(
  form: FormState,
  reference: StaffLookup,
): string | null {
  const senior = formatDailyOrderPerson(form.bpSenior, reference);
  const assistants = [form.bp1, form.bp2, form.bp3, form.bp4]
    .map((value) => formatDailyOrderPerson(value, reference))
    .filter(Boolean);
  if (!senior && assistants.length === 0) return null;
  if (senior && assistants.length > 0) {
    return `Блок пост: старший – ${senior}; склад: ${assistants.join(', ')}`;
  }
  if (senior) return `Блок пост: старший – ${senior}`;
  return `Блок пост: склад – ${assistants.join(', ')}`;
}

/** Removes punctuation artifacts left when an optional group member is empty. */
export function cleanMainGroupText(text: string): string {
  let result = text.replace(/\u00a0/g, ' ');
  // Two or more spaces between group members mark a filled second assistant: add a comma.
  result = result.replace(/([^\s,])[ \t]{2,}(?=\S)/g, '$1, ');
  result = result
    .replace(/\s+,/g, ',')
    .replace(/,\s+/g, ', ')
    .replace(/,\s*;/g, ';')
    .replace(/\s+;/g, ';')
    .replace(/:\s*,/g, ': ');
  return result.replace(/[ \t]{2,}/g, ' ').trim();
}

export async function renderNakazOrder(
  template: Uint8Array | ArrayBuffer,
  dateIso: string,
  form: FormState,
  reference: StaffLookup,
): Promise<Uint8Array> {
  return renderDocx(template, { values: nakazValues(dateIso, form, reference) });
}

export async function renderDobovyiOrder(
  template: Uint8Array | ArrayBuffer,
  dateIso: string,
  form: FormState,
  reference: StaffLookup,
): Promise<Uint8Array> {
  const values = dobovyiValues(dateIso, form, reference);
  const blockPost = buildBlockPostParagraph(form, reference);
  return renderDocx(template, {
    values,
    ...(blockPost
      ? { insertParagraphAfterToken: { tokenKey: 'Авто', text: blockPost } }
      : {}),
    cleanups: [{ anchorKey: 'Авто', transform: cleanMainGroupText }],
  });
}

export function nakazFileName(dateIso: string): string {
  return `3 відділ Чергування ${formatDateDots(dateIso)}.docx`;
}

export function dobovyiFileName(dateIso: string): string {
  return `ДОБОВИЙ на ${formatDateDots(dateIso)}.docx`;
}
