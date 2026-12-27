import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { rowFromForm, rowToSheetValues, upsertRowInList } from '../domain/schedule';
import type { FormState, OrderRecipientsSettings, ScheduleRow } from '../domain/types';
import {
  clearTokenCache,
  getCachedToken,
  requestAccessToken,
} from '../integrations/googleAuth';
import { pickSpreadsheet, pickTemplate as pickTemplateFile } from '../integrations/googlePicker';
import { getGoogleConfig } from '../integrations/config';
import { AppError, toAppError, userMessage } from '../integrations/errors';
import {
  loadWorkbookFromCache,
  loadWorkbookWithCache,
  persistWorkbookData,
  type LoadedWorkbook,
} from '../integrations/dataService';
import { prepareSpreadsheet } from '../integrations/spreadsheetSetup';
import { upsertScheduleRow, writeAppSetting } from '../integrations/sheets';
import { generateOrderDocs, type GeneratedOrders } from '../integrations/orderService';
import {
  loadFileSelection,
  loadLocalDefaults,
  saveFileSelection,
  saveLocalDefaults,
  SETTING_KEYS,
  settingsFromSheet,
  type FileSelection,
} from '../integrations/storage';

export interface Notice {
  kind: 'info' | 'success' | 'error';
  text: string;
  retry?: () => void;
}

export type TabId = 'schedule' | 'settings';
export type BusyAction = null | 'signin' | 'workbook' | 'template-order' | 'template-daily';
export type TemplateKindKey = 'order' | 'daily';

export interface DutyApp {
  tab: TabId;
  setTab: (tab: TabId) => void;
  selection: FileSelection;
  tokenPresent: boolean;
  workbook: LoadedWorkbook | null;
  loading: boolean;
  busy: BusyAction;
  preparing: boolean;
  notice: Notice | null;
  dismissNotice: () => void;
  settings: OrderRecipientsSettings;
  online: boolean;
  signIn: () => Promise<void>;
  refresh: (options?: { quiet?: boolean }) => Promise<void>;
  pickWorkbook: () => Promise<void>;
  pickTemplate: (kind: TemplateKindKey) => Promise<void>;
  prepareTable: () => Promise<void>;
  updateSettings: (patch: Partial<OrderRecipientsSettings>) => Promise<void>;
  saveSchedule: (dateIso: string, form: FormState) => Promise<void>;
  generateOrders: (dateIso: string, form: FormState) => Promise<GeneratedOrders>;
}

const SETTING_KEY_BY_FIELD: Partial<Record<keyof OrderRecipientsSettings, string>> = {
  recipientOrder: SETTING_KEYS.recipientOrder,
  recipientDaily: SETTING_KEYS.recipientDaily,
  lastVehicle: SETTING_KEYS.lastVehicle,
};

