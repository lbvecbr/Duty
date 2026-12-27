import { openDB, type IDBPDatabase } from 'idb';
import {
  SCHEDULE_COLUMNS,
  emptyForm,
  type RecipientOption,
  type ReferenceData,
  type ScheduleRow,
  type StaffMember,
} from '../domain/types';

export type TemplateKind = 'order' | 'daily';

export interface StoredTemplate {
  fileId: string;
  name: string;
  bytes: Uint8Array;
  savedAt: string;
}

export interface Snapshot {
  reference: ReferenceData;
  scheduleRows: ScheduleRow[];
  scheduleTabExists: boolean;
  settings: Record<string, string>;
  templates: Partial<Record<TemplateKind, StoredTemplate>>;
  savedAt: string;
}

const DB_NAME = 'duty-pwa-cache';
const DB_VERSION = 1;
const STORE = 'snapshot';
const KEY = 'latest';

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> | null {
  if (typeof indexedDB === 'undefined') return null;
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      },
    });
  }
  return dbPromise;
}

function emptyReference(): ReferenceData {
  return { staff: [], cameras: [], vehicles: [], recipients: { order: [], daily: [] } };
}

export function emptySnapshot(): Snapshot {
  return {
    reference: emptyReference(),
    scheduleRows: [],
    scheduleTabExists: false,
    settings: {},
    templates: {},
    savedAt: new Date(0).toISOString(),
  };
}

function normalizeRecipientList(value: unknown): RecipientOption[] {
  if (!Array.isArray(value)) return [];
  const result: RecipientOption[] = [];
  for (const item of value) {
    if (typeof item === 'string') {
      const phone = item.trim();
      if (phone) result.push({ name: phone, phone });
      continue;
    }
    if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      const phone = typeof record.phone === 'string' ? record.phone.trim() : '';
      const name = typeof record.name === 'string' ? record.name.trim() : '';
      if (phone) result.push({ name: name || phone, phone });
    }
  }
  return result;
}

function normalizeReference(value: unknown): ReferenceData {
  const record =
    value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const stringList = (input: unknown): string[] =>
    Array.isArray(input)
      ? input.filter((item): item is string => typeof item === 'string' && item.trim() !== '')
      : [];

  const staffRaw = Array.isArray(record.staff) ? record.staff : [];
  const staff: StaffMember[] = [];
  for (const item of staffRaw) {
    if (!item || typeof item !== 'object') continue;
    const member = item as Record<string, unknown>;
    const fullName = typeof member.fullName === 'string' ? member.fullName : '';
    if (!fullName) continue;
    const flagsRaw =
      member.flags && typeof member.flags === 'object'
        ? (member.flags as Record<string, unknown>)
        : {};
    staff.push({
      position: typeof member.position === 'string' ? member.position : '',
      rank: typeof member.rank === 'string' ? member.rank : '',
      fullName,
      phone: typeof member.phone === 'string' ? member.phone : '',
      flags: {
        dutyDriver: Boolean(flagsRaw.dutyDriver),
        reception: Boolean(flagsRaw.reception),
        gk: Boolean(flagsRaw.gk),
        oberih: Boolean(flagsRaw.oberih),
      },
    });
  }

  const recipientsRaw =
    record.recipients && typeof record.recipients === 'object'
      ? (record.recipients as Record<string, unknown>)
      : {};
  return {
    staff,
    cameras: stringList(record.cameras),
    vehicles: stringList(record.vehicles),
    recipients: {
      order: normalizeRecipientList(recipientsRaw.order),
      daily: normalizeRecipientList(recipientsRaw.daily),
    },
  };
}

function normalizeScheduleRows(value: unknown): ScheduleRow[] {
  if (!Array.isArray(value)) return [];
  const rows: ScheduleRow[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    if (typeof record.date !== 'string' || !record.date) continue;
    const form = emptyForm();
    for (const column of SCHEDULE_COLUMNS) {
      const fieldValue = record[column.key];
      form[column.key] = typeof fieldValue === 'string' ? fieldValue : '';
    }
    rows.push({ date: record.date, ...form });
  }
  return rows;
}

