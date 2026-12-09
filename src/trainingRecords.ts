import { isCalendarDate, trainingStatuses, type TrainingRecord } from './data';
import { employeeCodeKey, type EmployeeCodeRecord } from './employeeCodeSetup';
import type { EmployeeRecordDates } from './lib/employee-record-date';

export type TrainingDraft = Omit<TrainingRecord, 'id' | keyof EmployeeRecordDates>;
export const trainingImportLimit = 1_000;

export function trainingRecordKey(record: TrainingDraft) {
  return JSON.stringify([record.employeeId, record.course.trim().toLowerCase(), employeeCodeKey(record.trainingType), record.date ?? '']);
}

export function validateTrainingRecord(record: TrainingDraft, trainingTypes: readonly Pick<EmployeeCodeRecord, 'name'>[]) {
  if (!record.course.trim()) return 'Enter a course name.';
  if (!trainingTypes.some(({ name }) => name === record.trainingType)) return 'Select a training type from Code Setup.';
  if (!trainingStatuses.includes(record.status)) return 'Select a training status.';
  if (record.date && !isCalendarDate(record.date)) return 'Enter a valid training date.';
  if (record.hours !== undefined && (!Number.isFinite(record.hours) || record.hours < 0)) return 'Enter a nonnegative number of training hours.';
  return null;
}