export function useDutyApp(): DutyApp {
  const config = useMemo(() => getGoogleConfig(), []);
  const [tab, setTab] = useState<TabId>('schedule');
  const [selection, setSelection] = useState<FileSelection>(() => loadFileSelection());
  const selectionRef = useRef(selection);
  selectionRef.current = selection;

  const [token, setToken] = useState<string | null>(() => getCachedToken());
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const [workbook, setWorkbook] = useState<LoadedWorkbook | null>(null);
  const workbookRef = useRef<LoadedWorkbook | null>(workbook);
  workbookRef.current = workbook;

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<BusyAction>(null);
  const [preparing, setPreparing] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [settings, setSettings] = useState<OrderRecipientsSettings>(() => loadLocalDefaults());
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  );

  const refreshRef = useRef<(options?: { quiet?: boolean }) => Promise<void>>(async () => undefined);
  const prepareRef = useRef<() => Promise<void>>(async () => undefined);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  const applyWorkbook = useCallback((data: LoadedWorkbook | null) => {
    workbookRef.current = data;
    setWorkbook(data);
    if (data) {
      const merged = settingsFromSheet(data.settings, loadLocalDefaults());
      settingsRef.current = merged;
      setSettings(merged);
      saveLocalDefaults(merged);
    }
  }, []);

  const refresh = useCallback(
    async (options: { quiet?: boolean } = {}) => {
      const currentSelection = selectionRef.current;
      const accessToken = getCachedToken() ?? tokenRef.current;
      if (!currentSelection.workbook) {
        setNotice({ kind: 'info', text: 'Спочатку виберіть Google-таблицю в налаштуваннях.' });
        return;
      }
      if (!accessToken) {
        const cached = await loadWorkbookFromCache();
        if (cached) applyWorkbook(cached);
        if (!options.quiet) {
          setNotice({ kind: 'info', text: 'Увійдіть через Google, щоб завантажити дані з таблиці.' });
        }
        return;
      }
      setLoading(true);
      try {
        const data = await loadWorkbookWithCache(currentSelection.workbook.id, accessToken);
        applyWorkbook(data);
        if (!options.quiet) {
          setNotice(
            data.source === 'cache'
              ? { kind: 'info', text: 'Немає зв’язку з Google — показано збережені дані.' }
              : null,
          );
        }
      } catch (error) {
        const appError = toAppError(error);
        if (appError.code === 'auth') {
          clearTokenCache();
          setToken(null);
        }
        setNotice({
          kind: 'error',
          text: appError.message,
          retry: () => {
            void refreshRef.current();
          },
        });
      } finally {
        setLoading(false);
      }
    },
    [applyWorkbook],
  );
  refreshRef.current = refresh;

  const ensureToken = useCallback(
    async (interactive: boolean): Promise<string> => {
      const existing = getCachedToken() ?? tokenRef.current;
      if (existing) return existing;
      if (!interactive) throw new AppError('auth', 'Увійдіть через Google, щоб продовжити.');
      const accessToken = await requestAccessToken(config.clientId);
      tokenRef.current = accessToken;
      setToken(accessToken);
      return accessToken;
    },
    [config.clientId],
  );

  const signIn = useCallback(async () => {
    setBusy('signin');
    try {
      const accessToken = await requestAccessToken(config.clientId);
      tokenRef.current = accessToken;
      setToken(accessToken);
      setNotice(null);
      if (selectionRef.current.workbook) {
        await refreshRef.current();
      } else {
        setNotice({ kind: 'info', text: 'Вхід виконано. Тепер виберіть Google-таблицю.' });
      }
    } catch (error) {
      setNotice({ kind: 'error', text: userMessage(error) });
    } finally {
      setBusy(null);
    }
  }, [config.clientId]);

  const pickWorkbook = useCallback(async () => {
    setBusy('workbook');
    try {
      const accessToken = await ensureToken(true);
      const picked = await pickSpreadsheet(config.apiKey, accessToken, config.appId);
      if (!picked) return;
      const next: FileSelection = { ...selectionRef.current, workbook: picked };
      selectionRef.current = next;
      setSelection(next);
      saveFileSelection(next);
      setNotice(null);
      await refreshRef.current({ quiet: true });
    } catch (error) {
      setNotice({ kind: 'error', text: userMessage(error) });
    } finally {
      setBusy(null);
    }
  }, [config.apiKey, config.appId, ensureToken]);

  const pickTemplate = useCallback(
    async (kind: TemplateKindKey) => {
      setBusy(kind === 'order' ? 'template-order' : 'template-daily');
      try {
        const accessToken = await ensureToken(true);
        const picked = await pickTemplateFile(config.apiKey, accessToken, config.appId);
        if (!picked) return;
        const current = selectionRef.current;
        const next: FileSelection =
          kind === 'order'
            ? { ...current, orderTemplate: picked }
            : { ...current, dailyTemplate: picked };
        selectionRef.current = next;
        setSelection(next);
        saveFileSelection(next);

        const workbookId = current.workbook?.id;
        if (workbookId) {
          try {
            const idKey = kind === 'order' ? SETTING_KEYS.templateOrderId : SETTING_KEYS.templateDailyId;
            const nameKey =
              kind === 'order' ? SETTING_KEYS.templateOrderName : SETTING_KEYS.templateDailyName;
            await writeAppSetting(workbookId, accessToken, idKey, picked.id);
            await writeAppSetting(workbookId, accessToken, nameKey, picked.name);
          } catch {
            // template hints in the sheet are best-effort only
          }
        }
        setNotice({ kind: 'success', text: `Шаблон «${picked.name}» вибрано.` });
      } catch (error) {
        setNotice({ kind: 'error', text: userMessage(error) });
      } finally {
        setBusy(null);
      }
    },
    [config.apiKey, config.appId, ensureToken],
  );

  const prepareTable = useCallback(async () => {
    const current = selectionRef.current;
    if (!current.workbook) {
      setNotice({ kind: 'error', text: 'Спочатку виберіть Google-таблицю.' });
      return;
    }
    setPreparing(true);
    try {
      const accessToken = await ensureToken(true);
      const result = await prepareSpreadsheet(current.workbook.id, accessToken);
      await refreshRef.current({ quiet: true });
      setNotice({
        kind: 'success',
        text: result.changed
          ? `Таблицю підготовлено${
              result.createdTabs.length ? `: створено аркуші ${result.createdTabs.join(', ')}` : ''
            }.`
          : 'Таблиця вже підготовлена — змін не потрібно.',
      });
    } catch (error) {
      const appError = toAppError(error);
      if (appError.code === 'auth') {
        clearTokenCache();
        setToken(null);
      }
      setNotice({
        kind: 'error',
        text: appError.message,
        retry: () => {
          void prepareRef.current();
        },
      });
    } finally {
      setPreparing(false);
    }
  }, [ensureToken]);
  prepareRef.current = prepareTable;

  const updateSettings = useCallback(async (patch: Partial<OrderRecipientsSettings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    saveLocalDefaults(next);

    const current = selectionRef.current;
    const accessToken = getCachedToken() ?? tokenRef.current;
    if (!current.workbook || !accessToken) return;

    const mapped: Record<string, string> = {};
    try {
      for (const [field, value] of Object.entries(patch) as [
        keyof OrderRecipientsSettings,
        string | undefined,
      ][]) {
        const key = SETTING_KEY_BY_FIELD[field];
        if (!key || value === undefined) continue;
        mapped[key] = value;
        await writeAppSetting(current.workbook.id, accessToken, key, value);
      }
      const currentWorkbook = workbookRef.current;
      if (currentWorkbook && Object.keys(mapped).length > 0) {
        const updated: LoadedWorkbook = {
          ...currentWorkbook,
          settings: { ...currentWorkbook.settings, ...mapped },
        };
        workbookRef.current = updated;
        setWorkbook(updated);
        await persistWorkbookData(updated);
      }
    } catch (error) {
      if (toAppError(error).code === 'auth') {
        clearTokenCache();
        setToken(null);
      }
      // preferences stay saved locally even if the sheet update fails
    }
  }, []);

  const saveSchedule = useCallback(
    async (dateIso: string, form: FormState) => {
      const current = selectionRef.current;
      if (!current.workbook) throw new AppError('config', 'Спочатку виберіть Google-таблицю.');
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new AppError(
          'offline',
          'Немає з’єднання з інтернетом. Зміни не збережено — спробуйте, коли з’явиться мережа.',
        );
      }
      const accessToken = getCachedToken() ?? tokenRef.current;
      if (!accessToken) throw new AppError('auth', 'Увійдіть через Google, щоб зберегти зміни.');
      try {
        await upsertScheduleRow(
          current.workbook.id,
          accessToken,
          dateIso,
          rowToSheetValues(dateIso, form),
        );
        const row: ScheduleRow = rowFromForm(dateIso, form);
        const currentWorkbook = workbookRef.current;
        if (currentWorkbook) {
          const savedAt = new Date().toISOString();
          const updated: LoadedWorkbook = {
            ...currentWorkbook,
            scheduleTabExists: true,
            scheduleRows: upsertRowInList(currentWorkbook.scheduleRows, row),
            source: 'network',
            cachedAt: savedAt,
          };
          workbookRef.current = updated;
          setWorkbook(updated);
          await persistWorkbookData(updated);
        }
        const vehicle = form.vehicle.trim();
        if (vehicle && vehicle !== settingsRef.current.lastVehicle) {
          void updateSettings({ lastVehicle: vehicle });
        }
      } catch (error) {
        const appError = toAppError(error);
        if (appError.code === 'auth') {
          clearTokenCache();
          setToken(null);
        }
        throw appError;
      }
    },
    [updateSettings],
  );

  const generateOrders = useCallback(async (dateIso: string, form: FormState) => {
    const currentWorkbook = workbookRef.current;
    if (!currentWorkbook) {
      throw new AppError('config', 'Немає даних довідника. Завантажте таблицю.');
    }
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const accessToken = getCachedToken() ?? tokenRef.current;
    if (!offline && !accessToken) {
      throw new AppError('auth', 'Увійдіть через Google, щоб отримати шаблони.');
    }
    const current = selectionRef.current;
    return generateOrderDocs({
      dateIso,
      form,
      reference: currentWorkbook.reference,
      token: accessToken ?? '',
      templates: { order: current.orderTemplate, daily: current.dailyTemplate },
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const cached = await loadWorkbookFromCache();
      if (!cancelled && cached) applyWorkbook(cached);
      // A token exists only after an explicit "Увійти через Google" click in this
      // page session; never open a token popup automatically on page load.
      const accessToken = getCachedToken();
      if (!config.clientId || !selectionRef.current.workbook || !accessToken) return;
      try {
        const data = await loadWorkbookWithCache(selectionRef.current.workbook.id, accessToken);
        if (!cancelled) {
          applyWorkbook(data);
          if (data.source === 'network') setNotice(null);
        }
      } catch (error) {
        if (!cancelled) {
          const appError = toAppError(error);
          if (appError.code === 'auth') {
            clearTokenCache();
            setToken(null);
          }
          setNotice({
            kind: 'error',
            text: appError.message,
            retry: () => {
              void refreshRef.current();
            },
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyWorkbook, config.clientId]);

  return {
    tab,
    setTab,
    selection,
    tokenPresent: Boolean(token) || Boolean(getCachedToken()),
    workbook,
    loading,
    busy,
    preparing,
    notice,
    dismissNotice: () => setNotice(null),
    settings,
    online,
    signIn,
    refresh,
    pickWorkbook,
    pickTemplate,
    prepareTable,
    updateSettings,
    saveSchedule,
    generateOrders,
  };
}
