import { useState, type ReactNode } from 'react';
import { ArrowUpRight, CalendarDays, ClipboardCheck, Plus, Search, Users } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { EmptyState } from '../components/ui';
import { Pagination, usePagination } from '../components/pagination';
import { canAccessWorkspacePath, employeeProfilePath } from '../navigation';
import { useStore } from '../store';
import {
  canAssessRecruitmentCandidate, canManageRecruitmentCandidates, canReviewRequisition, candidateStages, getCandidateStage,
  recruitmentHireChoices, recruitmentOpenVacancies, requisitionStatuses,
  type CandidateStage, type RecruitmentAction, type RecruitmentActor, type RecruitmentCandidate, type RecruitmentData, type StaffRequisition,
} from '../recruitment';
import {
  CandidateDetails, CandidateEditor, CandidateStepDialog, labelOptions, RecruitmentBadge, RecruitmentLookup, recruitmentSalary,
  RequisitionDetails, RequisitionEditor, shortRecruitmentDate,
} from './RecruitmentDialogs';
import { RecruitmentReports } from './RecruitmentReports';

type CandidateView = 'candidates' | 'pipeline' | 'first-interviews' | 'second-interviews' | 'interviews' | 'medical-checks' | 'medical' | 'onboard';
type Dialog = { type: 'new-requisition' } | { type: 'requisition'; id: string } | { type: 'new-candidate'; requisitionId?: string }
  | { type: 'candidate' | 'edit-candidate' | 'schedule' | 'assessment'; id: string };

const allDepartments = { value: '', label: 'All departments' };
const allStages = { value: '', label: 'All stages' };
const headings = {
  requisitions: { title: 'Staff requisitions', description: 'Submit FO-HR-03 requests for department and HR approval.' },
  candidates: { title: 'Candidate directory', description: 'Manage applicant profiles, contact information and résumé attachments.' },
  'first-interviews': { title: 'First interview scoring', description: 'Record the initial technical and HR assessment.' },
  'second-interviews': { title: 'Second interview scoring', description: 'Record the department head and management assessment.' },
  interviews: { title: 'Interviews', description: 'Schedule both interview rounds and record each outcome.' },
  'medical-checks': { title: 'Medical examination', description: 'Record clinic clearance for candidates who passed both interviews.' },
  medical: { title: 'Medical & hiring', description: 'Record medical clearance and carry candidate details into Staff Basic Information.' },
  onboard: { title: 'Staff onboarding & exit', description: 'Create employee records for cleared candidates and review staff resignations.' },
  reports: { title: 'Recruitment reports', description: 'Review interview outcomes, recruitment activity and workforce movement.' },
} as const;

function SearchField({ label, value, setValue }: { label: string; value: string; setValue: (value: string) => void }) {
  return <label className="field min-w-0">
    <span>{label}</span>
    <span className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" size={15} aria-hidden />
      <Input type="search" className="pl-9" value={value} onChange={event => setValue(event.currentTarget.value)} />
    </span>
  </label>;
}

