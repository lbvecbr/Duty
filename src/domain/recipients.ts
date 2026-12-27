import type { RecipientOption } from './types';

/** Label shown in recipient dropdowns: `Name — phone` (or just the phone when no name is set). */
export function recipientLabel(option: RecipientOption): string {
  const phone = option.phone.trim();
  const name = option.name.trim();
  if (!name || name === phone) return phone || name;
  return `${name} — ${phone}`;
}

/** Ensures a remembered phone value stays selectable even if it was removed from the sheet list. */
export function withCurrentRecipient(
  options: RecipientOption[],
  currentPhone: string,
): RecipientOption[] {
  if (currentPhone && !options.some((option) => option.phone === currentPhone)) {
    return [{ name: currentPhone, phone: currentPhone }, ...options];
  }
  return options;
}
