// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pickSpreadsheet, pickTemplate } from './googlePicker';

function installPicker(responses: any[]) {
  const views: any[] = [];
  const builders: any[] = [];
  const queue = [...responses];
  let callback: ((data: any) => void) | undefined;

  class DocsView {
    mimeTypes?: string;
    includeFolders?: boolean;
    mode?: string;
    constructor(public viewId: any) {
      views.push(this);
    }
    setMimeTypes(mimeTypes: string) {
      this.mimeTypes = mimeTypes;
      return this;
    }
    setIncludeFolders(value: boolean) {
      this.includeFolders = value;
      return this;
    }
    setMode(mode: string) {
      this.mode = mode;
      return this;
    }
  }

  class PickerBuilder {
    constructor() {
      builders.push(this);
    }
    addView = vi.fn(() => this);
    setOAuthToken = vi.fn(() => this);
    setDeveloperKey = vi.fn(() => this);
    setAppId = vi.fn(() => this);
    setCallback = vi.fn((cb: (data: any) => void) => {
      callback = cb;
      return this;
    });
    build = vi.fn(() => ({
      setVisible: vi.fn(() => {
        queueMicrotask(() => callback?.(queue.shift()));
      }),
    }));
  }

  const picker = {
    DocsView,
    PickerBuilder,
    ViewId: { SPREADSHEETS: 'spreadsheets', DOCS: 'docs' },
    DocsViewMode: { LIST: 'list', GRID: 'grid' },
    Action: { PICKED: 'picked', CANCEL: 'cancel' },
  };
  vi.stubGlobal('window', { google: { picker } });
  return { views, builders, picker };
}

describe('googlePicker', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('picks a spreadsheet from a folder-browsable Drive view with a MIME filter', async () => {
    const { views, builders } = installPicker([
      { action: 'picked', docs: [{ id: 'sheet-1', name: 'Duty 2027' }] },
    ]);
    const result = await pickSpreadsheet('api-key', 'oauth-token', '819148325835');
    expect(result).toEqual({ id: 'sheet-1', name: 'Duty 2027' });
    expect(views[0].viewId).toBe('docs');
    expect(views[0].mimeTypes).toBe('application/vnd.google-apps.spreadsheet');
    expect(views[0].includeFolders).toBe(true);
    expect(views[0].mode).toBe('list');
    expect(builders[0].setAppId).toHaveBeenCalledWith('819148325835');
    expect(builders[0].setOAuthToken).toHaveBeenCalledWith('oauth-token');
    expect(builders[0].setDeveloperKey).toHaveBeenCalledWith('api-key');
  });

  it('picks docx or native Google Docs as templates and shows folders', async () => {
    const { views, builders } = installPicker([
      { action: 'picked', docs: [{ id: 'tpl-1', name: 'daily_order.docx' }] },
    ]);
    const result = await pickTemplate('api-key', 'oauth-token');
    expect(result).toEqual({ id: 'tpl-1', name: 'daily_order.docx' });
    expect(views[0].viewId).toBe('docs');
    expect(views[0].mimeTypes).toContain(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    expect(views[0].mimeTypes).toContain('application/vnd.google-apps.document');
    expect(views[0].includeFolders).toBe(true);
    expect(views[0].mode).toBe('list');
    expect(builders[0].setAppId).not.toHaveBeenCalled();
  });

  it('resolves null when the operator cancels the picker', async () => {
    installPicker([{ action: 'cancel' }]);
    await expect(pickSpreadsheet('api-key', 'oauth-token')).resolves.toBeNull();
  });

  it('reports missing API key configuration instead of opening picker', async () => {
    installPicker([]);
    await expect(pickSpreadsheet('', 'oauth-token')).rejects.toMatchObject({ code: 'config' });
  });
});
