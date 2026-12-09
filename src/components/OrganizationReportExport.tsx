import { useState } from 'react';
import { ChevronDown, Download, LoaderCircle } from 'lucide-react';
import type { OrganizationReportDocument } from '../organizationReportExport';
import { Button } from './ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu';

const formats = [['Excel', 'xlsx'], ['PDF', 'pdf'], ['Word', 'docx']] as const;

export function OrganizationReportExport({ report }: { report: OrganizationReportDocument }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function download(label: string, format: typeof formats[number][1]) {
    setPending(true);
    setError('');
    try {
      const { downloadOrganizationReport } = await import('../organizationReportExport');
      await downloadOrganizationReport(report, format);
    } catch {
      setError(`The ${label} report could not be exported. Try again.`);
    } finally {
      setPending(false);
    }
  }

  return <div className="min-w-0">
    <DropdownMenu>
      <DropdownMenuTrigger disabled={pending} render={<Button type="button" variant="outline" aria-busy={pending} />}>
        {pending ? <LoaderCircle className="animate-spin" size={16} aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
        {pending ? 'Exporting' : 'Export'}
        <ChevronDown size={14} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" aria-label="Export format">
        {formats.map(([label, format]) => <DropdownMenuItem key={format} onClick={() => void download(label, format)}>{label}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
    {error && <p className="mt-2 max-w-56 text-xs text-red-700" role="alert">{error}</p>}
  </div>;
}
