import { initialEmployeeRaces, initialEmployeeReligions, type EmployeeOption } from './data';
import type { EmployeeCodeCatalog, EmployeeCodeRecord } from './employeeCodeSetup';
import { readEmployeeRecordDate, type EmployeeRecordDates } from './lib/employee-record-date';

export const employeeCodeSampleVersion = 1;

type SampleRow = readonly [code: string, name: string, created: string, updated?: string, courseOutline?: string];

// These sample timestamps are local to the legacy system in Yangon.
const sampleRows: Partial<Record<EmployeeCodeCatalog, readonly SampleRow[]>> = {
  level: [
    ['E5-Manager', 'E5', '2025-10-16T16:52:50'],
    ['T2-Technical Expert', 'T2', '2023-08-11T09:47:34', '2023-08-11T09:59:30'],
    ['T1-Technical Expert', 'T1', '2023-08-11T09:47:24', '2023-08-11T09:59:40'],
    ['E4-Sr.Assistant Mana', 'E4', '2023-08-11T09:46:12', '2023-08-11T09:59:50'],
    ['E3-Assistant Manager', 'E3', '2023-08-11T09:45:58', '2023-08-11T10:00:00'],
    ['E2-Assistant Manager', 'E2', '2023-08-11T09:45:49', '2023-08-11T10:00:12'],
    ['E1-Assistant Manager', 'E1', '2023-08-11T09:45:40', '2023-08-11T10:00:21'],
    ['S11-Section Leader /', 'S11', '2023-08-11T09:45:25', '2023-08-11T10:00:37'],
    ['S10-Section Leader/T', 'S10', '2023-08-11T09:45:14', '2023-08-11T10:00:47'],
    ['S9-Sr.Associate', 'S9', '2023-08-11T09:44:52', '2023-08-11T10:00:58'],
  ],
  country: [
    ['Japan', 'Japan', '2019-02-08T10:54:04', '2019-02-28T11:58:29'],
    ['Myanmar', 'Myanmar', '2018-10-19T15:14:19'],
  ],
  religion: [
    ['Nepal', 'Nepal', '2024-09-27T09:52:14'],
    ['Others', 'Others', '2019-02-28T12:00:26'],
    ['Muslin', 'Muslin', '2018-09-17T13:56:48'],
    ['Christian', 'Christian', '2018-03-20T11:07:38'],
    ['Buddhist', 'Buddhist', '2018-03-20T11:07:32'],
  ],
  race: [
    ['011', 'Nepal', '2024-09-27T09:54:42'],
    ['010', 'Shan+Rakhine', '2019-10-02T15:37:35'],
    ['Japanese', 'Japanese', '2019-02-28T11:59:02'],
    ['009', 'Muslim', '2018-09-17T13:54:40'],
    ['008', 'Hindu', '2018-09-17T13:52:00'],
    ['007', 'Kayin', '2018-09-17T13:51:45'],
    ['006', 'Christian', '2018-09-17T13:51:34'],
    ['005', 'Rakhine', '2018-09-17T13:51:08'],
    ['004', 'Chinese+ Burma', '2018-09-17T13:50:54'],
    ['003', 'Shan + Myanmar', '2018-09-17T13:50:42'],
  ],
  nationality: [
    ['Japan', 'Japan', '2019-02-28T12:02:01'],
    ['Myanmar', 'Myanmar', '2018-03-20T11:06:37'],
  ],
  occupation: [
    ['062', 'Mailitarily', '2018-09-18T10:00:39'],
    ['061', 'Personnel', '2018-09-17T17:29:59'],
    ['060', 'Employee', '2018-09-17T17:29:36'],
    ['059', 'Selling', '2018-09-17T17:29:25'],
    ['058', 'Construction Worker', '2018-09-17T17:29:10'],
    ['057', 'Law Staff', '2018-09-17T17:29:00'],
    ['056', 'Education Service', '2018-09-17T17:28:56'],
    ['055', 'Independent', '2018-09-17T17:28:32'],
    ['054', 'Staff', '2018-09-17T17:28:21'],
    ['053', 'Business Center Manager at MYTEL Telecome', '2018-09-17T17:28:08'],
  ],
  education: [
    ['BC.Sc (Hons:)', 'BC.Sc (Hons:)', '2019-03-26T13:38:11'],
    ['MBA', 'MBA', '2019-03-26T13:19:29'],
    ['B.Tech', 'B.Tech', '2019-03-06T12:39:41'],
    ['3rd year', '3rd year', '2019-03-04T17:04:48'],
    ['B.E', 'B.E', '2019-03-04T17:02:46'],
    ['M.E', 'M.E', '2019-03-04T16:54:41'],
    ['A.G.T.I', 'A.G.T.I', '2019-03-04T16:26:56'],
    ['B.A', 'B.A', '2019-03-04T16:24:30'],
    ['B.E(Civil)', 'B.E(Civil)', '2019-03-04T15:23:47'],
    ['Master', 'Master', '2019-02-08T10:49:27'],
  ],
  subject: [
    ['B.Com', 'B.Com', '2019-03-26T14:12:11'],
    ['Industrial Chemistry', 'Industrial Chemistry', '2019-03-26T14:08:19'],
    ['Computer Science', 'Computer Science', '2019-03-26T13:39:46'],
    ['History', 'History', '2019-03-26T13:26:24'],
  ],
  course: [
    ['Business Manner Trai', 'Business Manner Training', '2021-04-27T16:33:46', undefined, 'Business Manner Training'],
    ['HR Diploma', 'HR Diploma', '2018-09-27T16:52:20', '2018-09-27T16:53:05'],
    ['Japanese Language', 'Japanese Language', '2018-09-27T16:52:00', '2018-09-27T16:53:12'],
    ['English Language', 'English Language', '2018-09-27T16:50:57', '2018-09-27T16:53:19'],
  ],
  'training-type': [
    ['Internal', 'Internal', '2026-10-01T09:00:00'],
    ['External', 'External', '2026-10-01T09:00:00'],
    ['IN-PROGRESS', 'In Progress', '2026-12-07T09:00:00'],
  ],
  'award-type': [
    ['Right On Time', 'Right On Time', '2017-08-07T14:59:05'],
  ],
  'termination-type': [
    ['003', 'Resignation', '2014-11-11T15:11:40', '2018-09-17T13:33:54'],
    ['002', 'Dismiss', '2013-02-11T13:34:10', '2018-09-17T13:33:46'],
    ['001', 'Terminate', '2013-02-11T13:34:00', '2018-09-17T13:33:50'],
  ],
  'property-type': [
    ['P005', 'Personal Protective Equipments', '2018-10-03T10:29:26'],
    ['P004', 'Uniform', '2018-10-03T10:27:30'],
    ['P003', 'Phone', '2017-05-25T03:06:36'],
    ['P002', 'Laptop', '2017-05-25T02:28:31'],
  ],
  'card-type': [
    ['TempNo', 'Temporary Card No', '2017-05-23T06:13:14', '2018-04-28T19:44:42'],
    ['Passport', 'Passport Card', '2013-01-30T11:09:44', '2013-02-14T09:45:50'],
    ['NRC', 'National Identity Card', '2013-01-30T10:40:51', '2013-03-28T17:26:01'],
  ],
  bank: [
    ['CB Bank', 'CB Bank', '2022-04-19T09:54:46'],
    ['KBZ Bank', 'KBZ Bank', '2018-05-22T10:01:48', '2018-09-17T13:34:16'],
  ],
  'bank-account-type': [
    ['Saving', 'Saving', '2017-08-02T13:37:33'],
    ['MPU', 'MPU', '2017-08-02T13:37:26'],
  ],
  'bank-branches': [
    ['Thilawa', 'Thilawa', '2018-03-20T16:06:04', '2018-09-17T13:34:36'],
  ],
  'fare-type': [
    ['JOB', 'JOB', '2017-08-10T10:11:55'],
  ],
  'other-qualification': [
    ['LCCI', 'LCCI', '2018-06-05T16:29:53'],
  ],
};

