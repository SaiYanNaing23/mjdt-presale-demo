import { useId, useState, type FormEvent } from 'react';
import { Pagination, usePagination } from '../components/pagination';
import { Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { employeeOptionName, formatDate } from '../data';
import { sortByStaffNumber } from '../lib/staff-order';
import { performanceAppraisalEligibility, type AppraisalClass, type PerformanceAppraisalDraft } from '../performance';
import { useStore } from '../store';

const sharedReviewers = [
  { role: 'departmentOfficerId', label: 'Department officer', required: true },
  { role: 'hrOfficerId', label: 'HR officer', required: true },
  { role: 'compensationApproverId', label: 'Compensation approver', required: true },
  { role: 'ceoApproverId', label: 'CEO approver (optional)', required: false },
] as const;
const classBReviewers = [
  { role: 'preparerId', label: 'Department evaluator', required: true },
  { role: 'managerId', label: 'Manager reviewer', required: true },
] as const;
const goalReviewers = [
  { role: 'am', label: 'Assistant manager', required: false },
  { role: 'sam', label: 'Senior assistant manager', required: false },
  { role: 'dgm', label: 'Deputy general manager', required: false },
] as const;

type ReviewerField = (typeof sharedReviewers | typeof classBReviewers | typeof goalReviewers)[number];
type ReviewerAssignments = Partial<Record<ReviewerField['role'], string>>;

const dateOptions = { day: 'numeric', month: 'short', year: 'numeric' } as const;

export function PerformanceGroupRunForm({ initialCycleId, onClose, onCreated }: {
  initialCycleId: string;
  onClose: () => void;
  onCreated: (cycleId: string) => void;
}) {
  const { performance, dispatchPerformance, departments, employees, employeeClassTypes, currentUser, isWorkspaceAdmin, toast } = useStore();
  const cycles = [...performance.cycles].sort((a, b) => b.startDate.localeCompare(a.startDate)
    || Number(b.scoringPolicy === 'smarthr') - Number(a.scoringPolicy === 'smarthr'));
  const [cycleId, setCycleId] = useState(() => cycles.find(cycle => cycle.id === initialCycleId)?.id ?? cycles[0]?.id ?? '');
  const [chosenDepartments, setChosenDepartments] = useState<string[]>([]);
  const [departmentQuery, setDepartmentQuery] = useState('');
  const [employeeQuery, setEmployeeQuery] = useState('');
  const [chosenEmployees, setChosenEmployees] = useState<Set<string>>(() => new Set());
  const [assignments, setAssignments] = useState<ReviewerAssignments>({});
  const [error, setError] = useState('');
  const id = useId();

  const cycle = cycles.find(item => item.id === cycleId);
  const departmentOptions = [...departments].sort((a, b) => a.localeCompare(b));
  const departmentSearch = departmentQuery.trim().toLowerCase();
  const employeeSearch = employeeQuery.trim().toLowerCase();
  const existing = new Set(performance.appraisals.filter(item => item.cycleId === cycleId).map(item => item.employeeId));
  const staffRows = !cycle ? [] : sortByStaffNumber(employees.filter(employee => chosenDepartments.includes(employee.department)))
    .map(employee => {
      const appraisalClass: AppraisalClass = cycle.scoringPolicy !== 'smarthr'
        && employeeOptionName(employee.classType, employeeClassTypes).trim().toLowerCase() === 'class b' ? 'Class B' : 'Class A';
      const exclusion = existing.has(employee.id) ? 'Already has an appraisal in this cycle.'
        : performanceAppraisalEligibility(employee, cycle, { isWorkspaceAdmin, employeeId: currentUser?.employeeId });
      return { employee, appraisalClass, exclusion };
    });
  const matching = staffRows.filter(({ employee }) =>
    `${employee.name} ${employee.id} ${employee.staffNo ?? ''} ${employee.department}`.toLowerCase().includes(employeeSearch));
  const paging = usePagination(matching, JSON.stringify([cycleId, chosenDepartments, employeeSearch]), 5);
  const selected = staffRows.filter(({ employee, exclusion }) => !exclusion && chosenEmployees.has(employee.id));
  const selectedIds = new Set(selected.map(({ employee }) => employee.id));
  const eligibleMatches = matching.filter(row => !row.exclusion);
  const excludedCount = staffRows.filter(row => row.exclusion).length;
  const hasClassA = selected.some(row => row.appraisalClass === 'Class A');
  const hasClassB = selected.some(row => row.appraisalClass === 'Class B');
  const reviewers = [...employees].filter(employee => !selectedIds.has(employee.id))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(employee => ({ value: employee.id, label: `${employee.name} · ${employee.id}` }));

  function selectEmployees(next: Set<string>) {
    setChosenEmployees(next);
    setAssignments(current => {
      const valid = { ...current };
      for (const role of Object.keys(valid) as ReviewerField['role'][]) {
        const person = valid[role];
        if (person && next.has(person)) delete valid[role];
      }
      return valid;
    });
    setError('');
  }

  function selectDepartment(department: string, checked: boolean) {
    setChosenDepartments(current => checked ? [...current, department] : current.filter(item => item !== department));
    if (!checked) {
      const ids = staffRows.filter(({ employee }) => employee.department === department).map(({ employee }) => employee.id);
      const remaining = new Set(chosenEmployees);
      for (const employeeId of ids) remaining.delete(employeeId);
      selectEmployees(remaining);
    }
    setError('');
  }

  function reviewerField({ role, label, required }: ReviewerField) {
    return <SearchableComboboxField key={role} id={`${id}-${role}`} label={label} options={reviewers}
      value={assignments[role] ?? ''} required={required}
      onValueChange={value => { setAssignments(current => ({ ...current, [role]: value })); setError(''); }} />;
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cycle || !selected.length) return setError('Choose a cycle and at least one eligible employee.');
    const getReviewer = (role: ReviewerField['role']) => {
      const value = assignments[role];
      return value && reviewers.some(person => person.value === value) ? value : '';
    };
    const requiredFields = hasClassB ? [...sharedReviewers, ...classBReviewers] : sharedReviewers;
    const missing = requiredFields.find(field => field.required && !getReviewer(field.role));
    if (missing) return setError(`Choose a ${missing.label.toLowerCase()} for this run.`);

    const form = new FormData(event.currentTarget);
    const drafts: PerformanceAppraisalDraft[] = selected.map(({ employee, appraisalClass }) => ({
      cycleId, employeeId: employee.id, appraisalClass,
      departmentOfficerId: getReviewer('departmentOfficerId'), hrOfficerId: getReviewer('hrOfficerId'),
      compensationApproverId: getReviewer('compensationApproverId'), ceoApproverId: getReviewer('ceoApproverId') || undefined,
      preparerId: appraisalClass === 'Class B' ? getReviewer('preparerId') : '',
      managerId: appraisalClass === 'Class B' ? getReviewer('managerId') : '',
      acknowledgerIds: appraisalClass === 'Class A' ? goalReviewers.map(({ role }) => getReviewer(role)).filter(Boolean) : [],
      departmentGoal: appraisalClass === 'Class A' ? String(form.get('departmentGoal') ?? '') : '',
      teamGoal: appraisalClass === 'Class A' ? String(form.get('teamGoal') ?? '') : '',
      managerIncrement: !cycle.scoringPolicy && form.has('cpiOnly'),
    }));
    const failure = dispatchPerformance({ type: 'create-appraisals', drafts });
    if (failure) setError(failure);
    else {
      toast(drafts.length === 1 ? 'Appraisal created.' : `${drafts.length} appraisals created.`);
      onCreated(cycleId);
    }
  }

  return <Modal open onOpenChange={open => { if (!open) onClose(); }} title="Create group appraisal run"
    description="Select employees for a cycle and assign reviewers for the run." className="max-w-4xl">
    <form className="space-y-4" onSubmit={save} noValidate>
      <div className="space-y-1">
        <SearchableComboboxField id={`${id}-cycle`} label="Appraisal cycle"
          options={cycles.map(item => ({ value: item.id, label: item.name }))}
          value={cycleId} onValueChange={value => { setCycleId(value); selectEmployees(new Set()); }} required />
        {cycle && <p className="text-xs text-muted">{formatDate(cycle.startDate, dateOptions)} to {formatDate(cycle.endDate, dateOptions)}
          {cycle.scoringPolicy === 'smarthr' ? ' · Class A appraisal for all employees' : ''}</p>}
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <fieldset className="min-w-0 space-y-2">
          <legend className="text-sm font-bold text-ink">Departments</legend>
          <Input type="search" aria-label="Search departments" placeholder="Search departments" value={departmentQuery}
            onChange={event => setDepartmentQuery(event.currentTarget.value)} />
          <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-line p-2.5">
            {departmentOptions.filter(name => name.toLowerCase().includes(departmentSearch)).map(department => {
              const checkboxId = `${id}-department-${departmentOptions.indexOf(department)}`;
              return <li key={department} className="flex min-w-0 items-center gap-2">
                <Checkbox id={checkboxId} checked={chosenDepartments.includes(department)}
                  onCheckedChange={checked => selectDepartment(department, checked === true)} />
                <label htmlFor={checkboxId} className="min-w-0 cursor-pointer break-words py-1 text-sm text-ink">{department}</label>
              </li>;
            })}
            {!departmentOptions.some(name => name.toLowerCase().includes(departmentSearch))
              && <li className="text-sm text-muted">No matching departments.</li>}
          </ul>
          {!!chosenDepartments.length && <p className="text-xs text-muted">{chosenDepartments.length} selected</p>}
        </fieldset>
        <fieldset className="min-w-0 space-y-2">
          <legend className="text-sm font-bold text-ink">Employees</legend>
          <Input type="search" aria-label="Search employees" placeholder="Search name or employee ID" value={employeeQuery}
            disabled={!cycle || !chosenDepartments.length} onChange={event => setEmployeeQuery(event.currentTarget.value)} />
          {cycle && chosenDepartments.length > 0 ? <>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" disabled={!eligibleMatches.some(({ employee }) => !selectedIds.has(employee.id))}
                onClick={() => selectEmployees(new Set([...chosenEmployees, ...eligibleMatches.map(({ employee }) => employee.id)]))}>
                {employeeSearch ? 'Select eligible matches' : 'Select eligible employees'}
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={!selected.length}
                onClick={() => selectEmployees(new Set())}>Clear selection</Button>
            </div>
            {paging.items.length > 0 ? <div className="rounded-lg border border-line">
              <ul className="divide-y divide-line">
                {paging.items.map(({ employee, appraisalClass, exclusion }) => {
                  const checkboxId = `${id}-employee-${employee.id}`;
                  return <li key={employee.id} className="flex min-w-0 items-start gap-2.5 px-3 py-2">
                    <Checkbox id={checkboxId} className="mt-0.5" disabled={!!exclusion} checked={selectedIds.has(employee.id)}
                      aria-describedby={`${checkboxId}-description`} onCheckedChange={checked => {
                        const next = new Set(chosenEmployees);
                        if (checked) next.add(employee.id);
                        else next.delete(employee.id);
                        selectEmployees(next);
                      }} />
                    <div className="min-w-0">
                      <label htmlFor={checkboxId} className="block break-words text-sm font-semibold text-ink">{employee.name} · {employee.id}</label>
                      <p id={`${checkboxId}-description`} className="break-words text-xs text-muted">
                        {employee.department} · {appraisalClass}{exclusion && <span className="block text-ink/80">{exclusion}</span>}
                      </p>
                    </div>
                  </li>;
                })}
              </ul>
              <Pagination {...paging} />
            </div> : <p className="rounded-lg border border-line p-3 text-sm text-muted">No matching employees.</p>}
          </> : <p className="rounded-lg border border-line p-3 text-sm text-muted">
            {cycle ? 'Select departments to see their employees.' : 'Choose an appraisal cycle.'}
          </p>}
          <p className="text-xs text-muted" role="status">{selected.length} selected{excludedCount > 0 ? ` · ${excludedCount} excluded` : ''}</p>
        </fieldset>
      </div>

      {selected.length > 0 && <fieldset className="min-w-0 space-y-2">
        <legend className="text-sm font-bold text-ink">Run reviewers</legend>
        <p className="text-xs text-muted">{reviewers.length ? 'These assignments apply to the selected employees.'
          : 'Deselect an employee to make them available as a reviewer.'}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {sharedReviewers.map(reviewerField)}
          {hasClassB && classBReviewers.map(reviewerField)}
        </div>
      </fieldset>}
      {hasClassA && <details className="rounded-lg border border-line p-3">
        <summary className="cursor-pointer text-sm font-semibold text-ink">Class A goal alignment and acknowledgment</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="field">Department goal<Input name="departmentGoal" maxLength={600} /></label>
          <label className="field">Team or section goal<Input name="teamGoal" maxLength={600} /></label>
          {goalReviewers.map(reviewerField)}
        </div>
      </details>}
      {selected.length > 0 && cycle && !cycle.scoringPolicy && <label className="flex items-center gap-2 text-sm text-ink">
        <Checkbox name="cpiOnly" /> Apply CPI-only increments to all selected employees
      </label>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="modal-actions flex-wrap">
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={!selected.length || !reviewers.length}>Create appraisals</Button>
      </div>
    </form>
  </Modal>;
}
