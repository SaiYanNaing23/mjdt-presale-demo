import { useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight, Check, Download, Play, Plus, Search, Settings2 } from 'lucide-react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { Avatar, Badge, Button, EmptyState, Modal } from '../components/ui';
import { DatePicker, TimePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { Pagination, usePagination } from '../components/pagination';
import {
  DEMO_DATE, employeeOptionName, employeeShiftForDate, formatDate, initialAttendanceShifts, isCalendarDate,
  statusTone, type Employee, type OvertimePlan, type OvertimeRuleTab, type OvertimeSetupRule,
} from '../data';
import { downloadCsv } from '../lib/utils';
import { getAttendanceRecords } from '../attendanceRecords';
import { overtimePlanSourceLabel, overtimeWindowDuration, pendingOvertimeApprover } from '../overtimeWorkflow';
import { calculateWeeklyOvertime, weeklyOvertimePeriods, type WeeklyOvertimeRow } from '../overtimeWeekly';
import { useStore } from '../store';
import { AttendanceDayEndPage } from './AttendanceDayEnd';
import { DriverAttendanceExcel } from './DriverAttendanceExcel';
import { OvertimePlanEntry } from './OvertimePlanEntry';
import { OvertimePlanUpload } from './OvertimePlanUpload';
import { OvertimePeriodSchedules } from './OvertimePeriodSchedules';
import { OvertimeApprovalProgress } from './OvertimeApprovalProgress';
import { ProfileRemoveDialog } from './EmployeeProfileEditor';

function useRecords<T>(key: string, initial: T) {
  const { toast } = useStore();
  const [records, setRecords] = useState<T>(() => {
    try { const stored = localStorage.getItem(`people-program-${key}`); return stored ? JSON.parse(stored) as T : initial; } catch { return initial; }
  });
  function save(next: T) {
    setRecords(next);
    try { localStorage.setItem(`people-program-${key}`, JSON.stringify(next)); } catch { toast('Changes saved for this session. Browser storage is unavailable.'); }
  }
  return [records, save] as const;
}

function Header({ title, children }: { title: string; overtime?: boolean; children?: ReactNode }) {
  return <div className="page-heading"><h1 className="page-title">{title}</h1>{children}</div>;
}
function SearchBox({ value, onChange, label = 'Search records' }: { value: string; onChange: (value: string) => void; label?: string }) {
  return <label className="relative min-w-48 flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" /><input className="input pl-10" value={value} onChange={event => onChange(event.target.value)} placeholder={`${label}…`} aria-label={label} /></label>;
}
function Person({ employee }: { employee?: Employee }) {
  return <div className="person-cell"><Avatar name={employee?.name ?? 'Unknown employee'} small /><div><span className="person-name">{employee?.name ?? 'Unknown employee'}</span><span className="person-meta">{employee?.id ?? 'Unmatched'}</span></div></div>;
}
const id = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
const formText = (data: FormData, name: string) => String(data.get(name) ?? '').trim();

function Fingerprints() {
  const { employees, isWorkspaceAdmin } = useStore();
  const [query, setQuery] = useState('');
  const [device, setDevice] = useState('All devices');
  const rows = employees.filter(employee => employee.checkIn.includes(':')).map((employee, index) => ({
    id: `FP-${String(index + 1021)}`, employee, time: employee.checkIn,
    device: index % 3 === 0 ? 'Gate B · FP-002' : 'Main office · FP-001',
  }));
  const search = query.trim().toLowerCase();
  const filtered = rows.filter(row => (device === 'All devices' || row.device === device)
    && [row.employee.name, row.employee.id, row.employee.fingerprintId, row.id].join(' ').toLowerCase().includes(search));
  const paging = usePagination(filtered, `${query}:${device}`);
  return <>
    <Header title="Fingerprint attendance">
      {isWorkspaceAdmin && <Button asChild variant="outline"><a href="#/settings/attendance?tab=fingerprints">Manage fingerprints</a></Button>}
    </Header>
    <section className="panel">
      <div className="toolbar flex-wrap">
        <SearchBox value={query} onChange={setQuery} label="Search device logs" />
        <select className="select" value={device} onChange={event => setDevice(event.target.value)} aria-label="Filter device">
          <option>All devices</option><option>Main office · FP-001</option><option>Gate B · FP-002</option>
        </select>
      </div>
      <div className="table-wrap"><table className="data-table">
        <thead><tr><th>Employee</th><th>Assigned fingerprint ID</th><th>Capture time</th><th>Device</th><th>Direction</th><th>Match status</th></tr></thead>
        <tbody>{paging.items.map(row => <tr key={row.id}>
          <td><Person employee={row.employee} /></td><td>{row.employee.fingerprintId || 'Unassigned'}</td>
          <td><span className="font-semibold">{row.time}</span><span className="person-meta">{formatDate(DEMO_DATE, { day: 'numeric', month: 'short', year: 'numeric' })}</span></td>
          <td>{row.device}</td><td>Check-in</td><td><Badge tone="green">Matched</Badge></td>
        </tr>)}</tbody>
      </table></div>
      {!filtered.length && <EmptyState title="No device logs found" description="Try another employee, fingerprint ID or device." />}
      <Pagination {...paging} />
    </section>
  </>;
}

type ImportBatch = { id: string; filename: string; date: string; total: number; accepted: number; issues: number; status: 'Validated' | 'Needs review' };
function DeviceImports() {
  const { employees, toast } = useStore();
  const [records, save] = useRecords<ImportBatch[]>('device-imports', Array.from({ length: 7 }, (_, index) => ({ id: `DEV-${1007 - index}`, filename: `device_attendance_2026-11-${String(17 - index).padStart(2, '0')}.csv`, date: `2026-11-${String(17 - index).padStart(2, '0')}`, total: 12, accepted: index === 2 ? 10 : 12, issues: index === 2 ? 2 : 0, status: index === 2 ? 'Needs review' : 'Validated' })));
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<ImportBatch | null>(null);
  const filtered = records.filter(record => `${record.id} ${record.filename} ${record.status}`.toLowerCase().includes(query.toLowerCase()));
  const paging = usePagination(filtered, query);
  function simulate() {
    const next: ImportBatch = { id: id('DEV'), filename: `device_demo_${records.length + 1}.csv`, date: DEMO_DATE, total: employees.length, accepted: employees.length, issues: 0, status: 'Validated' };
    save([next, ...records]); paging.setPage(1); setSelected(next); toast('Demo import batch recorded.');
  }
  return <><Header title="Device attendance imports"><Button onClick={simulate}><Plus size={16} />Simulate import</Button></Header><section className="panel"><div className="toolbar"><SearchBox value={query} onChange={setQuery} label="Search import history" /></div><div className="table-wrap"><table className="data-table"><thead><tr><th>Batch / file</th><th>Import date</th><th>Rows</th><th>Accepted</th><th>Issues</th><th>Status</th><th>Action</th></tr></thead><tbody>{paging.items.map(record => <tr key={record.id}><td><span className="person-name">{record.id}</span><span className="person-meta">{record.filename}</span></td><td>{formatDate(record.date)}</td><td>{record.total}</td><td>{record.accepted}</td><td>{record.issues}</td><td><Badge tone={record.issues ? 'orange' : 'green'}>{record.status}</Badge></td><td><button className="text-button" onClick={() => setSelected(record)}>View <ArrowRight size={14} /></button></td></tr>)}</tbody></table></div>{!filtered.length && <EmptyState title="No imports found" description="Try another filename or batch ID." />}<Pagination {...paging} /></section><Modal open={!!selected} onOpenChange={open => { if (!open) setSelected(null); }} title="Demo import details" description={selected?.filename ?? 'Import batch'}>{selected && <div className="modal-form"><dl className="form-grid">{[['Batch ID', selected.id], ['Source', 'Fingerprint device export'], ['Rows validated', String(selected.accepted)], ['Rows with issues', String(selected.issues)]].map(([label, value]) => <div key={label}><dt className="person-meta">{label}</dt><dd className="mt-1 text-sm font-semibold">{value}</dd></div>)}</dl>{selected.issues > 0 && <div className="rounded-xl bg-peach p-4 text-sm text-orange"><strong>Validation issues</strong><ul className="mt-2 list-inside list-disc space-y-1"><li>Row 4: employee ID not found.</li><li>Row 9: check-out time is missing.</li></ul></div>}<p className="text-xs leading-relaxed text-muted">Simulated validation history. No device connection or attendance records are changed.</p><div className="modal-actions"><Button variant="outline" onClick={() => setSelected(null)}>Close</Button></div></div>}</Modal></>;
}

const planStatuses = ['All statuses', 'Pending', 'Approved', 'Rejected', 'Returned']
  .map(value => ({ value, label: value }));
const planDecisions = [
  { value: 'Approved', label: 'Approve' },
  { value: 'Rejected', label: 'Reject' },
  { value: 'Returned', label: 'Return for revision' },
] as const;

export function OvertimePlansPage({ approvals }: { approvals: boolean }) {
  const {
    employees, employeeClassTypes, overtime, overtimePlans, overtimePlanningEmployeeIds, decideOvertimePlan,
    addOvertime, getOvertimeAttendanceHours, getOvertimeReviewContact, canManageUsers, canReviewOvertimeEntry, isWorkspaceAdmin,
  } = useStore();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState(approvals ? 'Pending' : 'All statuses');
  const [adding, setAdding] = useState(false);
  const [month, setMonth] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [decision, setDecision] = useState<'Approved' | 'Rejected' | 'Returned'>('Approved');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const employee = (employeeId: string) => employees.find(person => person.id === employeeId);
  const selected = overtimePlans.find(record => record.id === selectedId);
  const selectedContact = selected ? getOvertimeReviewContact(selected.id, 'plan') : undefined;
  const nextReviewer = (record: OvertimePlan) => pendingOvertimeApprover(record.approval) ?? record.approverId;
  const planMonths = [...new Set(overtimePlans.map(plan => plan.date.slice(0, 7)))].sort().reverse();
  const configuredClass = employee(selected?.employeeId ?? '')?.classType ?? '';
  const selectedClassB = employeeOptionName(configuredClass, employeeClassTypes).trim().toLowerCase() === 'class b';
  const selectedHours = selected?.status === 'Approved' && selectedClassB && canManageUsers
    ? getOvertimeAttendanceHours(selected.employeeId, selected.date, selected.start, selected.end) : null;
  const search = query.trim().toLowerCase();
  const filtered = overtimePlans.filter(record => (status === 'All statuses' || record.status === status)
    && (!month || record.date.startsWith(month))
    && [employee(record.employeeId)?.name, employee(record.employeeId)?.staffNo, record.employeeId, record.id, record.reason, record.overtimeTypeName]
      .join(' ').toLowerCase().includes(search));
  const paging = usePagination(filtered, `${query}:${status}:${month}:${approvals}`);
  const canCreate = !approvals && overtimePlanningEmployeeIds.length > 0;
  const canReview = (record: OvertimePlan) => approvals && record.status === 'Pending'
    && canReviewOvertimeEntry(record.employeeId, record.approverId, record.approval);

  function showSubmittedPlans() {
    setQuery('');
    setStatus('All statuses');
    setMonth('');
    paging.setPage(1);
  }

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !canReview(selected)) return;
    const reviewError = decideOvertimePlan(selected.id, decision, note.trim() || undefined);
    if (reviewError) return setError(reviewError);
    setSelectedId(null);
  }

  return <>
    <Header title={approvals ? 'Overtime plan approvals' : 'Overtime plans'} overtime>
      {canCreate && <div className="flex flex-wrap gap-2">
        <OvertimePlanUpload onSaved={showSubmittedPlans} />
        <Button onClick={() => setAdding(true)}>
          <Plus size={16} />New plan
        </Button>
      </div>}
    </Header>
    <section className="panel">
      <div className="toolbar flex-wrap items-end">
        <SearchBox value={query} onChange={setQuery} label="Search overtime plans" />
        <SearchableComboboxField id="overtime-plan-status" label="Filter plan status" options={planStatuses}
          value={status} onValueChange={value => setStatus(value || 'All statuses')} className="w-full sm:w-48" />
        <SearchableComboboxField id="overtime-plan-month" label="Plan month" value={month} onValueChange={setMonth} className="w-full sm:w-48"
          options={[{ value: '', label: 'All months' }, ...planMonths.map(value => ({ value,
            label: formatDate(`${value}-01`, { month: 'long', year: 'numeric' }) }))]} />
      </div>
      <div className="table-wrap"><table className="data-table">
        <thead><tr><th>Plan / employee</th><th>Date</th><th>Overtime type</th><th>Plan source</th><th>Planned time</th><th>Hours</th><th>Approver</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>{paging.items.map(record => <tr key={record.id}>
          <td><span className="person-name">{employee(record.employeeId)?.name ?? record.employeeId}</span><span className="person-meta">{record.id}</span></td>
          <td>{formatDate(record.date)}</td>
          <td>{record.overtimeTypeName ?? 'Unspecified'}</td>
          <td>{overtimePlanSourceLabel(record)}</td>
          <td>{record.start} – {record.end}</td>
          <td>{record.hours}h</td>
          <td>{record.approval && record.status !== 'Pending' ? 'Approval order' : employee(nextReviewer(record))?.name ?? 'Assigned approver'}</td>
          <td><Badge tone={statusTone(record.status)}>{record.status}</Badge></td>
          <td><button className="text-button" onClick={() => { setSelectedId(record.id); setDecision('Approved'); setNote(''); setError(''); }}>
            {canReview(record) ? 'Review' : 'View'}<ArrowRight size={14} />
          </button></td>
        </tr>)}</tbody>
      </table></div>
      {!filtered.length && <EmptyState title="No overtime plans found" description="Adjust the search or status filter." />}
      <Pagination {...paging} />
    </section>
    <OvertimePlanEntry open={adding && canCreate} onOpenChange={setAdding} onSaved={showSubmittedPlans} />
    <Modal open={!!selected} onOpenChange={open => { if (!open) setSelectedId(null); }} title="Overtime plan details"
      description={selected ? `${selected.id} · ${employee(selected.employeeId)?.name ?? selected.employeeId}` : 'Overtime plan'}>
      {selected && <div className="modal-form">
        <div className="flex items-center justify-between">
          <Person employee={employee(selected.employeeId)} />
          <Badge tone={statusTone(selected.status)}>{selected.status}</Badge>
        </div>
        <dl className="form-grid">
          {[
            ['Date', formatDate(selected.date)],
            ['Overtime type', selected.overtimeTypeName ?? 'Unspecified'],
            ['Plan source', overtimePlanSourceLabel(selected)],
            ...(selected.batchId ? [['Batch No', selected.batchId]] : []),
            ['Planned hours', `${selected.hours}h`],
            ['Time', `${selected.start} – ${selected.end}`],
            ...(!selected.approval ? [['Approver', employee(selected.approverId)?.name ?? (isWorkspaceAdmin ? selected.approverId : 'Assigned approver')]] : []),
          ].map(([label, value]) => <div key={label}>
            <dt className="person-meta">{label}</dt><dd className="mt-1 font-semibold">{value}</dd>
          </div>)}
        </dl>
        {selected.approval && <OvertimeApprovalProgress approval={selected.approval} status={selected.status} employees={employees} />}
        <p className="whitespace-pre-wrap text-sm">{selected.reason}</p>
        {selected.note && (!selected.approval || selected.status === 'Rejected' || selected.status === 'Returned') && <div className="rounded-xl bg-background p-3 text-sm">{selected.note}</div>}
        {selectedContact && <Button asChild variant="outline">
          <a href={`mailto:${encodeURIComponent(selectedContact.email)}?subject=${encodeURIComponent(`Overtime plan ${selected.id} needs review`)}&body=${encodeURIComponent(
            `Please review the overtime plan for ${employee(selected.employeeId)?.name ?? selected.employeeId} on ${selected.date} from ${selected.start} to ${selected.end}.`,
          )}`}>Prepare approver email</a>
        </Button>}
        {selected?.status === 'Approved' && selectedClassB && canManageUsers && !overtime.some(request => request.planId === selected.id && ['Pending', 'Approved'].includes(request.status))
          && <div className="space-y-2 rounded-lg border border-line p-3">
            <p className="text-sm">{selectedHours === null ? 'Both attendance punches are needed to submit actual overtime.'
              : `${selectedHours} hours within the approved plan window.`}</p>
            <Button type="button" variant="outline" disabled={selectedHours === null} onClick={() => {
              const result = addOvertime({ employeeId: selected.employeeId, date: selected.date, actual: selectedHours ?? 0,
                source: 'attendance', reason: 'Actual overtime from recorded attendance.' });
              setError(result ?? '');
            }}>Submit actual attendance hours</Button>
            {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          </div>}
        {canReview(selected) && <form onSubmit={review} className="space-y-4 border-t border-line pt-4">
          <SearchableComboboxField id="overtime-plan-decision" label="Decision" options={planDecisions} value={decision}
            onValueChange={value => {
              const choice = planDecisions.find(option => option.value === value);
              if (choice) setDecision(choice.value);
            }} required />
          <label className="field">{decision === 'Approved' ? 'Review note (optional)' : 'Reason'}
            <textarea className="input" rows={3} required={decision !== 'Approved'} value={note}
              onChange={event => setNote(event.target.value)} maxLength={1000} />
          </label>
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          <div className="modal-actions"><Button type="submit">Save decision</Button></div>
        </form>}
      </div>}
    </Modal>
  </>;
}

