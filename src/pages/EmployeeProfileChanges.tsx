import { useId, useState } from 'react';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import { Badge, EmptyState, Modal } from '../components/ui';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { Pagination, usePagination } from '../components/pagination';
import { formatDate, type Employee, type EmployeeEducationRecord, type EmployeeTaxStatus } from '../data';
import {
  contactFieldLabels, employeeContactInformation, profileChangeLabels, profileChangeNoteLimit, taxStatusLabels,
  type EmployeeProfileChange, type EmployeeProfileChangeRequest,
} from '../employeeProfileChanges';
import { formatEmployeeRecordDate } from '../lib/employee-record-date';
import { useStore } from '../store';
import { InlineEmployeeProfileForm, ProfileFields, type ProfileFormField } from './EmployeeProfileEditor';
import { useEmployeeProfileDraft } from './EmployeeProfileDraft';

const statuses = ['Pending', 'Approved', 'Rejected'] as const;
const tones = { Pending: 'orange', Approved: 'green', Rejected: 'red' } as const;
const dateOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
const notRecorded = 'Not recorded';
const contactKeys = Object.keys(contactFieldLabels) as (keyof typeof contactFieldLabels)[];
const taxStatusKeys = Object.keys(taxStatusLabels) as (keyof EmployeeTaxStatus)[];
const taxAmountFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const contactFields: ProfileFormField[] = [
  { name: 'phone', label: contactFieldLabels.phone, maxLength: 40, type: 'tel' },
  { name: 'emergencyPhone', label: contactFieldLabels.emergencyPhone, maxLength: 40, type: 'tel' },
  { name: 'address', label: contactFieldLabels.address, renderControl: ({ name, defaultValue }) =>
    <label className="field">{contactFieldLabels.address}<textarea className="input min-h-24" rows={3}
      name={name} defaultValue={defaultValue} maxLength={500} /></label> },
];
const taxStatusFormFields: ProfileFormField[] = [
  ...(['enabled', 'father', 'mother', 'spouse'] as const).map(name => ({ name, label: taxStatusLabels[name], type: 'checkbox' as const })),
  { name: 'childCount', label: taxStatusLabels.childCount, type: 'number', min: 0, step: 1 },
  ...(['employeeLifeInsurance', 'spouseLifeInsurance'] as const).map(name => ({
    name, label: taxStatusLabels[name], type: 'number' as const, min: 0, max: 1_000_000_000, step: '0.01',
  })),
];

function formatTaxStatus(value: EmployeeTaxStatus[keyof EmployeeTaxStatus] | undefined) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return value === undefined ? notRecorded : taxAmountFormat.format(value);
}

export function ProfileChangeStatus({ request }: { request?: EmployeeProfileChangeRequest }) {
  if (!request) return null;
  return <div className="my-3 flex flex-wrap items-center gap-2 rounded-md bg-background px-3 py-2 text-sm" role="status">
    <Badge tone={tones[request.status]}>{request.status}</Badge>
    <span>{request.status === 'Pending' ? 'Your request is awaiting HR review.' : request.note || `HR ${request.status.toLowerCase()} your last request.`}</span>
  </div>;
}

export function EmployeeContactDetails({ employee }: { employee: Employee }) {
  const { currentUser, canManageUsers, isWorkspaceAdmin, employeeProfileChanges, requestEmployeeProfileChange, updateEmployeeProfile } = useStore();
  const draft = useEmployeeProfileDraft();
  const selfService = !isWorkspaceAdmin && currentUser?.employeeId === employee.id;
  const request = employeeProfileChanges.find(record => record.employeeId === employee.id && record.change.kind === 'contact');
  const contacts = employeeContactInformation(employee);
  const canEdit = (canManageUsers || selfService) && !(selfService && request?.status === 'Pending');
  const inline = draft && canEdit;

  function save({ phone, address, emergencyPhone }: Record<string, string>, changed: ReadonlySet<string>) {
    return selfService ? requestEmployeeProfileChange(employee.id, { kind: 'contact', values: { phone, address, emergencyPhone } })
      : updateEmployeeProfile(employee.id, current => ({
        ...(changed.has('phone') ? { phone } : {}),
        ...(changed.has('address') || changed.has('emergencyPhone') ? { staffInformation: {
          ...current.staffInformation,
          ...(changed.has('address') ? { address } : {}),
          ...(changed.has('emergencyPhone') ? { emergencyPhone } : {}),
        } } : {}),
      }));
  }

  return <section className="mt-5 space-y-2" aria-label="Contact information">
    <h2 className="text-base font-bold text-ink">Contact information</h2>
    {inline ? <InlineEmployeeProfileForm tab="personal" fields={contactFields} values={contacts} onSave={save} />
      : <ProfileFields fields={Object.fromEntries(contactKeys.map(key => [contactFieldLabels[key], contacts[key] || notRecorded]))} />}
    {selfService && <ProfileChangeStatus request={request} />}
  </section>;
}

