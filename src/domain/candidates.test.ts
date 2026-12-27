// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { testReference } from '../test/fixtures';
import { getOptionsForField, getStaffCandidates, isCivilianStaff } from './candidates';

describe('candidate lists', () => {
  it('uses role flags for restricted roles', () => {
    const gk = getStaffCandidates(testReference, 'dutyGk').map((m) => m.fullName);
    expect(gk).toContain('ЛЕВЧЕНКО Максиміліан Анатолійович');
    expect(gk).not.toContain('КОВАЛЕНКО Геннадій Іваненкоич');

    const oberih = getStaffCandidates(testReference, 'oberih').map((m) => m.fullName);
    expect(oberih).toEqual([
      'СИДОРЕНКО Дмитро Володимирович',
      'КОРНІЄНКО Олег Михайлович',
      'САВЧУК Дмитро Миколайович',
    ]);

    const drivers = getStaffCandidates(testReference, 'dutyDriver').map((m) => m.fullName);
    expect(drivers).toEqual([
      'КУЗЬМЕНКО Юрій Миколайович',
      'НОСЕНКО Олександр Костянтинович',
      'ЛИТВИНЕНКО Микола Юрійович',
    ]);

    const reception = getStaffCandidates(testReference, 'reception').map((m) => m.fullName);
    expect(reception).toContain('КРАВЕЦЬ Анастасія Володимирівна');
    expect(reception).toContain("КРАВЧУК Дар'я Олександрівна");
  });

  it('excludes civilian staff from general roles including ЗКП and block post', () => {
    const civilians = testReference.staff.filter(isCivilianStaff).map((m) => m.fullName);
    expect(civilians).toContain('КРАВЕЦЬ Анастасія Володимирівна');
    for (const field of [
      'zkp',
      'groupSenior',
      'driver',
      'assistant',
      'assistant2',
      'bpSenior',
      'bp1',
      'bp2',
      'bp3',
      'bp4',
    ] as const) {
      const candidates = getStaffCandidates(testReference, field).map((m) => m.fullName);
      expect(candidates.length).toBe(testReference.staff.length - civilians.length);
      for (const civilian of civilians) expect(candidates).not.toContain(civilian);
      expect(candidates).toContain('ЛЕВЧЕНКО Максиміліан Анатолійович');
    }
  });

  it('exposes vehicles and cameras as field options', () => {
    expect(getOptionsForField(testReference, 'vehicle')).toEqual(testReference.vehicles);
    expect(getOptionsForField(testReference, 'bodyCamera')).toEqual(testReference.cameras);
    expect(getOptionsForField(testReference, 'dutyGk')[0]).toBe('ЛЕВЧЕНКО Максиміліан Анатолійович');
  });
});