const overtimeRuleTabs = [
  { id: 'types', label: 'Types', ruleName: 'overtime type', description: 'Active types are available when creating an overtime plan.' },
  { id: 'periods', label: 'Periods', ruleName: 'overtime period', description: 'Set the dates used by weekly overtime processing.' },
  { id: 'rates', label: 'Rates', ruleName: 'overtime rate', description: 'Set a weekly standard in minutes by staff class and qualifying day count.' },
  { id: 'windows', label: 'Request windows', ruleName: 'overtime request window', description: 'Set fixed overtime In and Out times for an overtime type and shift.' },
] as const;
type OvertimeSetupTab = typeof overtimeRuleTabs[number]['id'];
const overtimeRuleStatuses = [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }];

export function OvertimeSetupPage({ requestedTab }: { requestedTab: string | null }) {
  const tab = overtimeRuleTabs.find(item => item.id === requestedTab)?.id ?? 'types';
  const categories = <div className="tabs" aria-label="Overtime setup category">{overtimeRuleTabs.map(item =>
    <button className={`tab ${tab === item.id ? 'tab-active' : ''}`} key={item.id} aria-pressed={tab === item.id}
      onClick={() => { window.location.hash = `/overtime/setup?tab=${item.id}`; }}>{item.label}</button>)}</div>;
  if (tab === 'periods') return <><Header title="Overtime Period Setup" /><OvertimePeriodSchedules categories={categories} /></>;
  return <OvertimeRuleCatalog key={tab} categories={categories} tab={tab} />;
}

