import { useState, type FormEvent } from 'react';
import { demoAttendancePunchDate, demoDayEndDate } from '../attendanceDemoSamples';
import { allAttendanceDepartments, dayEndStatuses, inAttendanceDayEndScope,
  type AttendanceDayEndRecord, type AttendanceDayEndReview } from '../attendanceDayEnd';
import { classifyAttendanceDayEndResult, dayEndResultCategories, type DayEndResultCategory } from '../attendanceDayEndResults';
import { displayAttendancePunch, getAttendanceRecords } from '../attendanceRecords';
import { attendanceDayKey, validAttendanceWindow, type AttendanceDateWindow } from '../attendanceSetup';
import { Badge, EmptyState, Modal } from '../components/ui';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui/button';
import { DatePicker, TimePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { DEMO_DATE, formatDate } from '../data';
import { companyForDepartment } from '../organizationGroups';
import { useStore } from '../store';
import { ProfileFields } from './EmployeeProfileEditor';

const decisionOptions = [{ value: 'Approved', label: 'Approve' }, { value: 'Returned', label: 'Return for correction' }];
const statusOptions = [{ value: '', label: 'All statuses' }, ...dayEndStatuses.map(value => ({ value, label: value }))];
const dateFormat = { day: 'numeric', month: 'short', year: 'numeric' } as const;
const resultStaffColumns = ['Staff No', 'Staff Name'] as const;
type LoadedScope = { window: AttendanceDateWindow; department: string; companyId: string };
type ScheduledOffEntry = Pick<AttendanceDayEndRecord, 'id' | 'employeeId' | 'department' | 'date' | 'shift' | 'checkIn' | 'checkOut' | 'hours'>
  & { attendanceStatus: 'Off'; status: 'Scheduled off' };
type DayEndResult = { entry: AttendanceDayEndRecord | ScheduledOffEntry; category: DayEndResultCategory | null };

export function AttendanceDayEndPage({ approvals }: { approvals: boolean }) {
  const { organization, organizationGroups, employees, attendanceDayEndRecords, attendanceShifts, attendanceSetup,
    leaves, processAttendanceDayEnd } = useStore();
  const companies = organizationGroups.filter(group => group.kind === 'company');
  const [companyChoice, setCompanyChoice] = useState('');
  const companyId = (companies.find(company => company.id === companyChoice) ?? companies[0])?.id ?? '';
  const departments = new Set(organization.filter(unit => companyForDepartment(organizationGroups, unit)?.id === companyId)
    .map(unit => unit.name));
  const [department, setDepartment] = useState('');
  const [range, setRange] = useState(true);
  const [start, setStart] = useState(DEMO_DATE);
  const [end, setEnd] = useState(DEMO_DATE);
  const [loaded, setLoaded] = useState<LoadedScope | null>(null);
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [error, setError] = useState('');
  const [processedCount, setProcessedCount] = useState<number | null>(null);
  const people = new Map(employees.map(item => [item.id, item]));
  const activeScope = loaded?.companyId === companyId ? loaded : null;
  const scopedRows = activeScope ? attendanceDayEndRecords.filter(record => departments.has(record.department)
    && inAttendanceDayEndScope(record, activeScope.window, activeScope.department)) : [];
  const shifts = new Map(attendanceShifts.map(shift => [shift.id, shift]));
  const rules = new Map(attendanceSetup.rules.map(rule => [rule.shiftId, rule]));
  const results: DayEndResult[] = scopedRows.filter(entry => !status || entry.status === status).map(entry => ({
    entry,
    category: approvals ? null : classifyAttendanceDayEndResult({ ...entry, status: entry.attendanceStatus },
      shifts.get(entry.shiftId), rules.get(entry.shiftId)),
  }));
  if (activeScope && !approvals && !status) {
    const published = new Set(scopedRows.map(attendanceDayKey));
    for (const scheduled of getAttendanceRecords(employees, attendanceShifts)) {
      const employee = people.get(scheduled.employeeId);
      const id = `${scheduled.employeeId}:${scheduled.date}`;
      if (scheduled.status !== 'Off' || !employee || published.has(id) || !departments.has(employee.department)
        || (employee.joined && employee.joined > scheduled.date) || (employee.employmentEndedOn && employee.employmentEndedOn < scheduled.date)
        || !inAttendanceDayEndScope({ ...scheduled, department: employee.department }, activeScope.window, activeScope.department)) continue;
      results.push({ category: 'Off Staff', entry: { id, employeeId: employee.id, department: employee.department, date: scheduled.date,
        shift: scheduled.shift, checkIn: '', checkOut: '', hours: 0, attendanceStatus: 'Off', status: 'Scheduled off' } });
    }
  }
  const categoryCounts = new Map<DayEndResultCategory, number>();
  for (const row of results) {
    if (row.category) categoryCounts.set(row.category, (categoryCounts.get(row.category) ?? 0) + 1);
  }
  const categoryOptions = [{ value: '', label: `All categories (${results.length})` }, ...dayEndResultCategories.map(value => ({
    value, label: `${value} (${categoryCounts.get(value) ?? 0})`,
  }))];
  const rows = category && !approvals ? results.filter(result => result.category === category) : results;
  const categoryView = !approvals && Boolean(category);
  const tableColumns = categoryView
    ? category === 'Absent Staff' || category === 'Off Staff' ? resultStaffColumns
      : category === 'Leave Staff' ? [...resultStaffColumns, 'Leave Type'] as const
        : [...resultStaffColumns, 'Arrival Time', 'Departure Time'] as const
    : [...resultStaffColumns, 'Department', 'Date', 'Shift Code', approvals ? 'InTime' : 'Arrival Time',
      approvals ? 'Outtime' : 'Departure Time', 'Recorded hours', 'Attendance',
      ...(!approvals ? ['Result category'] as const : []), 'Status', 'Actions'] as const;
  const paging = usePagination(rows, JSON.stringify([loaded, status, category]), 10);
  const selected = attendanceDayEndRecords.find(record => record.id === selectedId);
  const title = approvals ? 'Attendance approvals' : 'Attendance Day End';
  const availableEntries = attendanceDayEndRecords.filter(record => departments.has(record.department));
  const sampleDate = approvals ? (availableEntries.find(record => record.date === demoDayEndDate) ?? availableEntries[0])?.date
    : employees.some(person => departments.has(person.department) && person.joined <= demoAttendancePunchDate) ? demoAttendancePunchDate : undefined;

  function resetPreview() {
    setLoaded(null);
    setCategory('');
    setSelectedId('');
    setError('');
    setProcessedCount(null);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const window = { startDate: start, endDate: range ? end : start };
    setProcessedCount(null);
    if (!companyId) return setError('Choose an available company.');
    if (department !== allAttendanceDepartments && !departments.has(department)) return setError('Choose an available department.');
    if (!approvals) {
      if (!window.startDate) return setError(range ? 'Choose a From Date.' : 'Choose an Attendance Date.');
      if (!window.endDate) return setError('Choose a To Date.');
      if (window.endDate < window.startDate) return setError('To Date must be on or after From Date.');
    }
    if (!validAttendanceWindow(window)) return setError('Choose a valid start and end date.');
    setLoaded({ window, department, companyId });
    paging.setPage(1);
    setError('');
    if (approvals) return;
    const result = processAttendanceDayEnd(window, department, companyId);
    if (typeof result === 'string') setError(result);
    else setProcessedCount(result);
  }

  function cancel() {
    resetPreview();
    if (approvals) {
      setCompanyChoice('');
      setDepartment('');
    }
    setStart(approvals ? DEMO_DATE : '');
    setEnd(approvals ? DEMO_DATE : '');
    setStatus('');
  }

  const boardQuery = loaded?.companyId === companyId && new URLSearchParams({ report: 'attendance-board', company: loaded.companyId, department: loaded.department,
    from: loaded.window.startDate, to: loaded.window.endDate });

  return <>
    <div className="page-heading"><h1 className="page-title">{title}</h1></div>
    <form className="panel grid gap-4 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3" aria-label={`${title} filters`} onSubmit={submit}
      noValidate={!approvals}>
      {sampleDate && <div className="sm:col-span-2 xl:col-span-3">
        <DemoFilterHint onApply={() => {
          setDepartment(allAttendanceDepartments);
          setStart(sampleDate);
          setEnd(sampleDate);
          setStatus('');
          resetPreview();
        }}>{formatDate(sampleDate, dateFormat)} · All departments</DemoFilterHint>
      </div>}
      {companies.length > 1 && <SearchableComboboxField id="day-end-company" label="Company" required value={companyId}
        options={companies.map(company => ({ value: company.id, label: company.description }))}
        onValueChange={value => { setCompanyChoice(value); setDepartment(''); resetPreview(); }} />}
      <SearchableComboboxField id="day-end-department" label="Department" required value={department}
        options={[{ value: allAttendanceDepartments, label: 'All departments' }, ...[...departments].map(value => ({ value, label: value }))]}
        onValueChange={value => { setDepartment(value); resetPreview(); }} />
      {!approvals && <fieldset className="min-w-0">
        <legend className="text-sm font-semibold text-ink">Day End By</legend>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2 text-sm text-ink">
          <label className="flex items-center gap-2"><input type="radio" name="day-end-period" className="accent-brand"
            checked={!range} onChange={() => { setRange(false); resetPreview(); }} />Date</label>
          <label className="flex items-center gap-2"><input type="radio" name="day-end-period" className="accent-brand"
            checked={range} onChange={() => { setRange(true); resetPreview(); }} />Date range</label>
        </div>
      </fieldset>}
      <DatePicker label={range ? 'From Date' : 'Attendance Date'} value={start} required
        onValueChange={value => { setStart(value); resetPreview(); }} />
      {range && <DatePicker label="To Date" value={end} required min={start || undefined}
        onValueChange={value => { setEnd(value); resetPreview(); }} />}
      {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2 xl:col-span-3">{error}</p>}
      {processedCount !== null && <p role="status" className="text-sm text-brand sm:col-span-2 xl:col-span-3">
        Attendance Day End Process Successful. {processedCount} {processedCount === 1 ? 'entry' : 'entries'} processed.
      </p>}
      <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-3">
        <Button type="submit">{approvals ? 'Load' : 'Process Day End'}</Button>
        {!approvals && boardQuery && <Button asChild variant="outline"><a href={`#/attendance/reports?${boardQuery}`}>Attendance Board</a></Button>}
        <Button type="button" variant="outline" onClick={cancel}>Cancel</Button>
      </div>
    </form>
    {loaded && <section className="panel mt-4" aria-label={approvals ? 'Attendance approval entries' : 'Attendance Day End entries'}>
      <div className="toolbar flex-wrap items-end">
        {!approvals && <SearchableComboboxField id="day-end-category" label="Result category" value={category} options={categoryOptions}
          onValueChange={setCategory} className="w-full sm:w-80" />}
        <SearchableComboboxField id="day-end-status" label="Filter day-end status" value={status} options={statusOptions}
          onValueChange={setStatus} className="w-full sm:w-52" />
      </div>
      {categoryView && <h2 className="border-b border-line px-4 py-3 font-semibold sm:px-6">{category}</h2>}
      <div className="table-wrap" tabIndex={0} role="region" aria-label="Attendance entries table">
        <table className="data-table" aria-label="Attendance entries">
          <thead><tr>{tableColumns.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{paging.items.map(({ entry: record, category }) => {
            const person = people.get(record.employeeId);
            const name = person?.name ?? record.employeeId;
            const canOpen = record.status !== 'Scheduled off';
            const action = approvals && record.status !== 'Approved' ? 'Review' : 'View';
            const checkIn = displayAttendancePunch(record.checkIn, record.attendanceStatus);
            const checkOut = displayAttendancePunch(record.checkOut, record.attendanceStatus);
            const leaveTypes = category === 'Leave Staff' ? [...new Set(leaves.filter(request => request.employeeId === record.employeeId
              && request.status === 'Approved' && request.period === 'Full day' && request.from <= record.date && request.to >= record.date)
              .map(request => request.type))].join(', ') : '';
            const values = {
              'Staff No': person?.staffNo || record.employeeId,
              'Staff Name': categoryView && canOpen
                ? <Button type="button" size="sm" variant="link" className="h-auto p-0 text-left" aria-label={`View attendance entry for ${name}`}
                  onClick={() => setSelectedId(record.id)}>{name}</Button> : <span className="font-semibold">{name}</span>,
              'Leave Type': leaveTypes || 'On leave',
              Department: record.department,
              Date: formatDate(record.date, dateFormat),
              'Shift Code': record.shift,
              'Arrival Time': checkIn,
              InTime: checkIn,
              'Departure Time': checkOut,
              Outtime: checkOut,
              'Recorded hours': `${record.hours.toFixed(2)} h`,
              Attendance: record.attendanceStatus,
              'Result category': category,
              Status: <Badge tone={record.status === 'Approved' ? 'green' : record.status === 'Scheduled off' ? 'gray' : 'orange'}>{record.status}</Badge>,
              Actions: canOpen && <Button type="button" size="sm" variant="outline" aria-label={`${action} attendance entry for ${name}`}
                onClick={() => setSelectedId(record.id)}>{action}</Button>,
            };
            return <tr key={record.id}>{tableColumns.map(column => <td key={column}>{values[column]}</td>)}</tr>;
          })}</tbody>
        </table>
      </div>
      {!rows.length && <EmptyState title="No matching entries" description={approvals ? 'Check the dates, department, or review status.'
        : 'Check the dates, department, status, or result category.'} />}
      <Pagination {...paging} />
    </section>}
    {selected && <AttendanceEntryDialog key={selected.id} record={selected} name={people.get(selected.employeeId)?.name ?? selected.employeeId}
      review={approvals && selected.status !== 'Approved'} onClose={() => setSelectedId('')} />}
  </>;
}

function AttendanceEntryDialog({ record, name, review, onClose }: {
  record: AttendanceDayEndRecord; name: string; review: boolean; onClose: () => void;
}) {
  const { saveAttendanceDayEndReview, toast } = useStore();
  const [draft, setDraft] = useState<AttendanceDayEndReview>({
    decision: 'Approved', checkIn: record.checkIn, checkOut: record.checkOut, note: '',
  });
  const [error, setError] = useState('');
  const returning = draft.decision === 'Returned';

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const failure = saveAttendanceDayEndReview(record.id, draft);
    if (failure) return setError(failure);
    toast(draft.decision === 'Approved' ? 'Attendance entry approved.' : 'Attendance entry returned.');
    onClose();
  }

  return <Modal open onOpenChange={open => { if (!open) onClose(); }} title={review ? 'Review attendance entry' : 'Attendance entry details'}
    description={`${name} · ${formatDate(record.date, dateFormat)}`}>
    <ProfileFields fields={{ Department: record.department, Shift: record.shift, Source: record.source, Status: record.status,
      'Check-in': displayAttendancePunch(record.checkIn, record.attendanceStatus),
      'Check-out': displayAttendancePunch(record.checkOut, record.attendanceStatus), 'Recorded hours': `${record.hours.toFixed(2)} h`,
      ...(record.note ? { Note: record.note } : {}),
    }} />
    {review ? <form className="mt-4 grid gap-4" onSubmit={save}>
      <SearchableComboboxField id="day-end-decision" label="Decision" options={decisionOptions} value={draft.decision} required
        onValueChange={value => { if (value === 'Approved' || value === 'Returned') setDraft(current => ({ ...current, decision: value })); setError(''); }} />
      {!returning && <div className="grid gap-3 sm:grid-cols-2">
        <TimePicker label="Check-in" value={draft.checkIn} onChange={event => {
          const checkIn = event.currentTarget.value;
          setDraft(current => ({ ...current, checkIn }));
          setError('');
        }} />
        <TimePicker label="Check-out" value={draft.checkOut} onChange={event => {
          const checkOut = event.currentTarget.value;
          setDraft(current => ({ ...current, checkOut }));
          setError('');
        }} />
      </div>}
      <label className="field">{returning ? 'Reason for return' : 'Review note (optional)'}
        <textarea className="input min-h-20 resize-y" value={draft.note} required={returning} maxLength={1000}
          onChange={event => { setDraft(current => ({ ...current, note: event.target.value })); setError(''); }} />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="modal-actions"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit">Save decision</Button></div>
    </form> : <div className="modal-actions mt-4"><Button type="button" variant="outline" onClick={onClose}>Close</Button></div>}
  </Modal>;
}
