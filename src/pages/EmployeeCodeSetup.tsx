import { useState, type ComponentProps } from 'react';
import { Plus, Search } from 'lucide-react';
import { EmptyState } from '../components/ui';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { employeeCodeCatalogs, isNameOnlyEmployeeCatalog, positionIncrementCount, type EmployeeCodeCatalog, type EmployeeCodeRecord } from '../employeeCodeSetup';
import { formatEmployeeCatalogDate, readEmployeeRecordDate } from '../lib/employee-record-date';
import { useStore } from '../store';
import { employeeCatalogChoices } from './EmployeeCatalogField';
import { ProfileEditor, ProfileRemoveDialog, profileSecondaryButton, type ProfileFormField } from './EmployeeProfileEditor';

type CatalogAction = { kind: 'add' } | { kind: 'edit' | 'remove'; id: string };
type CatalogColumn = { heading: string; value: (item: EmployeeCodeRecord) => string };

const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const amountText = (value: number | undefined, empty = 'Not set') => value === undefined ? empty : decimal.format(value);
const catalogDate = (value: string | undefined, empty: string) => readEmployeeRecordDate(value) ? formatEmployeeCatalogDate(value) : empty;

const catalogHeadings: Partial<Record<EmployeeCodeCatalog, { code?: string; name: string }>> = {
  position: { code: 'Post Code', name: 'Post Description' },
  bank: { name: 'Bank Name' },
  'bank-account-type': { name: 'Bank Account Type' },
  'bank-branches': { code: 'Branch Code', name: 'Branch Description' },
  'other-qualification': { code: 'OtherQualificationCode', name: 'OtherQualificationName' },
};

const myanmarDescriptionField: ProfileFormField = {
  name: 'myanmarDescription', label: 'Post description (Myanmar)', renderControl: ({ name, defaultValue, onValueChange }) =>
    <label className="field text-sm">
      Post description (Myanmar)
      <textarea name={name} defaultValue={defaultValue} maxLength={500} rows={2} className="input resize-y"
        onChange={onValueChange} />
    </label>,
};

function PositionEditor({ fields, values, ...props }: ComponentProps<typeof ProfileEditor>) {
  const [pay, setPay] = useState(values);
  const incrementEnabled = pay.allowIncrement === 'on';
  const change = (key: string, value: string) => setPay(previous => ({ ...previous, [key]: value }));
  const asAmount = (value?: string) => value && Number.isFinite(Number(value)) ? Number(value) : undefined;
  const incrementTimes = positionIncrementCount(asAmount(pay.basicPay), asAmount(pay.finalPay), asAmount(pay.incrementAmount));
  const payField = (name: string, label: string, required: boolean): ProfileFormField => ({
    name, label, required, type: 'number', min: 0, max: 1_000_000_000, step: 0.01, onInputChange: value => change(name, value),
  });
  const positionFields: ProfileFormField[] = [
    payField('basicPay', 'Basic pay (MMK)', true),
    payField('finalPay', 'Final pay (MMK)', incrementEnabled),
    { name: 'allowIncrement', label: 'Allow increment', type: 'checkbox', onInputChange: value => {
      setPay(previous => value ? { ...previous, allowIncrement: value }
        : { ...previous, allowIncrement: '', incrementAmount: '', intervalMonths: '' });
    } },
  ];
  if (incrementEnabled) positionFields.push(
    payField('incrementAmount', 'Increment amount (MMK)', true),
    { name: 'intervalMonths', label: 'Period interval (months)', type: 'number', min: 1, step: 1, required: true,
      onInputChange: value => change('intervalMonths', value) },
    { name: 'incrementTimes', label: 'Increment times', renderControl: () => <div className="flex items-center justify-between rounded-md border border-line bg-background px-3 py-2.5 text-sm">
      <span className="font-semibold">Increment times</span>
      <output aria-label="Increment times">{amountText(incrementTimes)}</output>
    </div> },
  );
  return <ProfileEditor {...props} fields={[...fields, ...positionFields, myanmarDescriptionField]} values={pay} />;
}

