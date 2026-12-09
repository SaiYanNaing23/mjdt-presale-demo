import { useId, useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { Button, Modal } from '../components/ui';
import { Input } from '../components/ui/input';
import { Pagination, usePagination } from '../components/pagination';
import { formatDate } from '../data';
import { exportAttendanceWorkbook } from '../lib/attendance-workbook';
import { overtimeWorkbookHeaders, readOvertimePlanWorkbook } from '../lib/overtime-plan-workbook';
import { useStore } from '../store';

export function OvertimePlanUpload({ onSaved }: { onSaved: () => void }) {
  const { employees, overtimeSetup, addOvertimePlanBatch, getOvertimeApproval, overtimePlanningEmployeeIds, toast } = useStore();
  const fileId = useId();
  const requestId = useRef(0);
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof readOvertimePlanWorkbook>>>();
  const paging = usePagination(preview?.rows ?? [], String(requestId.current));
  const staff = new Map(employees.map(employee => [employee.id, employee]));

  function close() {
    requestId.current += 1;
    setOpen(false);
    setReading(false);
    setError('');
    setPreview(undefined);
  }

  async function upload(file?: File) {
    const id = ++requestId.current;
    setPreview(undefined);
    setError('');
    setReading(Boolean(file));
    if (!file) return;
    try {
      const result = await readOvertimePlanWorkbook(file, employees, overtimeSetup.types, getOvertimeApproval, new Set(overtimePlanningEmployeeIds));
      if (requestId.current === id) setPreview(result);
    } catch (failure) {
      if (requestId.current === id) setError(failure instanceof Error ? failure.message : 'Could not read this workbook.');
    } finally {
      if (requestId.current === id) setReading(false);
    }
  }

  async function template() {
    try { await exportAttendanceWorkbook('overtime-plan-template.xlsx', [overtimeWorkbookHeaders]); }
    catch { toast('Could not download the overtime plan template.'); }
  }

  function submit() {
    if (!preview?.rows.length || preview.issues.length) return;
    const failure = addOvertimePlanBatch(preview.rows);
    if (failure) return setError(failure);
    close();
    onSaved();
  }

  return <>
    <Button type="button" variant="outline" onClick={() => setOpen(true)}><Upload size={16} />Upload Excel</Button>
    <Modal open={open} onOpenChange={next => { if (!next) close(); }} title="Upload overtime plans"
      description="Upload one calendar month per workbook. Configured approval orders supply the first reviewer.">
      <div className="modal-form">
        <Button type="button" variant="outline" onClick={() => { void template(); }}><Download size={16} />Download template</Button>
        <label className="field" htmlFor={fileId}>Excel file
          <Input id={fileId} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={event => { void upload(event.target.files?.[0]); }} />
        </label>
        {reading && <p role="status" className="text-sm text-muted">Reading workbook…</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {Boolean(preview?.issues.length) && <ul role="alert" className="list-inside list-disc rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {preview?.issues.slice(0, 10).map(issue => <li key={issue.row}>Row {issue.row} · {issue.message}</li>)}
          {preview && preview.issues.length > 10 && <li>{preview.issues.length - 10} more rows need correction.</li>}
        </ul>}
        {preview && <>
          {preview.rows[0] && <p className="text-sm font-semibold text-ink">
            {formatDate(`${preview.rows[0].date.slice(0, 7)}-01`, { month: 'long', year: 'numeric' })}
          </p>}
          <div className="table-wrap"><table className="data-table" aria-label="Overtime workbook preview">
            <thead><tr>{['Staff', 'Date', 'Overtime type', 'Overtime In', 'Overtime Out', 'Approver'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{paging.items.map(row => <tr key={`${row.employeeId}:${row.date}`}>
              <td>{staff.get(row.employeeId)?.name ?? row.employeeId}</td><td>{formatDate(row.date)}</td>
              <td>{overtimeSetup.types.find(type => type.id === row.overtimeTypeId)?.name}</td><td>{row.start}</td><td>{row.end}</td>
              <td>{staff.get(row.approverId)?.name ?? 'Assigned reviewer'}</td>
            </tr>)}</tbody>
          </table></div>
          {paging.total > paging.pageSize && <Pagination {...paging} />}
        </>}
        <div className="modal-actions"><Button type="button" variant="outline" onClick={close}>Cancel</Button>
          <Button type="button" disabled={reading || !preview?.rows.length || Boolean(preview.issues.length)} onClick={submit}>Submit plans</Button>
        </div>
      </div>
    </Modal>
  </>;
}
