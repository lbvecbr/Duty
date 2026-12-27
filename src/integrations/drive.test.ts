// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { DOCX_MIME, downloadTemplate } from './drive';

const FILE = { id: 'file-1', name: 'daily_order.docx' };

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Drive template downloader', () => {
  it('downloads a .docx template as media with auth token', async () => {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url.includes('alt=media')) {
        return new Response(new Uint8Array([1, 2, 3]).buffer, { status: 200 });
      }
      return jsonResponse({
        id: 'file-1',
        name: 'daily_order.docx',
        mimeType: DOCX_MIME,
      });
    });
    const bytes = await downloadTemplate(FILE, 'token-1', {
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(Array.from(bytes)).toEqual([1, 2, 3]);
    const urls = fetchMock.mock.calls.map((call) => String(call[0]));
    expect(urls[0]).toContain(`/files/file-1?fields=id,name,mimeType`);
    expect(urls[1]).toContain('/files/file-1?alt=media');
    const init = fetchMock.mock.calls[1][1] as RequestInit;
    expect(init.headers).toMatchObject({ Authorization: 'Bearer token-1' });
    expect(init.cache).toBe('no-store');
  });

  it('exports native Google Docs to .docx', async () => {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url.includes('/export?')) {
        return new Response(new Uint8Array([9, 8]).buffer, { status: 200 });
      }
      return jsonResponse({ id: 'file-1', mimeType: 'application/vnd.google-apps.document' });
    });
    const bytes = await downloadTemplate(FILE, 'token-2', {
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(Array.from(bytes)).toEqual([9, 8]);
    const exportUrl = String(fetchMock.mock.calls[1][0]);
    expect(exportUrl).toContain('/files/file-1/export?mimeType=');
    expect(exportUrl).toContain(encodeURIComponent(DOCX_MIME));
  });

  it('maps a deleted template to a readable missing-template error naming the file', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ error: { message: 'File not found' } }, 404));
    await expect(
      downloadTemplate(FILE, 'token', { fetchImpl: fetchMock as unknown as typeof fetch }),
    ).rejects.toMatchObject({ code: 'missing-template' });
    await expect(
      downloadTemplate(FILE, 'token', { fetchImpl: fetchMock as unknown as typeof fetch }),
    ).rejects.toThrow(/daily_order\.docx/);
  });

  it('maps permission and auth failures', async () => {
    const forbidden = vi.fn(async () =>
      jsonResponse({ error: { message: 'Forbidden' } }, 403),
    );
    await expect(
      downloadTemplate(FILE, 'token', { fetchImpl: forbidden as unknown as typeof fetch }),
    ).rejects.toMatchObject({ code: 'permission' });

    const unauthorized = vi.fn(async () => jsonResponse({ error: { message: 'Invalid' } }, 401));
    await expect(
      downloadTemplate(FILE, 'token', { fetchImpl: unauthorized as unknown as typeof fetch }),
    ).rejects.toMatchObject({ code: 'auth' });
  });
});
