// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { formWith, sampleForm20261206, testReference } from '../test/fixtures';
import { buildMobilMessage, buildNasheMessage, receptionSuffix } from './messages';

const input = (overrides = {}) => ({
  dateIso: '2026-12-06',
  form: { ...sampleForm20261206, ...overrides },
  reference: testReference,
});

describe('Мобіл message', () => {
  it('renders the 06.12.2026 sample with phones and group block', () => {
    expect(buildMobilMessage(input())).toBe(
      [
        '_*3 відділ на 06.12.2026*_',
        '*Черговий ГК* головний сержант ІВАНЕНКО Максим Ігорович 0500000001',
        '*Оберіг* солдат СИДОРЕНКО Дмитро Володимирович 0500000011',
        '*Група оповіщення*',
        '*Старший групи* сержант КИРИЛЕНКО Валерій Олегович 0500000028',
        'Водій молодший сержант СОРОКА Станіслав Олександрович',
        'старший солдат БОНДАРЧУК Микола Миколайович',
        'Бодікамера - № 996461',
        'Ресепшн: КРАВЧУК Д.О.',
      ].join('\n'),
    );
  });

  it('adds the second assistant, block post and equipment lines', () => {
    const text = buildMobilMessage(
      input({
        assistant2: 'КОСТЕНКО Ілля Вікторович',
        bpSenior: 'КИРИЛЕНКО Валерій Олегович',
        bp1: 'ДЕМЧЕНКО Олег Павлович',
        bp2: 'МОРОЗЕНКО Олег Іваненкоич',
        vehicle: 'Fiat Qubo — AE 4043 KH',
        reception: '',
      }),
    );
    expect(text.split('\n')).toEqual([
      '_*3 відділ на 06.12.2026*_',
      '*Черговий ГК* головний сержант ІВАНЕНКО Максим Ігорович 0500000001',
      '*Оберіг* солдат СИДОРЕНКО Дмитро Володимирович 0500000011',
      '*Група оповіщення*',
      '*Старший групи* сержант КИРИЛЕНКО Валерій Олегович 0500000028',
      'Водій молодший сержант СОРОКА Станіслав Олександрович',
      'старший солдат БОНДАРЧУК Микола Миколайович',
      'солдат КОСТЕНКО Ілля Вікторович',
      '*Блок пост*',
      '*Старший БП* сержант КИРИЛЕНКО Валерій Олегович 0500000028',
      'солдат ДЕМЧЕНКО Олег Павлович',
      'солдат МОРОЗЕНКО Олег Іваненкоич',
      'Автомобіль - Fiat Qubo — AE 4043 KH',
      'Бодікамера - № 996461',
    ]);
    expect(text).not.toContain('Ресепшн:');
  });

  it('omits the block post when no block-post field is filled', () => {
    expect(buildMobilMessage(input())).not.toContain('Блок пост');
  });

  it('omits the phone when a person has no phone and leaves no trailing spaces', () => {
    const text = buildMobilMessage(
      input({ dutyGk: 'ШЕВЧУК Андрій Володимирович', reception: '' }),
    );
    const lines = text.split('\n');
    expect(lines[1]).toBe('*Черговий ГК* капітан ШЕВЧУК Андрій Володимирович');
    for (const line of lines) expect(line).toBe(line.trimEnd());
  });

  it('shows unknown names as typed without rank or phone', () => {
    const text = buildMobilMessage(
      input({ dutyGk: 'Невідомий Іван Іваненкоич', reception: '' }),
    );
    expect(text.split('\n')[1]).toBe('*Черговий ГК* Невідомий Іван Іваненкоич');
  });
});

describe('Наше message', () => {
  it('renders the 06.12.2026 sample with short names and Ресепшн suffix', () => {
    expect(buildNasheMessage(input())).toBe(
      [
        '_*Добовий наряд* _*06.12.2026*_',
        '  *Черговий ГК* головний сержант ІВАНЕНКО Максим Ігорович',
        '  *Оберіг* солдат СИДОРЕНКО Дмитро Володимирович 0500000011',
        '  *Група оповіщення Дніпро*',
        '  *БОДІКАМЕРА* 996461',
        'КИРИЛЕНКО В.О. СОРОКА С.О. БОНДАРЧУК М.М.',
        '  *Черговий ЗКП*',
        '  КУЗЬМЕНКО Ю.М.',
        'Ресепшн: КРАВЧУК Д.О.',
      ].join('\n'),
    );
  });

  it('adds second assistant short name and block post short names before ЗКП', () => {
    const text = buildNasheMessage(
      input({
        assistant2: 'КОСТЕНКО Ілля Вікторович',
        bpSenior: 'КИРИЛЕНКО Валерій Олегович',
        bp1: 'ДЕМЧЕНКО Олег Павлович',
        bp2: 'МОРОЗЕНКО Олег Іваненкоич',
      }),
    );
    expect(text.split('\n')).toEqual([
      '_*Добовий наряд* _*06.12.2026*_',
      '  *Черговий ГК* головний сержант ІВАНЕНКО Максим Ігорович',
      '  *Оберіг* солдат СИДОРЕНКО Дмитро Володимирович 0500000011',
      '  *Група оповіщення Дніпро*',
      '  *БОДІКАМЕРА* 996461',
      'КИРИЛЕНКО В.О. СОРОКА С.О. БОНДАРЧУК М.М. КОСТЕНКО І.В.',
      '  *Блок пост*',
      '  КИРИЛЕНКО В.О. ДЕМЧЕНКО О.П. МОРОЗЕНКО О.І.',
      '  *Черговий ЗКП*',
      '  КУЗЬМЕНКО Ю.М.',
      'Ресепшн: КРАВЧУК Д.О.',
    ]);
  });

  it('contains no block post or Ресепшн lines when both are empty', () => {
    const text = buildNasheMessage(input({ reception: '', bpSenior: '', bp1: 'КОСТЕНКО Ілля Вікторович' }));
    expect(text).not.toContain('Ресепшн:');
    expect(text).toContain('  *Блок пост*');
    const noBp = buildNasheMessage(input({ reception: '' }));
    expect(noBp).not.toContain('*Блок пост*');
  });

  it('omits the Ресепшн suffix helper when reception is empty', () => {
    expect(receptionSuffix({ dateIso: '2026-12-06', form: formWith({}), reference: testReference })).toBe('');
  });
});
