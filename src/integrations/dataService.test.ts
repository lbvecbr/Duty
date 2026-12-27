// @vitest-environment node
import 'fake-indexeddb/auto';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { testReference } from '../test/fixtures';
import { clearCache, closeCache, loadSnapshot, saveTemplate } from './cache';
import { loadWorkbook } from './sheets';
import { loadWorkbookFromCache, loadWorkbookWithCache } from './dataService';
import { AppError } from './errors';

vi.mock('./sheets', () => ({
  loadWorkbook: vi.fn(),
}));

const mockedLoadWorkbook = vi.mocked(loadWorkbook);
const workbookData = {
  reference: testReference,
  scheduleRows: [],
  scheduleTabExists: false,
  settings: { schema_version: '1' },
  sheetTitles: ['ООС', 'Бодікамери', 'Авто', 'Телефони для наказів'],
};

describe('network-first workbook loading with cache fallback', () => {
  beforeEach(async () => {
    await clearCache();
    mockedLoadWorkbook.mockReset();
  });

  afterAll(async () => {
    await closeCache();
  });

  it('returns fresh network data and persists a snapshot including existing templates', async () => {
    await saveTemplate('order', {
      fileId: 'f1',
      name: 'duty_3_depart.docx',
      bytes: new Uint8Array([1]),
      savedAt: '2026-12-27T10:00:00.000Z',
    });
    mockedLoadWorkbook.mockResolvedValueOnce(workbookData);

    const result = await loadWorkbookWithCache('sheet-id', 'token');
    expect(result.source).toBe('network');
    expect(result.reference.staff).toHaveLength(testReference.staff.length);
    expect(result.cachedAt).toBeTruthy();

    const snapshot = await loadSnapshot();
    expect(snapshot?.scheduleTabExists).toBe(false);
    expect(snapshot?.settings).toEqual({ schema_version: '1' });
    expect(snapshot?.templates.order?.fileId).toBe('f1');
  });

  it('falls back to the cached snapshot when the network is offline', async () => {
    mockedLoadWorkbook.mockResolvedValueOnce(workbookData);
    await loadWorkbookWithCache('sheet-id', 'token');

    mockedLoadWorkbook.mockRejectedValueOnce(new AppError('offline', 'Немає з’єднання'));
    const result = await loadWorkbookWithCache('sheet-id', 'token');
    expect(result.source).toBe('cache');
    expect(result.reference.staff).toHaveLength(testReference.staff.length);
    expect(result.cachedAt).toBeTruthy();
  });

  it('throws offline when nothing is cached yet', async () => {
    mockedLoadWorkbook.mockRejectedValueOnce(new AppError('offline', 'Немає з’єднання'));
    await expect(loadWorkbookWithCache('sheet-id', 'token')).rejects.toMatchObject({ code: 'offline' });
    expect(await loadWorkbookFromCache()).toBeNull();
  });

  it('does not hide auth or permission errors behind the cache', async () => {
    mockedLoadWorkbook.mockResolvedValueOnce(workbookData);
    await loadWorkbookWithCache('sheet-id', 'token');

    mockedLoadWorkbook.mockRejectedValueOnce(new AppError('auth', 'Сеанс минув'));
    await expect(loadWorkbookWithCache('sheet-id', 'token')).rejects.toMatchObject({ code: 'auth' });

    mockedLoadWorkbook.mockRejectedValueOnce(new AppError('missing-tab', 'Немає аркуша'));
    await expect(loadWorkbookWithCache('sheet-id', 'token')).rejects.toMatchObject({
      code: 'missing-tab',
    });
  });

  it('loads cached workbook without network', async () => {
    mockedLoadWorkbook.mockResolvedValueOnce(workbookData);
    await loadWorkbookWithCache('sheet-id', 'token');
    const cached = await loadWorkbookFromCache();
    expect(cached?.source).toBe('cache');
    expect(cached?.reference.staff).toHaveLength(testReference.staff.length);
  });
});
