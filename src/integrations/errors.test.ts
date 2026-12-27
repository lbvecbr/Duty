// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError, toAppError, userMessage } from './errors';
import { googleFetch } from './http';

describe('error mapping', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('maps fetch network failures to a readable offline AppError', () => {
    expect(toAppError(new TypeError('Failed to fetch'))).toMatchObject({ code: 'offline' });
    expect(toAppError(new TypeError('Failed to fetch')).message).toContain('Немає з’єднання');
  });

  it('keeps AppError instances and wraps unknown errors', () => {
    const original = new AppError('auth', 'Сеанс минув');
    expect(toAppError(original)).toBe(original);
    expect(userMessage(new Error('boom'))).toContain('boom');
  });

  it('googleFetch refuses network calls while offline', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('navigator', { onLine: false });
    await expect(googleFetch('https://example.test')).rejects.toMatchObject({ code: 'offline' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('googleFetch maps thrown network errors', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(googleFetch('https://example.test')).rejects.toMatchObject({ code: 'offline' });
  });
});
