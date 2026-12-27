import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { extractDocxText } from '../domain/docx';
import { DOCX_MIME } from '../domain/orders';
import { sampleForm20261228, testReference } from '../test/fixtures';
import { clearCache, closeCache } from './cache';
import { downloadTemplate } from './drive';
import { AppError } from './errors';
import { generateOrderDocs } from './orderService';

vi.mock('./drive', async (importOriginal) => {
  const original = await importOriginal<typeof import('./drive')>();
  return { ...original, downloadTemplate: vi.fn() };
});

const mockedDownload = vi.mocked(downloadTemplate);

function fixture(name: string): Uint8Array {
  return new Uint8Array(readFileSync(resolve(process.cwd(), 'tests', 'fixtures', name)));
}

const templates = {
  order: { id: 'order-id', name: 'duty_3_depart.docx' },
  daily: { id: 'daily-id', name: 'daily_order.docx' },
};

describe('generateOrderDocs', () => {
  beforeEach(async () => {
    await clearCache();
    mockedDownload.mockReset();
    mockedDownload.mockImplementation(async (file) =>
      file.id === 'order-id' ? fixture('duty_3_depart.docx') : fixture('daily_order.docx'),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  afterAll(async () => {
    await closeCache();
  });

  it('downloads templates, fills them and returns named docx blobs', async () => {
    const docs = await generateOrderDocs({
      dateIso: '2026-12-28',
      form: sampleForm20261228,
      reference: testReference,
      token: 'token',
      templates,
    });

    expect(mockedDownload).toHaveBeenCalledTimes(2);
    expect(docs.nakaz.fileName).toBe('3 відділ Чергування 28.12.2026.docx');
    expect(docs.dobovyi.fileName).toBe('ДОБОВИЙ на 28.12.2026.docx');
    expect(docs.nakaz.blob.type).toBe(DOCX_MIME);
    expect(docs.nakaz.blob.size).toBeGreaterThan(1000);
    expect(docs.dobovyi.blob.size).toBeGreaterThan(1000);

    const nakazText = await extractDocxText(docs.nakaz.bytes);
    expect(nakazText).toContain('362-НР');
    expect(nakazText).not.toContain('<<[');
    const dobovyiText = await extractDocxText(docs.dobovyi.bytes);
    expect(dobovyiText).toContain('старший солдат Микола ЛИТВИНЕНКО');
    expect(dobovyiText).toContain('Renault Duster — № 7747 Б4');
  });

  it('reuses cached template bytes when offline', async () => {
    await generateOrderDocs({
      dateIso: '2026-12-28',
      form: sampleForm20261228,
      reference: testReference,
      token: 'token',
      templates,
    });
    mockedDownload.mockClear();
    vi.stubGlobal('navigator', { onLine: false });

    const docs = await generateOrderDocs({
      dateIso: '2026-12-29',
      form: sampleForm20261228,
      reference: testReference,
      token: 'token',
      templates,
    });
    expect(mockedDownload).not.toHaveBeenCalled();
    expect(docs.nakaz.fileName).toBe('3 відділ Чергування 29.12.2026.docx');
    expect(await extractDocxText(docs.nakaz.bytes)).toContain('363-НР');
  });

  it('requires both templates', async () => {
    await expect(
      generateOrderDocs({
        dateIso: '2026-12-28',
        form: sampleForm20261228,
        reference: testReference,
        token: 'token',
        templates: { order: templates.order, daily: null },
      }),
    ).rejects.toMatchObject({ code: 'config' });
    expect(mockedDownload).not.toHaveBeenCalled();
  });

  it('propagates a missing-template error instead of generating a partial file', async () => {
    mockedDownload.mockRejectedValueOnce(
      new AppError('missing-template', 'Шаблон «duty_3_depart.docx» не знайдено на Google Drive.'),
    );
    await expect(
      generateOrderDocs({
        dateIso: '2026-12-28',
        form: sampleForm20261228,
        reference: testReference,
        token: 'token',
        templates,
      }),
    ).rejects.toMatchObject({ code: 'missing-template' });
  });
});
