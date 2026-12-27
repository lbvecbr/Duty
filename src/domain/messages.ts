import { formatDateDots } from './dates';
import { formatMessagePerson, shortNameByValue } from './names';
import type { FormState, ReferenceData } from './types';

export interface MessageInput {
  dateIso: string;
  form: FormState;
  reference: Pick<ReferenceData, 'staff'>;
}

function trimEnd(value: string): string {
  return value.replace(/[ \t]+$/gm, '');
}

function person(
  value: string,
  input: MessageInput,
  options: { withPhone?: boolean } = {},
): string {
  return formatMessagePerson(value, input.reference, options);
}

function withLabel(label: string, value: string): string {
  return value ? `${label} ${value}` : label;
}

export function receptionSuffix(input: MessageInput): string {
  const reception = input.form.reception.trim();
  if (!reception) return '';
  return `Ресепшн: ${shortNameByValue(reception, input.reference)}`;
}

/** Renders the first daily WhatsApp message (`Мобіл`). */
export function buildMobilMessage(input: MessageInput): string {
  const { form, dateIso } = input;
  const lines: string[] = [];

  lines.push(`_*3 відділ на ${formatDateDots(dateIso)}*_`);
  lines.push(withLabel('*Черговий ГК*', person(form.dutyGk, input, { withPhone: true })));
  lines.push(withLabel('*Оберіг*', person(form.oberih, input, { withPhone: true })));

  lines.push('*Група оповіщення*');
  if (form.groupSenior.trim()) {
    lines.push(
      withLabel('*Старший групи*', person(form.groupSenior, input, { withPhone: true })),
    );
  }
  if (form.driver.trim()) {
    lines.push(withLabel('Водій', person(form.driver, input)));
  }
  for (const assistant of [form.assistant, form.assistant2]) {
    if (assistant.trim()) lines.push(person(assistant, input));
  }

  const bpAssistants = [form.bp1, form.bp2, form.bp3, form.bp4];
  const hasBlockPost = form.bpSenior.trim() !== '' || bpAssistants.some((v) => v.trim() !== '');
  if (hasBlockPost) {
    lines.push('*Блок пост*');
    if (form.bpSenior.trim()) {
      lines.push(
        withLabel('*Старший БП*', person(form.bpSenior, input, { withPhone: true })),
      );
    }
    for (const assistant of bpAssistants) {
      if (assistant.trim()) lines.push(person(assistant, input));
    }
  }

  if (form.vehicle.trim()) lines.push(`Автомобіль - ${form.vehicle.trim()}`);
  if (form.bodyCamera.trim()) lines.push(`Бодікамера - № ${form.bodyCamera.trim()}`);

  const reception = receptionSuffix(input);
  if (reception) lines.push(reception);

  return trimEnd(lines.join('\n'));
}

/** Renders the second daily WhatsApp message (`Наше`). */
export function buildNasheMessage(input: MessageInput): string {
  const { form, dateIso } = input;
  const lines: string[] = [];

  lines.push(`_*Добовий наряд* _*${formatDateDots(dateIso)}*_`);
  lines.push(withLabel('  *Черговий ГК*', person(form.dutyGk, input)));
  lines.push(withLabel('  *Оберіг*', person(form.oberih, input, { withPhone: true })));
  lines.push('  *Група оповіщення Дніпро*');
  lines.push(withLabel('  *БОДІКАМЕРА*', form.bodyCamera.trim()));

  const mainShortNames = [form.groupSenior, form.driver, form.assistant, form.assistant2]
    .map((value) => shortNameByValue(value, input.reference))
    .filter(Boolean)
    .join(' ');
  if (mainShortNames) lines.push(mainShortNames);

  const bpShortNames = [form.bpSenior, form.bp1, form.bp2, form.bp3, form.bp4]
    .map((value) => shortNameByValue(value, input.reference))
    .filter(Boolean)
    .join(' ');
  if (bpShortNames) {
    lines.push('  *Блок пост*');
    lines.push(`  ${bpShortNames}`);
  }

  lines.push('  *Черговий ЗКП*');
  const zkpShort = shortNameByValue(form.zkp, input.reference);
  if (zkpShort) lines.push(`  ${zkpShort}`);

  const reception = receptionSuffix(input);
  if (reception) lines.push(reception);

  return trimEnd(lines.join('\n'));
}