const toIso = (local: string) => new Date(`${local}+06:30`).toISOString();

export function employeeCodeSamples(catalog: EmployeeCodeCatalog): EmployeeCodeRecord[] {
  return (sampleRows[catalog] ?? []).map(([code, name, created, updated, courseOutline]) => ({
    id: `sample:${catalog}:${code}`,
    code,
    name,
    createdAt: toIso(created),
    updatedAt: updated ? toIso(updated) : undefined,
    courseOutline,
  }));
}

const demoCreatedAt = toIso('2026-10-01T09:00:00');
const demoUpdatedAt = toIso('2026-11-16T14:00:00');
const courseOutlines: Readonly<Record<string, string>> = {
  'HR Diploma': 'Recruitment, payroll and employee relations',
  'Japanese Language': 'Japanese reading, writing and conversation',
  'English Language': 'Workplace speaking, writing and listening',
};

function withDemoDates<T extends EmployeeRecordDates>(record: T, sample?: EmployeeRecordDates): T {
  const createdAt = readEmployeeRecordDate(record.createdAt) ?? sample?.createdAt ?? demoCreatedAt;
  const fallbackUpdate = Date.parse(createdAt) > Date.parse(demoUpdatedAt) ? createdAt : demoUpdatedAt;
  return {
    ...record,
    createdAt,
    updatedAt: readEmployeeRecordDate(record.updatedAt) ?? sample?.updatedAt ?? fallbackUpdate,
  };
}

