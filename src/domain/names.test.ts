// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { testReference } from '../test/fixtures';
import {
  findStaff,
  formatDailyOrderPerson,
  formatMessagePerson,
  formatOrderPositionByValue,
  formatOrderPositionPerson,
  normalizeName,
  positionForOrder,
  shortNameByValue,
  toShortName,
} from './names';

const THIRD = 'третього відділу Тестового РТЦК та СП';

describe('name formatters', () => {
  it('builds short names with initials and handles apostrophes', () => {
    expect(toShortName("КРАВЧУК Дар'я Олександрівна")).toBe('КРАВЧУК Д.О.');
    expect(toShortName('КИРИЛЕНКО Валерій Олегович')).toBe('КИРИЛЕНКО В.О.');
    expect(toShortName('ДЕМЧЕНКО Олег Павлович')).toBe('ДЕМЧЕНКО О.П.');
    expect(shortNameByValue('крен', testReference)).toBe('крен');
  });

  it('matches staff case-insensitively with collapsed spaces and apostrophes', () => {
    expect(normalizeName('  КРАВЧУК  Дар’я   Олександрівна ')).toBe("кравчук дар'я олександрівна");
    expect(findStaff(testReference, 'іваненко  максим ігорович')?.fullName).toBe(
      'ІВАНЕНКО Максим Ігорович',
    );
  });

  it('formats message person with rank and optional phone', () => {
    expect(
      formatMessagePerson('ІВАНЕНКО Максим Ігорович', testReference, { withPhone: true }),
    ).toBe('головний сержант ІВАНЕНКО Максим Ігорович 0500000001');
    expect(formatMessagePerson('ШЕВЧУК Андрій Володимирович', testReference, { withPhone: true })).toBe(
      'капітан ШЕВЧУК Андрій Володимирович',
    );
    expect(formatMessagePerson('Невідомий Іван Іваненкоич', testReference, { withPhone: true })).toBe(
      'Невідомий Іван Іваненкоич',
    );
  });

  it('formats Добовий order persons as rank + first name + SURNAME', () => {
    expect(formatDailyOrderPerson('ЛИТВИНЕНКО Микола Юрійович', testReference)).toBe(
      'старший солдат Микола ЛИТВИНЕНКО',
    );
    expect(formatDailyOrderPerson('ДЕМЧЕНКО Олег Павлович', testReference)).toBe(
      'солдат Олег ДЕМЧЕНКО',
    );
    expect(formatDailyOrderPerson('МОРОЗЕНКО Олег Іваненкоич', testReference)).toBe(
      'солдат Олег МОРОЗЕНКО',
    );
  });

  it('derives the lower-case order position wording', () => {
    expect(positionForOrder(`Водій ${THIRD}`)).toBe('водій відділу');
    expect(positionForOrder(`Водій групи забезпечення заходів цивільно-військового співробітництва ${THIRD}`)).toBe(
      'водій групи забезпечення заходів цивільно-військового співробітництва',
    );
    expect(positionForOrder(`Оператор відділення обліку мобілізаційної роботи ${THIRD}`)).toBe(
      'оператор відділення обліку мобілізаційної роботи',
    );
    expect(positionForOrder(`Офіцер ${THIRD}`)).toBe('офіцер');
  });

  it('formats Наказ position lines like the samples', () => {
    expect(formatOrderPositionByValue('НОСЕНКО Олександр Костянтинович', testReference)).toBe(
      'водій групи забезпечення заходів цивільно-військового співробітництва солдат НОСЕНКО Олександр Костянтинович',
    );
    expect(formatOrderPositionByValue('САВЧУК Дмитро Миколайович', testReference)).toBe(
      'оператор відділення обліку мобілізаційної роботи солдат САВЧУК Дмитро Миколайович',
    );
    expect(formatOrderPositionByValue('КУЗЬМЕНКО Юрій Миколайович', testReference)).toBe(
      'водій відділу старший солдат КУЗЬМЕНКО Юрій Миколайович',
    );
    const spaskyi = testReference.staff.find((m) => m.fullName.startsWith('САВЧЕНКО'))!;
    expect(formatOrderPositionPerson(spaskyi)).toBe(
      'старший інструктор головний сержант САВЧЕНКО Геннадій Володимирович',
    );
  });
});
