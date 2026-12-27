export interface GoogleConfig {
  clientId: string;
  apiKey: string;
  /** Google Cloud project number used as Picker's Drive App ID. */
  appId: string;
}

export function getGoogleConfig(): GoogleConfig {
  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? '';
  const apiKey = (import.meta.env.VITE_GOOGLE_API_KEY as string | undefined)?.trim() ?? '';
  const explicitAppId = (import.meta.env.VITE_GOOGLE_APP_ID as string | undefined)?.trim() ?? '';
  // OAuth Web client IDs start with the project number: "<project-number>-xxxx.apps.googleusercontent.com".
  const derivedAppId = /^(\d+)-/.exec(clientId)?.[1] ?? '';
  return {
    clientId,
    apiKey,
    appId: explicitAppId || derivedAppId,
  };
}
