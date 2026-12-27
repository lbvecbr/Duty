import type { ReferenceData, StaffMember } from './types';

function collapseSpaces(value: string): string {
  return value.replace(/\u00a0/g, ' ').replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
}

/** Case/spacing/apostrophe-insensitive key used to match and compare people. */
export function normalizeName(value: string): string {
  return collapseSpaces(value).toLowerCase();
}

export function findStaff(reference: Pick<ReferenceData, 'staff'>, value: string): StaffMember | undefined {
  const key = normalizeName(value);
  if (!key) return undefined;
  return reference.staff.find((member) => normalizeName(member.fullName) === key);
}

/** `КРАВЧУК Дар'я Олександрівна` -> `КРАВЧУК Д.О.` */
export function toShortName(fullName: string): string {
  const parts = collapseSpaces(fullName).split(' ').filter(Boolean);
  if (parts.length === 0) return '';
  const [surname, first, patronymic] = parts;
  const initials = [first, patronymic]
    .filter((part): part is string => Boolean(part))
    .map((part) => `${part.charAt(0).toUpperCase()}.`)
    .join('');
  const upperSurname = surname.toUpperCase();
  return initials ? `${upperSurname} ${initials}` : upperSurname;
}

export function lowerFirst(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
}

function rankLower(member: StaffMember): string {
  return collapseSpaces(member.rank).toLowerCase();
}

/**
 * Person text used in WhatsApp messages: `звання ПІБ` with an optional phone.
 * Unknown values are returned as typed, without a rank or phone.
 */
export function formatMessagePerson(
  value: string,
  reference: Pick<ReferenceData, 'staff'>,
  options: { withPhone?: boolean } = {},
): string {
  const raw = collapseSpaces(value);
  if (!raw) return '';
  const member = findStaff(reference, raw);
  if (!member) return raw;
  const base = [rankLower(member), collapseSpaces(member.fullName)].filter(Boolean).join(' ');
  const phone = collapseSpaces(member.phone);
  return options.withPhone && phone ? `${base} ${phone}` : base;
}

/**
 * Person text for group/block-post slots in the Добовий order:
 * rank (lower case) + first name + SURNAME, e.g. `старший солдат Микола ЛИТВИНЕНКО`.
 */
export function formatDailyOrderPerson(value: string, reference: Pick<ReferenceData, 'staff'>): string {
  const raw = collapseSpaces(value);
  if (!raw) return '';
  const member = findStaff(reference, raw);
  if (!member) return raw;
  const parts = collapseSpaces(member.fullName).split(' ').filter(Boolean);
  const [surname = '', first = ''] = parts;
  return [rankLower(member), first, surname.toUpperCase()].filter(Boolean).join(' ');
}

const DEPARTMENT_SUFFIX = /\s+третього відділу\s+.+?\s+РТЦК\s+та\s+СП\.?$/iu;

/** Converts an `ООС` position into the lower-case order wording. */
export function positionForOrder(position: string): string {
  let text = collapseSpaces(position);
  text = text.replace(DEPARTMENT_SUFFIX, '').trim();
  text = lowerFirst(text);
  if (text === 'водій') return 'водій відділу';
  return text;
}

/** Position + rank + ПІБ as printed in the Наказ, e.g. `водій відділу старший солдат ...`. */
export function formatOrderPositionPerson(member: StaffMember): string {
  const position = positionForOrder(member.position);
  return [position, rankLower(member), collapseSpaces(member.fullName)].filter(Boolean).join(' ');
}

/** Наказ person by stored value; unknown values are kept as typed. */
export function formatOrderPositionByValue(
  value: string,
  reference: Pick<ReferenceData, 'staff'>,
): string {
  const raw = collapseSpaces(value);
  if (!raw) return '';
  const member = findStaff(reference, raw);
  if (!member) return raw;
  return formatOrderPositionPerson(member);
}

/** Normalized short name for raw value: resolved member -> short name, otherwise raw text. */
export function shortNameByValue(value: string, reference: Pick<ReferenceData, 'staff'>): string {
  const raw = collapseSpaces(value);
  if (!raw) return '';
  const member = findStaff(reference, raw);
  return member ? toShortName(member.fullName) : raw;
}
