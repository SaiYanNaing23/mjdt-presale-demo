import { useId, useState, type FormEvent } from 'react';
import { Plus, Search } from 'lucide-react';
import { DepartmentCoveragePicker } from '../components/DepartmentCoveragePicker';
import { Pagination, usePagination } from '../components/pagination';
import { Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { approvalWorkflows, findApproverGroup, type ApprovalWorkflow, type ApproverGroup, type ApproverGroupDraft } from '../data';
import { sortByStaffNumber } from '../lib/staff-order';
import { departmentCoverageGroups } from '../organizationGroups';
import { useStore } from '../store';
import { profileSecondaryButton } from './EmployeeProfileEditor';

type EditorProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group?: ApproverGroup;
  initialWorkflow: ApprovalWorkflow;
  fixedWorkflow?: ApprovalWorkflow;
  onSave: (draft: ApproverGroupDraft) => string | null;
};

const allClassesOption = 'all-employee-classes';

function ApproverGroupForm({ group, initialWorkflow, fixedWorkflow, onSave, onOpenChange }: Omit<EditorProps, 'open'>) {
  const { approverGroups, departments, employeeClassTypes, employees, organization, organizationGroups, settings } = useStore();
  const [coverage, setCoverage] = useState(group?.departments ?? []);
  const [classChoice, setClassChoice] = useState(group?.classType || allClassesOption);
  const [reviewers, setReviewers] = useState(group?.approverIds ?? []);
  const [workflow, setWorkflow] = useState(fixedWorkflow ?? group?.workflow ?? initialWorkflow);
  const [sequential, setSequential] = useState(group?.sequential ?? !group);
  const [query, setQuery] = useState('');
  const [reviewerDepartment, setReviewerDepartment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const formId = useId();
  const selected = new Set(reviewers);
  const roster = new Map(employees.map(employee => [employee.id, employee]));
  const search = query.trim().toLowerCase();
  const availableStaff = employees.filter(employee => !selected.has(employee.id)
    && (!reviewerDepartment || employee.department === reviewerDepartment)
    && `${employee.name} ${employee.id}`.toLowerCase().includes(search));
  const paging = usePagination(availableStaff, `${reviewerDepartment}:${query}`);
  const classType = classChoice === allClassesOption ? '' : classChoice;
  const classOptions = [{ value: allClassesOption, label: 'All classes' },
    ...employeeClassTypes.map(item => ({ value: item.id, label: item.name }))];
  if (group?.classType && !employeeClassTypes.some(item => item.id === group.classType)) {
    classOptions.push({ value: group.classType, label: `${group.classType} (unavailable)` });
  }
  const departmentGroups = departmentCoverageGroups(organizationGroups, organization, settings.company);
  const unavailableDepartments = coverage.filter(department => !departments.includes(department));
  const ordered = workflow === 'Overtime' && sequential;
  const previewGroup: ApproverGroup = {
    id: group?.id ?? '', code: '', name: '', departments: coverage, classType, workflow, approverIds: reviewers,
  };
  const previewGroups = [previewGroup, ...approverGroups.filter(item => item.id !== group?.id)];
  const coveredStaff = sortByStaffNumber(employees.filter(employee =>
    !employee.employmentEndedOn && findApproverGroup(previewGroups, workflow, employee) === previewGroup));
  const coveragePaging = usePagination(coveredStaff, JSON.stringify([workflow, classType, coverage]), 5);

  function changeCoverage(nextCoverage: string[]) {
    setCoverage(nextCoverage);
    setError(null);
  }

  function changeReviewers(nextReviewers: string[]) {
    setReviewers(nextReviewers);
    setError(null);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = onSave({
      code: String(form.get('code') ?? ''),
      name: String(form.get('name') ?? ''),
      workflow,
      departments: coverage,
      classType,
      approverIds: reviewers,
      sequential: ordered,
    });
    if (result) setError(result);
    else onOpenChange(false);
  }

  return <form className="grid items-start gap-5 md:grid-cols-3" onSubmit={submit} onChange={() => setError(null)}>
    <div className="grid gap-3 sm:grid-cols-2 md:col-span-3">
      <label className="grid min-w-0 content-start gap-2 text-sm font-semibold text-ink">
        Group code
        <Input name="code" className="min-w-0 border-line bg-surface font-normal" defaultValue={group?.code} required />
      </label>
      <label className="grid min-w-0 content-start gap-2 text-sm font-semibold text-ink">
        Group name
        <Input name="name" className="min-w-0 border-line bg-surface font-normal" defaultValue={group?.name} required />
      </label>
      <label className="grid min-w-0 content-start gap-2 text-sm font-semibold text-ink">
        Approval workflow
        <select name="workflow" className="select w-full min-w-0 font-normal" value={workflow} disabled={!!fixedWorkflow}
          onChange={event => setWorkflow(event.target.value as ApprovalWorkflow)}>
          {approvalWorkflows.map(workflow => <option key={workflow}>{workflow}</option>)}
        </select>
      </label>
      <div className="min-w-0">
        <SearchableComboboxField id={`${formId}-class`} label="Employee class" value={classChoice} options={classOptions}
          onValueChange={value => { setClassChoice(value); setError(null); }} />
        <p className="mt-1 text-xs text-ink/70">A class-specific group takes priority for its class.</p>
      </div>
      {workflow === 'Overtime' && <label className="flex items-center gap-2 text-sm font-semibold text-ink sm:col-span-2">
        <Checkbox checked={sequential} onCheckedChange={value => setSequential(value === true)} /> Require each reviewer to approve in order
      </label>}
    </div>

    <div className="min-w-0 space-y-3">
      {departmentGroups.map(company => <DepartmentCoveragePicker key={company.id} company={company.company} departments={company.departments}
        branches={company.branches} value={coverage.filter(department => company.departments.includes(department))}
        onValueChange={selected => changeCoverage([...coverage.filter(department => !company.departments.includes(department)), ...selected])} />)}
      {!!unavailableDepartments.length && <DepartmentCoveragePicker company="Unavailable departments" departments={[]} value={unavailableDepartments}
        onValueChange={selected => changeCoverage([...coverage.filter(department => departments.includes(department)), ...selected])} />}
      <section aria-label="Employees covered" className="min-w-0 overflow-hidden rounded-lg border border-line">
        <h3 className="flex items-center justify-between gap-2 border-b border-line bg-background px-3 py-2 text-sm font-semibold text-ink">
          Employees covered
          <span className="rounded-md bg-brand-light px-1.5 py-0.5 text-xs text-brand" aria-live="polite">{coveredStaff.length}</span>
        </h3>
        {coveredStaff.length ? <>
          <ul className="divide-y divide-line">
            {coveragePaging.items.map(employee => <li key={employee.id} className="space-y-0.5 break-words px-3 py-2">
              <p className="text-sm font-semibold text-ink">{employee.name} <span className="font-normal">{employee.staffNo || employee.id}</span></p>
              <p className="text-xs text-ink/75">{employee.department} · {employeeClassTypes.find(item => item.id === employee.classType)?.name
                ?? (employee.classType || 'No class assigned')}</p>
            </li>)}
          </ul>
          {coveragePaging.total > coveragePaging.pageSize && <Pagination {...coveragePaging} />}
        </> : <p className="px-3 py-3 text-sm text-ink/70">
          {coverage.length ? 'No employees match this group.' : 'Select a department to see covered employees.'}
        </p>}
      </section>
    </div>

    <fieldset className="min-w-0 space-y-2 md:col-span-2">
      <legend className="text-sm font-semibold text-ink">Reviewers</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="relative min-w-0">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
          <Input type="search" aria-label="Search staff" placeholder="Search staff name or ID" value={query} onChange={event => setQuery(event.target.value)}
            onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} className="min-w-0 border-line bg-surface pl-9" />
        </div>
        <select className="select w-full min-w-0" aria-label="Reviewer department" value={reviewerDepartment} onChange={event => setReviewerDepartment(event.target.value)}>
          <option value="">All departments</option>
          {departments.map(department => <option key={department}>{department}</option>)}
        </select>
      </div>
      <div className="grid items-start gap-3 sm:grid-cols-2">
        <div className="min-w-0 rounded-lg border border-line">
          <h3 className="border-b border-line bg-background px-3 py-2 text-sm font-semibold text-ink">Available staff</h3>
          {paging.total ? <ul className="divide-y divide-line" aria-label="Available staff">
            {paging.items.map(employee => <li key={employee.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold text-ink">{employee.name}</p>
                <p className="break-words text-xs text-ink/70">{employee.id} · {employee.department}</p>
              </div>
              <Button type="button" size="sm" variant="outline" className={profileSecondaryButton} aria-label={`Add ${employee.name}`}
                onClick={() => changeReviewers([...reviewers, employee.id])}><Plus aria-hidden="true" />Add</Button>
            </li>)}
          </ul> : <p className="px-3 py-4 text-sm text-ink/70">No matching staff available.</p>}
          {paging.total > paging.pageSize && <Pagination {...paging} />}
        </div>
        <div className="min-w-0 rounded-lg border border-line">
          <h3 className="flex items-center justify-between gap-2 border-b border-line bg-background px-3 py-2 text-sm font-semibold text-ink">
            Selected reviewers
            <span className="rounded-md bg-brand-light px-1.5 py-0.5 text-xs text-brand" aria-live="polite">{reviewers.length}</span>
          </h3>
          {reviewers.length ? <ol className="divide-y divide-line" aria-label="Selected reviewers">
            {reviewers.map((employeeId, index) => {
              const name = roster.get(employeeId)?.name ?? employeeId;
              return <li key={employeeId} className="space-y-2 px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <p className="min-w-0 break-words text-sm font-semibold text-ink">{name}</p>
                  <span className="text-xs font-medium text-brand">{ordered ? `Level ${index + 1}` : index === 0 ? 'Primary' : 'Backup'}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {index > 0 && <Button type="button" size="sm" variant="outline" className={profileSecondaryButton}
                    aria-label={ordered ? `Move ${name} up` : `Make ${name} primary`} onClick={() => {
                      const next = [...reviewers];
                      next.splice(index, 1);
                      next.splice(ordered ? index - 1 : 0, 0, employeeId);
                      changeReviewers(next);
                    }}>
                    {ordered ? 'Move up' : 'Make primary'}
                  </Button>}
                  <Button type="button" size="sm" variant="outline" className={profileSecondaryButton}
                    aria-label={`Remove ${name}`} onClick={() => changeReviewers(reviewers.filter(id => id !== employeeId))}>Remove</Button>
                </div>
              </li>;
            })}
          </ol> : <p className="px-3 py-4 text-sm text-ink/70">Add staff to this group.</p>}
        </div>
      </div>
    </fieldset>

    {error && <p className="text-sm text-red-700 md:col-span-3" role="alert">{error}</p>}
    <div className="modal-actions md:col-span-3">
      <Button type="button" variant="outline" className={profileSecondaryButton} onClick={() => onOpenChange(false)}>Cancel</Button>
      <Button type="submit" className="focus-visible:ring-sidebar-ring">Save group</Button>
    </div>
  </form>;
}

export function ApproverGroupEditor({ open, onOpenChange, group, initialWorkflow, fixedWorkflow, onSave }: EditorProps) {
  return <Modal open={open} onOpenChange={onOpenChange} title={group ? 'Edit approver group' : 'Add approver group'} className="md:max-w-[56rem]"
    description="Choose which departments the group covers and who reviews their requests.">
    {open && <ApproverGroupForm key={group?.id ?? 'new'} group={group} onOpenChange={onOpenChange} initialWorkflow={initialWorkflow}
      fixedWorkflow={fixedWorkflow} onSave={onSave} />}
  </Modal>;
}
