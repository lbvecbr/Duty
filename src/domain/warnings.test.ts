// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { rowWith, testReference } from '../test/fixtures';
import { evaluateWarnings, warningsByField } from './warnings';
import { formWith } from '../test/fixtures';
import { emptyForm } from './types';

describe('warning evaluation', () => {
  it('flags duplicate people in several roles on the same day on every affected field', () => {
    const form = formWith({
      dutyGk: 'ІВАНЕНКО Максим Ігорович',
      driver: 'іваненко  максим ігорович',
      assistant: 'ДЕМЧЕНКО Олег Павлович',
    });
    const warnings = evaluateWarnings('2026-12-28', form, [], testReference);
    const duplicates = warnings.filter((w) => w.rule === 'duplicate');
    expect(duplicates.map((w) => w.field).sort()).toEqual(['driver', 'dutyGk']);
    expect(duplicates[0].message).toContain('Дублікат');
    const grouped = warningsByField(warnings);
    expect(grouped.dutyGk).toHaveLength(1);
    expect(grouped.driver).toHaveLength(1);
    expect(grouped.assistant).toBeUndefined();
  });

  it("flags yesterday's camera", () => {
    const rows = [rowWith('2026-12-27', { bodyCamera: '996461' })];
    const warnings = evaluateWarnings('2026-12-28', formWith({ bodyCamera: '996461' }), rows, testReference);
    expect(warnings.filter((w) => w.rule === 'cameraYesterday')).toHaveLength(1);
    expect(warnings[0].field).toBe('bodyCamera');

    const different = evaluateWarnings('2026-12-28', formWith({ bodyCamera: '996462' }), rows, testReference);
    expect(different.filter((w) => w.rule === 'cameraYesterday')).toHaveLength(0);
  });

  it('does not warn about camera or driver when the previous day row is missing', () => {
    const form = formWith({
      bodyCamera: '996461',
      dutyDriver: 'КУЗЬМЕНКО Юрій Миколайович',
    });
    const warnings = evaluateWarnings('2026-12-28', form, [], testReference);
    expect(warnings.filter((w) => w.rule === 'cameraYesterday' || w.rule === 'driverYesterday')).toHaveLength(0);
  });

  it("flags yesterday's duty driver", () => {
    const rows = [rowWith('2026-12-27', { dutyDriver: 'КУЗЬМЕНКО Юрій Миколайович' })];
    const warnings = evaluateWarnings(
      '2026-12-28',
      formWith({ dutyDriver: 'кузьменко юрій миколайович' }),
      rows,
      testReference,
    );
    expect(warnings.filter((w) => w.rule === 'driverYesterday')).toHaveLength(1);
    expect(warnings.find((w) => w.rule === 'driverYesterday')?.field).toBe('dutyDriver');
  });

  it('flags Оберіг on the fourth consecutive day', () => {
    const rows = [
      rowWith('2026-12-25', { oberih: 'СИДОРЕНКО Дмитро Володимирович' }),
      rowWith('2026-12-26', { oberih: 'СИДОРЕНКО Дмитро Володимирович' }),
      rowWith('2026-12-27', { oberih: 'СИДОРЕНКО Дмитро Володимирович' }),
    ];
    const fourth = evaluateWarnings(
      '2026-12-28',
      formWith({ oberih: 'СИДОРЕНКО Дмитро Володимирович' }),
      rows,
      testReference,
    );
    expect(fourth.filter((w) => w.rule === 'oberih4')).toHaveLength(1);
    expect(fourth.find((w) => w.rule === 'oberih4')?.field).toBe('oberih');

    const third = evaluateWarnings(
      '2026-12-27',
      formWith({ oberih: 'СИДОРЕНКО Дмитро Володимирович' }),
      rows,
      testReference,
    );
    expect(third.filter((w) => w.rule === 'oberih4')).toHaveLength(0);

    const gap = evaluateWarnings(
      '2026-12-28',
      formWith({ oberih: 'СИДОРЕНКО Дмитро Володимирович' }),
      [rows[0], rows[2]],
      testReference,
    );
    expect(gap.filter((w) => w.rule === 'oberih4')).toHaveLength(0);
  });

  it('warns about unresolved names and legacy numeric IDs', () => {
    const warnings = evaluateWarnings(
      '2026-12-28',
      formWith({ dutyGk: '9', assistant: 'НЕВІДОМИЙ Іван Іваненкоич' }),
      [],
      testReference,
    );
    const unresolved = warnings.filter((w) => w.rule === 'unresolved');
    expect(unresolved.map((w) => w.field).sort()).toEqual(['assistant', 'dutyGk']);
    expect(unresolved[0].message).toContain('не знайдено в довіднику ООС');
  });

  it('returns no warnings for a clean distinct day', () => {
    expect(evaluateWarnings('2026-12-28', emptyForm(), [], testReference)).toEqual([]);
  });
});
