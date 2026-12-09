import { useState, type FormEvent } from 'react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { OrganizationReportHeader, OrganizationReportTable } from '../components/OrganizationReport';
import { OrganizationReportExport } from '../components/OrganizationReportExport';
import { Pagination, usePagination } from '../components/pagination';
import { EmptyState } from '../components/ui';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { companyForDepartment } from '../organizationGroups';
import { organizationReportBrand } from '../organizationReportBrand';
import type { OrganizationReportDocument } from '../organizationReportExport';
import { payrollMonthName, payrollReportDate } from '../payrollReports';
import { buildPayrollBonusRecords } from '../payrollBonus';
import { demoPayrollWindow, payrollPeriods } from '../payrollProcess';
import { useStore } from '../store';

const all = '__all-departments__';

function serviceMonth(value: string) {
  const match = /^(0[1-9]|1[0-2])\/([1-9]\d{3})$/.exec(value.trim());
  return match ? `${match[2]}-${match[1]}` : '';
}

function monthInput(month: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? `${month.slice(5)}/${month.slice(0, 4)}` : '';
}

export function PayrollBonusSetupPage() {
  const { payrollBonusSetup, savePayrollBonusSetup, payrollPeriodWindow, financialYear, isWorkspaceAdmin, toast } = useStore();
  const [month, setMonth] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const months = [...new Set([...payrollPeriods(payrollPeriodWindow ?? financialYear ?? demoPayrollWindow).map(period => period.period),
    ...Object.keys(payrollBonusSetup)])].sort();

  return <>
    <div className="page-heading"><h1 className="page-title">New Year Bonus Setup</h1></div>
    {isWorkspaceAdmin && <form className="panel mb-4 grid gap-4 p-4 sm:grid-cols-2 sm:p-5" aria-label="New Year Bonus Setup" onSubmit={event => {
      event.preventDefault();
      const failure = savePayrollBonusSetup(month, value === 'include');
      if (failure) return setError(failure);
      setError('');
      toast('New Year Bonus setup saved.');
    }}>
      <SearchableComboboxField id="bonus-setup-month" label="Payroll Month" required value={month}
        options={months.map(period => ({ value: period, label: payrollMonthName(period) }))}
        onValueChange={next => { setMonth(next); setValue(next in payrollBonusSetup ? payrollBonusSetup[next] ? 'include' : 'skip' : ''); setError(''); }} />
      <SearchableComboboxField id="bonus-setup-payout" label="New Year Bonus" required value={value} onValueChange={setValue}
        options={[{ value: 'include', label: 'Include in Payroll Process' }, { value: 'skip', label: 'Do not pay' }]} />
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="sm:col-span-2"><Button type="submit" disabled={!month || !value}>Save setup</Button></div>
    </form>}
    <section className="panel min-w-0" aria-label="New Year Bonus settings">
      {Object.keys(payrollBonusSetup).length ? <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th scope="col">Payroll Month</th><th scope="col">New Year Bonus</th></tr></thead>
          <tbody>{months.filter(period => period in payrollBonusSetup).map(period => <tr key={period}>
            <td>{payrollMonthName(period)}</td><td>{payrollBonusSetup[period] ? 'Include in Payroll Process' : 'Do not pay'}</td>
          </tr>)}</tbody>
        </table>
      </div> : <EmptyState title="No monthly bonus settings" description="Choose a month and set how Payroll Process should handle New Year Bonus." />}
    </section>
  </>;
}

export function PayrollBonusPage({ listing = false, query }: { listing?: boolean; query?: URLSearchParams } = {}) {
  const { canViewStaffSalary } = useStore();
  const title = listing ? 'New Year Bonus Listing' : 'New Year Bonus Process';
  if (!canViewStaffSalary) return <>
    <div className="page-heading"><h1 className="page-title">{title}</h1></div>
    <EmptyState title="Salary information is hidden" description="Salary visibility is set in Manage Data Access Level." />
  </>;
  return <BonusForm key={`${listing}:${query ?? ''}`} listing={listing} title={title} query={query} />;
}