function Requisitions({ data, actor, open }: { data: RecruitmentData; actor: RecruitmentActor; open: (dialog: Dialog) => void }) {
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');
  const [stage, setStage] = useState('');
  const pending = data.requisitions.filter(item => item.status === 'Department review' || item.status === 'HR review').length;
  const openVacancies = data.requisitions.filter(item => item.status === 'Approved').reduce((sum, item) => sum + recruitmentOpenVacancies(data, item), 0);
  const toReview = data.requisitions.filter(item => canReviewRequisition(actor, item)).length;
  const departments = [...new Set([...actor.departments, ...data.requisitions.map(item => item.department)])];
  const rows = [...data.requisitions].reverse().filter(item => (!department || item.department === department) && (!stage || item.status === stage)
    && [item.id, item.position, item.requester.name].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const paging = usePagination(rows, `${query}:${department}:${stage}`, 8);

  return <div className="space-y-4">
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {[
        { label: 'Awaiting approval', value: pending, icon: CalendarDays },
        { label: 'Ready for your review', value: toReview, icon: ClipboardCheck },
        { label: 'Approved vacancies open', value: openVacancies, icon: Users },
      ].map(({ label, value, icon: Icon }) => <div key={label} className="panel flex min-w-0 items-center gap-3 p-3 sm:p-4">
        <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-light text-brand"><Icon size={17} aria-hidden /></div>
        <div><dt className="text-xs font-medium text-ink/70">{label}</dt><dd className="text-xl font-bold leading-tight">{value}</dd></div>
      </div>)}
    </dl>
    <section className="panel min-w-0">
      <div className="grid gap-3 p-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] sm:p-4">
        <SearchField label="Search requisitions" value={query} setValue={setQuery} />
        <RecruitmentLookup label="Filter by department" options={[allDepartments, ...labelOptions(departments)]} value={department} onValueChange={setDepartment} />
        <RecruitmentLookup label="Filter by stage" options={[allStages, ...labelOptions(requisitionStatuses)]} value={stage} onValueChange={setStage} />
      </div>
      <div className="table-wrap" role="region" aria-label="Requisition register" tabIndex={0}>
        <table className="data-table min-w-[59rem]" aria-label="Staff requisitions">
          <thead><tr><th scope="col">Requisition</th><th scope="col">Department</th><th scope="col">Vacancies</th><th scope="col">Position type</th>
            <th scope="col">Budgeted salary</th><th scope="col">Intended start</th>
            <th scope="col">Stage</th><th scope="col" className="text-right">Actions</th></tr></thead>
          <tbody>{paging.items.map(item => <tr key={item.id}>
            <td><p className="font-semibold text-ink">{item.position}</p><p className="mt-0.5 text-xs text-ink/65">{item.id} · {item.requester.name}</p></td>
            <td>{item.department}{item.team && <p className="text-xs text-ink/65">{item.team}</p>}</td>
            <td>{item.status === 'Approved' ? `${recruitmentOpenVacancies(data, item)} of ${item.vacancies} open` : item.vacancies}</td>
            <td>{item.positionType}</td><td className="whitespace-nowrap">{recruitmentSalary(item.budgetedSalary)}</td>
            <td>{shortRecruitmentDate(item.startDate)}</td><td><RecruitmentBadge status={item.status} /></td>
            <td className="text-right"><Button size="sm" variant="outline" type="button" onClick={() => open({ type: 'requisition', id: item.id })}>
              {canReviewRequisition(actor, item) ? 'Review requisition' : 'View requisition'}</Button></td>
          </tr>)}</tbody>
        </table>
      </div>
      {!rows.length && <EmptyState title="No requisitions found" description={data.requisitions.length ? 'Change the search or filters.' : 'Submit a staff requisition to start recruiting.'} />}
      <Pagination {...paging} />
    </section>
  </div>;
}

type CandidateRow = { candidate: RecruitmentCandidate; request: StaffRequisition; current: CandidateStage };
type CandidateColumn = { title: string; cell: (row: CandidateRow) => ReactNode };

function scoreCell(assessment: RecruitmentCandidate['assessments']['first']) {
  if (!assessment) return 'Pending';
  return <><p className="whitespace-nowrap font-semibold">{assessment.score === undefined ? 'Score not recorded' : `${assessment.score} / 100`}</p>
    <p className="text-xs text-ink/65">{assessment.outcome}</p></>;
}

const phoneColumn: CandidateColumn = { title: 'Phone / NRC', cell: ({ candidate }) => <>
  <p>{candidate.phone || 'No phone provided'}</p>{candidate.nrcNumber && <p className="text-xs text-ink/65">{candidate.nrcNumber}</p>}
</> };
function interviewAppointmentColumn(round?: 'first' | 'second'): CandidateColumn {
  return { title: 'Interview appointment', cell: ({ candidate, current }) => {
    const activeRound = current === 'First interview' ? 'first' : current === 'Second interview' ? 'second' : undefined;
    const relevantRound = round ?? activeRound;
    const appointment = relevantRound && candidate.appointments[relevantRound];
    return appointment ? <><p>{shortRecruitmentDate(appointment.date)} · {appointment.time}</p><p className="text-xs text-ink/65">{appointment.interviewer.name}</p></>
      : relevantRound ? 'Unscheduled' : 'No interview pending';
  } };
}
const firstScoreColumn: CandidateColumn = { title: 'First interview score', cell: ({ candidate }) => scoreCell(candidate.assessments.first) };
const secondScoreColumn: CandidateColumn = { title: 'Second interview score', cell: ({ candidate }) => scoreCell(candidate.assessments.second) };
const medicalColumn: CandidateColumn = { title: 'Medical result', cell: ({ candidate }) => {
  if (candidate.assessments.medical?.outcome === 'Pass') return 'Cleared';
  if (candidate.assessments.medical?.outcome === 'Fail') return 'Unsuccessful';
  return 'Pending';
} };
const salaryColumn: CandidateColumn = { title: 'Expected salary', cell: ({ candidate }) => <span className="whitespace-nowrap">{recruitmentSalary(candidate.expectedSalary)}</span> };
const candidateColumns: Record<CandidateView, CandidateColumn[]> = {
  candidates: [phoneColumn, { title: 'Source', cell: ({ candidate }) => candidate.source }, salaryColumn],
  pipeline: [phoneColumn, firstScoreColumn, secondScoreColumn, medicalColumn],
  interviews: [interviewAppointmentColumn(), firstScoreColumn, secondScoreColumn],
  'first-interviews': [interviewAppointmentColumn('first'), firstScoreColumn,
    { title: 'Interviewer notes', cell: ({ candidate }) => <p className="min-w-32 max-w-56 whitespace-normal break-words">{candidate.assessments.first?.note || 'No notes yet'}</p> }],
  'second-interviews': [interviewAppointmentColumn('second'), firstScoreColumn, secondScoreColumn],
  'medical-checks': [medicalColumn],
  medical: [medicalColumn],
  onboard: [salaryColumn],
};

function CandidateRegister({ view, data, actor, open, canViewEmployee }: {
  view: CandidateView; data: RecruitmentData; actor: RecruitmentActor; open: (dialog: Dialog) => void; canViewEmployee: boolean;
}) {
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');
  const [stage, setStage] = useState('');
  const medical = view === 'medical' || view === 'medical-checks';
  const stages = view === 'interviews' ? ['First interview', 'Second interview'] : medical ? ['Medical check', 'Ready to hire', 'Hired', 'Unsuccessful']
    : view === 'onboard' ? ['Ready to hire', 'Hired'] : candidateStages;
  const columns = candidateColumns[view];
  const requests = new Map(data.requisitions.map(item => [item.id, item]));
  const candidates = [...data.candidates].reverse().flatMap(candidate => {
    const request = requests.get(candidate.requisitionId);
    const current = getCandidateStage(candidate);
    if (!request || !stages.includes(current)) return [];
    if (medical && candidate.assessments.second?.outcome !== 'Pass') return [];
    if (view === 'second-interviews' && candidate.assessments.first?.outcome !== 'Pass') return [];
    return [{ candidate, request, current }];
  });
  const departments = [...new Set([...actor.departments, ...candidates.map(item => item.request.department)])];
  const rows = candidates.filter(({ candidate, request, current }) => (!department || request.department === department) && (!stage || current === stage)
    && [candidate.id, candidate.name, request.position, candidate.source, candidate.phone, candidate.nrcNumber].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const paging = usePagination(rows, `${view}:${query}:${department}:${stage}`, 8);
  const hireable = new Set(actor.isWorkspaceAdmin ? recruitmentHireChoices(data).map(item => item.id) : []);
  const title = view === 'pipeline' ? 'Candidate pipeline & interviews' : headings[view].title;

  return <section className="panel min-w-0">
    <div className="grid gap-3 p-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] sm:p-4">
      <SearchField label="Search candidates" value={query} setValue={setQuery} />
      <RecruitmentLookup label="Filter by department" options={[allDepartments, ...labelOptions(departments)]} value={department} onValueChange={setDepartment} />
      <RecruitmentLookup label={view === 'interviews' ? 'Interview round' : 'Filter by stage'} options={[allStages, ...labelOptions(stages)]} value={stage} onValueChange={setStage} />
    </div>
    <div className="table-wrap" role="region" aria-label="Candidate register" tabIndex={0}>
      <table className="data-table min-w-[49rem]" aria-label={title}>
        <thead><tr><th scope="col">Candidate</th><th scope="col">Position</th>{columns.map(column => <th key={column.title} scope="col">{column.title}</th>)}
          <th scope="col">Stage</th><th scope="col" className="text-right">Actions</th></tr></thead>
        <tbody>{paging.items.map(row => {
          const { candidate, request, current } = row;
          const assess = canAssessRecruitmentCandidate(actor, request, candidate);
          const first = current === 'First interview';
          const second = current === 'Second interview';
          const interview = first || second;
          const interviewPage = view === 'interviews' || (first && view === 'first-interviews') || (second && view === 'second-interviews');
          const schedule = interview && interviewPage && canManageRecruitmentCandidates(actor, request);
          const action = assess && (view === 'pipeline' || (interview && interviewPage) || (medical && current === 'Medical check'))
            ? first ? 'Score first interview' : second ? 'Score second interview' : 'Record medical result' : undefined;
          const hiredEmployeeId = view === 'onboard' && canViewEmployee && actor.employees.some(employee => employee.id === candidate.employeeId)
            ? candidate.employeeId : undefined;
          return <tr key={candidate.id}>
            <td><p className="font-semibold text-ink">{candidate.name}</p><p className="mt-0.5 text-xs text-ink/65">{candidate.id}</p></td>
            <td><p>{request.position}</p><p className="text-xs text-ink/65">{request.department}</p></td>
            {columns.map(column => <td key={column.title}>{column.cell(row)}</td>)}
            <td><RecruitmentBadge status={current} /></td>
            <td><div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" variant="outline" aria-label={`View candidate ${candidate.name}`} type="button" onClick={() => open({ type: 'candidate', id: candidate.id })}>View profile</Button>
              {schedule && <Button size="sm" variant="outline" type="button" onClick={() => open({ type: 'schedule', id: candidate.id })}>
                {candidate.appointments[first ? 'first' : 'second'] ? 'Reschedule' : 'Schedule interview'}</Button>}
              {action && <Button size="sm" type="button" onClick={() => open({ type: 'assessment', id: candidate.id })}>
                {view === 'interviews' ? 'Record outcome' : action}</Button>}
              {(view === 'onboard' || view === 'medical' || view === 'pipeline') && hireable.has(candidate.id) && <Button asChild size="sm"><a href={`#/employees?candidate=${encodeURIComponent(candidate.id)}`}>
                {view === 'medical' ? 'Create employee' : 'Onboard as employee'} <ArrowUpRight size={14} aria-hidden /></a></Button>}
              {hiredEmployeeId && <Button asChild size="sm" variant="outline"><a href={`#/${employeeProfilePath(hiredEmployeeId)}`}>
                View employee <ArrowUpRight size={14} aria-hidden /></a></Button>}
            </div></td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    {!rows.length && <EmptyState title="No candidates found" description={candidates.length ? 'Change the search or filters.' : 'Candidates appear here when they reach this stage.'} />}
    <Pagination {...paging} />
  </section>;
}

const terminationPath = 'employees/movement/termination';

function Resignations() {
  const { employees, staffMovements, currentRole, isWorkspaceAdmin } = useStore();
  const canOpenMovements = canAccessWorkspacePath(terminationPath, currentRole, isWorkspaceAdmin);
  const directory = new Map(employees.map(employee => [employee.id, employee.name]));
  const rows = staffMovements.filter(item => item.kind === 'termination' && /\bresign/i.test(item.terminationType ?? ''))
    .sort((first, second) => second.date.localeCompare(first.date));
  const paging = usePagination(rows, 'employee-resignations', 8);

  return <section className="panel min-w-0">
    {canOpenMovements && <div className="flex justify-end p-4"><Button asChild variant="outline" size="sm">
      <a href={`#/${terminationPath}`}>Open termination &amp; resignation records <ArrowUpRight size={14} aria-hidden /></a>
    </Button></div>}
    {rows.length > 0 ? <div className="table-wrap" role="region" aria-label="Employee resignations register" tabIndex={0}>
      <table className="data-table min-w-[42rem]" aria-label="Employee resignations">
        <thead><tr><th scope="col">Employee</th><th scope="col">Department</th><th scope="col">Effective date</th><th scope="col">Order no.</th></tr></thead>
        <tbody>{paging.items.map(item => <tr key={item.id}>
          <td><p className="font-semibold">{directory.get(item.employeeId) ?? item.employeeName ?? item.employeeId}</p>
            {(directory.has(item.employeeId) || item.employeeName) && <p className="text-xs text-ink/65">{item.staffNo ?? item.employeeId}</p>}</td>
          <td>{item.before.department}</td><td>{shortRecruitmentDate(item.date)}</td><td>{item.order || 'No order recorded'}</td>
        </tr>)}</tbody>
      </table>
    </div> : <EmptyState title="No employee resignations" description="Recorded resignations appear here." />}
    <Pagination {...paging} />
  </section>;
}

export function RecruitmentPage({ view: route }: { view?: string }) {
  const { recruitment, dispatchRecruitment, recruitmentDirectory, recruitmentManagedDepartments,
    employees, departments, employeeClassTypes, currentUser, currentRole, isWorkspaceAdmin, canManageUsers, toast } = useStore();
  const [consoleTab, setConsoleTab] = useState('requisitions');
  const overview = !route;
  const view = route && Object.hasOwn(headings, route) ? route as keyof typeof headings : 'requisitions';
  const [dialog, setDialog] = useState<Dialog>();
  const actor: RecruitmentActor = {
    userId: currentUser?.id ?? '', employeeId: currentUser?.employeeId, displayName: currentUser?.name, employees, departments,
    isWorkspaceAdmin, isAdministrator: canManageUsers, directory: recruitmentDirectory, managedDepartments: recruitmentManagedDepartments,
  };
  const request = dialog?.type === 'requisition' ? recruitment.requisitions.find(item => item.id === dialog.id) : undefined;
  const candidate = dialog && 'id' in dialog && dialog.type !== 'requisition' ? recruitment.candidates.find(item => item.id === dialog.id) : undefined;
  const candidateRequest = candidate && recruitment.requisitions.find(item => item.id === candidate.requisitionId);
  const approved = recruitment.requisitions.filter(item => item.status === 'Approved' && canManageRecruitmentCandidates(actor, item));
  const canHire = Boolean(isWorkspaceAdmin && candidate && recruitmentHireChoices(recruitment).some(item => item.id === candidate.id));
  const canViewEmployee = canAccessWorkspacePath('employees', currentRole, isWorkspaceAdmin);
  const register = (candidateView: CandidateView) => <CandidateRegister key={candidateView} view={candidateView} data={recruitment} actor={actor}
    open={setDialog} canViewEmployee={canViewEmployee} />;
  const requisitions = <Requisitions data={recruitment} actor={actor} open={setDialog} />;
  const canRequest = view === 'requisitions' && (!overview || consoleTab === 'requisitions') && actor.departments.length > 0;
  const canAddCandidate = (view === 'candidates' || (overview && consoleTab === 'pipeline')) && approved.length > 0;
  const heading = overview && consoleTab === 'pipeline'
    ? { title: 'Candidate pipeline & interviews', description: 'Track interview scores, medical clearance and onboarding.' } : headings[view];
  const close = () => setDialog(undefined);
  const openCandidate = (item: RecruitmentCandidate) => setDialog({ type: 'candidate', id: item.id });

  function save(action: RecruitmentAction) {
    const result = dispatchRecruitment(action);
    if (!result) toast(action.type === 'create-requisition' ? 'Staff requisition submitted.' : action.type === 'review-requisition' ? 'Requisition decision recorded.'
      : action.type === 'schedule-interview' ? 'Interview scheduled.' : action.type === 'assess-candidate' ? 'Assessment recorded.' : 'Candidate profile saved.');
    return result;
  }

  return <>
    <div className="page-heading">
      <div><h1 className="page-title">{heading.title}</h1><p className="page-subtitle">{heading.description}</p></div>
      {(route === 'requisitions' || canRequest || canAddCandidate) && <div className="flex flex-wrap gap-2">
        {route === 'requisitions' && <Button asChild variant="outline"><a href="#/recruitment">Recruitment overview</a></Button>}
        {canRequest && <Button type="button" onClick={() => setDialog({ type: 'new-requisition' })}><Plus aria-hidden size={16} />New requisition</Button>}
        {canAddCandidate && <Button type="button" onClick={() => setDialog({ type: 'new-candidate' })}><Plus aria-hidden size={16} />New candidate</Button>}
      </div>}
    </div>
    {overview ? <Tabs value={consoleTab} onValueChange={setConsoleTab} className="min-w-0">
      <TabsList aria-label="Recruitment overview" className="mb-2 h-auto max-w-full flex-wrap justify-start gap-1">
        <TabsTrigger value="requisitions">Staff requisitions (FO-HR-03)</TabsTrigger>
        <TabsTrigger value="pipeline">Candidate pipeline &amp; interviews</TabsTrigger>
      </TabsList>
      <TabsContent value="requisitions">{requisitions}</TabsContent>
      <TabsContent value="pipeline">{register('pipeline')}</TabsContent>
    </Tabs> : view === 'requisitions' ? requisitions
      : view === 'reports' ? <RecruitmentReports data={recruitment} employees={employees} departments={departments} classTypes={employeeClassTypes} openCandidate={openCandidate} />
        : view === 'onboard' ? <Tabs defaultValue="onboarding" className="min-w-0">
          <TabsList aria-label="Staff onboarding and exit" className="mb-2 h-auto max-w-full flex-wrap justify-start gap-1">
            <TabsTrigger value="onboarding">Hired candidates onboarding</TabsTrigger>
            <TabsTrigger value="resignations">Employee resignations</TabsTrigger>
          </TabsList>
          <TabsContent value="onboarding">{register(view)}</TabsContent>
          <TabsContent value="resignations"><Resignations /></TabsContent>
        </Tabs> : register(view)}
    {dialog?.type === 'new-requisition' && <RequisitionEditor actor={actor} close={close} save={save} />}
    {request && <RequisitionDetails key={`${request.id}:${request.status}`} request={request} actor={actor} close={close} save={save}
      createCandidate={() => setDialog({ type: 'new-candidate', requisitionId: request.id })} />}
    {dialog?.type === 'new-candidate' && <CandidateEditor requests={approved} requisitionId={dialog.requisitionId} close={close} save={save} />}
    {dialog?.type === 'edit-candidate' && candidate && <CandidateEditor requests={approved} candidate={candidate} close={close} save={save} />}
    {dialog?.type === 'candidate' && candidate && candidateRequest && <CandidateDetails candidate={candidate} request={candidateRequest} actor={actor} canHire={canHire} close={close}
      edit={() => setDialog({ type: 'edit-candidate', id: candidate.id })} />}
    {(dialog?.type === 'schedule' || dialog?.type === 'assessment') && candidate && candidateRequest && <CandidateStepDialog candidate={candidate}
      actor={actor} request={candidateRequest} schedule={dialog.type === 'schedule'} close={close} save={save} />}
  </>;
}
