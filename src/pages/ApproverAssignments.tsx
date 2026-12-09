import { useId, useState, type FormEvent } from 'react';
import { ChevronDown, Plus, Search } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Badge, EmptyState } from '../components/ui';
import { Button } from '../components/ui/button';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { approvalWorkflows, employeeOptionName, findApproverGroup, type ApprovalWorkflow, type ApproverGroup, type ApproverGroupDraft } from '../data';
import { formatEmployeeCatalogDate, readEmployeeRecordDate } from '../lib/employee-record-date';
import { useStore } from '../store';
import { ApproverGroupEditor } from './ApproverGroupEditor';
import { ProfileFields, ProfileRemoveDialog, profileSecondaryButton } from './EmployeeProfileEditor';

type GroupAction = { kind: 'add' } | { kind: 'edit' | 'remove'; id: string };

const createdDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const groupDate = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Yangon' });
const groupFields = [
  { value: 'code', label: 'Group No' },
  { value: 'name', label: 'Group Name' },
  { value: 'workflow', label: 'Status' },
  { value: 'createdAt', label: 'Created Date' },
] as const;
const matchOptions = ['Full Text', 'Contains'] as const;
type GroupFilter = { field: typeof groupFields[number]['value']; mode: typeof matchOptions[number]; value: string };
const defaultGroupFilter: GroupFilter = { field: 'code', mode: 'Full Text', value: '' };

function matchesGroupFilter(group: ApproverGroup, { field, mode, value }: GroupFilter) {
  const search = value.trim().toLowerCase();
  if (!search) return true;
  if (field === 'createdAt') {
    const timestamp = readEmployeeRecordDate(group.createdAt);
    return !!timestamp && groupDate.format(new Date(timestamp)) === search;
  }
  const text = group[field].toLowerCase();
  return mode === 'Contains' ? text.includes(search) : text === search;
}

function GroupFilterForm({ id, onApply }: { id: string; onApply: (filter: GroupFilter | null) => void }) {
  const [draft, setDraft] = useState(defaultGroupFilter);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onApply(draft);
  }

  return <form id={id} aria-label="Approver group filters" className="grid gap-3 border-b border-line p-4 sm:px-6" onSubmit={submit}>
    {draft.field !== 'createdAt' && <fieldset className="flex flex-wrap gap-4">
      <legend className="sr-only">Search match</legend>
      {matchOptions.map(mode => <label key={mode} className="flex items-center gap-2 text-sm font-semibold text-ink">
        <input type="radio" name={`${id}-mode`} className="accent-brand" checked={draft.mode === mode}
          onChange={() => setDraft({ ...draft, mode })} />{mode}
      </label>)}
    </fieldset>}
    <div className="flex flex-wrap items-end gap-3">
      <SearchableComboboxField id={`${id}-field`} label="Search field" value={draft.field} options={groupFields} className="w-full sm:w-44"
        onValueChange={value => {
          const field = groupFields.find(option => option.value === value)?.value;
          if (field) setDraft({ ...draft, field, value: '' });
        }} />
      {draft.field === 'createdAt' ? <DatePicker label="Created Date" value={draft.value} className="w-full sm:w-48"
        onValueChange={value => setDraft({ ...draft, value })} /> : <label className="field min-w-0 flex-1 basis-full sm:basis-48">
        Filter value
        <Input value={draft.value} onChange={event => setDraft({ ...draft, value: event.currentTarget.value })} />
      </label>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit"><Search size={16} aria-hidden="true" />Search</Button>
        <Button type="button" variant="outline" onClick={() => { setDraft(defaultGroupFilter); onApply(null); }}>Clear</Button>
      </div>
    </div>
  </form>;
}

