import { useId, useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui/button';
import type { PayrollType } from '../data';
import { useStore } from '../store';
import { ProfileEditor, ProfileRemoveDialog, profileSecondaryButton, type ProfileFormField } from './EmployeeProfileEditor';

type CatalogAction = { kind: 'add' } | { kind: 'edit' | 'remove'; id: string };

export function SettingsCatalog<T extends PayrollType>({
  label, heading, items, onSave, onRemove, description, details, itemPreview, extraFields = [], extraValues, extraActions,
  tableColumns, defaultValues, nameLabel, readOnly,
}: {
  label: string;
  heading: string;
  items: readonly T[];
  onSave: (values: Record<string, string>, id?: string) => string | null;
  onRemove: (id: string) => string | null;
  description?: string;
  details?: (item: T) => string;
  itemPreview?: (item: T) => ReactNode;
  extraFields?: readonly ProfileFormField[];
  extraValues?: (item: T) => Record<string, string>;
  extraActions?: ReactNode;
  tableColumns?: readonly { header: string; cell: (item: T) => ReactNode }[];
  defaultValues?: Record<string, string>;
  nameLabel?: string;
  readOnly?: boolean;
}) {
  const { toast } = useStore();
  const headingId = useId();
  const [action, setAction] = useState<CatalogAction | null>(null);
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const matches = items.filter(item => !query || `${item.code ?? item.id} ${item.name}`.toLowerCase().includes(query));
  const paging = usePagination([...matches].reverse(), query);
  const typeName = label.toLowerCase();
  const fields: readonly ProfileFormField[] = [
    { name: 'name', label: nameLabel ?? `${label} name`, required: true, maxLength: 100 },
    ...extraFields,
  ];
  const adding = action?.kind === 'add';
  const selected = action && 'id' in action ? items.find(item => item.id === action.id) : undefined;

  function closeAction(open: boolean) {
    if (!open) setAction(null);
  }

  function save(values: Record<string, string>) {
    const error = onSave(values, selected?.id);
    if (!error) {
      if (adding) paging.setPage(1);
      toast(`${label} saved.`);
    }
    return error;
  }

  function remove() {
    if (!selected) return `${label} could not be found.`;
    const error = onRemove(selected.id);
    if (!error) toast(`${label} removed.`);
    return error;
  }

  function recordActions(item: T) {
    if (readOnly || item.builtIn) return null;
    return <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" size="sm" className={profileSecondaryButton}
        aria-label={`Edit ${typeName}: ${item.name}`} onClick={() => setAction({ kind: 'edit', id: item.id })}>Edit</Button>
      <Button type="button" variant="outline" size="sm" className="border-red-200 bg-red-50 text-red-700 hover:bg-red-100 hover:text-red-800 focus-visible:ring-sidebar-ring"
        aria-label={`Remove ${typeName}: ${item.name}`} onClick={() => setAction({ kind: 'remove', id: item.id })}>Remove</Button>
    </div>;
  }

  return <>
    <section className="panel" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id={headingId} className="text-base font-extrabold text-ink">{heading}</h2>
          {description && <p className="mt-1 text-sm text-ink/70">{description}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {extraActions}
          {!readOnly && <Button type="button" className="focus-visible:ring-sidebar-ring" onClick={() => setAction({ kind: 'add' })}>
            <Plus aria-hidden="true" /> Add {typeName}
          </Button>}
        </div>
      </div>
      {tableColumns && items.length > 0 && <div className="toolbar border-b border-line">
        <input type="search" className="input max-w-sm" aria-label={`Search ${typeName}s`} placeholder="Search by code or description"
          value={search} onChange={event => setSearch(event.target.value)} />
      </div>}
      {items.length && tableColumns ? <>
        <div className="table-wrap" role="region" aria-label={`${heading} table`} tabIndex={0}>
          <table className="data-table" aria-label={heading}>
            <thead><tr>{tableColumns.map(column => <th key={column.header} scope="col">{column.header}</th>)}
              {!readOnly && <th scope="col"><span className="sr-only">Actions</span></th>}
            </tr></thead>
            <tbody>{paging.items.map(item => <tr key={item.id}>
              {tableColumns.map(column => <td key={column.header}>{column.cell(item)}</td>)}
              {!readOnly && <td>{recordActions(item)}</td>}
            </tr>)}</tbody>
          </table>
        </div>
        {!paging.total && <p className="px-4 py-5 text-sm text-ink/70 sm:px-6">No matching {typeName}s.</p>}
      </> : items.length ? <ul className="divide-y divide-line" aria-label={heading}>
        {paging.items.map(type => <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6" key={type.id}>
          <div className="min-w-0">
            <p className="break-words text-sm font-semibold text-ink">{type.name}</p>
            {details && <p className="mt-1 text-xs text-ink/70">{details(type)}</p>}
          </div>
          {recordActions(type)}
          {itemPreview && <div className="w-full min-w-0">{itemPreview(type)}</div>}
        </li>)}
      </ul> : <p className="px-4 py-5 text-sm text-ink/70 sm:px-6">No {typeName}s configured.</p>}
      {paging.total > paging.pageSize && <Pagination {...paging} />}
    </section>
    <ProfileEditor open={adding || (action?.kind === 'edit' && !!selected)} onOpenChange={closeAction}
      title={`${adding ? 'Add' : 'Edit'} ${typeName}`} description={heading}
      fields={fields} values={{ ...defaultValues, name: selected?.name ?? '', ...(selected && extraValues?.(selected)) }}
      saveLabel={`Save ${typeName}`} onSave={save} />
    <ProfileRemoveDialog open={action?.kind === 'remove' && !!selected} onOpenChange={closeAction}
      title={`Remove ${typeName}`} description={`Remove ${selected?.name ?? ''} from this list?`}
      removeLabel={`Remove ${typeName}`} onRemove={remove} />
  </>;
}
