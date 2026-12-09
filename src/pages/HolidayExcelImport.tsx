import { useId, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { attendanceHolidayKey, formatDate } from '../data';
import { readHolidayWorkbook } from '../lib/holiday-workbook';
import { useStore } from '../store';
import { profileSecondaryButton } from './EmployeeProfileEditor';

const dateFormat = { day: 'numeric', month: 'short', year: 'numeric' } as const;
type Workbook = Awaited<ReturnType<typeof readHolidayWorkbook>>;

export function HolidayExcelImport() {
  const { attendanceHolidays, importAttendanceHolidays, toast } = useStore();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [workbook, setWorkbook] = useState<Workbook | null>(null);
  const [error, setError] = useState('');
  const activeRead = useRef(0);
  const inputId = useId();

  const seen = new Set(attendanceHolidays.map(attendanceHolidayKey));
  const preview = workbook?.rows.map(holiday => {
    const key = attendanceHolidayKey(holiday);
    const duplicate = seen.has(key);
    seen.add(key);
    return { ...holiday, duplicate };
  }) ?? [];
  const readyCount = preview.filter(row => !row.duplicate).length;
  const duplicateCount = preview.length - readyCount;
  const paging = usePagination(preview, String(activeRead.current));

  function changeOpen(nextOpen: boolean) {
    if (!nextOpen) {
      activeRead.current += 1;
      setWorkbook(null);
      setError('');
      setLoading(false);
    }
    setOpen(nextOpen);
  }

  async function chooseFile(file?: File) {
    const request = ++activeRead.current;
    setWorkbook(null);
    setError('');
    setLoading(!!file);
    if (!file) return;

    try {
      const result = await readHolidayWorkbook(file);
      if (request === activeRead.current) setWorkbook(result);
    } catch (failure) {
      if (request === activeRead.current) setError(failure instanceof Error ? failure.message : 'Could not read this Excel file.');
    } finally {
      if (request === activeRead.current) setLoading(false);
    }
  }

  function save() {
    if (!workbook || workbook.issues.length || !readyCount) return;
    const result = importAttendanceHolidays(workbook.rows);
    if (result.error) {
      setError(result.error);
      return;
    }
    const count = result.added === 1 ? '1 holiday' : `${result.added} holidays`;
    toast(`Imported ${count}.${result.skipped ? ` Skipped ${result.skipped} duplicate${result.skipped === 1 ? '' : 's'}.` : ''}`);
    changeOpen(false);
  }

  return <>
    <Button type="button" variant="outline" className={profileSecondaryButton} onClick={() => changeOpen(true)}>
      <Upload aria-hidden="true" /> Upload Excel
    </Button>
    <Modal open={open} onOpenChange={changeOpen} title="Upload holidays"
      description="Use the first sheet of an .xlsx file with Holiday name and Date columns. Dates can be Excel dates or YYYY-MM-DD text.">
      <div className="space-y-4">
        <div className="grid gap-2">
          <label htmlFor={inputId} className="text-sm font-semibold text-ink">Excel file</label>
          <Input id={inputId} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="min-w-0 border-line bg-surface focus-visible:ring-sidebar-ring"
            onChange={event => { void chooseFile(event.target.files?.[0]); }} />
        </div>
        {loading && <p role="status" className="text-sm text-ink/70">Reading workbook…</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {!!workbook?.issues.length && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <p className="font-semibold">Correct these rows and upload the file again.</p>
          <ul className="mt-2 list-inside list-disc space-y-1">
            {workbook.issues.slice(0, 5).map((issue, index) => <li key={index}>Row {issue.row} · {issue.message}</li>)}
          </ul>
          {workbook.issues.length > 5 && <p className="mt-2">{workbook.issues.length - 5} more rows need correction.</p>}
        </div>}
        {!!preview.length && <div className="rounded-lg border border-line">
          <p role="status" className="px-3 py-2 text-sm text-ink/70">
            {readyCount} {workbook?.issues.length ? 'valid' : 'ready to import'}
            {duplicateCount ? ` · ${duplicateCount} duplicate${duplicateCount === 1 ? '' : 's'} will be skipped` : ''}
          </p>
          <table className="w-full border-t border-line text-left text-sm" aria-label="Holiday import preview">
            <thead className="bg-background"><tr>
              <th className="px-3 py-2" scope="col">Holiday name</th>
              <th className="whitespace-nowrap px-3 py-2" scope="col">Date</th>
            </tr></thead>
            <tbody>{paging.items.map((row, index) => <tr key={index} className="border-t border-line">
              <td className="break-all px-3 py-2">{row.name}{row.duplicate && <span className="ml-2 text-xs text-ink/65">Duplicate</span>}</td>
              <td className="whitespace-nowrap px-3 py-2">{formatDate(row.date, dateFormat)}</td>
            </tr>)}</tbody>
          </table>
          {paging.total > paging.pageSize && <Pagination {...paging} />}
        </div>}
        <div className="modal-actions flex-wrap">
          <Button type="button" variant="outline" className={profileSecondaryButton} onClick={() => changeOpen(false)}>Cancel</Button>
          <Button type="button" onClick={save} disabled={loading || !readyCount || !!workbook?.issues.length}>Import holidays</Button>
        </div>
      </div>
    </Modal>
  </>;
}
