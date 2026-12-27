// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearTokenCache,
  DRIVE_FILE_SCOPE,
  getCachedToken,
  requestAccessToken,
  revokeToken,
  trySilentAccessToken,
} from './googleAuth';

function installGoogle(handler?: (config: any, options: any) => void) {
  const initTokenClient = vi.fn();
  const requestAccessTokenMock = vi.fn();
  const revoke = vi.fn((_token: string, done?: () => void) => done?.());
  const google = {
    accounts: {
      oauth2: {
        initTokenClient: (config: any) => {
          initTokenClient(config);
          return {
            requestAccessToken: (options: any) => {
              requestAccessTokenMock(options);
              handler?.(config, options);
            },
          };
        },
        revoke,
      },
    },
  };
  vi.stubGlobal('window', { google });
  return { google, initTokenClient, requestAccessTokenMock, revoke };
}

describe('googleAuth', () => {
  beforeEach(() => {
    clearTokenCache();
    vi.unstubAllGlobals();
  });

  it('requires a configured client id', async () => {
    await expect(requestAccessToken('')).rejects.toMatchObject({ code: 'config' });
  });

  it('requests a drive.file token and caches it in memory', async () => {
    const { initTokenClient, requestAccessTokenMock } = installGoogle((config) => {
      config.callback({ access_token: 'token-123', expires_in: 3600 });
    });
    const token = await requestAccessToken('client-id');
    expect(token).toBe('token-123');
    expect(getCachedToken()).toBe('token-123');
    expect(initTokenClient).toHaveBeenCalledWith(
      expect.objectContaining({ client_id: 'client-id', scope: DRIVE_FILE_SCOPE }),
    );
    expect(requestAccessTokenMock).toHaveBeenCalledWith(undefined);
  });

  it('passes prompt:"" for silent token requests', async () => {
    const { requestAccessTokenMock } = installGoogle((config) => {
      config.callback({ access_token: 'silent-token', expires_in: 60 });
    });
    expect(await trySilentAccessToken('client-id')).toBe('silent-token');
    expect(requestAccessTokenMock).toHaveBeenCalledWith({ prompt: '' });
  });

  it('returns null from silent token attempt when Google declines', async () => {
    installGoogle((config) => config.callback({ error: 'interaction_required' }));
    expect(await trySilentAccessToken('client-id')).toBeNull();
  });

  it('maps OAuth errors and error callbacks to readable AppErrors', async () => {
    installGoogle((config) => config.callback({ error: 'access_denied' }));
    await expect(requestAccessToken('client-id')).rejects.toMatchObject({ code: 'auth' });

    clearTokenCache();
    installGoogle((_config, _options) => {
      throw new Error('popup blocked');
    });
    const google = (globalThis.window as any).google;
    google.accounts.oauth2.initTokenClient = () => ({
      requestAccessToken: () => {
        throw new Error('popup blocked');
      },
    });
    await expect(requestAccessToken('client-id')).rejects.toMatchObject({ code: 'auth' });
  });

  it('revokes and clears the cached token', async () => {
    const { revoke } = installGoogle((config) => {
      config.callback({ access_token: 'token-xyz', expires_in: 3600 });
    });
    await requestAccessToken('client-id');
    revokeToken();
    expect(getCachedToken()).toBeNull();
    expect(revoke).toHaveBeenCalledWith('token-xyz', expect.any(Function));
  });
});