export function fillDemoCatalogDetails(catalog: EmployeeCodeCatalog, records: EmployeeCodeRecord[]): EmployeeCodeRecord[] {
  if (catalog === 'position') return records;
  const samples = new Map(employeeCodeSamples(catalog).map(sample => [sample.id, sample]));
  return records.map(record => {
    const sample = samples.get(record.id);
    if (!sample) return record;
    const enriched = withDemoDates(record, sample);
    // Preserve an outline cleared in a saved edit, including on a legacy sample row.
    if (catalog !== 'course' || record.courseOutline !== undefined || record.updatedAt !== sample.updatedAt
      || record.code !== sample.code || record.name !== sample.name) return enriched;
    return { ...enriched, courseOutline: sample.courseOutline ?? courseOutlines[sample.code] };
  });
}

const optionCodeKey = (code: string) => code.normalize('NFC').trim().toLowerCase();

export function fillDemoOptionDetails(catalog: 'race' | 'religion', records: EmployeeOption[]): EmployeeOption[] {
  const samples = new Map(employeeCodeSamples(catalog).map(sample => [sample.id, sample]));
  const defaults = catalog === 'race' ? initialEmployeeRaces : initialEmployeeReligions;
  const codePrefix = catalog === 'race' ? 'RACE' : 'REL';
  const base = new Map(defaults.map((option, index) => [option.id, {
    name: option.name,
    code: `${codePrefix}-${String(index + 1).padStart(2, '0')}`,
  }]));
  const usedCodes = new Set(records.flatMap(record => record.code ? [optionCodeKey(record.code)] : []));
  return records.map(record => {
    const sample = samples.get(record.id);
    if (sample) return withDemoDates(record, sample);
    const original = base.get(record.id);
    if (!original || record.name !== original.name) return record;
    const dated = withDemoDates(record);
    if (dated.code?.trim()) return dated;
    let code = original.code;
    for (let suffix = 2; usedCodes.has(optionCodeKey(code)); suffix++) {
      code = `${original.code}-${suffix}`;
    }
    usedCodes.add(optionCodeKey(code));
    return { ...dated, code };
  });
}
