// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  normalizeHeader,
  parseCameras,
  parseRecipients,
  parseScheduleRows,
  parseStaff,
  parseVehicles,
  ParseError,
  scheduleHeaders,
  type SheetRows,
} from './sheetParsers';

const staffRows: SheetRows = [
  ['№', 'Посада', 'Звання', 'ПІБ', 'Телефон', 'Черговий  водій', 'Ресепшн', 'ГК', 'Оберіг'],
  [1, 'ТВО начальника третього відділу', 'Майор', 'КОВАЛЕНКО Геннадій Іваненкоич', '0500000014', '', '', '', ''],
  [2, 'Водій третього відділу', 'Старший солдат', 'КУЗЬМЕНКО Юрій Миколайович', '0500000018', '1', '', '', ''],
  [3, 'Оператор відділення', 'Солдат', 'СИДОРЕНКО Дмитро Володимирович', '0500000011', '0', '', '0', '1'],
  [4, 'Головний спеціаліст', 'Службовець', 'КРАВЕЦЬ Анастасія Володимирівна', '0500000027', '', '1', '', ''],
  ['', '', '', '', '', '', '', '', ''],
];

describe('sheet parsers', () => {
  it('normalizes headers with double spaces and non-breaking spaces', () => {
    expect(normalizeHeader('  Черговий\u00a0 водій ')).toBe('черговий водій');
    expect(normalizeHeader('ПІБ')).toBe('піб');
  });

  it('parses staff headers and role flags from the real ООС layout', () => {
    const staff = parseStaff(staffRows);
    expect(staff).toHaveLength(4);
    expect(staff[1]).toEqual({
      position: 'Водій третього відділу',
      rank: 'Старший солдат',
      fullName: 'КУЗЬМЕНКО Юрій Миколайович',
      phone: '0500000018',
      flags: { dutyDriver: true, reception: false, gk: false, oberih: false },
    });
    expect(staff[2].flags).toEqual({
      dutyDriver: false,
      reception: false,
      gk: false,
      oberih: true,
    });
    expect(staff[3].flags.reception).toBe(true);
  });

  it('reports a missing required staff column', () => {
    const broken = staffRows.map((row) => row.slice(0, 8));
    expect(() => parseStaff(broken)).toThrow(ParseError);
    expect(() => parseStaff(broken)).toThrow(/оберіг/i);
  });

  it('parses camera and vehicle lists from column A without headers', () => {
    expect(parseCameras([['996461'], ['996428'], [''], ['996461']])).toEqual(['996461', '996428']);
    expect(parseVehicles([['Renault Duster — № 7747 Б4'], ['Fiat Qubo — AE 4043 KH']])).toEqual([
      'Renault Duster — № 7747 Б4',
      'Fiat Qubo — AE 4043 KH',
    ]);
    expect(parseCameras([['Бодікамери'], ['996461']])).toEqual(['996461']);
  });

  it('parses phone lists in the legacy layout with names falling back to the phone', () => {
    const recipients = parseRecipients([
      ['Наказ на чергування', 'Добовий наказ'],
      ['+380 50 000 0017', '+380 50 000 0004'],
      ['+380 50 000 0019', ''],
      ['', '+380 50 000 0008'],
      ['+380 50 000 0019', '+380 50 000 0004'],
    ]);
    expect(recipients).toEqual({
      order: [
        { name: '+380 50 000 0017', phone: '+380 50 000 0017' },
        { name: '+380 50 000 0019', phone: '+380 50 000 0019' },
      ],
      daily: [
        { name: '+380 50 000 0004', phone: '+380 50 000 0004' },
        { name: '+380 50 000 0008', phone: '+380 50 000 0008' },
      ],
    });
  });

  it('reads recipient names from the unnamed column to the left of each phone column', () => {
    const recipients = parseRecipients([
      ['', 'Наказ на чергування', '', 'Добовий наказ'],
      ['Синельн. черговий', '+380 50 000 0017', 'Артем', '+380 50 000 0004'],
      ['Мій', '+380 50 000 0019', 'Корнієнко О.', '+380 50 000 0008'],
      ['', '', 'Савчук', '+380 50 000 0035'],
      ['', '', 'Сидоренко', '+380 50 000 0011'],
      ['', '', 'Мій', '+380 50 000 0019'],
    ]);
    expect(recipients).toEqual({
      order: [
        { name: 'Синельн. черговий', phone: '+380 50 000 0017' },
        { name: 'Мій', phone: '+380 50 000 0019' },
      ],
      daily: [
        { name: 'Артем', phone: '+380 50 000 0004' },
        { name: 'Корнієнко О.', phone: '+380 50 000 0008' },
        { name: 'Савчук', phone: '+380 50 000 0035' },
        { name: 'Сидоренко', phone: '+380 50 000 0011' },
        { name: 'Мій', phone: '+380 50 000 0019' },
      ],
    });
  });

  it('falls back to the ООС full name by phone when the recipient name is empty', () => {
    const staff = [
      {
        position: '',
        rank: 'Старший солдат',
        fullName: 'ШЕВЧЕНКО Артем Миколайович',
        phone: '0500000004',
        flags: { dutyDriver: false, reception: false, gk: false, oberih: false },
      },
    ];
    const recipients = parseRecipients(
      [
        ['', 'Наказ на чергування', '', 'Добовий наказ'],
        ['', '+380 50 000 0019', 'Артем', '+380 50 000 0004'],
        ['', '', '', '+380 50 000 0004'],
      ],
      staff,
    );
    expect(recipients.order).toEqual([
      { name: '+380 50 000 0019', phone: '+380 50 000 0019' },
    ]);
    expect(recipients.daily).toEqual([
      { name: 'Артем', phone: '+380 50 000 0004' },
    ]);

    const fallback = parseRecipients(
      [
        ['Наказ на чергування', 'Добовий наказ'],
        ['+380 50 000 0017', '+380 50 000 0004'],
      ],
      staff,
    );
    expect(fallback.daily).toEqual([
      { name: 'ШЕВЧЕНКО Артем Миколайович', phone: '+380 50 000 0004' },
    ]);
  });

  it('supports explicit name headers next to phone columns', () => {
    const recipients = parseRecipients([
      ['Наказ на чергування', 'ПІБ для наказу', 'Добовий наказ', 'ПІБ для добового'],
      ['+380 50 000 0017', 'Синельн. черговий', '+380 50 000 0004', 'Артем'],
    ]);
    expect(recipients.order).toEqual([
      { name: 'Синельн. черговий', phone: '+380 50 000 0017' },
    ]);
    expect(recipients.daily).toEqual([{ name: 'Артем', phone: '+380 50 000 0004' }]);
  });

  it('parses schedule rows with human-readable values and dates', () => {
    const rows = parseScheduleRows([
      scheduleHeaders(),
      ['28.12.2026', 'ІВАНЕНКО Дмитро Геннадійович', 'САВЧУК Дмитро Миколайович', '', 'ДЕМЧЕНКО Олег Павлович', '', '', 'НОСЕНКО Олександр Костянтинович', 'КУЗЬМЕНКО Юрій Миколайович', '', 'Renault Duster — № 7747 Б4', '996940', '', '', '', '', ''],
      [46384, 'ІВАНЕНКО Дмитро Геннадійович', 'САВЧУК Дмитро Миколайович', '', 'ДЕМЧЕНКО Олег Павлович', '', '', 'НОСЕНКО Олександр Костянтинович', 'КУЗЬМЕНКО Юрій Миколайович', '', 'Renault Duster — № 7747 Б4', '996940', '', '', '', '', ''],
      ['', 'ІВАНЕНКО Дмитро Геннадійович'],
      ['29.12.2026', '9', '24'],
    ]);
    expect(rows).toHaveLength(3);
    expect(rows[0].date).toBe('2026-12-28');
    expect(rows[0].dutyGk).toBe('ІВАНЕНКО Дмитро Геннадійович');
    expect(rows[0].vehicle).toBe('Renault Duster — № 7747 Б4');
    expect(rows[0].bodyCamera).toBe('996940');
    expect(rows[0].assistant2).toBe('');
    expect(rows[1].date).toBe('2026-12-28');
    expect(rows[2]).toMatchObject({ date: '2026-12-29', dutyGk: '9', oberih: '24' });
  });
});
