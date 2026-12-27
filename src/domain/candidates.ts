import { normalizeHeader } from './sheetParsers';
import type {
  FormFieldKey,
  ReferenceData,
  StaffFieldKey,
  StaffFlags,
  StaffMember,
} from './types';

export const RESTRICTED_ROLE_FLAGS: Partial<Record<StaffFieldKey, keyof StaffFlags>> = {
  dutyGk: 'gk',
  oberih: 'oberih',
  dutyDriver: 'dutyDriver',
  reception: 'reception',
};

export function isCivilianStaff(member: StaffMember): boolean {
  return normalizeHeader(member.rank) === 'службовець';
}

/** Eligible staff for a role, derived from the reference tab flags. */
export function getStaffCandidates(
  reference: Pick<ReferenceData, 'staff'>,
  field: StaffFieldKey,
): StaffMember[] {
  const flag = RESTRICTED_ROLE_FLAGS[field];
  if (flag) return reference.staff.filter((member) => member.flags[flag]);
  return reference.staff.filter((member) => !isCivilianStaff(member));
}

/** Dropdown option values for any form field. */
export function getOptionsForField(
  reference: ReferenceData,
  field: FormFieldKey,
): string[] {
  if (field === 'vehicle') return [...reference.vehicles];
  if (field === 'bodyCamera') return [...reference.cameras];
  const names: string[] = [];
  const seen = new Set<string>();
  for (const member of getStaffCandidates(reference, field)) {
    if (seen.has(member.fullName)) continue;
    seen.add(member.fullName);
    names.push(member.fullName);
  }
  return names;
}

export function isRestrictedRole(field: StaffFieldKey): boolean {
  return Boolean(RESTRICTED_ROLE_FLAGS[field]);
}