function toBytes(value: unknown): Uint8Array | null {
  if (!value) return null;
  try {
    // ArrayBuffer.isView is cross-realm safe (jsdom tests, workers, iframes).
    if (ArrayBuffer.isView(value)) {
      const view = value as ArrayBufferView;
      return new Uint8Array(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength));
    }
    if (Object.prototype.toString.call(value) === '[object ArrayBuffer]') {
      return new Uint8Array(value as ArrayBuffer);
    }
    if (Array.isArray(value)) return Uint8Array.from(value as number[]);
  } catch {
    return null;
  }
  return null;
}

/**
 * Normalizes a cached snapshot from older app versions:
 * legacy recipient lists (`string[]` phones) become `{ name, phone }[]`.
 * Returns null for unusable values instead of letting the UI crash.
 */
export function normalizeSnapshot(raw: unknown): Snapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;

  const templatesRaw =
    record.templates && typeof record.templates === 'object'
      ? (record.templates as Record<string, unknown>)
      : {};
  const templates: Snapshot['templates'] = {};
  for (const kind of ['order', 'daily'] as const) {
    const item = templatesRaw[kind];
    if (!item || typeof item !== 'object') continue;
    const template = item as Record<string, unknown>;
    const fileId = typeof template.fileId === 'string' ? template.fileId : '';
    if (!fileId) continue;
    const bytes = toBytes(template.bytes);
    if (!bytes) continue;
    templates[kind] = {
      fileId,
      name: typeof template.name === 'string' && template.name ? template.name : fileId,
      bytes,
      savedAt:
        typeof template.savedAt === 'string'
          ? template.savedAt
          : new Date(0).toISOString(),
    };
  }

  const settingsRaw =
    record.settings && typeof record.settings === 'object'
      ? (record.settings as Record<string, unknown>)
      : {};
  const settings: Record<string, string> = {};
  for (const [key, value] of Object.entries(settingsRaw)) {
    if (typeof value === 'string') settings[key] = value;
  }

  return {
    reference: normalizeReference(record.reference),
    scheduleRows: normalizeScheduleRows(record.scheduleRows),
    scheduleTabExists: Boolean(record.scheduleTabExists),
    settings,
    templates,
    savedAt:
      typeof record.savedAt === 'string' ? record.savedAt : new Date(0).toISOString(),
  };
}

export async function loadSnapshot(): Promise<Snapshot | null> {
  const db = await getDb();
  if (!db) return null;
  try {
    const raw = await db.get(STORE, KEY);
    return raw ? normalizeSnapshot(raw) : null;
  } catch {
    return null;
  }
}

export async function saveSnapshot(snapshot: Snapshot): Promise<void> {
  const db = await getDb();
  if (!db) return;
  try {
    await db.put(STORE, snapshot, KEY);
  } catch {
    // quota or private-mode failures must not break the main flow
  }
}

export async function saveTemplate(kind: TemplateKind, template: StoredTemplate): Promise<void> {
  const snapshot = (await loadSnapshot()) ?? emptySnapshot();
  await saveSnapshot({
    ...snapshot,
    templates: { ...snapshot.templates, [kind]: template },
  });
}

export async function loadTemplate(
  kind: TemplateKind,
  fileId?: string,
): Promise<StoredTemplate | null> {
  const snapshot = await loadSnapshot();
  const template = snapshot?.templates?.[kind];
  if (!template) return null;
  if (fileId && template.fileId !== fileId) return null;
  const bytes =
    template.bytes instanceof Uint8Array
      ? template.bytes
      : new Uint8Array(template.bytes as unknown as ArrayBuffer);
  return { ...template, bytes };
}

export async function clearCache(): Promise<void> {
  const db = await getDb();
  if (db) await db.clear(STORE);
}

export async function closeCache(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
}
