// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EMPTY_FILE_SELECTION,
  loadFileSelection,
  loadLocalDefaults,
  saveFileSelection,
  saveLocalDefaults,
  SETTING_KEYS,
  settingsFromSheet,
} from './storage';

function installLocalStorage() {
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => (data.has(key) ? data.get(key)! : null),
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    clear: () => data.clear(),
  };
  vi.stubGlobal('localStorage', storage);
  return storage;
}

describe('local storage helpers', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    installLocalStorage();
  });

  it('starts with an empty selection', () => {
    expect(loadFileSelection()).toEqual(EMPTY_FILE_SELECTION);
  });

  it('remembers picked file ids and names', () => {
    saveFileSelection({
      workbook: { id: 'w1', name: 'Duty' },
      orderTemplate: { id: 't1', name: 'duty_3_depart.docx' },
      dailyTemplate: { id: 't2', name: 'daily_order.docx' },
    });
    expect(loadFileSelection()).toEqual({
      workbook: { id: 'w1', name: 'Duty' },
      orderTemplate: { id: 't1', name: 'duty_3_depart.docx' },
      dailyTemplate: { id: 't2', name: 'daily_order.docx' },
    });
  });

  it('falls back safely when storage content is corrupted or unavailable', () => {
    localStorage.setItem('duty.fileSelection.v1', '{broken json');
    expect(loadFileSelection()).toEqual(EMPTY_FILE_SELECTION);
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    });
    expect(() => saveFileSelection(EMPTY_FILE_SELECTION)).not.toThrow();
    expect(loadLocalDefaults().recipientOrder).toBe('');
  });

  it('merges settings tab values over local defaults', () => {
    saveLocalDefaults({ recipientOrder: 'local', recipientDaily: '', lastVehicle: 'Авто 1' });
    expect(loadLocalDefaults()).toEqual({
      recipientOrder: 'local',
      recipientDaily: '',
      lastVehicle: 'Авто 1',
    });
    expect(
      settingsFromSheet(
        {
          [SETTING_KEYS.recipientOrder]: '+380 50 000 0017',
          [SETTING_KEYS.recipientDaily]: '',
          [SETTING_KEYS.lastVehicle]: 'Авто 2',
        },
        loadLocalDefaults(),
      ),
    ).toEqual({
      recipientOrder: '+380 50 000 0017',
      recipientDaily: '',
      lastVehicle: 'Авто 2',
    });
  });

  it('ignores sheet error markers in Налаштування and falls back to local defaults', () => {
    saveLocalDefaults({
      recipientOrder: 'local-order',
      recipientDaily: 'local-daily',
      lastVehicle: 'Авто 1',
    });
    expect(
      settingsFromSheet(
        {
          [SETTING_KEYS.recipientOrder]: '#ERROR!',
          [SETTING_KEYS.recipientDaily]: '#N/A',
          [SETTING_KEYS.lastVehicle]: '#VALUE!',
        },
        loadLocalDefaults(),
      ),
    ).toEqual({
      recipientOrder: 'local-order',
      recipientDaily: 'local-daily',
      lastVehicle: 'Авто 1',
    });
  });
});
