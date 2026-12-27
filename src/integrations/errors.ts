export type AppErrorCode =
  | 'offline'
  | 'auth'
  | 'permission'
  | 'missing-tab'
  | 'missing-template'
  | 'config'
  | 'parse'
  | 'api'
  | 'not-prepared'
  | 'unknown';

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly detail?: unknown;

  constructor(code: AppErrorCode, message: string, detail?: unknown) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.detail = detail;
  }
}

export function isOfflineError(error: unknown): boolean {
  if (error instanceof AppError && error.code === 'offline') return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /failed to fetch|networkerror|load failed|network request failed|err_internet_disconnected|fetch failed/i.test(
    message,
  );
}

export function toAppError(error: unknown, fallback = 'Сталася помилка.'): AppError {
  if (error instanceof AppError) return error;
  if (isOfflineError(error)) {
    return new AppError(
      'offline',
      'Немає з’єднання з інтернетом. Перевірте мережу та спробуйте ще раз.',
      error,
    );
  }
  const message = error instanceof Error ? error.message : String(error ?? '');
  return new AppError('unknown', message ? `${fallback} (${message})` : fallback, error);
}

export function userMessage(error: unknown): string {
  return toAppError(error).message;
}
