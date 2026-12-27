/** Converts a Ukrainian phone string into international digits (`380XXXXXXXXX`). */
export function normalizePhone(input: string): string {
  let digits = String(input ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) digits = `38${digits}`;
  return digits;
}

/** `https://wa.me/<digits>` chat link; with an empty phone opens the chooser page. */
export function buildWaMeChatLink(phone: string): string {
  const normalized = normalizePhone(phone);
  return normalized ? `https://wa.me/${normalized}` : 'https://wa.me/';
}

/** `https://wa.me/?text=...` (or with a phone) with URL-encoded prefilled text. */
export function buildWaMeMessageLink(text: string, phone = ''): string {
  const base = phone ? buildWaMeChatLink(phone) : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}

/** `whatsapp://send?text=...` alternative deep link used on mobile devices. */
export function buildWhatsAppAppLink(text: string): string {
  return `whatsapp://send?text=${encodeURIComponent(text)}`;
}
