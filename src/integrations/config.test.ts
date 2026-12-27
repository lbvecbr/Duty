// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getGoogleConfig } from './config';

describe('getGoogleConfig', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('derives the Picker App ID (project number) from the OAuth client id prefix', () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '819148325835-abc.apps.googleusercontent.com');
    vi.stubEnv('VITE_GOOGLE_API_KEY', 'api-key');
    vi.stubEnv('VITE_GOOGLE_APP_ID', '');
    expect(getGoogleConfig()).toEqual({
      clientId: '819148325835-abc.apps.googleusercontent.com',
      apiKey: 'api-key',
      appId: '819148325835',
    });
  });

  it('prefers an explicit VITE_GOOGLE_APP_ID over the derived value', () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '819148325835-abc.apps.googleusercontent.com');
    vi.stubEnv('VITE_GOOGLE_APP_ID', ' 123456789 ');
    expect(getGoogleConfig().appId).toBe('123456789');
  });

  it('returns empty values when env is missing', () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
    vi.stubEnv('VITE_GOOGLE_API_KEY', '');
    vi.stubEnv('VITE_GOOGLE_APP_ID', '');
    expect(getGoogleConfig()).toEqual({ clientId: '', apiKey: '', appId: '' });
  });
});
