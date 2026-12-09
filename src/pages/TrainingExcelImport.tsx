import { useId, useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Pagination, usePagination } from '../components/pagination';
import { readTrainingWorkbook, trainingWorkbookHeaders } from '../lib/training-workbook';
import { trainingRecordKey } from '../trainingRecords';
import { useStore } from '../store';

type Workbook = Awaited<ReturnType<typeof readTrainingWorkbook>>;

export function TrainingExcelImport() {
  const { employees, employeeCodeRecords, trainingRecords, importTrainingRecords, toast } = useStore();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [workbook, setWorkbook] = useState<Workbook>();
  const [error, setError] = useState('');
  const readVersion = useRef(0);
  const fileId = useId();
  const directory = new Map(employees.map(employee => [employee.id, employee]));
  const known = new Set(trainingRecords.map(trainingRecordKey));
  const preview = workbook?.rows.map(row => {
    const key = trainingRecordKey(row);
    const duplicate = known.has(key);
    known.add(key);
    return { ...row, duplicate };
  }) ?? [];
  const ready = preview.filter(row => !row.duplicate).length;
  const paging = usePagination(preview, String(readVersion.current), 5);

  function changeOpen(next: boolean) {
    if (!next) {
      readVersion.current++;
      setLoading(false);
      setWorkbook(undefined);
      setError('');
    }
    setOpen(next);
  }

  async function read(file?: File) {
    const version = ++readVersion.current;
    setLoading(!!file);
    setWorkbook(undefined);
    setError('');
    if (!file) return;
    try {
      const result = await readTrainingWorkbook(file, employees, employeeCodeRecords['training-type']);
      if (version === readVersion.current) setWorkbook(result);
    } catch (failure) {
      if (version === readVersion.current) setError(failure instanceof Error ? failure.message : 'Could not read the workbook.');
    } finally {
      if (version === readVersion.current) setLoading(false);
    }
  }

  async function download() {
    try {
      const { default: writeWorkbook } = await import('write-excel-file/browser');
      await writeWorkbook([trainingWorkbookHeaders.map(value => ({ value, fontWeight: 'bold' as const }))], { sheet: 'Training' })
        .toFile('training-import-template.xlsx');
    } catch {
      setError('Could not download the training template.');
    }
  }

  function submit() {
    if (!workbook || !ready || workbook.issues.length) return;
    const result = importTrainingRecords(workbook.rows);
    if (result.error) return setError(result.error);
    toast(`Imported ${result.added} training records.${result.skipped ? ` Skipped ${result.skipped} duplicates.` : ''}`);
    changeOpen(false);
  }

  return <>
    <Button type="button" variant="outline" onClick={() => changeOpen(true)}><Upload size={16} aria-hidden="true" /> Upload Excel</Button>
    <Modal open={open} onOpenChange={changeOpen} title="Upload training records"
      description="Use the first sheet of an .xlsx file with Staff No, Course, and a Training Type code or description from Code Setup. Status, Training Date, and Training Hours are optional.">
      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <label htmlFor={fileId} className="field min-w-0 flex-1">Excel file
            <Input id={fileId} className="min-w-0" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={event => { void read(event.currentTarget.files?.[0]); }} />
          </label>
          <Button type="button" variant="outline" onClick={() => { void download(); }}><Download size={16} aria-hidden="true" /> Template</Button>
        </div>
        {loading && <p className="text-sm text-muted" role="status">Reading workbook…</p>}
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        {workbook && workbook.issues.length > 0 && <div className="rounded-md bg-red-50 p-3 text-sm text-red-700" role="alert">
          <p>Correct the workbook and upload it again.</p>
          <ul className="mt-2 list-inside list-disc">{workbook.issues.slice(0, 5).map(issue =>
            <li key={issue.row}>Row {issue.row} · {issue.message}</li>)}</ul>
          {workbook.issues.length > 5 && <p>{workbook.issues.length - 5} more rows need correction.</p>}
        </div>}
        {preview.length > 0 && <>
          <p className="text-sm text-muted" role="status">{ready} ready to import · {preview.length - ready} duplicates</p>
          <div className="table-wrap" role="region" aria-label="Training Excel preview" tabIndex={0}>
            <table className="data-table"><thead><tr>{['Staff No', 'Employee', ...trainingWorkbookHeaders.slice(1), 'Import']
              .map(heading => <th scope="col" key={heading}>{heading}</th>)}</tr></thead>
              <tbody>{paging.items.map((row, index) => <tr key={`${paging.page}:${index}`}>
                <td>{directory.get(row.employeeId)?.staffNo || row.employeeId}</td><td>{directory.get(row.employeeId)?.name}</td>
                <td>{row.course}</td><td>{row.trainingType}</td><td>{row.status}</td><td>{row.date ?? 'Not recorded'}</td>
                <td>{row.hours ?? 'Not recorded'}</td><td>{row.duplicate ? 'Duplicate' : 'Ready'}</td>
              </tr>)}</tbody></table>
          </div>
          <Pagination {...paging} numbered />
        </>}
        <div className="modal-actions">
          <Button type="button" variant="outline" onClick={() => changeOpen(false)}>Cancel</Button>
          <Button type="button" onClick={submit} disabled={loading || ready === 0 || !!workbook?.issues.length}>Import training records</Button>
        </div>
      </div>
    </Modal>
  </>;
}