export function EmployeeTaxStatusDetails({ employee }: { employee: Employee }) {
  const { currentUser, canManageUsers, isWorkspaceAdmin, employeeProfileChanges, requestEmployeeProfileChange, updateEmployeeProfile } = useStore();
  const draft = useEmployeeProfileDraft();
  const selfService = !isWorkspaceAdmin && currentUser?.employeeId === employee.id;
  const request = employeeProfileChanges.find(record => record.employeeId === employee.id && record.change.kind === 'tax');
  const status = employee.taxStatus;
  const headingId = useId();
  const canEdit = !(selfService && request?.status === 'Pending');
  if (!selfService && !canManageUsers) return null;

  const formValues = Object.fromEntries(taxStatusKeys.map(key => {
    const value = status?.[key];
    return [key, typeof value === 'boolean' ? value ? 'on' : '' : String(value ?? '')];
  }));

  function save(values: Record<string, string>, changed: ReadonlySet<string>) {
    const taxStatus = {
      enabled: values.enabled === 'on', father: values.father === 'on', mother: values.mother === 'on', spouse: values.spouse === 'on',
      childCount: Number(values.childCount), employeeLifeInsurance: Number(values.employeeLifeInsurance), spouseLifeInsurance: Number(values.spouseLifeInsurance),
    };
    return selfService ? requestEmployeeProfileChange(employee.id, { kind: 'tax', values: taxStatus })
      : updateEmployeeProfile(employee.id, current => ({ taxStatus: {
        ...taxStatus,
        ...current.taxStatus,
        ...Object.fromEntries(taxStatusKeys.filter(key => changed.has(key)).map(key => [key, taxStatus[key]])),
      } }));
  }

  return <section className="mt-6 space-y-2" aria-labelledby={headingId}>
    <h2 id={headingId} className="text-base font-bold text-ink">Tax status</h2>
    {draft && canEdit ? <InlineEmployeeProfileForm tab="tax" fields={taxStatusFormFields} values={formValues} onSave={save} />
      : <ProfileFields fields={Object.fromEntries(taxStatusKeys.map(key => [taxStatusLabels[key], formatTaxStatus(status?.[key])]))} />}
    {selfService && <ProfileChangeStatus request={request} />}
  </section>;
}

function ProfileFieldChanges({ rows }: { rows: { field: string; before: string; after: string }[] }) {
  return <div className="table-wrap" tabIndex={0}>
    <table className="data-table"><thead><tr><th scope="col">Field</th><th scope="col">Current at submission</th><th scope="col">Requested</th></tr></thead>
      <tbody>{rows.map(({ field, before, after }) => <tr key={field}><th scope="row">{field}</th>
        <td className="whitespace-normal">{before}</td><td className="whitespace-normal">{after}</td></tr>)}</tbody>
    </table>
  </div>;
}

function ProfileListChanges({ before, after, empty }: { before: string[]; after: string[]; empty: string }) {
  return <div className="grid gap-4 sm:grid-cols-2">
    {([['Current at submission', before], ['Requested', after]] as const).map(([label, records]) =>
      <section className="min-w-0 rounded-lg border border-line p-3" key={label}>
        <h3 className="font-semibold">{label}</h3>
        {records.length ? <ul className="mt-2 space-y-2 break-words text-sm">{records.map((record, index) => <li key={index}>{record}</li>)}</ul>
          : <p className="mt-2 text-sm text-muted">{empty}</p>}
      </section>)}
  </div>;
}

function describeEducation(record: EmployeeEducationRecord) {
  return [record.institution, record.qualification, record.degree, record.fieldOfStudy, record.location, record.country,
    record.fromDate && `From ${formatDate(record.fromDate, dateOptions)}`, record.toDate && `To ${formatDate(record.toDate, dateOptions)}`,
    record.graduationYear].filter(Boolean).join(' · ');
}

function ProfileChangeComparison({ change, describeFamily }: {
  change: EmployeeProfileChange;
  describeFamily: (member: Extract<EmployeeProfileChange, { kind: 'family' }>['before'][number]) => string;
}) {
  if (change.kind === 'contact') {
    return <ProfileFieldChanges rows={contactKeys.filter(key => change.before[key] !== change.after[key]).map(key => ({
      field: contactFieldLabels[key], before: change.before[key] || notRecorded, after: change.after[key] || notRecorded,
    }))} />;
  }
  if (change.kind === 'tax') {
    return <ProfileFieldChanges rows={taxStatusKeys.filter(key => change.before?.[key] !== change.after[key]).map(key => ({
      field: taxStatusLabels[key], before: formatTaxStatus(change.before?.[key]), after: formatTaxStatus(change.after[key]),
    }))} />;
  }
  if (change.kind === 'education') {
    return <ProfileListChanges before={change.before.map(describeEducation)} after={change.after.map(describeEducation)} empty="No education records" />;
  }
  return <ProfileListChanges before={change.before.map(describeFamily)} after={change.after.map(describeFamily)} empty="No family members" />;
}

