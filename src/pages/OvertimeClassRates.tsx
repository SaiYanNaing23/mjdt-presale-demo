import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { EmptyState, Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { formatEmployeeCatalogDate } from '../lib/employee-record-date';
import { classScheduleRates, overtimeRateDays, type OvertimeRateDay } from '../overtimeWeekly';
import { useStore } from '../store';
import { ProfileRemoveDialog } from './EmployeeProfileEditor';

type Edit = { classType: string; rows: { day: string; minutes: string }[]; existing: boolean };
const emptyDay = { day: '', minutes: '' };
const dayChoices = Array.from({ length: 7 }, (_, index) => ({ value: String(index + 1), label: String(index + 1) }));

function totalHours(value: string | number) {
  if (value === '' || !Number.isSafeInteger(Number(value)) || Number(value) < 0) return 'Enter minutes';
  const minutes = Number(value);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

export function OvertimeClassRatesPage() {
  const { employeeClassTypes, overtimeSetup, saveOvertimeClassRate } = useStore();
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<Edit | null>(null);
  const [removing, setRemoving] = useState<string>();
  const [error, setError] = useState('');
  const schedules = employeeClassTypes.flatMap(staffClass => {
    const rates = classScheduleRates(overtimeSetup, staffClass.id).filter(rule => rule.enabled);
    if (!rates.length) return [];
    const createdAt = rates.flatMap(rule => rule.createdAt ? [rule.createdAt] : []).sort()[0];
    const updatedAt = rates.flatMap(rule => rule.updatedAt ? [rule.updatedAt] : []).sort().at(-1);
    return [{
      staffClass, rates, code: staffClass.code || staffClass.id,
      created: createdAt ? formatEmployeeCatalogDate(createdAt) : 'Date not recorded',
      updated: updatedAt ? formatEmployeeCatalogDate(updatedAt) : 'Never updated',
    }];
  });
  const search = query.trim().toLowerCase();
  const filtered = schedules.filter(({ staffClass, code, created, updated }) =>
    [staffClass.name, code, created, updated].some(value => value.toLowerCase().includes(search)));
  const paging = usePagination(filtered, search, 10);
  const classOptions = employeeClassTypes.filter(staffClass => draft?.classType === staffClass.id
    || !schedules.some(schedule => schedule.staffClass.id === staffClass.id));
  const selected = employeeClassTypes.find(item => item.id === draft?.classType);

  function edit(classType: string, rows: OvertimeRateDay[]) {
    setDraft({ classType, rows: rows.map(row => ({ day: String(row.day), minutes: String(row.minutes) })), existing: true });
    setError('');
  }
  function changeRow(index: number, patch: Partial<Edit['rows'][number]>) {
    setDraft(current => current && { ...current, rows: current.rows.map((row, position) => position === index ? { ...row, ...patch } : row) });
    setError('');
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const result = saveOvertimeClassRate(draft.classType, draft.rows.map(row => ({ day: Number(row.day), minutes: Number(row.minutes) })));
    if (result) setError(result);
    else setDraft(null);
  }

  return <>
    <div className="page-heading">
      <h1 className="page-title">Overtime Rate Setup</h1>
      <Button type="button" disabled={schedules.length === employeeClassTypes.length}
        onClick={() => { setDraft({ classType: '', rows: [emptyDay], existing: false }); setError(''); }}>
        <Plus size={16} />Add schedule
      </Button>
    </div>
    <section className="panel">
      <div className="toolbar"><Input type="search" aria-label="Filter overtime rate schedules" placeholder="Class code, name or date"
        className="max-w-sm" value={query} onChange={event => setQuery(event.target.value)} /></div>
      <div className="table-wrap"><table className="data-table" aria-label="Overtime rate schedules">
        <thead><tr>{['Class Code', 'Class Name', 'Created Date', 'Updated Date', 'Actions'].map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{paging.items.map(({ staffClass, code, rates, created, updated }) => <tr key={staffClass.id}>
          <td>{code}</td><td>{staffClass.name}</td><td>{created}</td><td>{updated}</td>
          <td><div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" aria-label={`Edit ${staffClass.name} schedule`}
              onClick={() => edit(staffClass.id, overtimeRateDays(rates))}>Edit</Button>
            <Button type="button" variant="outline" size="sm" aria-label={`Remove ${staffClass.name} schedule`}
              onClick={() => setRemoving(staffClass.id)}>Remove</Button>
          </div></td>
        </tr>)}</tbody>
      </table></div>
      {!filtered.length && <EmptyState title="No overtime rate schedules found" description="Search another class or add a schedule." />}
      <Pagination {...paging} />
    </section>
    <Modal open={Boolean(draft)} onOpenChange={open => { if (!open) setDraft(null); }}
      title={draft?.existing ? 'Edit overtime rate schedule' : 'Add overtime rate schedule'}
      description="Set the standard minutes for each day count.">
      {draft && <form className="modal-form" onSubmit={submit} noValidate>
        <div className="form-grid">
          {draft.existing ? <label className="field">Class Code<Input readOnly value={selected?.code || selected?.id || ''} /></label>
            : <SearchableComboboxField id="weekly-rate-class" label="Class Code" required value={draft.classType}
              options={classOptions.map(item => ({ value: item.id, label: item.code || item.id }))}
              onValueChange={classType => { setDraft({ ...draft, classType }); setError(''); }} />}
          <label className="field">Class Type Name<Input readOnly value={selected?.name ?? ''} /></label>
        </div>
        <div className="space-y-3" aria-label="Schedule days" role="group">
          {draft.rows.map((row, index) => <div className="grid items-end gap-2 rounded-lg border border-line p-3 sm:grid-cols-[1fr_1fr_1fr_auto]" key={index}>
            <SearchableComboboxField id={`weekly-rate-day-${index}`} label="Day" required options={dayChoices}
              value={row.day} onValueChange={day => changeRow(index, { day })} />
            <label className="field">Total Minutes
              <Input type="number" inputMode="numeric" min={1} max={10080} required value={row.minutes}
                onChange={event => changeRow(index, { minutes: event.target.value })} />
            </label>
            <label className="field">Total Hour(s)<Input readOnly value={totalHours(row.minutes)} /></label>
            <Button type="button" variant="outline" size="icon" aria-label={`Remove day row ${index + 1}`}
              onClick={() => setDraft({ ...draft, rows: draft.rows.filter((_, position) => position !== index) })}><Trash2 size={16} /></Button>
          </div>)}
        </div>
        <Button type="button" variant="outline" disabled={draft.rows.length >= dayChoices.length}
          onClick={() => setDraft({ ...draft, rows: [...draft.rows, emptyDay] })}><Plus size={16} />Add day</Button>
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        <div className="modal-actions">
          <Button type="button" variant="outline" onClick={() => setDraft(null)}>Cancel</Button>
          <Button type="submit">Save schedule</Button>
        </div>
      </form>}
    </Modal>
    <ProfileRemoveDialog open={Boolean(removing)} onOpenChange={open => { if (!open) setRemoving(undefined); }}
      title="Remove overtime rate schedule" description={employeeClassTypes.find(item => item.id === removing)?.name ?? ''}
      removeLabel="Remove schedule" onRemove={() => removing ? saveOvertimeClassRate(removing, null) : null} />
  </>;
}