function CodeCatalog({ catalog, title }: { catalog: EmployeeCodeCatalog; title: string }) {
  const { isWorkspaceAdmin, employeeCodeRecords, employeeRaces, employeeReligions,
    saveEmployeeRace, saveEmployeeReligion, removeEmployeeRace, removeEmployeeReligion,
    saveEmployeeCode, removeEmployeeCode, toast } = useStore();
  const [query, setQuery] = useState('');
  const [action, setAction] = useState<CatalogAction | null>(null);
  const namedCatalog = catalog === 'race' || catalog === 'religion';
  const nameOnly = isNameOnlyEmployeeCatalog(catalog);
  const singularTitle = catalog === 'bank-branches' ? 'Bank branch' : title;
  const itemLabel = singularTitle.toLowerCase();
  const optionRecords = catalog === 'race' ? employeeRaces : employeeReligions;
  const records: EmployeeCodeRecord[] = namedCatalog
    ? optionRecords.map(item => ({ ...item, code: item.code ?? '' }))
    : employeeCodeRecords[catalog];
  const relatedName = (kind: 'bank' | 'level', id?: string) =>
    employeeCodeRecords[kind].find(record => record.id === id)?.name;
  const headings = catalogHeadings[catalog] ?? { code: `${title} Code`, name: `${title} Description` };
  const columns: CatalogColumn[] = [];
  if (headings.code) columns.push({ heading: headings.code, value: item => item.code || 'Not set' });
  columns.push({ heading: headings.name, value: item => item.name });
  if (catalog === 'course') columns.push({ heading: 'Course Outline', value: item => item.courseOutline || 'No outline' });
  if (catalog === 'position') {
    columns.push(
      { heading: 'Basic Pay', value: item => amountText(item.basicPay) },
      { heading: 'Final Pay', value: item => amountText(item.finalPay) },
      { heading: 'Increment Amount', value: item => amountText(item.incrementAmount, item.allowIncrement === false ? 'No increments' : 'Not set') },
      { heading: 'Period Interval', value: item => amountText(item.intervalMonths, item.allowIncrement === false ? 'No increments' : 'Not set') },
      { heading: 'Increment Times', value: item => item.allowIncrement === false ? '0'
        : amountText(positionIncrementCount(item.basicPay, item.finalPay, item.incrementAmount)) },
      { heading: 'Level', value: item => relatedName('level', item.levelId) ?? 'Unassigned' },
    );
  }
  columns.push({ heading: 'Created Date', value: item => catalogDate(item.createdAt, 'Not recorded') },
    { heading: 'Updated Date', value: item => catalogDate(item.updatedAt, 'Never updated') });
  const search = query.trim().toLowerCase();
  const filtered = records.filter(item =>
    [nameOnly ? undefined : item.code, item.name, item.myanmarDescription, item.courseOutline,
      relatedName('bank', item.bankId), relatedName('level', item.levelId)]
      .some(value => value?.toLowerCase().includes(search)),
  );
  const paging = usePagination(filtered, search, 10);
  const adding = action?.kind === 'add';
  const selected = action && 'id' in action ? records.find(record => record.id === action.id) : undefined;
  const fields: ProfileFormField[] = [
    ...(!nameOnly ? [{ name: 'code', label: `${singularTitle} code`, maxLength: 40, required: true }] : []),
    { name: 'name', label: nameOnly ? headings.name : namedCatalog ? `${title} name` : `${singularTitle} description`,
      maxLength: 100, required: true },
  ];
  if (catalog === 'course') fields.push({
    name: 'courseOutline', label: 'Course Outline', renderControl: ({ name, defaultValue, onValueChange }) =>
      <label className="field text-sm">
        Course Outline
        <textarea name={name} defaultValue={defaultValue} maxLength={50} rows={2} className="input resize-y" onChange={onValueChange} />
      </label>,
  });
  if (catalog === 'position') fields.push({
    name: 'levelId', label: 'Level', options: employeeCatalogChoices(employeeCodeRecords.level), searchable: true,
  });
  if (catalog === 'bank-branches') fields.push({
    name: 'bankId', label: 'Bank', options: employeeCodeRecords.bank.map(({ id, name }) => ({ value: id, label: name })), searchable: true,
  });

  const values = selected ? {
    code: selected.code,
    name: selected.name,
    basicPay: String(selected.basicPay ?? ''),
    finalPay: String(selected.finalPay ?? ''),
    allowIncrement: selected.allowIncrement ? 'on' : '',
    incrementAmount: String(selected.incrementAmount ?? ''),
    intervalMonths: String(selected.intervalMonths ?? ''),
    myanmarDescription: selected.myanmarDescription,
    levelId: selected.levelId,
    bankId: selected.bankId,
    courseOutline: selected.courseOutline,
  } : {};

  function closeAction(open: boolean) {
    if (!open) setAction(null);
  }

  function save(draft: Record<string, string>) {
    const error = catalog === 'race' ? saveEmployeeRace(draft.name, selected?.id, draft.code)
      : catalog === 'religion' ? saveEmployeeReligion(draft.name, selected?.id, draft.code)
      : saveEmployeeCode(catalog, draft, selected?.id);
    if (!error) {
      if (adding) {
        setQuery(draft.name);
        paging.setPage(1);
      }
      toast(`${draft.name} saved.`);
    }
    return error;
  }

  function remove() {
    if (!selected) return 'This code record could not be found.';
    const error = catalog === 'race' ? removeEmployeeRace(selected.id)
      : catalog === 'religion' ? removeEmployeeReligion(selected.id)
      : removeEmployeeCode(catalog, selected.id);
    if (!error) toast(`${selected.name} removed.`);
    return error;
  }

  const editing = adding || (action?.kind === 'edit' && !!selected);
  const CatalogEditor = catalog === 'position' ? PositionEditor : ProfileEditor;

  if (!isWorkspaceAdmin) return <EmptyState title="Code setup is restricted" description="Contact the workspace administrator." />;
  return <>
    <div className="page-heading">
      <h1 className="page-title">{title}</h1>
      <Button type="button" onClick={() => setAction({ kind: 'add' })}><Plus size={16} />Add {itemLabel}</Button>
    </div>
    <section className="panel" aria-label={title}>
      <div className="toolbar">
        <label className="register-search">
          <Search size={16} aria-hidden="true" />
          <Input aria-label={`Search ${title.toLowerCase()}`} placeholder={nameOnly ? 'Search by name…' : 'Search by code or description…'}
            className="input pl-9" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
      </div>
      <div className="table-wrap focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
        role="region" aria-label={`${title} records`} tabIndex={0}>
        <table className="data-table" aria-label={`${title} catalog`}>
          <thead><tr>{columns.map(column => <th key={column.heading} scope="col">{column.heading}</th>)}<th scope="col">Actions</th></tr></thead>
          <tbody>
            {paging.items.map(item => <tr key={item.id}>
              {columns.map(column => <td key={column.heading}>{column.value(item)}</td>)}
              <td>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="sm" className={profileSecondaryButton}
                    aria-label={`Edit ${itemLabel}: ${item.name}`} onClick={() => setAction({ kind: 'edit', id: item.id })}>Edit</Button>
                  <Button type="button" variant="outline" size="sm" className="border-red-200 text-red-700 hover:bg-red-50"
                    aria-label={`Remove ${itemLabel}: ${item.name}`} onClick={() => setAction({ kind: 'remove', id: item.id })}>Remove</Button>
                </div>
              </td>
            </tr>)}
          </tbody>
        </table>
      </div>
      {!filtered.length && <EmptyState title="No records found"
        description={search ? 'Try another search.' : 'Add an entry to get started.'} />}
      <Pagination {...paging} numbered />
    </section>
    {editing && <CatalogEditor key={selected?.id ?? 'new'} open={editing} onOpenChange={closeAction}
      title={`${adding ? 'Add' : 'Edit'} ${itemLabel}`} description={title}
      fields={fields} values={values} saveLabel={`Save ${itemLabel}`} onSave={save} />}
    <ProfileRemoveDialog open={action?.kind === 'remove' && !!selected} onOpenChange={closeAction}
      title={`Remove ${itemLabel}`} description={`Remove ${selected?.name ?? ''} from ${title.toLowerCase()}?`}
      removeLabel={`Remove ${itemLabel}`} onRemove={remove} />
  </>;
}

export function EmployeeCodeSetupPage({ catalog }: { catalog: string }) {
  const definition = employeeCodeCatalogs.find(item => item.slug === catalog);
  if (!definition) return <EmptyState title="Code catalog unavailable" description="Open a catalog from Employees." />;
  return <CodeCatalog key={definition.slug} catalog={definition.slug} title={definition.name} />;
}
