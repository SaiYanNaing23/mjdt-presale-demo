import { useId, useState, type FormEvent } from 'react';
import { CalendarDays, Mail } from 'lucide-react';
import { Button, Modal } from '../components/ui';
import { DatePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { DEMO_DATE, formatDate, isCalendarDate, type Employee, type LeaveRequest } from '../data';
import { downloadLeaveCertificate, readLeaveCertificate, type LeaveCertificate } from '../leaveCertificate';
import { getEmploymentStatus, getLeaveBalance, getLeaveRequestDays, leavePeriods, leaveRequestMatchesType,
  validateLeaveTypeEligibility, type LeaveRequestDraft } from '../leavePolicy';
import { sortByStaffNumber } from '../lib/staff-order';
import { useStore } from '../store';
import { leaveHandoverMailLink } from './LeaveHandover';
import { ConfiguredRequestApprovers } from './ApproverAssignments';
import { LeaveRequestAlert } from './LeaveRequestAlert';

type LeaveField = 'employeeId' | 'leaveTypeId' | 'period' | 'handoverId';
type LeaveForm = Omit<LeaveRequestDraft, 'period'> & { period: LeaveRequestDraft['period'] | '' };
const periodOptions = leavePeriods.map(period => ({ value: period, label: period }));
const employeeOption = (person: Pick<Employee, 'id' | 'name' | 'staffNo'>) => ({ value: person.id, label: `${person.name} · ${person.staffNo || person.id}` });
const expiryDateFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };

export default function LeaveRequestForm({ eligibleEmployees, existing, onCancel, onSaved }: {
  eligibleEmployees: Employee[];
  existing?: LeaveRequest;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { saveLeaveRequest, leaveHandoverDirectory, leaves, leaveTypes, leaveRules, toast } = useStore();
  const id = useId();
  const [form, setForm] = useState<LeaveForm>(() => ({
    employeeId: existing?.employeeId ?? (eligibleEmployees.length === 1 ? eligibleEmployees[0].id : ''),
    leaveTypeId: (existing ? leaveTypes.find(type => leaveRequestMatchesType(existing, type))
      : leaveTypes.find(type => type.id === 'annual-leave') ?? leaveTypes[0])?.id ?? '',
    from: existing?.from ?? '', to: existing?.to ?? '', period: leavePeriods.find(item => item === existing?.period) ?? 'Full day',
    handoverId: existing?.handoverId ?? leaveHandoverDirectory.find(person => person.name === existing?.handover)?.id ?? '',
    reason: existing?.reason ?? '',
  }));
  const [openDropdown, setOpenDropdown] = useState<LeaveField | null>(null);
  const [error, setError] = useState('');
  const [certificate, setCertificate] = useState<LeaveCertificate | null>(existing?.certificate ?? null);
  const [readingCertificate, setReadingCertificate] = useState(false);
  const employee = eligibleEmployees.find(person => person.id === form.employeeId);
  const type = leaveTypes.find(item => item.id === form.leaveTypeId);
  const otherRequests = existing ? leaves.filter(leave => leave.id !== existing.id) : leaves;
  const hasStart = isCalendarDate(form.from);
  const requestedStart = hasStart ? form.from : DEMO_DATE;
  const year = Number(requestedStart.slice(0, 4));
  const endYear = hasStart && isCalendarDate(form.to) && form.to >= form.from ? Number(form.to.slice(0, 4)) : year;
  const years = year === endYear ? [year] : [year, endYear];
  const calendarDays = form.period ? getLeaveRequestDays(form.from, form.to, form.period) : 0;
  const isHalfDay = form.period === 'Morning' || form.period === 'Afternoon';

  function dropdownProps(name: LeaveField) {
    return {
      id: `${id}-${name}`,
      value: form[name],
      required: true,
      open: openDropdown === name,
      onOpenChange: (open: boolean) => {
        setOpenDropdown(current => open ? name : current === name ? null : current);
      },
    };
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readingCertificate) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const sendMail = submitter instanceof HTMLButtonElement && submitter.value === 'send-mail';
    if (!employee) {
      setError('Select an employee.');
      return;
    }
    if (!form.period) {
      setError('Select a leave period.');
      return;
    }
    const result = saveLeaveRequest({ ...form, period: form.period, certificate }, existing?.id);
    if ('error' in result) {
      setError(result.error);
      return;
    }

    onSaved();
    if (sendMail) {
      const mailLink = leaveHandoverMailLink(result.request, leaveHandoverDirectory);
      if (mailLink) window.location.href = mailLink;
      else toast('Leave request saved. Add a valid email address for the handover person to open a draft.');
    }
  }

  async function attach(file: File) {
    setReadingCertificate(true);
    try {
      setCertificate(await readLeaveCertificate(file));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The certificate could not be opened.');
    } finally {
      setReadingCertificate(false);
    }
  }

  return <Modal open onOpenChange={open => { if (!open) onCancel(); }}
    title={existing ? 'Edit leave request' : 'Request time off'}
    description={existing ? 'Update this pending leave request.' : 'Submit a leave request for approval.'}
    onEscapeKeyDown={event => {
      if (openDropdown) {
        event.preventDefault();
        setOpenDropdown(null);
      }
    }}>
    <form className="modal-form" noValidate onSubmit={submit}>
      <div className="form-grid">
        {existing ? <label className="field">Employee
          <input className="input" readOnly value={employee ? employeeOption(employee).label : existing.employeeId} />
        </label> : <SearchableComboboxField {...dropdownProps('employeeId')} label="Employee" placeholder="Search name or staff number…"
          options={sortByStaffNumber(eligibleEmployees).map(employeeOption)}
          onValueChange={employeeId => {
            const person = eligibleEmployees.find(item => item.id === employeeId);
            setForm(current => ({ ...current, employeeId, handoverId: employeeId === current.handoverId ? '' : current.handoverId,
              leaveTypeId: person && type && validateLeaveTypeEligibility(type, person, 'Full day') ? '' : current.leaveTypeId }));
          }} />}
        <SearchableComboboxField {...dropdownProps('leaveTypeId')} label="Leave type" placeholder="Search leave types…"
          options={leaveTypes.filter(item => !employee || (existing && item.id === form.leaveTypeId)
            || !validateLeaveTypeEligibility(item, employee, 'Full day')).map(item => ({ value: item.id, label: item.name }))}
          onValueChange={leaveTypeId => setForm(current => ({ ...current, leaveTypeId,
            period: leaveTypes.find(item => item.id === leaveTypeId)?.setup?.allowsHalfDay === false ? 'Full day' : current.period }))} />
        <DatePicker label="From date" required value={form.from} onValueChange={from => setForm(current => ({ ...current, from }))} />
        <DatePicker label="To date" required min={form.from || undefined} value={form.to}
          onValueChange={to => setForm(current => ({ ...current, to }))} />
        <SearchableComboboxField {...dropdownProps('period')} label="Period" placeholder="Search periods…"
          options={type?.setup?.allowsHalfDay === false ? periodOptions.filter(option => option.value === 'Full day' || option.value === form.period) : periodOptions}
          onValueChange={period => {
            const selected = leavePeriods.find(item => item === period);
            setForm(current => ({ ...current, period: selected ?? '' }));
          }} />
        <SearchableComboboxField {...dropdownProps('handoverId')} label="Handover person" placeholder="Search name or staff number…"
          options={sortByStaffNumber(leaveHandoverDirectory.filter(person => person.isActive && person.id !== form.employeeId)).map(employeeOption)}
          onValueChange={handoverId => setForm(current => ({ ...current, handoverId }))} />
      </div>
      {employee && <ConfiguredRequestApprovers workflow="Leave" employeeId={employee.id} />}
      <label className="field">Reason &amp; handover notes
        <textarea className="input min-h-24 resize-y" required maxLength={1000} placeholder="Reason and handover details"
          value={form.reason} onChange={event => setForm(current => ({ ...current, reason: event.target.value }))} />
      </label>
      <label className="field">Certify letter attachment
        <input type="file" className="input min-w-0 py-2" disabled={readingCertificate} onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void attach(file);
        }} />
      </label>
      {readingCertificate && <p role="status" className="text-sm text-muted">Reading attachment…</p>}
      {certificate && <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="min-w-0 break-all">{certificate.name}</span>
        <Button type="button" variant="outline" size="sm" onClick={() => downloadLeaveCertificate(certificate)}>Download</Button>
        <Button type="button" variant="ghost" size="sm" disabled={readingCertificate} onClick={() => setCertificate(null)}>Remove attachment</Button>
      </div>}
      <div className="inline-note">
        <CalendarDays size={17} aria-hidden="true" />
        <div className="min-w-0 space-y-1">
          <p>{calendarDays > 0 && <strong>{calendarDays} {calendarDays === 1 ? 'day' : 'days'}. </strong>}
            Full days include weekends. Half-day leave counts as 0.5 day.</p>
          {employee && type && years.map(balanceYear => {
            const effectiveOn = balanceYear === year ? requestedStart : `${balanceYear}-01-01`;
            const balance = getLeaveBalance(employee, type, balanceYear, otherRequests, undefined, effectiveOn);
            const expiry = formatDate(balance.carryoverExpiresOn, expiryDateFormat);
            return <div key={balanceYear}>
              <p>
                <strong>{balanceYear} · {getEmploymentStatus(employee)} · {balance.available === null ? 'Unlimited' : `${balance.available} days available`}</strong>
                {balance.carryoverRemaining > 0 && ` · ${balance.carryoverRemaining} carried over`}
              </p>
              {balance.carryoverRemaining > 0 && <p>Carried days are valid through {expiry}.</p>}
              {balance.expiredCarryover > 0 && <p>Unused carryover expires after {expiry}.</p>}
            </div>;
          })}
          {form.period === 'Morning' && leaveRules.enforceMorningCutoff &&
            <p>Same-day morning requests must be submitted before {leaveRules.morningCutoff} Yangon time.</p>}
          {form.period === 'Afternoon' && leaveRules.requireAfternoonFingerprint &&
            <p>Afternoon leave requires a fingerprint check-in on the leave date.</p>}
          {isHalfDay && leaveRules.requireFullDayForEarlyDeparture &&
            <p>A recorded check-in and departure by {leaveRules.earlyDepartureCutoff} require full-day leave.</p>}
        </div>
      </div>
      <p className="text-xs leading-relaxed text-muted">Saving notifies the handover person in People HR. Send mail also opens an email draft for them.</p>
      <div className="modal-actions flex-wrap">
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={readingCertificate}>Save</Button>
        <Button type="submit" disabled={readingCertificate} variant="outline" value="send-mail"><Mail size={16} /> Send mail</Button>
      </div>
    </form>
    <LeaveRequestAlert error={error} onClose={() => setError('')} />
  </Modal>;
}
