import { AppError } from './errors';
import { googleFetch, readErrorDetail } from './http';
import type { PickedFile } from './storage';

const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';
export const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

interface DriveFileMeta {
  id: string;
  name?: string;
  mimeType?: string;
}

function driveError(status: number, file: PickedFile, detail: string): AppError {
  if (status === 401) {
    return new AppError('auth', 'Термін дії сеансу Google минув. Увійдіть знову через Google.');
  }
  if (status === 404) {
    return new AppError(
      'missing-template',
      `Шаблон «${file.name}» не знайдено на Google Drive. Перевірте, чи файл не видалено.`,
    );
  }
  if (status === 403) {
    return new AppError(
      'permission',
      `Немає доступу до шаблону «${file.name}». ${detail}`.trim(),
    );
  }
  return new AppError(
    'api',
    `Не вдалося завантажити шаблон «${file.name}»: ${detail || status}`,
  );
}

/**
 * Downloads a template's current bytes from Google Drive.
 * Native Google Docs are exported to `.docx`; `.docx` files are fetched as media.
 */
export async function downloadTemplate(
  file: PickedFile,
  token: string,
  options: { fetchImpl?: typeof fetch } = {},
): Promise<Uint8Array> {
  const fetchFn = options.fetchImpl ?? googleFetch;
  const headers = { Authorization: `Bearer ${token}` };

  const metaResponse = await fetchFn(
    `${DRIVE_API}/${encodeURIComponent(file.id)}?fields=id,name,mimeType&supportsAllDrives=true`,
    { headers },
  );
  if (!metaResponse.ok) {
    throw driveError(metaResponse.status, file, await readErrorDetail(metaResponse));
  }
  const meta = (await metaResponse.json()) as DriveFileMeta;

  const downloadUrl =
    meta.mimeType === GOOGLE_DOC_MIME
      ? `${DRIVE_API}/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent(DOCX_MIME)}`
      : `${DRIVE_API}/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`;

  const response = await fetchFn(downloadUrl, { headers, cache: 'no-store' });
  if (!response.ok) {
    throw driveError(response.status, file, await readErrorDetail(response));
  }
  return new Uint8Array(await response.arrayBuffer());
}
