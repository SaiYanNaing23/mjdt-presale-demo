import { useId, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { attendanceMonthWindows, attendanceRuleFields, type AttendanceDateWindow, type AttendanceRule, type AttendanceRuleDraft } from '../attendanceSetup';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { DEMO_DATE, formatDate, isCalendarDate } from '../data';
import { formatEmployeeCatalogDate } from '../lib/employee-record-date';
import { useStore } from '../store';
import { ProfileEditor, ProfileFields, ProfileRemoveDialog, type ProfileFormField } from './EmployeeProfileEditor';

const demoFinancialYear = Number(DEMO_DATE.slice(0, 4)) - Number(Number(DEMO_DATE.slice(5, 7)) < 4);
const demoPeriodWindow = { startDate: `${demoFinancialYear}-03-21`, endDate: `${demoFinancialYear + 1}-03-20` };
const formatDay = (date: string) => formatDate(date, { day: '2-digit', month: '2-digit', year: 'numeric' });

export function AttendancePeriodsPage() {
  const { attendanceSetup, financialYear, saveAttendancePeriod, toast } = useStore();
  const savedPeriods = attendanceSetup.periods;
  const savedWindow = savedPeriods.length ? {
    startDate: savedPeriods.map(period => period.startDate).sort()[0],
    endDate: savedPeriods.map(period => period.endDate).sort().at(-1)!,
  } : null;
  const initialWindow = attendanceSetup.periodWindow ?? savedWindow ?? financialYear ?? demoPeriodWindow;
  const [window, setWindow] = useState<AttendanceDateWindow>(initialWindow);
  const [periods, setPeriods] = useState<AttendanceDateWindow[] | null>(null);
  const [error, setError] = useState('');
  const paging = usePagination(periods ?? [], JSON.stringify(window), 12);

  function changeWindow(next: AttendanceDateWindow) {
    setWindow(next);
    setPeriods(null);
    setError('');
  }

  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = attendanceMonthWindows(window);
    if (!next.length) return setError('Choose a valid start date before the end date.');
    setError('');
    setPeriods(next);
    paging.setPage(1);
  }

  return <>
    <div className="page-heading"><h1 className="page-title">Attendance Period</h1></div>
    <form className="panel grid gap-4 p-4 sm:p-5" aria-labelledby="attendance-financial-year-setup" onSubmit={preview}>
      <h2 id="attendance-financial-year-setup" className="panel-title">Financial Year Set Up</h2>
      <DemoFilterHint onApply={() => changeWindow(demoPeriodWindow)}>
        {formatDay(demoPeriodWindow.startDate)} – {formatDay(demoPeriodWindow.endDate)}
      </DemoFilterHint>
      <div className="grid gap-4 sm:grid-cols-2 lg:max-w-xl">
        <DatePicker label="Start Date" value={window.startDate} required
          onValueChange={startDate => changeWindow({ ...window, startDate })} />
        <DatePicker label="End Date" value={window.endDate} min={window.startDate || undefined} required
          onValueChange={endDate => changeWindow({ ...window, endDate })} />
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Preview</Button>
        <Button type="button" variant="outline" onClick={() => changeWindow(initialWindow)}>Cancel</Button>
      </div>
    </form>
    {periods && <section className="panel mt-4" aria-label="Attendance Period preview">
      <div className="table-wrap"><table className="data-table" aria-label="Attendance Period">
        <thead><tr><th scope="col">Payroll Month</th><th scope="col">Start Date</th><th scope="col">End Date</th></tr></thead>
        <tbody>{paging.items.map(period => <tr key={period.startDate}>
          <td>{formatDate(period.endDate, { month: 'long' })}</td><td>{formatDay(period.startDate)}</td><td>{formatDay(period.endDate)}</td>
        </tr>)}</tbody>
      </table></div>
      {paging.total > paging.pageSize && <Pagination {...paging} />}
      <div className="border-t border-line p-4 sm:px-5">
        <Button type="button" onClick={() => {
          const result = saveAttendancePeriod(window);
          if (result) return setError(result);
          setError('');
          toast('Saving Successful.');
        }}>Save</Button>
      </div>
    </section>}
  </>;
}

