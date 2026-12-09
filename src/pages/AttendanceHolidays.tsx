import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Button } from '../components/ui/button';
import { formatDate, type AttendanceHoliday } from '../data';
import { formatEmployeeCatalogDate } from '../lib/employee-record-date';
import { useStore } from '../store';
import { AttendanceRegisterFilter, useAttendanceRegisterFilter } from './AttendanceRegisterFilter';
import { ProfileEditor, ProfileRemoveDialog, profileSecondaryButton, type ProfileFormField } from './EmployeeProfileEditor';
import { HolidayExcelImport } from './HolidayExcelImport';

const holidayDate = { day: '2-digit', month: '2-digit', year: 'numeric' } as const;
const fields: readonly ProfileFormField[] = [
  { name: 'name', label: 'Holiday Type Description', required: true, maxLength: 100 },
  { name: 'date', label: 'Holiday Date', type: 'date', required: true },
  { name: 'thingyan', label: 'Thingyan Status', type: 'checkbox' },
];
const filters = [
  { label: 'Holiday Type Description', read: (record: AttendanceHoliday) => record.name },
  { label: 'Holiday Date', date: true, read: (record: AttendanceHoliday) => record.date },
  { label: 'Created Date', date: true, read: (record: AttendanceHoliday) => record.createdAt },
  { label: 'Updated Date', date: true, read: (record: AttendanceHoliday) => record.updatedAt },
];
type Action = { kind: 'add' } | { kind: 'edit' | 'remove'; id: string };

export function AttendanceHolidays() {
  const { attendanceHolidays, saveAttendanceHoliday, removeAttendanceHoliday, toast } = useStore();
  const [action, setAction] = useState<Action>();
  const { applied, filtered, setApplied } = useAttendanceRegisterFilter(filters, attendanceHolidays);
  const paging = usePagination([...filtered].reverse(), JSON.stringify(applied), 10);
  const selected = action && 'id' in action ? attendanceHolidays.find(holiday => holiday.id === action.id) : undefined;
  const adding = action?.kind === 'add';
  const closeAction = (open: boolean) => { if (!open) setAction(undefined); };
  const sampleHoliday = attendanceHolidays.find(holiday => holiday.id.startsWith('sample-holiday-')) ?? attendanceHolidays[0];

  return <>
    <section className="panel" aria-label="Public Holiday">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-6">
        <h2 className="text-base font-extrabold text-ink">Public Holiday</h2>
        <div className="flex flex-wrap gap-2">
          <HolidayExcelImport />
          <Button type="button" onClick={() => setAction({ kind: 'add' })}><Plus aria-hidden="true" /> Add holiday</Button>
        </div>
      </div>
      <AttendanceRegisterFilter fields={filters} onApply={setApplied} sample={sampleHoliday ? {
        field: 'Holiday Date', query: sampleHoliday.date,
        label: `${sampleHoliday.name} · ${formatDate(sampleHoliday.date, { day: 'numeric', month: 'short', year: 'numeric' })}`,
      } : undefined} />
      {applied && <>
        <div className="table-wrap">
          <table className="data-table" aria-label="Public Holiday">
            <thead><tr>{filters.map(field => <th scope="col" key={field.label}>{field.label}</th>)}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{paging.items.map(record => <tr key={record.id}>
              <td>{record.name}</td>
              <td>{formatDate(record.date, holidayDate)}</td>
              <td>{formatEmployeeCatalogDate(record.createdAt)}</td>
              <td>{record.updatedAt ? formatEmployeeCatalogDate(record.updatedAt) : 'Unchanged'}</td>
              <td><div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" className={profileSecondaryButton} aria-label={`Edit holiday: ${record.name}`}
                  onClick={() => setAction({ kind: 'edit', id: record.id })}>Edit</Button>
                <Button type="button" size="sm" variant="outline" className="text-red-700" aria-label={`Remove holiday: ${record.name}`}
                  onClick={() => setAction({ kind: 'remove', id: record.id })}>Remove</Button>
              </div></td>
            </tr>)}
              {!paging.total && <tr><td colSpan={filters.length + 1}>No matching holidays.</td></tr>}
            </tbody>
          </table>
        </div>
        {paging.total > paging.pageSize && <Pagination {...paging} />}
      </>}
    </section>
    <ProfileEditor open={adding || (action?.kind === 'edit' && !!selected)} onOpenChange={closeAction}
      title={adding ? 'Add holiday' : 'Edit holiday'} description="Public Holiday" fields={fields} saveLabel="Save holiday"
      values={{ name: selected?.name, date: selected?.date, thingyan: selected?.thingyan ? 'on' : '' }}
      onSave={({ name, date, thingyan }) => {
        const error = saveAttendanceHoliday({ name, date, thingyan: thingyan === 'on' }, selected?.id);
        if (!error) { paging.setPage(1); toast('Holiday saved.'); }
        return error;
      }} />
    <ProfileRemoveDialog open={action?.kind === 'remove' && !!selected} onOpenChange={closeAction}
      title="Remove holiday" description={`Remove ${selected?.name ?? 'this holiday'} from this list?`} removeLabel="Remove holiday"
      onRemove={() => {
        if (!selected) return 'Holiday could not be found.';
        const error = removeAttendanceHoliday(selected.id);
        if (!error) toast('Holiday removed.');
        return error;
      }} />
  </>;
}
