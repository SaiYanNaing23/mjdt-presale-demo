import { useId, type ReactNode } from 'react';
import type { OrganizationReportDocument } from '../organizationReportExport';
import { OrganizationReportExport } from './OrganizationReportExport';

type ReportTable = OrganizationReportDocument['tables'][number];

export function OrganizationReportHeader({ report, children }: { report: OrganizationReportDocument; children?: ReactNode }) {
  return <div className="border-b border-line px-4 py-5 sm:px-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
        {report.logo && <img src={report.logo} alt="Company logo" className="h-12 w-28 shrink-0 object-contain object-left" />}
        <div className="min-w-0">
          <p className="text-sm font-semibold text-muted [overflow-wrap:anywhere]">{report.companyName}</p>
          <h2 className="mt-1 text-lg font-extrabold text-ink [overflow-wrap:anywhere]">{report.title}</h2>
        </div>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {report.tables.some(table => table.rows.length) && <OrganizationReportExport report={report} />}
        {children}
      </div>
    </div>
    {Boolean(report.details?.length) && <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
      {report.details?.map(([label, value]) => <div key={label} className="min-w-0">
        <dt className="text-xs text-muted">{label}</dt>
        <dd className="mt-0.5 font-semibold text-ink [overflow-wrap:anywhere]">{value}</dd>
      </div>)}
    </dl>}
  </div>;
}

export function OrganizationReportTable({ table, label }: { table: ReportTable; label?: string }) {
  const headingId = useId();
  return <section className="min-w-0 border-b border-line last:border-b-0" aria-labelledby={table.title ? headingId : undefined}>
    {table.title && <h3 id={headingId} className="px-4 py-3 text-sm font-bold text-ink sm:px-6">{table.title}</h3>}
    <div className="table-wrap" role="region" aria-label={label ?? `${table.title ?? 'Report'} table`} tabIndex={0}>
      <table className="data-table">
        <thead><tr>{table.columns.map((column, index) => <th key={index} scope="col">{column}</th>)}</tr></thead>
        <tbody>
          {table.rows.map((row, rowIndex) => <tr key={rowIndex}>
            {table.columns.map((_, index) => <td key={index} className="whitespace-pre-wrap tabular-nums">{row[index] === '' || row[index] === undefined ? 'Not recorded' : row[index]}</td>)}
          </tr>)}
          {!table.rows.length && <tr><td colSpan={table.columns.length} className="text-muted">No matching records.</td></tr>}
        </tbody>
      </table>
    </div>
  </section>;
}
