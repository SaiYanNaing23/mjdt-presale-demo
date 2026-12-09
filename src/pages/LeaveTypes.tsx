import { useId, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { employmentStatuses, type LeaveTypePolicy, type LeaveTypeSetup } from '../data';
import { DEFAULT_CARRYOVER_EXPIRY, getLeaveTypeSetup } from '../leavePolicy';
import { formatEmployeeCatalogDate, readEmployeeRecordDate } from '../lib/employee-record-date';
import { useStore } from '../store';
import { AttendanceRegisterFilter, useAttendanceRegisterFilter } from './AttendanceRegisterFilter';
import { ProfileRemoveDialog } from './EmployeeProfileEditor';

const inputStyle = 'h-10 border-line bg-surface font-normal focus-visible:ring-sidebar-ring';
const secondaryButton = 'border-line bg-surface text-ink hover:bg-brand-light hover:text-brand focus-visible:ring-sidebar-ring';
const expiryReferenceYear = 2001;
const monthFormatter = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' });
const expiryFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const expiryMonths = Array.from({ length: 12 }, (_, month) => ({
  value: String(month + 1).padStart(2, '0'),
  label: monthFormatter.format(new Date(Date.UTC(expiryReferenceYear, month, 1))),
}));

function monthDays(month: string) {
  return new Date(Date.UTC(expiryReferenceYear, Number(month || '01'), 0)).getUTCDate();
}

function expiryLabel(date: string) {
  return expiryFormatter.format(new Date(`${expiryReferenceYear}-${date}T00:00:00Z`));
}

function LeaveTypeEditor({ type, onClose, onSaved }: {
  type?: LeaveTypePolicy;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { saveLeaveType } = useStore();
  const id = useId();
  const setup = type ? getLeaveTypeSetup(type) : undefined;
  const savedExpiry = type?.carryoverExpiresOn ?? DEFAULT_CARRYOVER_EXPIRY;
  const [month, setMonth] = useState(savedExpiry.slice(0, 2));
  const [day, setDay] = useState(String(Number(savedExpiry.slice(3))));
  const [carryover, setCarryover] = useState(String(type?.carryoverDays ?? 0));
  const [entitled, setEntitled] = useState(setup?.entitled ?? true);
  const [entitlementMonths, setEntitlementMonths] = useState(String(setup?.entitlementMonths ?? ''));
  const [entitlementDays, setEntitlementDays] = useState(String(setup?.entitlementDays ?? ''));
  const [allowHalfDay, setAllowHalfDay] = useState(setup?.allowsHalfDay ?? true);
  const [gender, setGender] = useState<LeaveTypeSetup['gender']>(setup?.gender ?? 'Both');
  const [carry, setCarry] = useState(setup?.carryToNextYear || Boolean(type?.carryoverDays));
  const [paid, setPaid] = useState(setup?.paid ?? false);
  const [openDropdown, setOpenDropdown] = useState<'gender' | 'month' | null>(null);
  const [error, setError] = useState('');
  const carryoverDays = Number(carryover);
  const expiryEnabled = carryoverDays > 0;
  const maxDay = monthDays(month);
  const expiry = month && /^\d{1,2}$/.test(day) && Number(day) >= 1 && Number(day) <= maxDay
    ? `${month}-${day.padStart(2, '0')}`
    : '';

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (expiryEnabled && !expiry) {
      setError('Enter an expiry month and a valid day.');
      return;
    }
    const values = new FormData(event.currentTarget);
    const number = (key: string) => {
      const value = values.get(key);
      return value === null || value === '' ? null : Number(value);
    };
    const maxDays = number('maxDays');
    const description = String(values.get('description') ?? '').normalize('NFC').trim();
    const annualDays = Object.fromEntries(employmentStatuses.map(status => {
      return [status, number(status) ?? (type ? null : maxDays)];
    })) as LeaveTypePolicy['annualDays'];
    const message = saveLeaveType({
      name: type && description === setup?.description ? type.name : description,
      annualDays,
      carryoverDays: carry ? carryoverDays : 0,
      carryoverExpiresOn: expiry || savedExpiry,
      setup: {
        code: String(values.get('code') ?? ''), description, maxDays, entitled, entitlementMonths: number('entitlementMonths'),
        entitlementDays: number('entitlementDays'), deductDays: number('deductDays'), allowsHalfDay: allowHalfDay, gender,
        monthlyLimit: number('monthlyLimit') ?? 0, carryToNextYear: carry, validYear: number('validYear'), paid,
      },
    }, type?.id);
    if (message) {
      setError(message);
      return;
    }
    onSaved();
  }

  return <Modal open onOpenChange={open => { if (!open) onClose(); }}
    title={type ? 'Edit leave type' : 'Add leave type'}
    description="Set up a leave type and its allowance rules."
    onEscapeKeyDown={event => {
      if (openDropdown) {
        event.preventDefault();
        setOpenDropdown(null);
      }
    }}>
    <form className="space-y-4 sm:space-y-5" onChange={() => setError('')} onSubmit={save}>
      <label className="field">Leave Type Code
        <Input name="code" defaultValue={setup?.code} required autoFocus maxLength={100} className={inputStyle} />
      </label>
      <label className="field">Leave Type Description
        <Input name="description" defaultValue={setup?.description} required maxLength={100} className={inputStyle} />
      </label>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="field">Max Allow Day(s)
          <Input name="maxDays" aria-label="Max Allow Day(s)" type="number" defaultValue={setup?.maxDays ?? ''} min={0} step={0.5}
            required={setup?.maxDays !== null} className={inputStyle} />
          <span className="text-xs font-normal text-muted">Per Year</span>
        </label>
        <fieldset className="grid min-w-0 gap-2">
          <legend className="mb-2 text-sm font-semibold text-ink">Entitle Status</legend>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            {(['Yes', 'No'] as const).map(label => <label key={label} className="flex items-center gap-2">
              <input type="radio" name="entitleStatus" className="accent-brand" checked={entitled === (label === 'Yes')}
                onChange={() => {
                  setEntitled(label === 'Yes');
                  if (label === 'No') { setEntitlementMonths(''); setEntitlementDays(''); }
                }} />{label}
            </label>)}
          </div>
        </fieldset>
        <label className="field">Entitle Month(s)
          <Input name="entitlementMonths" type="number" value={entitled ? entitlementMonths : ''}
            onChange={event => setEntitlementMonths(event.target.value)} min={0} step={1} disabled={!entitled} className={inputStyle} />
        </label>
        <label className="field">Entitle Day(s)
          <Input name="entitlementDays" type="number" value={entitled ? entitlementDays : ''}
            onChange={event => setEntitlementDays(event.target.value)} min={0} step={0.5} disabled={!entitled} className={inputStyle} />
        </label>
        <label className="field">Deduct Day(s)
          <Input name="deductDays" type="number" defaultValue={setup?.deductDays ?? ''} min={0} step={0.5} className={inputStyle} />
        </label>
        <SearchableComboboxField id={`${id}-gender`} label="Gender Allowance"
          options={(['Both', 'M', 'F'] as const).map(value => ({ value, label: value }))} value={gender} required
          open={openDropdown === 'gender'} onOpenChange={open => setOpenDropdown(current => open ? 'gender' : current === 'gender' ? null : current)}
          onValueChange={value => { if (value === 'Both' || value === 'M' || value === 'F') { setGender(value); setError(''); } }} />
        <label className="field">Not Exceed
          <Input name="monthlyLimit" aria-label="Not Exceed" type="number" defaultValue={setup?.monthlyLimit ?? 0} min={0} step={0.5} required className={inputStyle} />
          <span className="text-xs font-normal text-muted">Entitle Days Per Month</span>
        </label>
      </div>
      <div className="flex flex-wrap gap-4">
        <div className="flex items-center gap-2"><Checkbox id={`${id}-half`} checked={allowHalfDay}
          onCheckedChange={checked => setAllowHalfDay(checked === true)} /><label htmlFor={`${id}-half`} className="text-sm font-semibold">Is Half Status?</label></div>
        <div className="flex items-center gap-2"><Checkbox id={`${id}-paid`} checked={paid}
          onCheckedChange={checked => setPaid(checked === true)} /><label htmlFor={`${id}-paid`} className="text-sm font-semibold">Is Pay Leave</label></div>
      </div>
      <fieldset className="min-w-0">
        <legend className="text-sm font-bold text-ink">Annual allowance by employment status</legend>
        <p className="mt-1 text-xs leading-relaxed text-ink/70">{type ? 'Leave blank for unlimited days.' : 'Blank fields use Max Allow Day(s).'} Use 0 for no allowance.</p>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
          {employmentStatuses.map(status => <label key={status} className="grid min-w-0 gap-2 text-xs font-semibold text-ink">
            {status} days
            <Input type="number" name={status} defaultValue={type?.annualDays[status] ?? ''}
              min={0} step={0.5} className={inputStyle} />
          </label>)}
        </div>
      </fieldset>
      <fieldset className="min-w-0 rounded-lg border border-line bg-background p-4">
        <legend className="sr-only">Carryover</legend>
        <div className="flex items-center gap-2">
          <Checkbox id={`${id}-carry`} checked={carry} onCheckedChange={checked => {
            setCarry(checked === true);
            if (checked !== true) setCarryover('0');
          }} />
          <label htmlFor={`${id}-carry`} className="text-sm font-semibold">Is Carry to Next Year?</label>
        </div>
        {carry && <label className="field mt-3 sm:max-w-48">Valid Year
          <Input name="validYear" type="number" defaultValue={setup?.validYear ?? ''} min={0} step={1} className={inputStyle} />
        </label>}
        <label className="mt-3 grid gap-2 text-xs font-semibold text-ink sm:max-w-48">
          Carryover limit (days)
          <Input type="number" value={carryover} min={0} step={0.5} onChange={event => {
            setCarryover(event.target.value);
            setOpenDropdown(null);
            if (Number(event.target.value) > 0) setCarry(true);
          }} className={inputStyle} />
        </label>
        {expiryEnabled && <div className="mt-3 grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-start gap-3">
          <SearchableComboboxField id={`${id}-expiry-month`} label="Expiry month" options={expiryMonths}
            value={month} required className="text-xs text-ink" open={openDropdown === 'month'}
            onOpenChange={open => setOpenDropdown(current => open ? 'month' : current === 'month' ? null : current)} onValueChange={value => {
              setMonth(value);
              if (value && Number(day) > monthDays(value)) setDay(String(monthDays(value)));
              setError('');
            }} />
          <label className="grid min-w-0 gap-2 text-xs font-semibold text-ink">
            Expiry day
            <Input type="number" value={day} min={1} max={maxDay} step={1} required
              onChange={event => setDay(event.target.value)} className={inputStyle} />
          </label>
          {expiry && <p className="col-span-2 text-xs font-medium leading-relaxed text-brand">
            Carried days are valid through {expiryLabel(expiry)} of the next year.
          </p>}
        </div>}
      </fieldset>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <div className="modal-actions">
        <Button type="button" variant="outline" onClick={onClose} className={secondaryButton}>Cancel</Button>
        <Button type="submit" className="focus-visible:ring-sidebar-ring">Save leave type</Button>
      </div>
    </form>
  </Modal>;
}

type CatalogAction = { kind: 'add' } | { kind: 'edit' | 'remove'; id: string };
type CatalogRow = LeaveTypePolicy & { setup: LeaveTypeSetup };
const yesNo = (value: boolean) => value ? 'Y' : 'N';
const days = (value: number | null) => value === null ? undefined : String(value);
const catalogFields: readonly { label: string; read: (row: CatalogRow) => string | undefined; date?: boolean }[] = [
  { label: 'Leave Type Code', read: row => row.setup.code },
  { label: 'Leave Type Description', read: row => row.setup.description },
  { label: 'Max Days Per Budget Year', read: row => days(row.setup.maxDays) },
  { label: 'Entitle Status', read: row => yesNo(row.setup.entitled) },
  { label: 'Entitle Month(s)', read: row => days(row.setup.entitlementMonths) },
  { label: 'Entitle Day(s)', read: row => days(row.setup.entitlementDays) },
  { label: 'Deduct Day(s)', read: row => days(row.setup.deductDays) },
  { label: 'Is Half Status?', read: row => yesNo(row.setup.allowsHalfDay) },
  { label: 'Gender', read: row => row.setup.gender },
  { label: 'Not Exceed', read: row => days(row.setup.monthlyLimit) },
  { label: 'Is Carry to Next Year?', read: row => yesNo(row.setup.carryToNextYear) },
  { label: 'Is Pay Leave', read: row => yesNo(row.setup.paid) },
  { label: 'Created Date', date: true, read: row => row.createdAt },
  { label: 'Updated Date', date: true, read: row => row.updatedAt },
];

export function LeaveTypes() {
  const { leaveTypes, removeLeaveType, toast } = useStore();
  const headingId = useId();
  const [action, setAction] = useState<CatalogAction | null>(null);
  const rows = leaveTypes.map(type => ({ ...type, setup: getLeaveTypeSetup(type) }));
  const { applied, filtered, setApplied } = useAttendanceRegisterFilter(catalogFields, rows);
  const paging = usePagination(filtered, JSON.stringify(applied), 10);
  const selected = action && 'id' in action ? leaveTypes.find(type => type.id === action.id) : undefined;
  const adding = action?.kind === 'add';
  const sample = rows.find(row => row.id === 'casual-leave' && readEmployeeRecordDate(row.createdAt));

  function saved() {
    if (adding) paging.setPage(1);
    setAction(null);
    toast('Leave type saved.');
  }

  function remove() {
    if (!selected) return 'Leave type could not be found.';
    const message = removeLeaveType(selected.id);
    if (!message) toast('Leave type removed.');
    return message;
  }

  return <>
    <section className="panel" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id={headingId} className="text-base font-extrabold text-ink">Leave Type</h2>
        </div>
        <Button type="button" onClick={() => setAction({ kind: 'add' })} className="focus-visible:ring-sidebar-ring">
          <Plus aria-hidden="true" /> Add leave type
        </Button>
      </div>
      <AttendanceRegisterFilter fields={catalogFields} onApply={setApplied} sample={sample?.createdAt ? {
        field: 'Created Date', query: sample.createdAt.slice(0, 10),
        label: `Leave types created ${formatEmployeeCatalogDate(sample.createdAt).slice(0, 10)}`,
      } : undefined} />
      {applied && <>
        <div className="table-wrap"><table className="data-table" aria-label="Leave types">
          <thead><tr>{catalogFields.map(field => <th scope="col" key={field.label}>{field.label}</th>)}
            <th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{paging.items.map(type => <tr key={type.id}>
            {catalogFields.map(field => {
              const value = field.read(type);
              return <td key={field.label} className="tabular-nums">
                {field.date ? (value ? formatEmployeeCatalogDate(value) : 'Not recorded') : value ?? 'Not set'}
                {field.label === 'Is Carry to Next Year?' && type.carryoverDays > 0 && <span className="person-meta">
                  Through {expiryLabel(type.carryoverExpiresOn ?? DEFAULT_CARRYOVER_EXPIRY)}
                </span>}
              </td>;
            })}
            <td><div className="flex gap-1">
              <Button type="button" variant="outline" size="sm" aria-label={`Edit leave type: ${type.setup.description}`}
                onClick={() => setAction({ kind: 'edit', id: type.id })}>Edit</Button>
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove leave type: ${type.setup.description}`}
                onClick={() => setAction({ kind: 'remove', id: type.id })}><Trash2 aria-hidden="true" /></Button>
            </div></td>
          </tr>)}
          {!paging.total && <tr><td colSpan={catalogFields.length + 1} className="text-muted">No matching leave types.</td></tr>}</tbody>
        </table></div>
        {paging.total > paging.pageSize && <Pagination {...paging} />}
      </>}
    </section>
    {(adding || (action?.kind === 'edit' && selected)) && <LeaveTypeEditor key={selected?.id ?? 'new'}
      type={selected} onClose={() => setAction(null)} onSaved={saved} />}
    <ProfileRemoveDialog open={action?.kind === 'remove' && !!selected} onOpenChange={open => { if (!open) setAction(null); }}
      title="Remove leave type" description={`Remove ${selected?.name ?? ''} from this list?`}
      removeLabel="Remove leave type" onRemove={remove} />
  </>;
}
