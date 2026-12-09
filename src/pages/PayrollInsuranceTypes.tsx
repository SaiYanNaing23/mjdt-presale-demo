import { useId, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Plus } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { EmptyState } from '../components/ui';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { payrollInsuranceTypeCodeLimit, payrollInsuranceTypeDescriptionLimit, type PayrollInsuranceType } from '../data';
import { formatEmployeeCatalogDate } from '../lib/employee-record-date';
import { formatPayrollRecordDate } from '../lib/payroll-record-date';
import { useStore } from '../store';
import { ProfileEditor, ProfileRemoveDialog, type ProfileFormField } from './EmployeeProfileEditor';

const columns = [
  { value: 'code', label: 'Insurance Type Code' },
  { value: 'name', label: 'Insurance Type Description' },
  { value: 'createdAt', label: 'Created Date' },
  { value: 'updatedAt', label: 'Updated Date' },
] as const;
type Field = typeof columns[number]['value'];
type Filter = { field: Field; match: 'Full Text' | 'Contains'; value: string };
const emptyFilter: Filter = { field: 'code', match: 'Full Text', value: '' };
const isDateField = (field: Field) => field === 'createdAt' || field === 'updatedAt';
const entryFields: ProfileFormField[] = [
  { name: 'code', label: 'Insurance Type Code', required: true, maxLength: payrollInsuranceTypeCodeLimit },
  { name: 'name', label: 'Insurance Type Description', required: true, maxLength: payrollInsuranceTypeDescriptionLimit,
    renderControl: ({ name, defaultValue }) => <label className="field text-sm">
      <span>Insurance Type Description <span aria-hidden="true" className="text-brand">*</span></span>
      <textarea name={name} defaultValue={defaultValue} className="input resize-y" rows={3} required
        maxLength={payrollInsuranceTypeDescriptionLimit} />
    </label>,
  },
];

function matchesFilter(item: PayrollInsuranceType, { field, match, value }: Filter) {
  const query = value.trim().toLowerCase();
  if (!query) return true;
  const source = item[field];
  if (!source) return false;
  const target = isDateField(field) ? formatEmployeeCatalogDate(source).split(' ')[0] : source.toLowerCase();
  const search = !isDateField(field) ? query : /^\d{4}-\d{2}-\d{2}$/.test(query)
    ? query.split('-').reverse().join('/') : query.replace(/[.-]/g, '/');
  return match === 'Full Text' ? target === search : target.includes(search);
}

