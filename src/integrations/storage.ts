import type { OrderRecipientsSettings } from '../domain/types';

export interface PickedFile {
  id: string;
  name: string;
}

export interface FileSelection {
  workbook: PickedFile | null;
  orderTemplate: PickedFile | null;
  dailyTemplate: PickedFile | null;
}

export const EMPTY_FILE_SELECTION: FileSelection = {
  workbook: null,
  orderTemplate: null,
  dailyTemplate: null,
};

export const EMPTY_SETTINGS: OrderRecipientsSettings = {
  recipientOrder: '',
  recipientDaily: '',
  lastVehicle: '',
};

const FILE_SELECTION_KEY = 'duty.fileSelection.v1';
const DEFAULTS_KEY = 'duty.defaults.v1';

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage can be unavailable in private mode; app still works in memory
  }
}

function parsePickedFile(value: unknown): PickedFile | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== 'string' || !record.id) return null;
  const name = typeof record.name === 'string' && record.name ? record.name : record.id;
  return { id: record.id, name };
}

export function loadFileSelection(): FileSelection {
  const raw = safeGet(FILE_SELECTION_KEY);
  if (!raw) return { ...EMPTY_FILE_SELECTION };
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    return {
      workbook: parsePickedFile(data.workbook),
      orderTemplate: parsePickedFile(data.orderTemplate),
      dailyTemplate: parsePickedFile(data.dailyTemplate),
    };
  } catch {
    return { ...EMPTY_FILE_SELECTION };
  }
}

export function saveFileSelection(selection: FileSelection): void {
  safeSet(FILE_SELECTION_KEY, JSON.stringify(selection));
}

export function loadLocalDefaults(): OrderRecipientsSettings {
  const raw = safeGet(DEFAULTS_KEY);
  if (!raw) return { ...EMPTY_SETTINGS };
  try {
    const data = JSON.parse(raw) as Partial<OrderRecipientsSettings>;
    return {
      recipientOrder: typeof data.recipientOrder === 'string' ? data.recipientOrder : '',
      recipientDaily: typeof data.recipientDaily === 'string' ? data.recipientDaily : '',
      lastVehicle: typeof data.lastVehicle === 'string' ? data.lastVehicle : '',
    };
  } catch {
    return { ...EMPTY_SETTINGS };
  }
}

export function saveLocalDefaults(defaults: OrderRecipientsSettings): void {
  safeSet(DEFAULTS_KEY, JSON.stringify(defaults));
}

/** Settings sheet keys (Налаштування tab). */
export const SETTING_KEYS = {
  recipientOrder: 'recipient_order',
  recipientDaily: 'recipient_daily',
  lastVehicle: 'last_vehicle',
  templateOrderId: 'template_order_id',
  templateOrderName: 'template_order_name',
  templateDailyId: 'template_daily_id',
  templateDailyName: 'template_daily_name',
  schemaVersion: 'schema_version',
} as const;

const SHEET_ERROR_VALUE = /^#(?:ERROR!|N\/A|REF!|VALUE!|NAME\?|DIV\/0!|NULL!|NUM!)$/i;

function cleanSheetSetting(value: string | undefined): string {
  const text = value?.trim() ?? '';
  if (!text || SHEET_ERROR_VALUE.test(text)) return '';
  return text;
}

export function settingsFromSheet(
  sheetSettings: Record<string, string>,
  localDefaults: OrderRecipientsSettings,
): OrderRecipientsSettings {
  return {
    recipientOrder:
      cleanSheetSetting(sheetSettings[SETTING_KEYS.recipientOrder]) || localDefaults.recipientOrder,
    recipientDaily:
      cleanSheetSetting(sheetSettings[SETTING_KEYS.recipientDaily]) || localDefaults.recipientDaily,
    lastVehicle:
      cleanSheetSetting(sheetSettings[SETTING_KEYS.lastVehicle]) || localDefaults.lastVehicle,
  };
}
