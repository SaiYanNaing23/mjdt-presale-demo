import { useState } from 'react';
import { ArrowDown, ArrowUp, Download, Search } from 'lucide-react';
import { Badge, Button, EmptyState, Modal } from '../components/ui';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { Pagination, usePagination } from '../components/pagination';
import { DatePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { downloadBlob, downloadCsv } from '../lib/utils';
import { currentMovementDate } from '../staffMovement';
import { DEMO_DATE, formatDate } from '../data';
import { systemAdminEventLabels, type SystemAdminEvent } from '../systemAdmin';
import { systemAdminCulture } from '../systemAdminLocale';
import { useStore } from '../store';

const eventModules = ['System Admin', 'Attendance', 'Payroll'] as const;
const eventOperations = ['Save', 'Delete', 'Update', 'Select'] as const;
const eventPeriods = ['Daily', 'Monthly'] as const;
const eventMatchModes = ['Full Text', 'Contains'] as const;
const eventSearchFields = ['User Name', 'Description'] as const;
const eventDateFormat = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Yangon' });
const eventSortColumns = [{ key: 'time', label: 'Time (Yangon)' }, { key: 'event', label: 'Event' }, { key: 'account', label: 'Account' }] as const;
type EventSort = { key: typeof eventSortColumns[number]['key']; direction: 'ascending' | 'descending' };

type EventFilters = {
  date: string;
  period: typeof eventPeriods[number];
  module: string;
  operation: string;
  field: string;
  match: typeof eventMatchModes[number];
  query: string;
};

function eventModule(kind: SystemAdminEvent['kind']): typeof eventModules[number] {
  if (kind === 'financial-year-saved') return 'Attendance';
  if (kind === 'payroll-settings-saved') return 'Payroll';
  return 'System Admin';
}

function eventOperation(kind: SystemAdminEvent['kind']): typeof eventOperations[number] {
  if (kind.endsWith('-removed')) return 'Delete';
  if (kind.endsWith('-created') || kind === 'role-saved' || kind === 'application-setting-record-saved') return 'Save';
  if (kind.startsWith('sign-') || kind === 'backup-prepared') return 'Select';
  return 'Update';
}

function eventOptions<const T extends string>(values: readonly T[]) {
  return values.map(value => ({ value, label: value }));
}

function EventRadioOptions<T extends string>({ title, name, values, selected, onChange }: {
  title: string;
  name: string;
  values: readonly T[];
  selected: T;
  onChange: (value: T) => void;
}) {
  return <fieldset className="min-w-0 space-y-2">
    <legend className="text-sm font-semibold text-ink">{title}</legend>
    <div className="flex flex-wrap gap-x-3 gap-y-2">
      {values.map(value => <label key={value} className="flex items-center gap-1.5 text-sm text-ink">
        <input type="radio" name={name} checked={selected === value} onChange={() => onChange(value)} className="size-4 accent-brand" />
        {value}
      </label>)}
    </div>
  </fieldset>;
}

export function SystemAdminEventsPage({ log = false }: { log?: boolean }) {
  const { systemAdminEvents, systemAdminStorageIssue, userAccounts, accessRoles, systemAdminLocale } = useStore();
  const hasSampleEvents = systemAdminEvents.some(event => event.id.startsWith('demo-event-') && event.kind !== 'sign-in-rejected');
  const sampleFilters: EventFilters = {
    date: DEMO_DATE, period: 'Daily', module: '', operation: '', field: 'User Name', match: 'Full Text', query: '',
  };
  const [filters, setFilters] = useState<EventFilters>(() => {
    const today = currentMovementDate();
    const hasEventsToday = systemAdminEvents.some(event => event.kind !== 'sign-in-rejected' && eventDateFormat.format(new Date(event.time)) === today);
    return { ...sampleFilters, date: !hasEventsToday && hasSampleEvents ? DEMO_DATE : today };
  });
  const [applied, setApplied] = useState(filters);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [sort, setSort] = useState<EventSort>({ key: 'time', direction: 'descending' });
  const dateTime = new Intl.DateTimeFormat(systemAdminCulture(systemAdminLocale).code, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Yangon' });
  const accounts = new Map(userAccounts.map(account => [account.id, account]));
  const roleNames = new Map(accessRoles.map(role => [role.id, role.name]));
  const text = (event: SystemAdminEvent) => [
    systemAdminEventLabels[event.kind], event.actorId ? accounts.get(event.actorId)?.name ?? event.actorId : 'Unknown user',
    event.targetId ? accounts.get(event.targetId)?.name ?? roleNames.get(event.targetId) ?? event.targetId : 'Workspace',
    event.channel === 'mobile' ? 'Mobile browser' : event.channel === 'desktop' ? 'Desktop browser' : 'Not recorded',
  ];
  const title = log ? 'View Log' : 'Event Viewer';
  const activeQuery = (log ? query : applied.query).trim().toLowerCase();
  const datePrefix = applied.period === 'Daily' ? applied.date : applied.date.slice(0, 7);
  const rows = systemAdminEvents.filter(event => {
    if (log) return event.kind === 'sign-in-rejected' && text(event).join(' ').toLowerCase().includes(activeQuery);
    if (event.kind === 'sign-in-rejected' || !eventDateFormat.format(new Date(event.time)).startsWith(datePrefix)) return false;
    if (applied.module && eventModule(event.kind) !== applied.module) return false;
    if (applied.operation && eventOperation(event.kind) !== applied.operation) return false;
    if (!activeQuery) return true;
    const [label, user, record] = text(event);
    const values = applied.field === 'Description' ? [label, record]
      : [user, event.actorId ? accounts.get(event.actorId)?.username ?? '' : ''];
    return values.some(value => applied.match === 'Full Text'
      ? value.toLowerCase() === activeQuery : value.toLowerCase().includes(activeQuery));
  });
  if (!log) rows.sort((first, second) => {
    const difference = sort.key === 'time' ? Date.parse(first.time) - Date.parse(second.time)
      : sort.key === 'event' ? text(first)[0].localeCompare(text(second)[0]) : text(first)[1].localeCompare(text(second)[1]);
    return sort.direction === 'ascending' ? difference : -difference;
  });
  const paging = usePagination(rows, log ? query : JSON.stringify([applied, sort]), log ? 5 : 10);
  const eventDetail = rows.find(event => event.id === selected);

  function changeFilter<Key extends keyof EventFilters>(key: Key, value: EventFilters[Key]) {
    setFilters(previous => ({ ...previous, [key]: value }));
  }

  return <>
    <div className="page-heading flex-wrap"><h1 className="page-title">{title}</h1>
      <Button type="button" variant="outline" disabled={!rows.length} onClick={() => downloadCsv(log ? 'people-hr-log.csv' : 'people-hr-events.csv', [
        ['Time (UTC)', 'Event', 'Account', 'Record', 'Device'], ...rows.map(event => [event.time, ...text(event)]),
      ])}><Download size={16} />Export</Button>
    </div>
    {log && systemAdminStorageIssue && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">Browser storage is unavailable in this session.</p>}
    <section className="panel" aria-label={title}>
      {log ? <div className="toolbar"><label className="register-search"><Search size={16} aria-hidden="true" />
        <input type="search" className="input" aria-label="Search log" placeholder="Search recorded events…"
          value={query} onChange={event => setQuery(event.target.value)} />
      </label></div> : <form className="space-y-3 border-b border-line p-4" onSubmit={event => { event.preventDefault(); setApplied(filters); }}>
        {hasSampleEvents && <DemoFilterHint onApply={() => setFilters(sampleFilters)} actionLabel="Use sample date">
          {formatDate(DEMO_DATE)}
        </DemoFilterHint>}
        <div className="flex flex-wrap items-end gap-3">
          <SearchableComboboxField id="event-module" label="Module name" className="w-full sm:w-52"
            options={[{ value: '', label: 'All modules' }, ...eventOptions(eventModules)]} value={filters.module} onValueChange={value => changeFilter('module', value)} />
          <SearchableComboboxField id="event-operation" label="Transaction type" className="w-full sm:w-44"
            options={[{ value: '', label: 'All transactions' }, ...eventOptions(eventOperations)]} value={filters.operation} onValueChange={value => changeFilter('operation', value)} />
          <DatePicker label="Date" className="w-full sm:w-44" value={filters.date} required onValueChange={value => changeFilter('date', value)} />
          <div className="flex flex-wrap items-end gap-3">
            <EventRadioOptions title="Date filter" name="event-period" values={eventPeriods} selected={filters.period} onChange={value => changeFilter('period', value)} />
            <Button type="submit">Show</Button>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3 border-t border-line pt-3">
          <SearchableComboboxField id="event-search-field" label="Search field" className="w-full sm:w-40" options={eventOptions(eventSearchFields)}
            value={filters.field} onValueChange={value => changeFilter('field', value || 'User Name')} />
          <label className="field w-full sm:max-w-xs">Search events
            <input type="search" className="input" placeholder="Enter a search term"
              value={filters.query} onChange={event => changeFilter('query', event.target.value)} />
          </label>
          <div className="flex flex-wrap items-end gap-3">
            <EventRadioOptions title="Match" name="event-match" values={eventMatchModes} selected={filters.match} onChange={value => changeFilter('match', value)} />
            <Button type="submit" variant="outline"><Search size={16} aria-hidden="true" />Search</Button>
          </div>
        </div>
      </form>}
      {rows.length ? <div className="table-wrap" tabIndex={0}>
        <table className="data-table" aria-label={title}>
          <thead><tr>{eventSortColumns.map(column => <th key={column.key} scope="col" aria-sort={!log && sort.key === column.key ? sort.direction : undefined}>
            {log ? column.label : <button type="button" className="inline-flex items-center gap-1 hover:text-brand"
              onClick={() => setSort({ key: column.key, direction: sort.key === column.key && sort.direction === 'ascending' ? 'descending' : 'ascending' })}>
              {column.label}
              {sort.key === column.key && (sort.direction === 'ascending' ? <ArrowUp size={13} aria-hidden="true" /> : <ArrowDown size={13} aria-hidden="true" />)}
            </button>}
          </th>)}<th scope="col">Record</th><th scope="col">Device</th>
            {!log && <th scope="col"><span className="sr-only">Actions</span></th>}</tr></thead>
          <tbody>{paging.items.map(event => <tr key={event.id}>
            <td>{dateTime.format(new Date(event.time))}</td>{text(event).map((value, index) => <td key={index}>{value}</td>)}
            {!log && <td className="text-right"><Button type="button" size="sm" variant="outline"
              aria-label={`Detail: ${systemAdminEventLabels[event.kind]}`} onClick={() => setSelected(event.id)}>Detail</Button></td>}
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState title={activeQuery ? 'No matching events' : 'No events recorded'}
        description={log ? 'Rejected sign-in attempts appear here.' : 'Choose another date or change the filters.'} />}
      <Pagination {...paging} />
    </section>
    {eventDetail && <Modal open onOpenChange={open => { if (!open) setSelected(null); }} title="Event details"
      description={systemAdminEventLabels[eventDetail.kind]}>
      <dl className="grid gap-3 sm:grid-cols-2">
        {[
          ['Time (Yangon)', dateTime.format(new Date(eventDetail.time))], ['Module', eventModule(eventDetail.kind)],
          ['Transaction', eventOperation(eventDetail.kind)], ['Account', text(eventDetail)[1]],
          ['Record', text(eventDetail)[2]], ['Device', text(eventDetail)[3]],
        ].map(([label, value]) => <div key={label} className="min-w-0">
          <dt className="text-xs text-ink/70">{label}</dt>
          <dd className="break-words text-sm font-semibold text-ink">{value}</dd>
        </div>)}
      </dl>
    </Modal>}
  </>;
}

export function SystemAdminVolumePage({ mobile = false }: { mobile?: boolean }) {
  const { employees, departments, systemAdminEvents, userAccounts } = useStore();
  const when = currentMovementDate();
  const mobileAccounts = new Map<string, SystemAdminEvent>();
  for (const event of systemAdminEvents) {
    if (event.kind === 'sign-in' && event.channel === 'mobile' && event.actorId && !mobileAccounts.has(event.actorId)) {
      mobileAccounts.set(event.actorId, event);
    }
  }
  const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Yangon' });
  const headings = mobile ? ['Username', 'Name', 'Latest recorded mobile sign-in']
    : ['Department', 'Employee records', 'Current staff', 'Employment ended'];
  const rows = mobile ? userAccounts.flatMap(account => {
    const signIn = mobileAccounts.get(account.id);
    return signIn ? [[account.username, account.name, dateTime.format(new Date(signIn.time))]] : [];
  }) : [...new Set([...departments, ...employees.map(employee => employee.department)])].map(department => {
    const staff = employees.filter(employee => employee.department === department);
    const current = staff.filter(employee => !employee.employmentEndedOn || employee.employmentEndedOn >= when).length;
    return [department, staff.length, current, staff.length - current];
  });
  const paging = usePagination(rows);
  const title = mobile ? 'Mobile User Volume' : 'Employee Volume';
  return <>
    <div className="page-heading flex-wrap"><h1 className="page-title">{title}</h1>
      <Button type="button" variant="outline" disabled={!rows.length}
        onClick={() => downloadCsv(mobile ? 'mobile-user-volume.csv' : 'employee-volume.csv', [headings, ...rows])}><Download size={16} />Export</Button>
    </div>
    <section className="panel" aria-label={title}>
      <div className="panel-header"><p className="text-sm font-semibold">{mobile ? `${rows.length} accounts with recorded mobile-browser sign-ins`
        : `${employees.length} employee records`}</p></div>
      {rows.length ? <div className="table-wrap" tabIndex={0}><table className="data-table">
        <thead><tr>{headings.map(heading => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
        <tbody>{paging.items.map(row => <tr key={row[0]}>{row.map((value, index) => <td key={headings[index]}>{value}</td>)}</tr>)}</tbody>
      </table></div> : <EmptyState title="No mobile browser sign-ins recorded" description="Accounts appear after signing in at a mobile browser width." />}
      <Pagination {...paging} />
    </section>
  </>;
}

export function SystemAdminBackupPage() {
  const { employees, prepareWorkspaceBackup, toast } = useStore();
  function download() {
    const backup = prepareWorkspaceBackup();
    if (!backup) return;
    downloadBlob(`people-hr-workspace-${backup.date}.json`, new Blob([backup.json], { type: 'application/json' }));
    toast('Workspace backup prepared.');
  }
  return <>
    <div className="page-heading"><h1 className="page-title">Database backup &amp; download</h1></div>
    <section className="panel max-w-2xl space-y-4 p-5 sm:p-6" aria-label="Workspace backup">
      <Badge>Browser workspace</Badge>
      <p className="text-sm leading-relaxed text-ink">Download a JSON snapshot of this browser’s workspace, including staff records, roles, and settings. Password credentials stay in this browser.</p>
      <p className="text-xs text-ink/70">{employees.length} employee records in this workspace</p>
      <Button type="button" onClick={download}><Download size={16} />Download workspace backup</Button>
    </section>
  </>;
}
