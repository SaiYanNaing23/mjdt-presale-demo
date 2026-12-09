import { useState, type FormEvent, type ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { EmptyState, Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { formatDate } from '../data';
import { formatEmployeeCatalogDate } from '../lib/employee-record-date';
import { editableOvertimeWeeks, overtimeMonthSchedules, overtimePeriodDays, type OvertimeWeekDraft } from '../overtimeWeekly';
import { demoPayrollWindow } from '../payrollProcess';
import { useStore } from '../store';
import { ProfileRemoveDialog } from './EmployeeProfileEditor';

type Edit = { month: string; weeks: OvertimeWeekDraft[]; existing: boolean };
const weekChoices = Array.from({ length: 6 }, (_, index) => ({ value: String(index + 1), label: String(index + 1) }));
const monthName = (month: string) => formatDate(`${month}-01`, { month: 'long', year: 'numeric' });
const dateName = (date: string) => formatDate(date, { day: '2-digit', month: '2-digit', year: 'numeric' });

export function OvertimePeriodSchedules({ categories }: { categories: ReactNode }) {
  const { overtimeSetup, payrollPeriodWindow, financialYear, saveOvertimeMonthSchedule } = useStore();
  const [query, setQuery] = useState('');
  const [edit, setEdit] = useState<Edit | null>(null);
  const [remove, setRemove] = useState('');
  const [error, setError] = useState('');
  const months = overtimeMonthSchedules(overtimeSetup, payrollPeriodWindow ?? financialYear ?? demoPayrollWindow);
  const existing = months.filter(month => month.weeks.length).reverse();
  const available = months.filter(month => !month.weeks.length);
  const month = months.find(item => item.month === edit?.month);
  const search = query.trim().toLowerCase();
  const rows = existing.filter(item => monthName(item.month).toLowerCase().includes(search)
    || [item.month, dateName(item.from), dateName(item.to)].some(value => value.includes(search)));
  const paging = usePagination(rows, search, 10);

  function changeWeek(index: number, patch: Partial<OvertimeWeekDraft>) {
    setEdit(current => current && { ...current, weeks: current.weeks.map((week, position) => position === index ? { ...week, ...patch } : week) });
    setError('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!edit) return;
    const message = saveOvertimeMonthSchedule(edit.month, edit.weeks, !edit.existing);
    if (message) setError(message);
    else setEdit(null);
  }

  return <>
    <section className="panel" aria-label="Overtime month schedules">
      <div className="toolbar flex-wrap">
        {categories}
        <Input type="search" aria-label="Filter overtime months" placeholder="Search month or date"
          className="max-w-xs" value={query} onChange={event => setQuery(event.target.value)} />
        <Button type="button" disabled={!available.length}
          onClick={() => { setEdit({ month: '', weeks: [{ weekNumber: 1, from: '', to: '' }], existing: false }); setError(''); }}>
          <Plus size={16} />Add month
        </Button>
      </div>
      <div className="table-wrap"><table className="data-table" aria-label="Overtime period listing">
        <thead><tr>{['Month', 'Start Date', 'End Date', 'Created Date', 'Updated Date', 'Actions'].map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{paging.items.map(item => {
          const name = monthName(item.month);
          const created = item.weeks.flatMap(week => week.createdAt ? [week.createdAt] : []).sort()[0];
          const updated = item.weeks.flatMap(week => week.updatedAt ? [week.updatedAt] : []).sort().at(-1);
          return <tr key={item.month}>
            <td>{name}</td><td>{dateName(item.from)}</td><td>{dateName(item.to)}</td>
            <td>{created ? formatEmployeeCatalogDate(created) : 'Date not recorded'}</td>
            <td>{updated ? formatEmployeeCatalogDate(updated) : 'Never updated'}</td>
            <td><div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" aria-label={`Edit ${name}`}
                onClick={() => { setEdit({ month: item.month, weeks: editableOvertimeWeeks(item.weeks), existing: true }); setError(''); }}>Edit</Button>
              <Button type="button" variant="outline" size="sm" aria-label={`Remove ${name}`}
                onClick={() => setRemove(item.month)}>Remove</Button>
            </div></td>
          </tr>;
        })}</tbody>
      </table></div>
      {!rows.length && <EmptyState title="No overtime months found" description="Search another month or add a schedule." />}
      <Pagination {...paging} />
    </section>
    <Modal open={Boolean(edit)} onOpenChange={open => { if (!open) setEdit(null); }}
      title={edit?.existing ? 'Edit overtime month' : 'Add overtime month'} description="Set the weeks used by OT Weekly Process."
      className="sm:max-w-3xl">
      {edit && <form className="modal-form" onSubmit={submit} noValidate>
        <div className="grid gap-3 sm:grid-cols-3">
          {edit.existing ? <label className="field">Month<Input readOnly value={monthName(edit.month)} /></label>
            : <SearchableComboboxField id="overtime-period-month" label="Month" required value={edit.month}
              options={available.map(item => ({ value: item.month, label: monthName(item.month) }))}
              onValueChange={value => {
                setEdit({ ...edit, month: value, weeks: [{ weekNumber: 1, from: '', to: '' }] }); setError('');
              }} />}
          <DatePicker label="Start Date" value={month?.from ?? ''} disabled />
          <DatePicker label="End Date" value={month?.to ?? ''} disabled />
        </div>
        <div className="grid gap-3">
          {edit.weeks.map((week, index) => <fieldset aria-label={`Week row ${index + 1}`} key={week.id ?? `new-${index}`}
            className="grid min-w-0 items-end gap-2 rounded-lg border border-line p-3 sm:grid-cols-[minmax(5rem,1fr)_minmax(8rem,2fr)_minmax(8rem,2fr)_6rem_auto]">
            <SearchableComboboxField id={`overtime-week-number-${index}`} label="Week" options={weekChoices} required
              value={week.weekNumber ? String(week.weekNumber) : ''} onValueChange={value => changeWeek(index, { weekNumber: Number(value) })} />
            <DatePicker label="From Date" value={week.from} min={month?.from} max={month?.to} required
              onValueChange={from => changeWeek(index, { from })} />
            <DatePicker label="To Date" value={week.to} min={week.from || month?.from} max={month?.to} required
              onValueChange={to => changeWeek(index, { to })} />
            <label className="field">Total Day(s)<Input readOnly value={overtimePeriodDays(week.from, week.to)} /></label>
            <Button type="button" variant="outline" size="icon" aria-label={`Remove week row ${index + 1}`}
              onClick={() => setEdit({ ...edit, weeks: edit.weeks.filter((_, position) => index !== position) })}><Trash2 size={16} /></Button>
          </fieldset>)}
        </div>
        <Button type="button" variant="outline" disabled={edit.weeks.length >= weekChoices.length || !month}
          onClick={() => {
            const next = weekChoices.find(option => !edit.weeks.some(week => String(week.weekNumber) === option.value));
            setEdit({ ...edit, weeks: [...edit.weeks, { weekNumber: Number(next?.value ?? 0), from: '', to: '' }] });
          }}><Plus size={16} />Add week</Button>
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        <div className="modal-actions">
          <Button type="button" variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
          <Button type="submit">Save month</Button>
        </div>
      </form>}
    </Modal>
    <ProfileRemoveDialog open={Boolean(remove)} onOpenChange={open => { if (!open) setRemove(''); }}
      title="Remove overtime month" description={remove ? monthName(remove) : ''} removeLabel="Remove month"
      onRemove={() => saveOvertimeMonthSchedule(remove, null)} />
  </>;
}
