import { useId, useRef, useState, type FormEvent } from 'react';
import { ATTENDANCE_REVIEWER_ID, type AttendanceRequestDraft } from '../attendanceRequests';
import { Button, Modal } from '../components/ui';
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from '../components/ui/combobox';
import { DatePicker, TimePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { DEMO_DATE, employeeOptionName, employeeShiftForDate } from '../data';
import { sortByStaffNumber } from '../lib/staff-order';
import { useStore } from '../store';

type RequestOption = { value: string; label: string };
type RequestDropdownName = 'employeeId' | 'action' | 'approverId';

const requestTypes: RequestOption[] = [
  { value: 'Check-in', label: 'Check-in' },
  { value: 'Check-out', label: 'Check-out' },
];

function RequestDropdown({ id, label, name, placeholder, options, open, onOpenChange, value, defaultValue, onValueChange }: {
  id: string;
  label: string;
  name: RequestDropdownName;
  placeholder: string;
  options: RequestOption[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value?: RequestOption | null;
  defaultValue?: RequestOption;
  onValueChange?: (option: RequestOption | null) => void;
}) {
  const popupContainer = useRef<HTMLDivElement>(null);

  return <div className="field min-w-0" ref={popupContainer}>
    <label htmlFor={id}>{label}</label>
    <Combobox name={name} items={options} open={open} onOpenChange={onOpenChange}
      required autoHighlight value={value} defaultValue={defaultValue}
      itemToStringLabel={option => option.label} itemToStringValue={option => option.value}
      isItemEqualToValue={(option, selected) => option.value === selected.value} onValueChange={onValueChange}>
      <ComboboxInput id={id} placeholder={placeholder} triggerLabel={`Show ${label.toLowerCase()} options`} />
      <ComboboxContent container={popupContainer}>
        <ComboboxEmpty>No matching options.</ComboboxEmpty>
        <ComboboxList>{(option: RequestOption) => <ComboboxItem key={option.value} value={option}>
          <span className="min-w-0 break-words">{option.label}</span>
        </ComboboxItem>}</ComboboxList>
      </ComboboxContent>
    </Combobox>
  </div>;
}

export function AddAttendanceRequestForm({ onCancel, onSubmitted }: {
  onCancel: () => void;
  onSubmitted: () => void;
}) {
  const { employees, attendanceShifts, addAttendanceRequest, currentUser, canManageUsers } = useStore();
  const id = useId();
  const [employeeId, setEmployeeId] = useState(canManageUsers ? '' : currentUser?.employeeId ?? '');
  const [date, setDate] = useState(DEMO_DATE);
  const [error, setError] = useState('');
  const [openDropdown, setOpenDropdown] = useState<RequestDropdownName | null>(null);
  const employee = employees.find(person => person.id === employeeId);
  const reviewer = employees.find(person => person.id === ATTENDANCE_REVIEWER_ID);
  const needsAlternateApprover = employeeId === ATTENDANCE_REVIEWER_ID;
  const shiftId = employee ? employeeShiftForDate(employee, date, attendanceShifts) : '';
  const employeeOptions = sortByStaffNumber(employees).map(person => ({ value: person.id,
    label: `${person.name} · ${person.staffNo || person.id}${person.staffNo && person.staffNo !== person.id ? ` · ${person.id}` : ''}` }));

  function dropdownProps(name: RequestDropdownName) {
    return {
      name,
      open: openDropdown === name,
      onOpenChange: (open: boolean) => {
        setOpenDropdown(current => open ? name : current === name ? null : current);
      },
    };
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const result = addAttendanceRequest({
      employeeId,
      approverId: needsAlternateApprover ? String(values.get('approverId') ?? '') : ATTENDANCE_REVIEWER_ID,
      action: values.get('action') as AttendanceRequestDraft['action'],
      date,
      time: String(values.get('time') ?? ''),
      location: String(values.get('location') ?? ''),
      reason: String(values.get('reason') ?? ''),
    });
    if (result) return setError(result);
    onSubmitted();
  }

  return <Modal open onOpenChange={open => { if (!open) onCancel(); }}
    title="Add attendance request" description="Submit a check-in or check-out for review."
    onEscapeKeyDown={event => {
      if (openDropdown) {
        event.preventDefault();
        setOpenDropdown(null);
      }
    }}>
    <form className="modal-form" onSubmit={submit} onChange={() => setError('')}>
      <div className="form-grid">
        <RequestDropdown {...dropdownProps('employeeId')} id={`${id}-employee`} label="Employee" placeholder="Search name or staff number…"
          options={employeeOptions} value={employeeOptions.find(option => option.value === employeeId) ?? null}
          onValueChange={option => { setEmployeeId(option?.value ?? ''); setError(''); }} />
        <RequestDropdown {...dropdownProps('action')} id={`${id}-action`} label="Request type" placeholder="Search request types…"
          options={requestTypes} defaultValue={requestTypes[0]} onValueChange={() => setError('')} />
        <DatePicker label="Date" name="date" value={date} onValueChange={value => { setDate(value); setError(''); }} required />
        <TimePicker label="Time" name="time" required />
      </div>

      {employee && <div className="form-grid rounded-lg bg-background p-3">
        <dl className="space-y-1">
          <dt className="text-xs text-ink/70">Scheduled shift</dt>
          <dd className="break-words text-sm font-semibold">{employeeOptionName(shiftId, attendanceShifts) || 'Unscheduled'}</dd>
        </dl>
        {needsAlternateApprover ? <RequestDropdown {...dropdownProps('approverId')} key={employeeId} id={`${id}-approver`} label="Assigned approver"
          placeholder="Search name or staff number…" options={employeeOptions.filter(option => option.value !== employeeId)}
          onValueChange={() => setError('')} /> : <dl className="space-y-1">
          <dt className="text-xs text-ink/70">Assigned approver</dt>
          <dd className="break-words text-sm font-semibold">{reviewer?.name ?? 'Attendance reviewer'}</dd>
        </dl>}
      </div>}

      <div className="field">
        <label htmlFor={`${id}-location`}>Location</label>
        <Input id={`${id}-location`} name="location" type="text" className="h-10 border-line bg-surface focus-visible:ring-sidebar-ring"
          required maxLength={200} />
      </div>
      <label className="field">
        <span>Reason <span aria-hidden="true">(optional)</span></span>
        <textarea name="reason" className="input resize-y" rows={2} maxLength={1000} />
      </label>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="modal-actions">
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="submit">Submit request</Button>
      </div>
    </form>
  </Modal>;
}