function OvertimeRuleCatalog({ categories, tab }: {
  categories: ReactNode; tab: Exclude<OvertimeSetupTab, 'periods'>;
}) {
  const { attendanceShifts, employeeClassTypes, overtimeSetup, saveOvertimeRule, removeOvertimeRule } = useStore();
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<OvertimeSetupRule | null>(null);
  const [removing, setRemoving] = useState<OvertimeSetupRule | null>(null);
  const [dayStandard, setDayStandard] = useState(false);
  const [error, setError] = useState('');
  const { ruleName, description } = overtimeRuleTabs.find(item => item.id === tab)!;
  const catalog: OvertimeRuleTab = tab === 'windows' ? 'periods' : tab;
  const filtered = overtimeSetup[catalog].filter(record => (tab !== 'windows' || !record.periodStart) && (tab !== 'rates' || record.code)
    && `${record.name} ${record.code}`.toLowerCase().includes(query.toLowerCase()));
  const paging = usePagination(filtered, `${tab}:${query}`, 2);
  const classOptions = employeeClassTypes.map(item => ({ value: item.id, label: item.name }));

  function closeEditor() {
    setAdding(false);
    setSelected(null);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const saveError = saveOvertimeRule(catalog, {
      name: formText(data, 'name'),
      code: formText(data, 'code'),
      value: formText(data, 'value'),
      ...(tab === 'windows' ? { start: formText(data, 'start'), end: formText(data, 'end'), fixed: true } : {}),
      ...(tab === 'rates' && dayStandard ? { classType: formText(data, 'classType'), workDays: Number(formText(data, 'workDays')) } : {}),
      enabled: formText(data, 'enabled') === 'true',
    }, selected?.id);
    if (saveError) return setError(saveError);
    closeEditor();
  }

  return <>
    <Header title="Overtime setup" overtime>
      <div className="flex flex-wrap gap-2">
        {tab === 'rates' && <Button asChild variant="outline"><a href="#/overtime/class-rates">Overtime Rate Setup</a></Button>}
        <Button onClick={() => { setAdding(true); setDayStandard(false); setError(''); }}><Plus size={16} />Add rule</Button>
      </div>
    </Header>
    <section className="panel">
      <div className="toolbar flex-wrap">
        {categories}
        <SearchBox value={query} onChange={setQuery} label="Search setup rules" />
      </div>
      <div className="table-wrap"><table className="data-table">
        <thead><tr>
          <th>Name</th>
          <th>{tab === 'types' ? 'Code' : 'OT type'}</th>
          {tab === 'rates' ? <><th>Class</th><th>Day</th><th>Total Minutes / Multiplier</th></>
            : tab === 'windows' ? <><th>Shift</th><th>Overtime In</th><th>Overtime Out</th></> : <th>Description</th>}
          <th>Status</th><th>Action</th>
        </tr></thead>
        <tbody>{paging.items.map(record => <tr key={record.id}>
          <td className="font-semibold">{record.name}</td>
          <td>{record.code}</td>
          {tab === 'rates' ? <>
            <td>{record.classType ? employeeOptionName(record.classType, employeeClassTypes) : 'All classes'}</td>
            <td>{record.workDays ?? 'Any'}</td><td>{record.classType ? `${record.value} min` : `${record.value}×`}</td>
          </> : tab === 'windows' ? <>
            <td>{record.value ? employeeOptionName(record.value, attendanceShifts) : 'All shifts'}</td>
            <td>{record.start}</td><td>{record.end}</td>
          </> : <td>{record.value}</td>}
          <td><Badge tone={record.enabled ? 'green' : 'gray'}>{record.enabled ? 'Active' : 'Inactive'}</Badge></td>
          <td><div className="flex items-center gap-3">
            <button className="text-button" onClick={() => { setSelected(record); setDayStandard(Boolean(record.classType)); setError(''); }}>Edit <Settings2 size={14} /></button>
            <button className="text-button" onClick={() => setRemoving(record)}>Remove</button>
          </div></td>
        </tr>)}</tbody>
      </table></div>
      {!filtered.length && <EmptyState title="No setup rules found" description="Try another name or code." />}
      <Pagination {...paging} />
    </section>
    <Modal open={adding || !!selected} onOpenChange={open => { if (!open) closeEditor(); }}
      title={`${selected ? 'Edit' : 'Add'} ${ruleName}`} description={description}>
      <form className="modal-form" onSubmit={submit}>
        <div className="form-grid">
          <label className="field">Name<input className="input" name="name" required maxLength={100} defaultValue={selected?.name} /></label>
          {tab !== 'types' ? <SearchableComboboxField id="overtime-setup-type" name="code" label="OT type code"
            options={overtimeSetup.types.map(type => ({ value: type.code, label: `${type.code} · ${type.name}` }))}
            defaultValue={selected?.code ?? overtimeSetup.types[0]?.code} required />
            : <label className="field">Code
              <input className="input" name="code" required maxLength={20} defaultValue={selected?.code} />
            </label>}
          {tab === 'windows' && <>
            <SearchableComboboxField id="overtime-setup-shift" name="value" label="Shift"
              options={[{ value: '', label: 'All shifts' }, ...attendanceShifts.map(shift => ({ value: shift.id, label: shift.name }))]}
              defaultValue={selected?.value ?? ''} />
            <TimePicker label="Overtime In" name="start" required defaultValue={selected?.start ?? '18:00'} />
            <TimePicker label="Overtime Out" name="end" required defaultValue={selected?.end ?? '20:00'} />
          </>}
          {tab === 'rates' && <>
            <SearchableComboboxField id="overtime-rate-method" label="Rate method" value={dayStandard ? 'standard' : 'multiplier'}
              options={[{ value: 'standard', label: 'Class and days standard' }, { value: 'multiplier', label: 'Multiplier' }]}
              onValueChange={value => setDayStandard(value === 'standard')} />
            {dayStandard ? <>
              <SearchableComboboxField id="overtime-rate-class" name="classType" label="Staff class" options={classOptions}
                defaultValue={selected?.classType} required />
              <label className="field">Day<input className="input" name="workDays" type="number" min="0" max="7" step="1" required defaultValue={selected?.workDays ?? 5} /></label>
              <label className="field">Total Minutes<input key="minutes" className="input" name="value" type="number" min="0" max="10080"
                required defaultValue={selected?.classType ? selected.value : ''} /></label>
            </> : <label className="field">Multiplier<input key="multiplier" className="input" name="value" type="number" min="0.01" max="10"
              step="0.01" required defaultValue={selected && !selected.classType ? selected.value : '1'} /></label>}
          </>}
          {tab === 'types' && <label className="field">Description
            <input className="input" name="value" required maxLength={150} defaultValue={selected?.value} />
          </label>}
          <SearchableComboboxField id="overtime-setup-status" name="enabled" label="Status"
            options={overtimeRuleStatuses} defaultValue={selected?.enabled === false ? 'false' : 'true'} required />
        </div>
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
        <div className="modal-actions">
          <Button type="button" variant="outline" onClick={closeEditor}>Cancel</Button><Button type="submit">Save rule</Button>
        </div>
      </form>
    </Modal>
    <ProfileRemoveDialog open={Boolean(removing)} onOpenChange={open => { if (!open) setRemoving(null); }}
      title={`Remove ${ruleName}`} description={removing?.name ?? ''} removeLabel="Remove rule"
      onRemove={() => removing ? removeOvertimeRule(catalog, removing.id) : 'Choose a rule to remove.'} />
  </>;
}

