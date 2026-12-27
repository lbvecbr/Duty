import { AppError, isOfflineError, toAppError } from './errors';

export const OFFLINE_MESSAGE =
  'Немає з’єднання з інтернетом. Перевірте мережу та спробуйте ще раз.';

/** Thin wrapper around fetch that turns network failures into readable AppErrors. */
export async function googleFetch(input: string, init?: RequestInit): Promise<Response> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new AppError('offline', OFFLINE_MESSAGE);
  }
  try {
    return await fetch(input, init);
  } catch (error) {
    if (isOfflineError(error)) throw new AppError('offline', OFFLINE_MESSAGE, error);
    throw toAppError(error, 'Не вдалося з’єднатися з Google.');
  }
}

export async function readErrorDetail(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: { message?: string } };
    return data?.error?.message ?? '';
  } catch {
    return '';
  }
}