export function ApproverAssignments({ fixedWorkflow }: { fixedWorkflow?: ApprovalWorkflow }) {
  const { employees, employeeClassTypes, approverGroups, saveApproverGroup, removeApproverGroup, toast } = useStore();
  const filterId = useId();
  const [filterOpen, setFilterOpen] = useState(false);
  const [filter, setFilter] = useState<GroupFilter | null>(null);
  const [query, setQuery] = useState('');
  const [action, setAction] = useState<GroupAction | null>(null);
  const filteredWorkflow = filter?.field === 'workflow' && approvalWorkflows.find(item => item.toLowerCase() === filter.value.trim().toLowerCase());
  const showResults = Boolean(fixedWorkflow || filter);
  const selected = action && 'id' in action ? approverGroups.find(group => group.id === action.id) : undefined;
  const adding = action?.kind === 'add';
  const editing = action?.kind === 'edit' && !!selected;
  const employeesById = new Map(employees.map(employee => [employee.id, employee.name]));
  const employeeName = (employeeId: string) => employeesById.get(employeeId) ?? employeeId;
  const className = (classId: string) => classId ? employeeOptionName(classId, employeeClassTypes) : 'All classes';

  const groups = approverGroups.filter(group => !fixedWorkflow || group.workflow === fixedWorkflow);
  const search = query.trim().toLowerCase();
  const filtered = fixedWorkflow ? groups.filter(group => [
    group.code, group.name, group.workflow, ...group.departments, className(group.classType),
    ...group.approverIds.flatMap(id => [id, employeeName(id)]),
  ].join(' ').toLowerCase().includes(search)) : filter ? groups.filter(group => matchesGroupFilter(group, filter)) : [];
  const paging = usePagination(filtered, JSON.stringify([fixedWorkflow, query, filter]));

  function applyFilter(next: GroupFilter | null) {
    setFilter(next);
    paging.setPage(1);
  }

  function closeAction(open: boolean) {
    if (!open) setAction(null);
  }

  function save(draft: ApproverGroupDraft) {
    const error = saveApproverGroup(draft, editing ? selected.id : undefined);
    if (!error) {
      if (adding) {
        setQuery('');
        paging.setPage(1);
      }
      toast('Approver group saved.');
    }
    return error;
  }

  function remove() {
    if (!selected) return 'Approver group could not be found.';
    const error = removeApproverGroup(selected.id);
    if (!error) toast('Approver group removed.');
    return error;
  }

  return <>
    <section className="panel" aria-label={fixedWorkflow ? 'Leave approver group settings' : 'Approver group settings'}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-6">
        <div>
          <h2 className="text-base font-extrabold text-ink">{fixedWorkflow ? 'Approver groups' : 'Leave/Overtime Approver(By Group) Listing'}</h2>
          <p className="mt-1 text-sm text-ink/70">Choose which departments and employee classes each group reviews.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!fixedWorkflow && <Button type="button" variant="outline" aria-controls={filterId} aria-expanded={filterOpen}
            onClick={() => setFilterOpen(open => !open)}>
            Filter<ChevronDown size={16} className={filterOpen ? 'rotate-180' : undefined} aria-hidden="true" />
          </Button>}
          <Button type="button" onClick={() => setAction({ kind: 'add' })}>
            <Plus aria-hidden="true" /> Add group
          </Button>
        </div>
      </div>
      {fixedWorkflow ? <div className="toolbar">
        <label className="register-search">
          <Search size={16} aria-hidden="true" />
          <Input aria-label="Search approver groups" placeholder="Search groups, departments or reviewers…" value={query}
            className="border-line bg-surface pl-9 text-sm focus-visible:ring-sidebar-ring"
            onChange={event => setQuery(event.target.value)} />
        </label>
      </div> : <div id={filterId} hidden={!filterOpen}><GroupFilterForm id={`${filterId}-form`} onApply={applyFilter} /></div>}
      {filtered.length > 0 && <div className="table-wrap"><table className="data-table" aria-label={fixedWorkflow ? 'Leave approver groups' : 'Approver groups'}>
        <thead><tr>
          {(fixedWorkflow ? ['Group', 'Workflow', 'Coverage', 'Reviewers'] : groupFields.map(option => option.label))
            .map(label => <th scope="col" key={label}>{label}</th>)}
          <th scope="col">Actions</th>
        </tr></thead>
        <tbody>{paging.items.map(group => {
          const [department, ...otherDepartments] = group.departments;
          const [primary, ...backups] = group.approverIds;
          return <tr key={group.id}>
            {fixedWorkflow ? <>
              <td>
                <span className="block max-w-48 whitespace-normal break-words font-semibold">{group.name}</span>
                <span className="person-meta max-w-48 whitespace-normal break-words">{group.code}
                  {group.createdAt && <> · {createdDate.format(new Date(group.createdAt))}</>}
                </span>
              </td>
              <td><Badge tone={group.workflow === 'Leave' ? 'green' : 'purple'}>{group.workflow}</Badge></td>
              <td title={group.departments.join(', ')}>
                <span className="block max-w-40 whitespace-normal break-words">{department}
                  {otherDepartments.length > 0 && <span className="ml-1 font-semibold text-brand">+{otherDepartments.length}</span>}
                </span>
                <span className="person-meta max-w-40 whitespace-normal break-words">{className(group.classType)}</span>
              </td>
              <td title={group.approverIds.map(employeeName).join(', ')}>
                <span className="block max-w-36 whitespace-normal break-words font-semibold">{employeeName(primary)}</span>
                  {group.sequential ? <span className="person-meta">{group.approverIds.length} approval {group.approverIds.length === 1 ? 'level' : 'levels'}</span>
                    : backups.length > 0 && <span className="person-meta">+{backups.length} {backups.length === 1 ? 'backup' : 'backups'}</span>}
              </td>
            </> : <>
              <td><span className="block max-w-40 whitespace-normal break-words">{group.code}</span></td>
              <td><span className="block max-w-48 whitespace-normal break-words font-semibold">{group.name}</span></td>
              <td><Badge tone={group.workflow === 'Leave' ? 'green' : 'purple'}>{group.workflow}</Badge></td>
              <td className="whitespace-nowrap tabular-nums">{group.createdAt ? formatEmployeeCatalogDate(group.createdAt) : 'Not recorded'}</td>
            </>}
            <td><div className="flex items-center gap-2">
              <Button type="button" size="sm" variant="outline" className={profileSecondaryButton} aria-label={`Edit group: ${group.name}`}
                onClick={() => setAction({ kind: 'edit', id: group.id })}>Edit</Button>
              <Button type="button" size="sm" variant="outline" className="border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                aria-label={`Remove group: ${group.name}`} onClick={() => setAction({ kind: 'remove', id: group.id })}>Remove</Button>
            </div></td>
          </tr>;
        })}</tbody>
      </table></div>}
      {showResults && !filtered.length && <EmptyState title={groups.length ? 'No matching groups' : 'No approver groups'}
        description={groups.length ? fixedWorkflow ? 'Try another group, department or reviewer.' : 'Try another filter.'
          : 'Add a group and choose its departments and reviewers.'} />}
      <Pagination {...paging} />
    </section>
    {(adding || editing) && <ApproverGroupEditor key={selected?.id ?? 'new'} open onOpenChange={closeAction} group={selected}
      initialWorkflow={fixedWorkflow || filteredWorkflow || 'Leave'} fixedWorkflow={fixedWorkflow} onSave={save} />}
    <ProfileRemoveDialog open={action?.kind === 'remove' && !!selected} onOpenChange={closeAction} title="Remove approver group"
      description={selected ? `Remove ${selected.name} from ${selected.workflow.toLowerCase()} approver groups?` : 'Remove this approver group?'}
      removeLabel="Remove group" onRemove={remove} />
  </>;
}