export function EmployeeProfileChangesPage({ initialRequestId }: { initialRequestId?: string | null }) {
  const { employeeProfileChanges, employees, employeeCodeRecords, reviewEmployeeProfileChange, currentUser, toast } = useStore();
  const [status, setStatus] = useState<string>(initialRequestId ? '' : 'Pending');
  const [query, setQuery] = useState('');
  const [requestId, setRequestId] = useState(initialRequestId ?? '');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const filterId = useId();
  const directory = new Map(employees.map(employee => [employee.id, employee]));
  const requests = employeeProfileChanges.filter(request => {
    const employee = directory.get(request.employeeId);
    return (!status || request.status === status)
      && [employee?.name, employee?.staffNo, request.employeeId, profileChangeLabels[request.change.kind]]
        .join(' ').toLowerCase().includes(query.trim().toLowerCase());
  });
  const paging = usePagination(requests, `${status}:${query}`, 10);
  const selected = employeeProfileChanges.find(request => request.id === requestId);
  const reviewerCanDecide = selected?.status === 'Pending' && selected.employeeId !== currentUser?.employeeId;
  const describeFamily = (member: Extract<EmployeeProfileChangeRequest['change'], { kind: 'family' }>['before'][number]) =>
    [member.name, member.relationship, member.dateOfBirth && formatDate(member.dateOfBirth, dateOptions),
      employeeCodeRecords.occupation.find(item => item.id === member.occupationId)?.name].filter(Boolean).join(' · ');

  function select(id: string) {
    setRequestId(id);
    setNote('');
    setError('');
  }

  function review(decision: 'Approved' | 'Rejected') {
    if (!selected) return;
    const result = reviewEmployeeProfileChange(selected.id, decision, note);
    if (result) return setError(result);
    select('');
    toast(`Staff information update ${decision.toLowerCase()}.`);
  }

  return <>
    <div className="page-heading"><h1 className="page-title">Staff information updates</h1></div>
    <section className="panel min-w-0">
      <div className="toolbar flex-wrap items-end">
        <label className="field w-full sm:w-64">Employee<Input type="search" placeholder="Name or staff number" value={query}
          onChange={event => setQuery(event.currentTarget.value)} /></label>
        <SearchableComboboxField id={filterId} label="Status" className="w-full sm:w-48" value={status} onValueChange={setStatus}
          options={[{ value: '', label: 'All statuses' }, ...statuses.map(value => ({ value, label: value }))]} />
      </div>
      {requests.length > 0 ? <div className="table-wrap" role="region" aria-label="Staff information requests" tabIndex={0}>
        <table className="data-table"><thead><tr>{['Staff No', 'Staff Name', 'Information', 'Requested', 'Status', 'Actions']
          .map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{paging.items.map(request => {
            const employee = directory.get(request.employeeId);
            return <tr key={request.id}>
              <td>{employee?.staffNo || request.employeeId}</td><td>{employee?.name ?? 'Employee unavailable'}</td>
              <td>{profileChangeLabels[request.change.kind]}</td><td>{formatEmployeeRecordDate(request.submittedAt)}</td>
              <td><Badge tone={tones[request.status]}>{request.status}</Badge></td><td><Button type="button" size="sm" variant="outline"
                onClick={() => select(request.id)}>Review</Button></td>
            </tr>;
          })}</tbody></table>
      </div> : <EmptyState title="No matching staff information requests" description="Employee updates appear here after submission." />}
      <Pagination {...paging} numbered />
    </section>
    <Modal open={!!selected} onOpenChange={open => { if (!open) select(''); }} title="Review staff information"
      description={selected ? `${directory.get(selected.employeeId)?.name ?? selected.employeeId} · ${profileChangeLabels[selected.change.kind]}` : ''}>
      {selected && <div className="space-y-4">
        <ProfileChangeComparison change={selected.change} describeFamily={describeFamily} />
        {reviewerCanDecide ? <>
          <label className="field">Review note<textarea className="input min-h-20" rows={3} maxLength={profileChangeNoteLimit}
            value={note} onChange={event => { setNote(event.currentTarget.value); setError(''); }} /></label>
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => review('Rejected')}>Reject</Button>
            <Button type="button" onClick={() => review('Approved')}>Approve</Button>
          </div>
        </> : <ProfileChangeStatus request={selected} />}
      </div>}
    </Modal>
  </>;
}
