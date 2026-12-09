type StaffNumber = { id: string; staffNo?: string };

const staffNumberCollator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

export function compareStaffNumbers(left: string, right: string) {
  return staffNumberCollator.compare(left.trim(), right.trim());
}

export function staffNumberRangeError(from: string, to: string, required = false) {
  if (!from || !to) return required || from || to ? 'Choose both From Staff No and To Staff No.' : null;
  return compareStaffNumbers(from, to) > 0 ? 'To Staff No must be on or after From Staff No.' : null;
}

export function staffNumberInRange(value: string, from: string, to: string) {
  return compareStaffNumbers(from, value) <= 0 && compareStaffNumbers(value, to) <= 0;
}

export function sortByStaffNumber<T extends StaffNumber>(staff: readonly T[]): T[] {
  return [...staff].sort((left, right) =>
    compareStaffNumbers(left.staffNo?.trim() || left.id, right.staffNo?.trim() || right.id)
    || staffNumberCollator.compare(left.id, right.id));
}
