import { useId } from 'react';
import { Building2 } from 'lucide-react';
import { cn } from '../lib/utils';
import { Checkbox } from './ui/checkbox';

type DepartmentCoveragePickerProps = {
  company: string;
  departments: readonly string[];
  branches?: readonly { id: string; name: string; departments: readonly string[] }[];
  value: readonly string[];
  onValueChange: (departments: string[]) => void;
  className?: string;
};

export function DepartmentCoveragePicker({ company, departments, branches = [], value, onValueChange, className }: DepartmentCoveragePickerProps) {
  const fieldId = useId();
  const companyId = `${fieldId}-company`;
  const selected = new Set(value);
  const departmentOptions = [...new Set([...departments, ...value])];
  const allDepartmentsCovered = !!departments.length && departments.every(department => selected.has(department));
  const branchDepartments = new Set(branches.flatMap(branch => branch.departments));

  function departmentRows(options: readonly string[], groupId: string) {
    return options.map((department, index) => {
      const id = `${fieldId}-${groupId}-department-${index}`;
      return <li key={department} className="flex min-w-0 items-center gap-3 py-1.5">
        <Checkbox id={id} checked={selected.has(department)} onCheckedChange={checked =>
          onValueChange(checked ? [...value, department] : value.filter(item => item !== department))} />
        <label htmlFor={id} className="min-w-0 cursor-pointer break-words text-ink">{department}</label>
      </li>;
    });
  }

  return <fieldset className={cn('min-w-0 space-y-2', className)}>
    <legend className="text-sm font-semibold text-ink">Departments covered</legend>
    <div className="rounded-lg border border-line">
      <div className="flex min-w-0 items-center gap-3 border-b border-line bg-background px-3 py-2.5">
        <Checkbox id={companyId} checked={allDepartmentsCovered ? true : value.length ? 'indeterminate' : false}
          disabled={!departments.length} onCheckedChange={checked => onValueChange(checked ? [...departments] : [])} />
        <label htmlFor={companyId} className="flex min-w-0 cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
          <Building2 size={16} className="shrink-0 text-brand" aria-hidden="true" />
          <span className="break-words">{company}</span>
        </label>
      </div>
      <ul className="ml-5 max-h-44 overflow-y-auto border-l border-line px-3 py-1 text-sm" aria-label="Departments">
        {departmentRows(departmentOptions.filter(department => !branchDepartments.has(department)), 'company')}
        {branches.map(branch => {
          const id = `${fieldId}-branch-${branch.id}`;
          const count = branch.departments.filter(department => selected.has(department)).length;
          return <li key={branch.id} className="space-y-1 py-1.5">
            <div className="flex items-center gap-3">
              <Checkbox id={id} checked={count === branch.departments.length ? true : count ? 'indeterminate' : false}
                onCheckedChange={checked => {
                  const outside = value.filter(department => !branch.departments.includes(department));
                  onValueChange(checked === true ? [...outside, ...branch.departments] : outside);
                }} />
              <label htmlFor={id} className="min-w-0 cursor-pointer break-words font-semibold text-ink">{branch.name}</label>
            </div>
            <ul className="ml-2 border-l border-line pl-4">{departmentRows(branch.departments, branch.id)}</ul>
          </li>;
        })}
      </ul>
    </div>
  </fieldset>;
}
