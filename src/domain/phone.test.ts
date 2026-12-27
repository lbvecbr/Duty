// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  buildWaMeChatLink,
  buildWaMeMessageLink,
  buildWhatsAppAppLink,
  normalizePhone,
} from './phone';

describe('phone helpers', () => {
  it('normalizes local and international Ukrainian numbers', () => {
    expect(normalizePhone('0500000014')).toBe('380500000014');
    expect(normalizePhone('+380 50 000 0017')).toBe('380500000017');
    expect(normalizePhone('380500000017')).toBe('380500000017');
    expect(normalizePhone('')).toBe('');
  });

  it('builds wa.me chat and message links', () => {
    expect(buildWaMeChatLink('0500000014')).toBe('https://wa.me/380500000014');
    expect(buildWaMeChatLink('')).toBe('https://wa.me/');
    expect(buildWaMeMessageLink('*Тест*\n_*3 відділ*_')).toBe(
      'https://wa.me/?text=*%D0%A2%D0%B5%D1%81%D1%82*%0A_*3%20%D0%B2%D1%96%D0%B4%D0%B4%D1%96%D0%BB*_',
    );
    expect(buildWaMeMessageLink('abc', '0500000014')).toBe(
      'https://wa.me/380500000014?text=abc',
    );
    expect(buildWhatsAppAppLink('abc')).toBe('whatsapp://send?text=abc');
  });
});
