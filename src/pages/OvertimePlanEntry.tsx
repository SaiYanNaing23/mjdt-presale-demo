import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Modal } from '../components/ui';
import { DatePicker, TimePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { DEMO_DATE, formatDate, type Employee, type OvertimePlanDraft } from '../data';
import { sortByStaffNumber } from '../lib/staff-order';
import { overtimePlanMonth, overtimeRuleWindow } from '../overtimeWorkflow';
import { useStore } from '../store';

type PlanEntry = OvertimePlanDraft & { id: string };
const defaultDate = new Date(Date.parse(DEMO_DATE) + 86_400_000).toISOString().slice(0, 10);
const staffChoice = (employee: Employee) => ({ value: employee.id, label: `${employee.staffNo || employee.id} · ${employee.name}` });

export function OvertimePlanEntry({ open, onOpenChange, onSaved }: {
  open: boolean; onOpenChange: (value: boolean) => void; onSaved: () => void;
}) {
  return <Modal open={open} onOpenChange={onOpenChange} title="New overtime plan"
    description="Submit one or more entries for the same calendar month." className="sm:max-w-3xl">
    {open && <OvertimePlanForm onClose={() => onOpenChange(false)} onSaved={onSaved} />}
  </Modal>;
}

function OvertimePlanForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { employees, overtimePlanningEmployeeIds, overtimeSetup, attendanceShifts, getOvertimeApproval, addOvertimePlan, addOvertimePlanBatch } = useStore();
  const staff = sortByStaffNumber(employees);
  const plannableIds = new Set(overtimePlanningEmployeeIds);
  const eligibleEmployees = staff.filter(employee => plannableIds.has(employee.id));
  const staffOptions = eligibleEmployees.map(staffChoice);
  const typeOptions = overtimeSetup.types.filter(type => type.enabled)
    .map(type => ({ value: type.id, label: `${type.code} · ${type.name}` }));
  const [entries, setEntries] = useState<PlanEntry[]>(() => {
    const employeeId = eligibleEmployees[0]?.id ?? '';
    return [{ id: crypto.randomUUID(), employeeId, date: defaultDate, overtimeTypeId: '', start: '18:00', end: '20:00',
      approverId: employeeId !== 'EMP-0102' && staff.some(employee => employee.id === 'EMP-0102') ? 'EMP-0102' : '', reason: '' }];
  });
  const [error, setError] = useState('');
  const first = entries[0];
  const month = overtimePlanMonth(first.date);
  const monthStart = month ? `${month}-01` : undefined;
  const lastDay = monthStart ? new Date(`${monthStart}T00:00:00Z`) : undefined;
  if (lastDay) lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  const monthEnd = lastDay?.toISOString().slice(0, 10);
  const windows = entries.map(entry => overtimeRuleWindow(overtimeSetup, entry.overtimeTypeId,
    employees.find(employee => employee.id === entry.employeeId), entry.date, attendanceShifts));
  const approvals = entries.map(entry => getOvertimeApproval(entry.employeeId));

  function change(id: string, patch: Partial<OvertimePlanDraft>) {
    setEntries(values => values.map(entry => entry.id === id ? { ...entry, ...patch } : entry));
    setError('');
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const drafts = entries.map(({ id: _id, ...entry }, index) => ({
      ...entry,
      start: windows[index]?.start ?? entry.start,
      end: windows[index]?.end ?? entry.end,
      approverId: approvals[index]?.approverIds[0] ?? entry.approverId,
    }));
    const failure = drafts.length === 1 ? addOvertimePlan(drafts[0]) : addOvertimePlanBatch(drafts, 'manual');
    if (failure) return setError(failure);
    onClose();
    onSaved();
  }

  return <form className="modal-form" onSubmit={submit} noValidate>
    {entries.length > 1 && monthStart && <p className="text-sm font-semibold text-ink">
      {formatDate(monthStart, { month: 'long', year: 'numeric' })}
    </p>}
    {entries.map((entry, index) => {
      const window = windows[index];
      const approval = approvals[index];
      return <fieldset key={entry.id} aria-label={`Plan ${index + 1}`} className="min-w-0 space-y-3 rounded-lg border border-line p-3">
        {entries.length > 1 && <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold">Plan {index + 1}</span>
          <Button type="button" variant="outline" size="icon" aria-label={`Remove plan ${index + 1}`} onClick={() => {
            setEntries(values => values.filter(item => item.id !== entry.id)); setError('');
          }}><Trash2 size={16} /></Button>
        </div>}
        <div className="form-grid">
          <SearchableComboboxField id={`ot-plan-employee-${entry.id}`} label="Employee" options={staffOptions}
            value={entry.employeeId} onValueChange={employeeId => change(entry.id, { employeeId, ...(entry.approverId === employeeId ? { approverId: '' } : {}) })} required />
          <DatePicker label="Date" required value={entry.date} min={index ? monthStart : undefined} max={index ? monthEnd : undefined}
            onValueChange={date => change(entry.id, { date })} />
          <SearchableComboboxField id={`ot-plan-type-${entry.id}`} label="Overtime type" options={typeOptions}
            value={entry.overtimeTypeId} onValueChange={overtimeTypeId => change(entry.id, { overtimeTypeId })} required />
          {approval ? <div className="field"><span>First reviewer</span><p>{approval.approverIds.length
            ? employees.find(employee => employee.id === approval.approverIds[0])?.name ?? 'Assigned reviewer'
            : 'No active reviewer configured'}</p></div>
            : <SearchableComboboxField id={`ot-plan-approver-${entry.id}`} label="Approver" value={entry.approverId}
            options={staff.filter(employee => employee.id !== entry.employeeId).map(staffChoice)}
            onValueChange={approverId => change(entry.id, { approverId })} required />}
          {window ? <div className="field"><span>Fixed overtime window</span><p>{window.start} to {window.end}</p></div> : <>
            <TimePicker label="Start time" required value={entry.start} onChange={event => change(entry.id, { start: event.target.value })} />
            <TimePicker label="End time" required value={entry.end} onChange={event => change(entry.id, { end: event.target.value })} />
          </>}
        </div>
        <label className="field">Reason<textarea className="input" rows={2} value={entry.reason} required maxLength={1000}
          onChange={event => change(entry.id, { reason: event.target.value })} /></label>
      </fieldset>;
    })}
    {!typeOptions.length && <p className="text-sm text-muted">Activate an overtime type in Overtime setup to create a plan.</p>}
    <Button type="button" variant="outline" disabled={entries.length >= 1000} onClick={() => {
      setEntries(values => [...values, { ...values[values.length - 1], id: crypto.randomUUID(), date: '' }]);
      setError('');
    }}><Plus size={16} />Add plan entry</Button>
    {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    <div className="modal-actions">
      <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
      <Button type="submit" disabled={!typeOptions.length || !staffOptions.length}>
        {entries.length > 1 ? 'Submit plans' : 'Submit plan'}
      </Button>
    </div>
  </form>;
}
