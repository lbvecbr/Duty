export interface StaffFlags {
  dutyDriver: boolean;
  reception: boolean;
  gk: boolean;
  oberih: boolean;
}

export interface StaffMember {
  position: string;
  rank: string;
  fullName: string;
  phone: string;
  flags: StaffFlags;
}

export interface RecipientOption {
  /** Human-readable recipient name (ПІБ, role, or the phone when no name is configured). */
  name: string;
  /** Phone number used as the option value and for wa.me links. */
  phone: string;
}

export interface Recipients {
  order: RecipientOption[];
  daily: RecipientOption[];
}

export interface ReferenceData {
  staff: StaffMember[];
  cameras: string[];
  vehicles: string[];
  recipients: Recipients;
}

export const FORM_FIELD_KEYS = [
  'dutyGk',
  'oberih',
  'groupSenior',
  'driver',
  'assistant',
  'assistant2',
  'zkp',
  'dutyDriver',
  'reception',
  'vehicle',
  'bodyCamera',
  'bpSenior',
  'bp1',
  'bp2',
  'bp3',
  'bp4',
] as const;

export type FormFieldKey = (typeof FORM_FIELD_KEYS)[number];

export const STAFF_FIELD_KEYS = [
  'dutyGk',
  'oberih',
  'groupSenior',
  'driver',
  'assistant',
  'assistant2',
  'zkp',
  'dutyDriver',
  'reception',
  'bpSenior',
  'bp1',
  'bp2',
  'bp3',
  'bp4',
] as const;

export type StaffFieldKey = (typeof STAFF_FIELD_KEYS)[number];

export const BP_FIELD_KEYS = ['bpSenior', 'bp1', 'bp2', 'bp3', 'bp4'] as const;
export type BpFieldKey = (typeof BP_FIELD_KEYS)[number];

export type FormState = Record<FormFieldKey, string>;

export interface ScheduleRow extends FormState {
  /** ISO date: YYYY-MM-DD */
  date: string;
}

export function emptyForm(): FormState {
  return {
    dutyGk: '',
    oberih: '',
    groupSenior: '',
    driver: '',
    assistant: '',
    assistant2: '',
    zkp: '',
    dutyDriver: '',
    reception: '',
    vehicle: '',
    bodyCamera: '',
    bpSenior: '',
    bp1: '',
    bp2: '',
    bp3: '',
    bp4: '',
  };
}

/** Form/domain field key -> label shown in the UI. */
export const FIELD_LABELS: Record<FormFieldKey, string> = {
  dutyGk: 'Черговий ГК',
  oberih: 'Оберіг',
  groupSenior: 'Старший групи',
  driver: 'Водій',
  assistant: 'Помічник',
  assistant2: 'Помічник 2',
  zkp: 'ЗКП',
  dutyDriver: 'Черговий водій',
  reception: 'Ресепшн',
  vehicle: 'Автомобіль',
  bodyCamera: 'Бодікамера',
  bpSenior: 'Старший БП',
  bp1: 'БП 1',
  bp2: 'БП 2',
  bp3: 'БП 3',
  bp4: 'БП 4',
};

/** Column order of the human-readable `Чергування` tab (A..Q). */
export const SCHEDULE_COLUMNS: { key: FormFieldKey; header: string }[] = [
  { key: 'dutyGk', header: 'Черговий_ГК' },
  { key: 'oberih', header: 'Оберіг' },
  { key: 'groupSenior', header: 'Старший_групи' },
  { key: 'driver', header: 'Водій' },
  { key: 'assistant', header: 'Помічник' },
  { key: 'assistant2', header: 'Помічник_2' },
  { key: 'zkp', header: 'ЗКП' },
  { key: 'dutyDriver', header: 'Черговий_водій' },
  { key: 'reception', header: 'Ресепшн' },
  { key: 'vehicle', header: 'Автомобіль' },
  { key: 'bodyCamera', header: 'Бодікамера' },
  { key: 'bpSenior', header: 'Старший_БП' },
  { key: 'bp1', header: 'БП_1' },
  { key: 'bp2', header: 'БП_2' },
  { key: 'bp3', header: 'БП_3' },
  { key: 'bp4', header: 'БП_4' },
];

export const DATE_COLUMN_HEADER = 'Дата';

export type WarningRule =
  | 'duplicate'
  | 'cameraYesterday'
  | 'driverYesterday'
  | 'oberih4'
  | 'unresolved';

export interface FormWarning {
  field: FormFieldKey;
  rule: WarningRule;
  message: string;
}

export interface OrderRecipientsSettings {
  recipientOrder: string;
  recipientDaily: string;
  lastVehicle: string;
}
