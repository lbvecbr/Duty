import type { WorkbookData } from './sheets';
import { loadSnapshot, saveSnapshot, type Snapshot, type StoredTemplate } from './cache';
import { isOfflineError, toAppError } from './errors';
import { loadWorkbook } from './sheets';

export interface LoadedWorkbook extends WorkbookData {
  source: 'network' | 'cache';
  cachedAt?: string;
}

function snapshotFromWorkbook(data: WorkbookData, templates: Snapshot['templates'] = {}): Snapshot {
  return {
    reference: data.reference,
    scheduleRows: data.scheduleRows,
    scheduleTabExists: data.scheduleTabExists,
    settings: data.settings,
    templates,
    savedAt: new Date().toISOString(),
  };
}

export function snapshotToLoadedWorkbook(snapshot: Snapshot): LoadedWorkbook {
  return {
    reference: snapshot.reference,
    scheduleRows: snapshot.scheduleRows,
    scheduleTabExists: snapshot.scheduleTabExists,
    settings: snapshot.settings,
    sheetTitles: [],
    source: 'cache',
    cachedAt: snapshot.savedAt,
  };
}

/** Network-first workbook load with IndexedDB fallback when the device is offline. */
export async function loadWorkbookWithCache(
  spreadsheetId: string,
  token: string,
): Promise<LoadedWorkbook> {
  try {
    const data = await loadWorkbook(spreadsheetId, token);
    const existing = await loadSnapshot();
    const snapshot = snapshotFromWorkbook(data, existing?.templates ?? {});
    await saveSnapshot(snapshot);
    return { ...data, source: 'network', cachedAt: snapshot.savedAt };
  } catch (error) {
    const appError = toAppError(error);
    if (appError.code === 'offline' || isOfflineError(error)) {
      const snapshot = await loadSnapshot();
      if (snapshot) return snapshotToLoadedWorkbook(snapshot);
    }
    throw appError;
  }
}

export async function loadWorkbookFromCache(): Promise<LoadedWorkbook | null> {
  const snapshot = await loadSnapshot();
  return snapshot ? snapshotToLoadedWorkbook(snapshot) : null;
}

/** Persists schedule/reference changes while keeping previously cached templates. */
export async function persistWorkbookData(
  data: Pick<WorkbookData, 'reference' | 'scheduleRows' | 'scheduleTabExists' | 'settings'>,
): Promise<void> {
  const existing = await loadSnapshot();
  await saveSnapshot(snapshotFromWorkbook(data as WorkbookData, existing?.templates ?? {}));
}

export async function loadCachedTemplate(
  kind: 'order' | 'daily',
  fileId?: string,
): Promise<StoredTemplate | null> {
  const snapshot = await loadSnapshot();
  const template = snapshot?.templates?.[kind];
  if (!template) return null;
  if (fileId && template.fileId !== fileId) return null;
  return template;
}
