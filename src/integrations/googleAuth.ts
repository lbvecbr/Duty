import { AppError } from './errors';

declare global {
  interface Window {
    google?: any;
    gapi?: any;
  }
}

export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
export const GAPI_SCRIPT_SRC = 'https://apis.google.com/js/api.js';

interface CachedToken {
  accessToken: string;
  expiresAt: number;
}

let cachedToken: CachedToken | null = null;

export function clearTokenCache(): void {
  cachedToken = null;
}

export function getCachedToken(): string | null {
  if (cachedToken && Date.now() < cachedToken.expiresAt) return cachedToken.accessToken;
  return null;
}

export function loadScript(src: string): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
  if (existing?.dataset.loaded === 'true') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = existing ?? document.createElement('script');
    if (!existing) {
      script.src = src;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    const cleanup = () => {
      script.removeEventListener('load', onLoad);
      script.removeEventListener('error', onError);
    };
    const onLoad = () => {
      script.dataset.loaded = 'true';
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new AppError('api', 'Не вдалося завантажити Google API. Перевірте інтернет.'));
    };
    script.addEventListener('load', onLoad);
    script.addEventListener('error', onError);
  });
}

export async function ensureGoogleIdentity(): Promise<any> {
  if (window.google?.accounts?.oauth2) return window.google;
  await loadScript(GIS_SCRIPT_SRC);
  if (!window.google?.accounts?.oauth2) {
    throw new AppError('api', 'Google Identity Services недоступний.');
  }
  return window.google;
}

/**
 * Requests a Google OAuth access token for the `drive.file` scope using the
 * Google Identity Services token model. The token stays in memory only.
 */
export async function requestAccessToken(
  clientId: string,
  options: { silent?: boolean } = {},
): Promise<string> {
  if (!clientId) {
    throw new AppError('config', 'Не налаштовано Google Client ID (VITE_GOOGLE_CLIENT_ID).');
  }
  const google = await ensureGoogleIdentity();
  return new Promise<string>((resolve, reject) => {
    let settled = false;
    try {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: DRIVE_FILE_SCOPE,
        callback: (response: any) => {
          if (settled) return;
          settled = true;
          if (response?.access_token) {
            const expiresIn = Number(response.expires_in ?? 3600);
            cachedToken = {
              accessToken: response.access_token,
              expiresAt: Date.now() + Math.max(0, expiresIn - 60) * 1000,
            };
            resolve(response.access_token);
          } else {
            reject(
              new AppError(
                'auth',
                response?.error_description || 'Не вдалося увійти через Google.',
              ),
            );
          }
        },
        error_callback: (error: any) => {
          if (settled) return;
          settled = true;
          reject(new AppError('auth', error?.message || 'Вхід через Google скасовано.'));
        },
      });
      client.requestAccessToken(options.silent ? { prompt: '' } : undefined);
    } catch (error) {
      if (settled) return;
      settled = true;
      reject(
        error instanceof AppError
          ? error
          : new AppError('auth', 'Не вдалося розпочати вхід через Google.'),
      );
    }
  });
}

/** Tries to obtain a token without user interaction (works after a previous consent). */
export async function trySilentAccessToken(clientId: string): Promise<string | null> {
  if (!clientId) return null;
  try {
    await ensureGoogleIdentity();
    return await requestAccessToken(clientId, { silent: true });
  } catch {
    return null;
  }
}

export function revokeToken(): void {
  const token = cachedToken?.accessToken;
  cachedToken = null;
  if (token && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(token, () => undefined);
    } catch {
      // ignore revoke failures
    }
  }
}