export function PayrollInsuranceTypesPage() {
  const { payrollInsuranceTypes, isWorkspaceAdmin, savePayrollInsuranceType, removePayrollInsuranceTypes, toast } = useStore();
  const id = useId();
  const [editor, setEditor] = useState<{ id?: string } | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [draft, setDraft] = useState(emptyFilter);
  const [filter, setFilter] = useState(emptyFilter);
  const [sort, setSort] = useState<{ field: Field; direction: 'ascending' | 'descending' }>({ field: 'code', direction: 'ascending' });
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const editing = payrollInsuranceTypes.find(item => item.id === editor?.id);
  const filtered = payrollInsuranceTypes.filter(item => matchesFilter(item, filter)).sort((left, right) => {
    const a = left[sort.field] ?? '';
    const b = right[sort.field] ?? '';
    const order = isDateField(sort.field) ? (a ? Date.parse(a) : -Infinity) - (b ? Date.parse(b) : -Infinity)
      : a.localeCompare(b, undefined, { sensitivity: 'base' });
    return (order || left.code.localeCompare(right.code)) * (sort.direction === 'ascending' ? 1 : -1);
  });
  const paging = usePagination(filtered, JSON.stringify({ filter, sort }), 10);
  const pageIds = paging.items.map(item => item.id);
  const checkedOnPage = pageIds.filter(itemId => selected.includes(itemId)).length;

  function save({ code, name }: Record<string, string>) {
    const failure = savePayrollInsuranceType(code, name, editor?.id);
    if (!failure) toast(editing ? 'Insurance type updated.' : 'Insurance type saved.');
    return failure;
  }

  function select(ids: readonly string[], checked: boolean) {
    setSelected(current => checked ? [...new Set([...current, ...ids])] : current.filter(itemId => !ids.includes(itemId)));
  }

  function applyFilter(next: Filter) {
    setFilter(next);
    setSelected([]);
    paging.setPage(1);
  }

  return <>
    <div className="page-heading">
      <h1 className="page-title">Insurance Type</h1>
      {isWorkspaceAdmin && <Button type="button" aria-haspopup="dialog" onClick={() => setEditor({})}>
        <Plus size={16} aria-hidden="true" /> Add insurance type
      </Button>}
    </div>
    <section className="panel" aria-label="Insurance type records">
      <div className="toolbar">
        <Button type="button" variant="outline" aria-expanded={filterOpen} aria-controls={`${id}-filters`}
          onClick={() => setFilterOpen(open => !open)}>
          Filter <ChevronDown size={16} aria-hidden="true" className={filterOpen ? 'rotate-180' : undefined} />
        </Button>
      </div>
      <form id={`${id}-filters`} hidden={!filterOpen} className="border-t border-line px-4 py-3"
        onSubmit={event => { event.preventDefault(); applyFilter(draft); }}>
        <fieldset className="flex flex-wrap gap-3">
          <legend className="sr-only">Filter match</legend>
          {(['Full Text', 'Contains'] as const).map(match => <label key={match} className="flex items-center gap-2 text-sm text-ink">
            <input type="radio" name={`${id}-match`} checked={draft.match === match} className="accent-brand"
              onChange={() => setDraft({ ...draft, match, value: isDateField(draft.field) ? '' : draft.value })} />
            {match}
          </label>)}
        </fieldset>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <SearchableComboboxField id={`${id}-column`} label="Filter field" options={columns}
            className="w-full sm:max-w-xs" value={draft.field} onValueChange={value => {
              const field = columns.find(column => column.value === value)?.value;
              if (field) setDraft({ ...draft, field, value: '' });
            }} />
          {isDateField(draft.field) && draft.match === 'Full Text'
            ? <DatePicker label="Filter date" className="w-full sm:max-w-xs" value={draft.value}
              onValueChange={value => setDraft({ ...draft, value })} />
            : <label className="field w-full sm:max-w-xs">Filter value
              <Input value={draft.value} onChange={event => setDraft({ ...draft, value: event.target.value })} />
            </label>}
          <Button type="submit">Search</Button>
          <Button type="button" variant="outline" onClick={() => { setDraft(emptyFilter); applyFilter(emptyFilter); }}>Clear</Button>
        </div>
      </form>
      <div className="table-wrap" role="region" tabIndex={0} aria-label="Insurance type table">
        <table className="data-table" aria-label="Insurance Type Listing">
          <thead><tr>
            {isWorkspaceAdmin && <th scope="col"><Checkbox aria-label="Select insurance types on this page" disabled={!pageIds.length}
              checked={checkedOnPage > 0 && (checkedOnPage === pageIds.length || 'indeterminate')}
              onCheckedChange={value => select(pageIds, value === true)} /></th>}
            {columns.map(({ value, label }) => {
              const direction = sort.field === value ? sort.direction : undefined;
              const Icon = direction === 'ascending' ? ArrowUp : direction === 'descending' ? ArrowDown : ArrowUpDown;
              return <th key={value} scope="col" aria-sort={direction}>
                <button type="button" className="inline-flex items-center gap-1.5" onClick={() =>
                  setSort({ field: value, direction: direction === 'ascending' ? 'descending' : 'ascending' })}>
                  {label}<Icon size={14} aria-hidden="true" />
                </button>
              </th>;
            })}
            {isWorkspaceAdmin && <th scope="col"><span className="sr-only">Actions</span></th>}
          </tr></thead>
          <tbody>{paging.items.map(item => <tr key={item.id}>
            {isWorkspaceAdmin && <td><Checkbox aria-label={`Select insurance type ${item.code}`} checked={selected.includes(item.id)}
              onCheckedChange={value => select([item.id], value === true)} /></td>}
            <td className="font-semibold">{item.code}</td><td>{item.name}</td>
            <td>{formatPayrollRecordDate(item.createdAt, 'created')}</td><td>{formatPayrollRecordDate(item.updatedAt, 'updated')}</td>
            {isWorkspaceAdmin && <td><Button type="button" variant="outline" size="sm" aria-label={`Edit insurance type ${item.code}`}
              onClick={() => setEditor({ id: item.id })}>Edit</Button></td>}
          </tr>)}</tbody>
        </table>
      </div>
      {!filtered.length && <EmptyState title={payrollInsuranceTypes.length ? 'No matching insurance types' : 'No insurance types configured'}
        description={payrollInsuranceTypes.length ? 'Try another filter.' : 'Saved insurance types will appear here.'} />}
      <Pagination {...paging} numbered />
      {isWorkspaceAdmin && <div className="border-t border-line p-4 sm:px-5">
        <Button type="button" variant="outline" disabled={!selected.length} onClick={() => setConfirmDelete(true)}>Delete</Button>
      </div>}
    </section>
    <ProfileEditor open={isWorkspaceAdmin && editor !== null} onOpenChange={open => { if (!open) setEditor(null); }}
      title={editor?.id ? 'Edit insurance type' : 'Add insurance type'} description="Payroll code setup"
      fields={entryFields} values={{ code: editing?.code, name: editing?.name }}
      saveLabel={editor?.id ? 'Update' : 'Save'} onSave={save} />
    <ProfileRemoveDialog open={isWorkspaceAdmin && confirmDelete} onOpenChange={setConfirmDelete} title="Delete insurance types"
      description={`Delete ${selected.length} selected insurance ${selected.length === 1 ? 'type' : 'types'}?`}
      removeLabel="Delete" onRemove={() => {
        const failure = removePayrollInsuranceTypes(selected);
        if (failure) return failure;
        setSelected([]);
        toast('Selected insurance types deleted.');
        return null;
      }} />
  </>;
}
