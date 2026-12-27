import { AppError } from './errors';
import { GAPI_SCRIPT_SRC, loadScript } from './googleAuth';
import type { PickedFile } from './storage';

declare global {
  interface Window {
    google?: any;
    gapi?: any;
  }
}

export type PickKind = 'spreadsheet' | 'template';

const SPREADSHEET_MIME = 'application/vnd.google-apps.spreadsheet';
const TEMPLATE_MIMES = [
  'application/vnd.google-apps.document',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
].join(',');

let pickerApiPromise: Promise<void> | null = null;

export async function ensurePickerApi(): Promise<void> {
  if (window.google?.picker) return;
  if (!window.gapi) await loadScript(GAPI_SCRIPT_SRC);
  if (!window.gapi) throw new AppError('api', 'Google Picker API недоступний.');
  if (!pickerApiPromise) {
    pickerApiPromise = new Promise<void>((resolve, reject) => {
      try {
        window.gapi.load('picker', () => {
          if (window.google?.picker) resolve();
          else reject(new AppError('api', 'Не вдалося завантажити Google Picker.'));
        });
      } catch (error) {
        reject(new AppError('api', 'Не вдалося завантажити Google Picker.', error));
      }
    });
  }
  try {
    await pickerApiPromise;
  } catch (error) {
    pickerApiPromise = null;
    throw error;
  }
  if (!window.google?.picker) throw new AppError('api', 'Google Picker недоступний.');
}

/**
 * Opens Google Picker for either the source spreadsheet or a `.docx` template.
 * Uses the general Drive view with a MIME filter and folder navigation enabled,
 * so the operator can browse folders at any depth.
 * Resolves with the picked file or `null` when the operator cancels.
 */
export async function pickFile(
  kind: PickKind,
  apiKey: string,
  token: string,
  appId = '',
): Promise<PickedFile | null> {
  if (!apiKey) {
    throw new AppError('config', 'Не налаштовано Google API key (VITE_GOOGLE_API_KEY).');
  }
  await ensurePickerApi();
  const picker = window.google.picker;

  return new Promise<PickedFile | null>((resolve, reject) => {
    try {
      const view = new picker.DocsView(picker.ViewId.DOCS);
      view.setMimeTypes?.(kind === 'spreadsheet' ? SPREADSHEET_MIME : TEMPLATE_MIMES);
      view.setIncludeFolders?.(true);
      if (picker.DocsViewMode?.LIST !== undefined) {
        view.setMode?.(picker.DocsViewMode.LIST);
      }

      const builder = new picker.PickerBuilder()
        .addView(view)
        .setOAuthToken(token)
        .setDeveloperKey(apiKey);
      if (appId) builder.setAppId?.(appId);
      builder.setCallback((data: any) => {
        if (data?.action === picker.Action.PICKED) {
          const doc = data.docs?.[0];
          if (doc?.id) {
            resolve({ id: String(doc.id), name: String(doc.name ?? doc.id) });
          } else {
            resolve(null);
          }
        } else if (data?.action === picker.Action.CANCEL) {
          resolve(null);
        }
      });
      builder.build().setVisible(true);
    } catch (error) {
      reject(new AppError('api', 'Не вдалося відкрити Google Picker.', error));
    }
  });
}

export function pickSpreadsheet(
  apiKey: string,
  token: string,
  appId = '',
): Promise<PickedFile | null> {
  return pickFile('spreadsheet', apiKey, token, appId);
}

export function pickTemplate(
  apiKey: string,
  token: string,
  appId = '',
): Promise<PickedFile | null> {
  return pickFile('template', apiKey, token, appId);
}
