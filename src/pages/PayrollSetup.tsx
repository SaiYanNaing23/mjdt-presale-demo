import { useState, type FormEvent } from 'react';
import { Plus, Search } from 'lucide-react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { Pagination, usePagination } from '../components/pagination';
import { Button, EmptyState } from '../components/ui';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { formatDate } from '../data';
import { formatPayrollRecordDate } from '../lib/payroll-record-date';
import { demoPayrollWindow, payrollPeriods, type PayrollPayType } from '../payrollProcess';
import { useStore } from '../store';
import { ProfileEditor, ProfileRemoveDialog, type ProfileFormField } from './EmployeeProfileEditor';

const dateFormat = { day: '2-digit', month: '2-digit', year: 'numeric' } as const;
const payTypeFields: ProfileFormField[] = [
  { name: 'code', label: 'Pay Type Code', maxLength: 35, required: true },
  { name: 'name', label: 'Pay Type Description', maxLength: 100, required: true },
];

export function PayrollPeriodsPage() {
  const { payrollPeriodWindow, financialYear, savePayrollPeriodWindow, isWorkspaceAdmin, toast } = useStore();
  const initial = payrollPeriodWindow ?? financialYear ?? demoPayrollWindow;
  const [window, setWindow] = useState(initial);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState('');
  const periods = preview ? payrollPeriods(window) : [];
  const paging = usePagination(periods, `${window.startDate}|${window.endDate}`, 12);

  function change(next: typeof window) {
    setWindow(next);
    setPreview(false);
    setError('');
  }

  function showPeriods(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!payrollPeriods(window).length) return setError('Choose a valid start and end date.');
    setError('');
    setPreview(true);
  }

  return <>
    <div className="page-heading"><h1 className="page-title">Company Rule</h1></div>
    <form className="panel space-y-4 p-4 sm:p-5" onSubmit={showPeriods} aria-label="Payroll period setup">
      <h2 className="panel-title">Financial Year Set Up</h2>
      {!preview && payrollPeriods(initial).length > 0 && <DemoFilterHint onApply={() => change(initial)} actionLabel="Use sample dates">
        {formatDate(initial.startDate, dateFormat)} – {formatDate(initial.endDate, dateFormat)}
      </DemoFilterHint>}
      <div className="grid max-w-xl gap-4 sm:grid-cols-2">
        <DatePicker label="Start Date" value={window.startDate} required onValueChange={startDate => change({ ...window, startDate })} />
        <DatePicker label="End Date" value={window.endDate} min={window.startDate || undefined} required
          onValueChange={endDate => change({ ...window, endDate })} />
      </div>
      {error && <p className="text-sm text-danger" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Preview</Button>
        <Button type="button" variant="outline" onClick={() => change(initial)}>Cancel</Button>
      </div>
    </form>
    {preview && <section className="panel mt-4" aria-label="Payroll Period Set Up">
      <div className="panel-header"><h2 className="panel-title">Payroll Period Set Up</h2></div>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr>{['Payroll Month', 'Start Date', 'End Date'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{paging.items.map(({ period, from, to }) => <tr key={period}>
            <td>{formatDate(to, { month: 'long' })}</td><td>{formatDate(from, dateFormat)}</td><td>{formatDate(to, dateFormat)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {paging.total > paging.pageSize && <Pagination {...paging} />}
      {isWorkspaceAdmin && <div className="border-t border-line p-4 sm:px-5">
        <Button onClick={() => {
          const failure = savePayrollPeriodWindow(window);
          setError(failure ?? '');
          if (!failure) toast('Saving Successful.');
        }}>Save</Button>
      </div>}
    </section>}
  </>;
}

export function PayrollPayTypesPage() {
  const { payrollPayTypes, savePayrollPayType, removePayrollPayType, isWorkspaceAdmin, toast } = useStore();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<PayrollPayType | 'new'>();
  const [removing, setRemoving] = useState<PayrollPayType>();
  const records = payrollPayTypes.filter(type => `${type.code} ${type.name}`.toLowerCase().includes(search.trim().toLowerCase()));
  const paging = usePagination(records, search, 10);
  const selected = editing && editing !== 'new' ? editing : undefined;

  return <>
    <div className="page-heading"><h1 className="page-title">Pay Type</h1>
      {isWorkspaceAdmin && <Button onClick={() => setEditing('new')}><Plus size={16} />Add</Button>}
    </div>
    <section className="panel" aria-label="Pay Type Listing">
      <div className="toolbar"><label className="register-search">
        <Search size={16} aria-hidden="true" />
        <Input aria-label="Search pay types" placeholder="Search pay types" value={search} onChange={event => setSearch(event.target.value)} />
      </label></div>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr>
            {['Pay Type Code', 'Pay Type Description', 'Built In', 'Created Date', 'Updated Date'].map(label => <th key={label} scope="col">{label}</th>)}
            {isWorkspaceAdmin && <th scope="col"><span className="sr-only">Actions</span></th>}
          </tr></thead>
          <tbody>{paging.items.map(type => <tr key={type.id}>
            <td>{type.code}</td><td>{type.name}</td><td>{type.builtIn ? 'Yes' : 'No'}</td>
            <td>{formatPayrollRecordDate(type.createdAt, 'created')}</td><td>{formatPayrollRecordDate(type.updatedAt, 'updated')}</td>
            {isWorkspaceAdmin && <td>{!type.builtIn && <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setEditing(type)}>Edit</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setRemoving(type)}>Delete</Button>
            </div>}</td>}
          </tr>)}</tbody>
        </table>
      </div>
      {!paging.total && <EmptyState title="No matching pay types" description="Search by code or description." />}
      <Pagination {...paging} />
    </section>
    {editing && <ProfileEditor open onOpenChange={open => { if (!open) setEditing(undefined); }}
      title={selected ? 'Edit Pay Type' : 'Add Pay Type'} description="Pay types are assigned in employee Job Information."
      fields={payTypeFields} values={{ code: selected?.code, name: selected?.name }} saveLabel="Save"
      onSave={values => {
        const failure = savePayrollPayType({ code: values.code, name: values.name }, selected?.id);
        if (!failure) toast('Pay type saved.');
        return failure;
      }} />}
    {removing && <ProfileRemoveDialog open onOpenChange={open => { if (!open) setRemoving(undefined); }}
      title="Delete Pay Type" description={removing.name} removeLabel="Delete"
      onRemove={() => removePayrollPayType(removing.id)} />}
  </>;
}
