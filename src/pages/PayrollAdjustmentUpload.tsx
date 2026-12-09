import { useId, useRef, useState, type FormEvent } from 'react';
import { ArrowDownToLine, Upload } from 'lucide-react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { Button, EmptyState } from '../components/ui';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { Pagination, usePagination } from '../components/pagination';
import { allPayrollAdjustmentDepartments, formatDate, isCalendarDate, money, payrollGroupDateRange, type PayrollAdjustmentKind } from '../data';
import { exportAttendanceWorkbook } from '../lib/attendance-workbook';
import { parsePayrollAdjustmentSheet, payrollAdjustmentHeaders, readPayrollAdjustmentWorkbook } from '../lib/payroll-adjustment-workbook';
import { useStore } from '../store';

const emptySelection = { department: '', typeId: '', from: '', to: '' };

export function PayrollAdjustmentUpload({ kind, fixed = false }: { kind: PayrollAdjustmentKind; fixed?: boolean }) {
  const title = fixed ? 'Fixed Allowance' : kind === 'allowance' ? 'Allowance' : 'Deduction';
  const { employees, departments, payrollAllowanceTypes, payrollDeductionTypes, payrollAdjustments, canViewStaffSalary,
    canManageUsers, isPayrollEmployeeRestricted, savePayrollAdjustmentUpload, toast } = useStore();
  const [selected, setSelected] = useState(emptySelection);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof readPayrollAdjustmentWorkbook>> | null>(null);
  const [error, setError] = useState('');
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const requestId = useRef(0);
  const catalog = kind === 'allowance' ? payrollAllowanceTypes : payrollDeductionTypes;
  const staff = employees.filter(employee => !isPayrollEmployeeRestricted(employee)
    && (selected.department === allPayrollAdjustmentDepartments || employee.department === selected.department));
  const byId = new Map(staff.map(employee => [employee.id, employee]));
  const paging = usePagination(preview?.rows ?? [], String(requestId.current), 10);
  const previewStaff = new Set(preview?.rows.map(row => row.employeeId));
  const replacing = fixed ? staff.filter(employee => previewStaff.has(employee.id)
    && employee.allowanceAssignments?.some(entry => entry.typeId === selected.typeId)).length
    : payrollAdjustments.filter(entry => previewStaff.has(entry.employeeId) && entry.kind === kind
      && entry.typeId === selected.typeId && entry.upload?.from === selected.from && entry.upload.to === selected.to).length;
  const availableStaff = employees.filter(employee => !isPayrollEmployeeRestricted(employee));
  const sampleEntry = payrollAdjustments.find(entry => entry.kind === kind && catalog.some(type => type.id === entry.typeId)
    && availableStaff.some(employee => employee.id === entry.employeeId));
  const sampleType = catalog.find(type => type.id === sampleEntry?.typeId);
  const samplePerson = availableStaff.find(employee => employee.id === sampleEntry?.employeeId);
  const sampleDates = sampleEntry && (sampleEntry.upload ?? payrollGroupDateRange({ period: sampleEntry.month }));

  function resetPreview() {
    requestId.current += 1;
    setLoading(false);
    setPreview(null);
    setError('');
  }

  function change(field: keyof typeof emptySelection, value: string) {
    setSelected(previous => ({ ...previous, [field]: value }));
    resetPreview();
  }

  function clearFile() {
    if (fileInput.current) fileInput.current.value = '';
    setFile(null);
    resetPreview();
  }

  function previewSample() {
    if (!sampleEntry || !samplePerson || !sampleDates) return;
    clearFile();
    const scope = availableStaff.filter(employee => employee.department === samplePerson.department);
    const people = [samplePerson, ...scope.filter(employee => employee.id !== samplePerson.id)].slice(0, 3);
    const rows = people.map((employee, index) => [
      index + 1, employee.id, employee.name, employee.role, Math.min(1_000_000_000, sampleEntry.amount + index * 2500),
    ]);
    setSelected({ department: samplePerson.department, typeId: sampleEntry.typeId, ...sampleDates,
      to: fixed ? sampleDates.from : sampleDates.to });
    setPreview(parsePayrollAdjustmentSheet([[...payrollAdjustmentHeaders], ...rows], scope));
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resetPreview();
    const request = requestId.current;
    if (!selected.department) return setError('Select a department.');
    if (!selected.typeId) return setError(`Select a ${kind} type.`);
    if (!isCalendarDate(selected.from) || (!fixed && (!isCalendarDate(selected.to) || selected.from > selected.to))) {
      return setError(fixed ? 'Enter a valid effective date.' : 'Enter a valid From Date and To Date.');
    }
    if (!file) return setError('Choose an Excel workbook.');
    setLoading(true);
    try {
      const result = await readPayrollAdjustmentWorkbook(file, staff);
      if (request === requestId.current) setPreview(result);
    } catch (failure) {
      if (request === requestId.current) setError(failure instanceof Error ? failure.message : 'Could not open this workbook.');
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }

  async function downloadTemplate() {
    try {
      await exportAttendanceWorkbook(`${kind}-upload-by-type-template.xlsx`, [payrollAdjustmentHeaders], `${title} Upload`);
    } catch {
      toast('Could not download the workbook template.');
    }
  }

  function save() {
    if (!preview?.rows.length || preview.issues.length || loading) return;
    const failure = savePayrollAdjustmentUpload({ ...selected, kind, fixed, to: fixed ? selected.from : selected.to }, preview.rows);
    if (failure) return setError(failure);
    const count = preview.rows.length;
    clearFile();
    toast(`${count} uploaded ${count === 1 ? kind : `${kind}s`} saved.`);
  }

  return <>
    <div className="page-heading">
      <h1 className="page-title">{fixed ? 'Fixed Allowance Excel Upload' : `${title} Upload by Type`}</h1>
      {canViewStaffSalary && canManageUsers && <Button type="button" variant="outline" onClick={() => { void downloadTemplate(); }}>
        <ArrowDownToLine size={16} aria-hidden="true" /> Download sample Excel
      </Button>}
    </div>
    {!canViewStaffSalary || !canManageUsers ? <section className="panel">
      <EmptyState title="Payroll upload access restricted" description="Payroll and salary access are required to upload staff amounts." />
    </section> : <>
      <form className="panel mb-4 grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-4"
        aria-label={`${title} upload filters`} noValidate onSubmit={event => { void upload(event); }}>
        {samplePerson && sampleType && sampleDates && <div className="sm:col-span-2 xl:col-span-4">
          <DemoFilterHint onApply={previewSample} actionLabel="Preview sample workbook">
            {formatDate(sampleDates.from)} – {formatDate(sampleDates.to)} · {samplePerson.department} · {sampleType.name}
          </DemoFilterHint>
        </div>}
        <SearchableComboboxField id={`${id}-department`} label="Department" required
          value={selected.department} onValueChange={value => change('department', value)}
          options={[{ value: allPayrollAdjustmentDepartments, label: 'All departments' },
            ...departments.map(value => ({ value, label: value }))]} />
        <SearchableComboboxField id={`${id}-type`} label={`${title} Type`} required
          value={selected.typeId} onValueChange={value => change('typeId', value)}
          options={catalog.map(type => ({ value: type.id, label: type.code ? `${type.name} · ${type.code}` : type.name }))} />
        <DatePicker label={fixed ? 'Effective Date' : 'From Date'} value={selected.from} required onValueChange={value => change('from', value)} />
        {!fixed && <DatePicker label="To Date" value={selected.to} required min={selected.from || undefined} onValueChange={value => change('to', value)} />}
        <div className="field min-w-0 sm:col-span-2">
          <label htmlFor={`${id}-file`}>File Upload</label>
          <Input id={`${id}-file`} ref={fileInput} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={event => { setFile(event.currentTarget.files?.[0] ?? null); resetPreview(); }} />
        </div>
        <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
          <Button type="submit" disabled={loading || !catalog.length}><Upload size={16} aria-hidden="true" /> Upload</Button>
          <Button type="button" variant="outline" onClick={() => { setSelected(emptySelection); clearFile(); }}>Cancel</Button>
        </div>
        {!catalog.length && <p className="text-sm text-ink/70 sm:col-span-2 xl:col-span-4">
          Add a {kind} type before uploading a workbook.
        </p>}
        {loading && <p className="text-sm text-ink/70 sm:col-span-2 xl:col-span-4" role="status">Reading workbook…</p>}
        {error && <p className="text-sm text-red-700 sm:col-span-2 xl:col-span-4" role="alert">{error}</p>}
      </form>
      {preview && <section className="panel" aria-label="Workbook preview">
        <div className="panel-header flex-wrap">
          <h2 className="panel-title">Workbook preview</h2>
          <span className="text-xs text-muted">{paging.total} staff {paging.total === 1 ? 'row' : 'rows'}</span>
        </div>
        {preview.issues.length > 0 && <div role="alert" className="mx-4 mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">
          <p className="font-semibold">Correct these rows and upload again.</p>
          <ul className="list-inside list-disc">{preview.issues.slice(0, 10).map(issue =>
            <li key={issue.row}>Row {issue.row} · {issue.message}</li>)}</ul>
          {preview.issues.length > 10 && <p>{preview.issues.length - 10} more rows need correction.</p>}
        </div>}
        {paging.items.length > 0 && <div className="table-wrap" role="region" tabIndex={0} aria-label="Uploaded staff rows">
          <table className="data-table" aria-label="Uploaded staff amounts">
            <thead><tr>{payrollAdjustmentHeaders.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead>
            <tbody>{paging.items.map((row, index) => {
              const employee = byId.get(row.employeeId);
              return <tr key={row.employeeId}>
                <td>{(paging.page - 1) * paging.pageSize + index + 1}</td><td>{employee?.staffNo || row.employeeId}</td>
                <td>{employee?.name ?? 'Staff unavailable'}</td><td>{employee?.role ?? 'Not recorded'}</td><td>{money(row.amount)}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>}
        {paging.total > paging.pageSize && <Pagination {...paging} />}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line p-4">
          <p className="text-sm text-ink/70">{fixed ? replacing
            ? `Save schedules a new fixed amount for ${replacing} existing staff assignments.`
            : 'Save adds the selected fixed allowance to each employee from the effective date.'
            : replacing > 0
            ? `Save updates ${replacing} previously uploaded ${replacing === 1 ? 'amount' : 'amounts'} for these dates.`
            : 'Review the staff numbers and amounts before saving.'}</p>
          <Button type="button" disabled={!preview.rows.length || Boolean(preview.issues.length)} onClick={save}>Save</Button>
        </div>
      </section>}
    </>}
  </>;
}
