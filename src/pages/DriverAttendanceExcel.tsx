import { useId, useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { isDriver, driverAttendanceRowKey, type DriverAttendanceRow } from '../attendanceSetup';
import { Pagination, usePagination } from '../components/pagination';
import { Button, EmptyState, Modal } from '../components/ui';
import { Input } from '../components/ui/input';
import { formatDate } from '../data';
import { exportAttendanceWorkbook } from '../lib/attendance-workbook';
import { downloadLegacyDriverAttendanceSample, driverAttendanceHeaders, legacyDriverAttendanceHeaders,
  readDriverAttendanceWorkbook } from '../lib/driver-attendance-workbook';
import { useStore } from '../store';

const dateOptions = { day: 'numeric', month: 'short', year: 'numeric' } as const;

function DriverRows({ rows }: { rows: readonly DriverAttendanceRow[] }) {
  const { employees, attendanceShifts } = useStore();
  const paging = usePagination(rows, '', 5);
  const names = new Map(employees.map(employee => [employee.id, employee.name]));
  const shiftCodes = new Map(attendanceShifts.map(shift => [shift.id, shift.name]));
  const hasShiftCodes = rows.some(row => row.shiftId);
  if (!rows.length) return null;
  return <div className="rounded-lg border border-line">
    <div className="table-wrap"><table className="data-table" aria-label="Driver attendance rows">
      <thead><tr>{driverAttendanceHeaders.map(heading => <th key={heading} scope="col">{heading}</th>)}
        {hasShiftCodes && <th scope="col">Shift Code</th>}</tr></thead>
      <tbody>{paging.items.map(row => <tr key={driverAttendanceRowKey(row)}>
        <td>{row.employeeId}<span className="person-meta">{names.get(row.employeeId)}</span></td>
        <td>{formatDate(row.date, dateOptions)}</td><td>{row.checkIn}</td><td>{row.checkOut}</td>
        {hasShiftCodes && <td>{row.shiftId ? shiftCodes.get(row.shiftId) ?? 'Shift unavailable' : 'Assigned shift'}</td>}
      </tr>)}</tbody>
    </table></div>
    {paging.total > paging.pageSize && <Pagination {...paging} />}
  </div>;
}

export function DriverAttendanceExcel() {
  const { employees, attendanceSetup, attendanceShifts, saveDriverAttendanceImport, toast } = useStore();
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [filename, setFilename] = useState('');
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof readDriverAttendanceWorkbook>> | null>(null);
  const [error, setError] = useState('');
  const [activeBatch, setActiveBatch] = useState('');
  const fileInputId = useId();
  const requestId = useRef(0);
  const batch = attendanceSetup.driverImports.find(item => item.id === activeBatch);
  const paging = usePagination(attendanceSetup.driverImports);
  const drivers = employees.filter(isDriver);

  function changeUploadOpen(open: boolean) {
    if (!open) {
      requestId.current += 1;
      setFilename('');
      setLoading(false);
      setPreview(null);
      setError('');
    }
    setUploading(open);
  }

  async function chooseFile(file?: File) {
    const requested = ++requestId.current;
    setFilename(file?.name ?? '');
    setLoading(Boolean(file));
    setPreview(null);
    setError('');
    if (!file) return;
    try {
      const parsed = await readDriverAttendanceWorkbook(file, drivers, attendanceShifts);
      if (requested === requestId.current) setPreview(parsed);
    } catch (failure) {
      if (requested === requestId.current) setError(failure instanceof Error ? failure.message : 'Could not open this workbook.');
    } finally {
      if (requested === requestId.current) setLoading(false);
    }
  }

  async function downloadTemplate(legacy = false) {
    try {
      if (legacy) await downloadLegacyDriverAttendanceSample();
      else await exportAttendanceWorkbook('driver-attendance-template.xlsx', [legacyDriverAttendanceHeaders]);
    } catch {
      toast('Could not download the driver attendance template.');
    }
  }

  function save() {
    if (!preview?.rows.length || preview.issues.length) return;
    const failure = saveDriverAttendanceImport(filename, preview.rows);
    if (failure) return setError(failure);
    changeUploadOpen(false);
    paging.setPage(1);
    toast('Driver attendance upload saved for Attendance Day End.');
  }

  return <>
    <section className="panel mb-5" aria-label="Driver Excel uploads">
      <div className="panel-header flex-wrap gap-3">
        <div>
          <h2 className="panel-title">Driver Excel uploads</h2>
          <p className="mt-1 text-sm text-muted">Validate and save driver attendance workbooks for Attendance Day End.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => { void downloadTemplate(true); }}>
            <Download size={16} aria-hidden="true" /> Download sample (.xls)
          </Button>
          <Button type="button" variant="outline" onClick={() => { void downloadTemplate(); }}>
            <Download size={16} aria-hidden="true" /> Download template
          </Button>
          <Button type="button" onClick={() => changeUploadOpen(true)}><Upload size={16} aria-hidden="true" /> Upload Excel</Button>
        </div>
      </div>
      {paging.total ? <div className="table-wrap"><table className="data-table">
        <thead><tr><th scope="col">Workbook</th><th scope="col">Upload date</th><th scope="col">Validated rows</th><th scope="col">Actions</th></tr></thead>
        <tbody>{paging.items.map(item => <tr key={item.id}>
          <td>{item.filename}</td><td>{formatDate(item.createdAt.slice(0, 10), dateOptions)}</td><td>{item.rows.length}</td>
          <td><Button type="button" size="sm" variant="outline" onClick={() => setActiveBatch(item.id)}>View rows</Button></td>
        </tr>)}</tbody>
      </table></div> : <EmptyState title="No driver workbooks uploaded" description="Choose the template to prepare an attendance workbook." />}
      <Pagination {...paging} />
    </section>
    <Modal open={uploading} onOpenChange={changeUploadOpen} title="Upload driver attendance"
      description="Replace the sample identifier with a driver’s card number, fingerprint ID, staff number, or employee ID. Review the workbook preview before saving.">
      <div className="modal-form">
        <label htmlFor={fileInputId} className="field">Excel file
          <Input id={fileInputId} type="file" accept=".xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={event => { void chooseFile(event.target.files?.[0]); }} />
        </label>
        {!drivers.length && <p className="text-sm text-muted">Assign a Driver position to an employee to prepare a valid workbook.</p>}
        {loading && <p role="status" className="text-sm text-muted">Reading workbook…</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {!!preview?.issues.length && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <p className="font-semibold">Correct these rows and upload again.</p>
          <ul className="list-inside list-disc">{preview.issues.slice(0, 5).map(issue =>
            <li key={issue.row}>Row {issue.row} · {issue.message}</li>)}</ul>
          {preview.issues.length > 5 && <p>{preview.issues.length - 5} more rows need correction.</p>}
        </div>}
        {preview && <DriverRows rows={preview.rows} key={filename + requestId.current} />}
        <div className="modal-actions">
          <Button type="button" variant="outline" onClick={() => changeUploadOpen(false)}>Cancel</Button>
          <Button type="button" disabled={loading || !preview?.rows.length || Boolean(preview.issues.length)} onClick={save}>Save upload</Button>
        </div>
      </div>
    </Modal>
    {batch && <Modal open onOpenChange={open => { if (!open) setActiveBatch(''); }} title="Driver attendance upload" description={batch.filename}>
      <DriverRows rows={batch.rows} />
      <div className="modal-actions"><Button type="button" variant="outline" onClick={() => setActiveBatch('')}>Close</Button></div>
    </Modal>}
  </>;
}