type WeeklySnapshots = Record<string, WeeklyOvertimeRow[]>;
const weeklyDateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function overtimeWeek(date: string) {
  const start = new Date(`${date}T00:00:00Z`);
  const daysSinceMonday = (start.getUTCDay() + 6) % 7;
  start.setUTCDate(start.getUTCDate() - daysSinceMonday);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  return { start, end, key: start.toISOString().slice(0, 10) };
}

const demoOvertimeWeek = overtimeWeek(DEMO_DATE);

export function OvertimeWeeklyPage() {
  const { employees, departments, employeeClassTypes, attendanceShifts, attendanceDayEndRecords, attendanceRequests,
    attendanceHolidays, leaves, overtime, overtimePlans, overtimeSetup, isWorkspaceAdmin, toast } = useStore();
  const [selectedDate, setSelectedDate] = useState(DEMO_DATE);
  const [periodId, setPeriodId] = useState('');
  const [storedSnapshots, save] = useRecords<WeeklySnapshots | WeeklyOvertimeRow[]>('ot-weekly', {});
  const periods = weeklyOvertimePeriods(overtimeSetup);
  const period = periods.find(item => item.id === periodId);
  const weekRange = period?.periodStart && period.periodEnd ? {
    start: new Date(`${period.periodStart}T00:00:00Z`), end: new Date(`${period.periodEnd}T00:00:00Z`), key: period.periodStart,
  } : overtimeWeek(selectedDate);
  const snapshots = Array.isArray(storedSnapshots) ? { [demoOvertimeWeek.key]: storedSnapshots } : storedSnapshots ?? {};
  const snapshotKey = period ? period.id : weekRange.key;
  const calculate = () => calculateWeeklyOvertime({ employees, employeeClassTypes, attendanceShifts, attendanceHolidays,
    attendance: getAttendanceRecords(employees, attendanceShifts, attendanceRequests, attendanceDayEndRecords),
    leaves, overtime, overtimePlans, overtimeSetup, from: weekRange.key, to: weekRange.end.toISOString().slice(0, 10), periodCode: period?.code });
  const snapshot = snapshots[snapshotKey] ?? calculate();
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');
  const person = (employeeId: string) => employees.find(employee => employee.id === employeeId);
  const filtered = snapshot.filter(row => (isWorkspaceAdmin || person(row.employeeId))
    && [person(row.employeeId)?.name, row.employeeId].join(' ').toLowerCase().includes(query.toLowerCase())
    && (!department || person(row.employeeId)?.department === department));
  const paging = usePagination(filtered, `${snapshotKey}:${query}:${department}`);
  const departmentOptions = [{ value: '', label: 'All departments' }, ...departments.map(value => ({ value, label: value }))];
  const sampleWeek = [...overtime, ...overtimePlans].some(record => record.status === 'Approved'
    && record.date >= demoOvertimeWeek.key && record.date <= demoOvertimeWeek.end.toISOString().slice(0, 10));

  function download() {
    downloadCsv(`demo-weekly-hours-${weekRange.key}.csv`, [
      ['Employee', 'Department', 'Scheduled hours', 'Approved planned OT', 'Approved actual OT', 'Recorded hours', 'Approved leave hours', 'Standard hours', 'Overtime above standard'],
      ...filtered.map(row => [
        person(row.employeeId)?.name ?? row.employeeId, person(row.employeeId)?.department ?? '', row.scheduled, row.planned, row.actual,
        row.worked ?? '', row.leaveHours ?? '', row.standard ?? '', row.overStandard ?? '',
      ]),
    ]);
  }

  function refreshSnapshot() {
    save({ ...snapshots, [snapshotKey]: calculate() });
    toast('Demo weekly snapshot refreshed.');
  }

  return <>
    <Header title={`Weekly hours · ${weeklyDateFormat.formatRange(weekRange.start, weekRange.end)}`} overtime>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={download}><Download size={16} />Export</Button>
        {isWorkspaceAdmin && <Button onClick={refreshSnapshot}>
          <Play size={16} />Refresh snapshot
        </Button>}
      </div>
    </Header>
    <section className="panel">
      {sampleWeek && <div className="px-4 pt-4 sm:px-6">
        <DemoFilterHint onApply={() => { setSelectedDate(DEMO_DATE); setPeriodId(''); setQuery(''); setDepartment(''); }}>
          {weeklyDateFormat.formatRange(demoOvertimeWeek.start, demoOvertimeWeek.end)} · Approved overtime
        </DemoFilterHint>
      </div>}
      <div className="toolbar flex-wrap items-end">
        <DatePicker label="Week of" value={selectedDate} weekStartsOn={1} className="w-full sm:w-44"
          onValueChange={date => { if (isCalendarDate(date)) { setSelectedDate(date); setPeriodId(''); } }} />
        {periods.length > 0 && <SearchableComboboxField id="overtime-week-period" label="Overtime period" className="w-full sm:w-52"
          options={[{ value: '', label: 'Calendar week' }, ...periods.map(item => ({ value: item.id, label: item.name }))]}
          value={periodId} onValueChange={value => {
            const selected = periods.find(item => item.id === value);
            setPeriodId(value);
            if (selected?.periodStart) setSelectedDate(selected.periodStart);
          }} />}
        <SearchBox value={query} onChange={setQuery} label="Search weekly hours" />
        <SearchableComboboxField id="weekly-overtime-department" label="Filter weekly hours by department" options={departmentOptions}
          value={department} onValueChange={setDepartment} className="w-full sm:w-60" />
      </div>
      <div className="table-wrap"><table className="data-table">
        <thead><tr><th>Employee</th><th>Department</th><th>Scheduled hours</th><th>Approved OT plans</th><th>Approved actual OT</th>
          <th>Recorded hours</th><th>Approved leave hours</th><th>Standard hours</th><th>Overtime above standard</th></tr></thead>
        <tbody>{paging.items.map(row => <tr key={row.employeeId}>
          <td><Person employee={person(row.employeeId)} /></td>
          <td>{person(row.employeeId)?.department}</td>
          <td>{row.scheduled}h</td>
          <td>{row.planned}h</td>
          <td className="font-semibold text-brand">{row.actual}h</td>
          {[row.worked, row.leaveHours, row.standard, row.overStandard].map((value, index) =>
            <td key={index}>{value === undefined ? 'Not captured' : `${value}h`}</td>)}
        </tr>)}</tbody>
      </table></div>
      {!filtered.length && <EmptyState title="No weekly records found" description="Adjust the search or department filter." />}
      <Pagination {...paging} />
    </section>
  </>;
}

export function AttendanceProgramPage({ view }: { view: string }) {
  if (view === 'fingerprints') return <Fingerprints />;
  if (view === 'driver-imports') return <><Header title="Attendance Manual Upload (Driver Excel)" /><DriverAttendanceExcel /></>;
  if (view === 'device-imports') return <DeviceImports />;
  if (view === 'day-end' || view === 'attendance-approvals') return <AttendanceDayEndPage key={view} approvals={view === 'attendance-approvals'} />;
  return <><Header title="Attendance programs" /><EmptyState title="Program not found" description="Choose an attendance program from the sidebar." /></>;
}