function BonusForm({ listing, title, query }: { listing: boolean; title: string; query?: URLSearchParams }) {
  const { employees, isPayrollEmployeeRestricted, organization, organizationGroups, payrollBonuses,
    payrollBonusSetup, processNewYearBonus, settings } = useStore();
  const companies = organizationGroups.filter(group => group.kind === 'company');
  const initialCompany = companies.find(company => company.id === query?.get('company')) ?? companies[0];
  const [companyId, setCompanyId] = useState(initialCompany?.id ?? '');
  const [department, setDepartment] = useState(query?.get('department') ?? '');
  const [month, setMonth] = useState(monthInput(query?.get('month') ?? ''));
  const [preview, setPreview] = useState<OrganizationReportDocument | null>(null);
  const [error, setError] = useState('');
  const [completed, setCompleted] = useState('');
  const company = companies.find(item => item.id === companyId);
  const departments = organization.filter(unit => company
    ? companyForDepartment(organizationGroups, unit)?.id === company.id
    : !companies.length);
  const table = preview?.tables[0];
  const paging = usePagination(table?.rows ?? [], preview?.filename, 15);
  const availableBonus = payrollBonuses.find(record => organization.some(unit => unit.name === record.department));
  const sampleDepartment = availableBonus && organization.find(unit => unit.name === availableBonus.department);
  const sampleCompany = sampleDepartment && companyForDepartment(organizationGroups, sampleDepartment);

  function clearResult() {
    setPreview(null);
    setError('');
    setCompleted('');
    paging.setPage(1);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearResult();
    if (!company && companies.length) return setError('Choose a company.');
    const selectedDepartments = departments.filter(unit => department === all || department === unit.name).map(unit => unit.name);
    if (!selectedDepartments.length) return setError('Choose a department.');
    const period = serviceMonth(month);
    if (!period) return setError(`Enter ${listing ? 'For Month/Year' : 'Service Month'} as MM/YYYY.`);
    if (!listing) {
      const failure = processNewYearBonus(period, selectedDepartments);
      if (failure) return setError(failure);
      setCompleted(period);
      return;
    }

    const saved = payrollBonuses.filter(record => record.serviceMonth === period && selectedDepartments.includes(record.department));
    const payoutDisabled = payrollBonusSetup[period] === false;
    const projections = payoutDisabled ? [] : buildPayrollBonusRecords(
      employees.filter(employee => selectedDepartments.includes(employee.department) && !isPayrollEmployeeRestricted(employee)), period,
    ).filter(record => !saved.some(previous => previous.employeeId === record.employeeId));
    const matches = [...saved, ...projections].sort((left, right) => left.staffNo.localeCompare(right.staffNo, undefined, { numeric: true }));
    setPreview({
      ...organizationReportBrand(company, settings), filename: `new-year-bonus-${period}`, title,
      details: [['Department', department === all ? 'All departments' : department], ['For Month/Year', payrollMonthName(period)],
        ['Preview', payoutDisabled ? 'Payout disabled for this payroll month'
          : projections.length ? 'Includes estimated bonus before payroll processing' : 'Processed bonus records']],
      tables: [{
        columns: ['Serial No', 'Staff No', 'Staff Name', 'Position', 'Basic Pay', 'Appointment Date', 'Service Year', 'Bonus Amount'],
        rows: matches.map((record, index) => [index + 1, record.staffNo, record.staffName, record.position,
          Math.round(record.basicPay), payrollReportDate(record.appointmentDate), record.serviceYear, Math.round(record.amount)]),
      }],
    });
  }

  return <>
    <div className="page-heading"><h1 className="page-title">{title}</h1></div>
    <form className="panel grid gap-4 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3" onSubmit={submit} aria-label={title}>
      {availableBonus && <div className="sm:col-span-2 xl:col-span-3">
        <DemoFilterHint onApply={() => {
          setCompanyId(sampleCompany?.id ?? initialCompany?.id ?? '');
          setDepartment(listing ? all : availableBonus.department);
          setMonth(monthInput(availableBonus.serviceMonth));
          clearResult();
        }}>{payrollMonthName(availableBonus.serviceMonth)}{sampleCompany ? ` · ${sampleCompany.description}` : ''}</DemoFilterHint>
      </div>}
      {companies.length > 1 && <SearchableComboboxField id="bonus-company" label="Company" required
        options={companies.map(item => ({ value: item.id, label: item.description }))} value={companyId}
        onValueChange={value => { setCompanyId(value); setDepartment(''); clearResult(); }} />}
      <SearchableComboboxField id="bonus-department" label="Department" required
        options={[{ value: all, label: 'All departments' }, ...departments.map(unit => ({ value: unit.name, label: unit.name }))]}
        value={department} onValueChange={value => { setDepartment(value); clearResult(); }} />
      <label className="field">
        {listing ? 'For Month/Year' : 'Service Month'}
        <Input value={month} required maxLength={7} placeholder="MM/YYYY" onChange={event => { setMonth(event.target.value); clearResult(); }} />
      </label>
      {error && <p className="text-sm text-danger sm:col-span-2 xl:col-span-3" role="alert">{error}</p>}
      {completed && <p className="text-sm font-semibold text-brand sm:col-span-2 xl:col-span-3" role="status">
        New Year Bonus Process Is Successful
      </p>}
      <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-3">
        <Button type="submit">{listing ? 'Preview' : 'Process'}</Button>
        <Button type="button" variant="outline" onClick={() => {
          setCompanyId(initialCompany?.id ?? ''); setDepartment(''); setMonth(''); clearResult();
        }}>Cancel</Button>
        {completed && <Button asChild variant="outline"><a href={`#/payroll/bonus-listing?${new URLSearchParams({
          company: companyId, department, month: completed,
        })}`}>View listing</a></Button>}
      </div>
    </form>
    {preview && table && <section className="panel mt-4 min-w-0" aria-label="New Year Bonus Listing preview">
      <OrganizationReportHeader report={preview} />
      {table.rows.length > 0 && <div className="flex justify-end px-4 pb-3"><OrganizationReportExport report={preview} /></div>}
      <OrganizationReportTable table={{ ...table, rows: paging.items }} label="New Year Bonus Listing" />
      <Pagination {...paging} />
    </section>}
  </>;
}