export function LeaveApproversPage() {
  return <>
    <div className="page-heading">
      <h1 className="page-title">Approver assignments</h1>
      <Button asChild variant="outline" className={profileSecondaryButton}>
        <a href="#/settings/attendance?tab=approvers">Manage approvers</a>
      </Button>
    </div>
    <ApproverAssignments fixedWorkflow="Leave" />
  </>;
}

export function ConfiguredRequestApprovers({ workflow, employeeId }: { workflow: ApprovalWorkflow; employeeId: string }) {
  const { employees, approverGroups, leaveHandoverDirectory } = useStore();
  const employee = employees.find(person => person.id === employeeId);
  if (!employee) return null;

  const group = findApproverGroup(approverGroups, workflow, employee);
  if (!group) return workflow === 'Leave' ? <ProfileFields fields={{ Approver: 'No configured approver' }} /> : null;

  const name = (id: string) => employees.find(person => person.id === id)?.name
    ?? (workflow === 'Leave' ? leaveHandoverDirectory.find(person => person.id === id)?.name : undefined) ?? id;
  const [primary, ...backups] = group.approverIds;
  if (group.sequential) return <ProfileFields fields={{ 'Approver group': group.name,
    'Approval order': group.approverIds.map((id, index) => `${index + 1}. ${name(id)}`).join('\n'),
  }} />;
  const backupLabel = backups.length === 1 ? 'Configured backup approver' : 'Configured backup approvers';
  return <ProfileFields fields={{
    'Approver group': group.name,
    'Configured primary approver': name(primary),
    ...(backups.length ? { [backupLabel]: backups.map(name).join(', ') } : {}),
  }} />;
}