type RuleFilterField = 'shiftId' | 'shiftDescription' | 'createdAt' | 'updatedAt' | typeof attendanceRuleFields[number]['name'];
type RuleFilter = { field: RuleFilterField; mode: 'Full Text' | 'Contains'; value: string };
const ruleFilterFields: readonly { value: RuleFilterField; label: string }[] = [
  { value: 'shiftId', label: 'Shift Code' }, { value: 'shiftDescription', label: 'Shift Description' },
  ...attendanceRuleFields.map(field => ({ value: field.name, label: field.label })),
  { value: 'createdAt', label: 'Created Date' }, { value: 'updatedAt', label: 'Updated Date' },
];
const defaultRuleFilter: RuleFilter = { field: 'shiftId', mode: 'Full Text', value: '' };
const isRuleDateField = (field: RuleFilterField) => field === 'createdAt' || field === 'updatedAt';

export function AttendanceRulesPage() {
  const { attendanceSetup, attendanceShifts, saveAttendanceRule, removeAttendanceRule, toast } = useStore();
  const [editing, setEditing] = useState<AttendanceRule | 'new' | null>(null);
  const [editedShift, setEditedShift] = useState('');
  const [removing, setRemoving] = useState<AttendanceRule | null>(null);
  const [draftFilter, setDraftFilter] = useState<RuleFilter>(defaultRuleFilter);
  const [appliedFilter, setAppliedFilter] = useState<RuleFilter | null>(null);
  const filterId = useId();
  const shiftsById = new Map(attendanceShifts.map(shift => [shift.id, shift]));
  const sampleRule = attendanceSetup.rules.find(rule => rule.id.startsWith('sample-rule-')) ?? attendanceSetup.rules[0];
  const sampleRuleDate = formatEmployeeCatalogDate(sampleRule?.createdAt).slice(0, 10).split('/').reverse().join('-');
  const shift = shiftsById.get(editedShift);
  const shiftDescription = (id: string) => {
    const item = shiftsById.get(id);
    return item ? `${item.startTime}~${item.endTime}` : '';
  };
  const filteredRules = appliedFilter ? attendanceSetup.rules.filter(rule => {
    const { field, mode, value } = appliedFilter;
    if (!value) return true;
    const target = field === 'shiftDescription' ? shiftDescription(rule.shiftId)
      : isRuleDateField(field) ? formatEmployeeCatalogDate(rule[field]).split(' ')[0]
        : rule[field] ?? '';
    return mode === 'Full Text' ? target.toLowerCase() === value : target.toLowerCase().includes(value);
  }) : [];
  const paging = usePagination(filteredRules, JSON.stringify(appliedFilter), 10);
  const existing = editing && editing !== 'new' ? editing : undefined;
  const editedShifts = new Set(attendanceSetup.rules.filter(rule => rule.id !== existing?.id).map(rule => rule.shiftId));
  const fields: readonly ProfileFormField[] = [
    { name: 'shiftId', label: 'Shift Code', required: true, searchable: true, onInputChange: setEditedShift,
      options: attendanceShifts.filter(shift => !editedShifts.has(shift.id))
        .map(shift => ({ value: shift.id, label: `${shift.name} · ${shift.id}` })) },
    { name: 'shiftDetails', label: 'Shift details', renderControl: () => <ProfileFields fields={{
      'Shift Description': shift ? shiftDescription(shift.id) : 'Choose a shift',
      'Arrival Time': shift?.startTime ?? 'Pending shift selection', 'Departure Time': shift?.endTime ?? 'Pending shift selection',
    }} /> },
    ...attendanceRuleFields.map(field => ({ ...field, type: 'time' as const })),
  ];

  function changeFilter(next: RuleFilter) {
    setDraftFilter(next);
    setAppliedFilter(null);
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = draftFilter.value.trim().toLowerCase();
    const normalized = isRuleDateField(draftFilter.field)
      ? draftFilter.mode === 'Full Text' && value ? formatDay(value) : value.replaceAll(/[-.]/g, '/')
      : value;
    setAppliedFilter({ ...draftFilter, value: normalized });
    paging.setPage(1);
  }

  function openEditor(next: AttendanceRule | 'new') {
    setEditedShift(next === 'new' ? '' : next.shiftId);
    setEditing(next);
  }

  return <>
    <div className="page-heading flex-wrap">
      <div>
        <h1 className="page-title">Attendance Rule</h1>
      </div>
      <Button type="button" disabled={attendanceShifts.length <= attendanceSetup.rules.length}
        onClick={() => openEditor('new')}><Plus size={16} aria-hidden="true" /> Add rule</Button>
    </div>
    <form className="panel grid gap-4 p-4 sm:p-5" aria-label="Attendance Rule filters" onSubmit={search}>
      <h2 className="panel-title">Filter</h2>
      {isCalendarDate(sampleRuleDate) && <DemoFilterHint onApply={() => changeFilter({ field: 'createdAt', mode: 'Full Text', value: sampleRuleDate })}>
        Rules created {formatDay(sampleRuleDate)}
      </DemoFilterHint>}
      <fieldset className="min-w-0">
        <legend className="sr-only">Match</legend>
        <div className="flex flex-wrap gap-4">
          {(['Full Text', 'Contains'] as const).map(mode => <label key={mode} className="flex items-center gap-2 text-sm text-ink">
            <input type="radio" className="accent-brand" name={`${filterId}-mode`} checked={draftFilter.mode === mode}
              onChange={() => changeFilter({ ...draftFilter, mode, value: '' })} />{mode}
          </label>)}
        </div>
      </fieldset>
      <div className="grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <SearchableComboboxField id={`${filterId}-field`} label="Search field" options={ruleFilterFields} value={draftFilter.field}
          onValueChange={value => changeFilter({ ...draftFilter, field: ruleFilterFields.find(item => item.value === value)?.value ?? 'shiftId', value: '' })} />
        {isRuleDateField(draftFilter.field) && draftFilter.mode === 'Full Text'
          ? <DatePicker label="Filter date" value={draftFilter.value} onValueChange={value => changeFilter({ ...draftFilter, value })} />
          : <label className="field min-w-0" htmlFor={`${filterId}-value`}>Search term
            <Input id={`${filterId}-value`} type="search" value={draftFilter.value}
              onChange={event => changeFilter({ ...draftFilter, value: event.currentTarget.value })} />
          </label>}
        <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-1">
          <Button type="submit">Search</Button>
          <Button type="button" variant="outline" onClick={() => changeFilter(defaultRuleFilter)}>Clear</Button>
        </div>
      </div>
    </form>
    {appliedFilter && <section className="panel mt-4" aria-label="Attendance rules">
      <div className="table-wrap"><table className="data-table" aria-label="Attendance Rule">
        <thead><tr><th scope="col">Shift Code</th><th scope="col">Shift Description</th>
          {attendanceRuleFields.map(field => <th key={field.name} scope="col">{field.label}</th>)}
          <th scope="col">Created Date</th><th scope="col">Updated Date</th><th scope="col" aria-label="Actions" /></tr></thead>
        <tbody>{paging.items.map(rule => <tr key={rule.id}>
            <td>{rule.shiftId}</td><td>{shiftDescription(rule.shiftId) || 'Shift unavailable'}</td>
            {attendanceRuleFields.map(field => <td key={field.name}>{rule[field.name] || 'Not set'}</td>)}
            <td className="whitespace-nowrap">{formatEmployeeCatalogDate(rule.createdAt)}</td>
            <td className="whitespace-nowrap">{rule.updatedAt ? formatEmployeeCatalogDate(rule.updatedAt) : 'Unchanged'}</td>
            <td><div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => openEditor(rule)}>Edit</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setRemoving(rule)}>Delete</Button>
            </div></td>
          </tr>)}
          {!paging.items.length && <tr><td className="text-muted" colSpan={ruleFilterFields.length + 1}>No matching attendance rules.</td></tr>}
        </tbody>
      </table></div>
      {paging.total > paging.pageSize && <Pagination {...paging} />}
    </section>}
    {editing && <ProfileEditor open onOpenChange={open => { if (!open) setEditing(null); }}
      title={existing ? 'Edit attendance rule' : 'Add attendance rule'} description="Enter the thresholds your shift uses."
      fields={fields} values={existing ?? {}} saveLabel="Save rule" onSave={values => {
        const draft = { shiftId: values.shiftId,
          ...Object.fromEntries(attendanceRuleFields.map(field => [field.name, values[field.name] ?? ''])) } as AttendanceRuleDraft;
        const result = saveAttendanceRule(draft, existing?.id);
        if (!result) toast('Attendance rule saved.');
        return result;
      }} />}
    {removing && <ProfileRemoveDialog open onOpenChange={open => { if (!open) setRemoving(null); }} title="Delete attendance rule"
      description={`Delete the attendance rule for ${shiftsById.get(removing.shiftId)?.name ?? removing.shiftId}?`} removeLabel="Delete rule"
      onRemove={() => {
        const result = removeAttendanceRule(removing.id);
        if (!result) toast('Attendance rule deleted.');
        return result;
      }} />}
  </>;
}
