// @vitest-environment node
import 'fake-indexeddb/auto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { rowWith, testReference } from '../test/fixtures';
import {
  clearCache,
  closeCache,
  emptySnapshot,
  loadSnapshot,
  loadTemplate,
  normalizeSnapshot,
  saveSnapshot,
  saveTemplate,
} from './cache';

describe('IndexedDB snapshot cache', () => {
  beforeEach(async () => {
    await clearCache();
  });

  afterAll(async () => {
    await closeCache();
  });

  it('returns null when the cache is empty', async () => {
    expect(await loadSnapshot()).toBeNull();
    expect(await loadTemplate('order')).toBeNull();
  });

  it('round-trips reference, schedule rows and settings', async () => {
    const snapshot = {
      ...emptySnapshot(),
      reference: testReference,
      scheduleRows: [rowWith('2026-12-28', { dutyGk: 'ІВАНЕНКО Максим Ігорович' })],
      scheduleTabExists: true,
      settings: { schema_version: '1', recipient_order: '+380 50 000 0017' },
      savedAt: '2026-12-27T10:00:00.000Z',
    };
    await saveSnapshot(snapshot);
    expect(await loadSnapshot()).toEqual(snapshot);
  });

  it('stores template bytes per kind and matches by file id', async () => {
    const bytes = new Uint8Array([80, 75, 3, 4]);
    await saveTemplate('order', {
      fileId: 'order-file',
      name: 'duty_3_depart.docx',
      bytes,
      savedAt: '2026-12-27T10:00:00.000Z',
    });
    await saveTemplate('daily', {
      fileId: 'daily-file',
      name: 'daily_order.docx',
      bytes: new Uint8Array([1, 2, 3]),
      savedAt: '2026-12-27T10:05:00.000Z',
    });

    const order = await loadTemplate('order', 'order-file');
    expect(order?.name).toBe('duty_3_depart.docx');
    expect(Array.from(order!.bytes)).toEqual([80, 75, 3, 4]);
    expect(await loadTemplate('order', 'other-file')).toBeNull();
    expect((await loadTemplate('daily'))?.name).toBe('daily_order.docx');

    const snapshot = await loadSnapshot();
    expect(snapshot?.templates.order?.fileId).toBe('order-file');
    expect(snapshot?.templates.daily?.fileId).toBe('daily-file');
  });

  it('migrates legacy cached snapshots with string phone lists to { name, phone } recipients', () => {
    const legacy = {
      reference: {
        staff: [],
        cameras: [],
        vehicles: [],
        recipients: {
          order: ['+380 50 000 0017'],
          daily: ['+380 50 000 0004', '+380 50 000 0008'],
        },
      },
      scheduleRows: [],
      scheduleTabExists: true,
      settings: {},
      templates: {},
      savedAt: '2026-12-27T10:00:00.000Z',
    };
    const normalized = normalizeSnapshot(legacy);
    expect(normalized?.reference.recipients).toEqual({
      order: [{ name: '+380 50 000 0017', phone: '+380 50 000 0017' }],
      daily: [
        { name: '+380 50 000 0004', phone: '+380 50 000 0004' },
        { name: '+380 50 000 0008', phone: '+380 50 000 0008' },
      ],
    });
    expect(normalized?.scheduleTabExists).toBe(true);
  });

  it('rejects unusable cached values instead of crashing the UI', () => {
    expect(normalizeSnapshot(null)).toBeNull();
    expect(normalizeSnapshot('broken')).toBeNull();
    expect(normalizeSnapshot({})).toMatchObject({
      reference: { staff: [], cameras: [], vehicles: [], recipients: { order: [], daily: [] } },
      scheduleRows: [],
    });
  });

  it('clears all cached data', async () => {
    await saveSnapshot({ ...emptySnapshot(), scheduleTabExists: true });
    await clearCache();
    expect(await loadSnapshot()).toBeNull();
  });
});
