import { isCalendarDate, type Employee } from './data';

export const requisitionTypes = ['New position', 'Replacement', 'Internal transfer', 'Internship'] as const;
export const requisitionStatuses = ['Department review', 'HR review', 'Approved', 'Rejected'] as const;
export const supervisionLevels = ['No supervisory responsibility', 'Assists lower-level staff', 'Limited supervision', 'Direct supervision'] as const;
export const skillLabels = {
  communication: 'Oral and written communication', presentation: 'Presentation',
  decisions: 'Decision making', problemSolving: 'Problem solving',
} as const;
export const recruitmentAbilities = [
  'Work with internal contacts', 'Work with external contacts', 'Understand verbal and written instructions',
  'Meet critical deadlines', 'Maintain confidentiality',
] as const;
export const recruitmentSources = ['Job board', 'JobNet', 'LinkedIn', 'Employee referral', 'Direct application', 'Recruitment agency', 'Career event', 'Other'] as const;
export const candidateStages = ['First interview', 'Second interview', 'Medical check', 'Ready to hire', 'Hired', 'Unsuccessful'] as const;

export type RequisitionStatus = typeof requisitionStatuses[number];
export type CandidateStage = typeof candidateStages[number];
type InterviewRound = 'first' | 'second';
type CandidateCheckpoint = InterviewRound | 'medical';
type Skill = keyof typeof skillLabels;
type Ability = typeof recruitmentAbilities[number];
type Decision = 'Approved' | 'Rejected';
type Outcome = 'Pass' | 'Fail';

export type RecruitmentDirectoryEntry = Pick<Employee, 'id' | 'name' | 'department' | 'role' | 'isHod'> & { isHrDepartment?: boolean };
export type RecruitmentActor = {
  userId: string;
  employeeId?: string;
  displayName?: string;
  isWorkspaceAdmin: boolean;
  isAdministrator: boolean;
  employees: readonly Employee[];
  departments: readonly string[];
  managedDepartments?: readonly string[];
  directory?: readonly RecruitmentDirectoryEntry[];
};

export type RequisitionDraft = {
  position: string;
  department: string;
  team: string;
  requestDate: string;
  startDate: string;
  vacancies: number;
  budgetedSalary?: number;
  positionType: string;
  gender: string;
  reason: string;
  education: string;
  additionalRequirements: string;
  experience: string;
  duties: string;
  supervision: string;
  skills: Partial<Record<Skill, 'Good' | 'Excellent'>>;
  abilities: Ability[];
  departmentOfficerId: string;
  hrOfficerId: string;
};

type StaffReference = { id: string; name: string };
type RequisitionReview = { stage: 'Department' | 'HR'; decision: Decision; reviewedBy: string; date: string; note: string };
export type StaffRequisition = RequisitionDraft & {
  id: string;
  status: RequisitionStatus;
  requester: StaffReference;
  departmentOfficer: StaffReference;
  hrOfficer: StaffReference;
  reviews: RequisitionReview[];
  filledVacancies?: number;
};

export type CandidateAttachment = { name: string; type: string; size: number; base64: string };
type Appointment = { date: string; time: string; interviewer: StaffReference };
type Assessment = { date: string; outcome: Outcome; reviewer: string; note: string; score?: number };

export type CandidateDraft = {
  requisitionId: string;
  name: string;
  email: string;
  phone: string;
  gender?: string;
  nrcNumber?: string;
  expectedSalary?: number;
  source: string;
  appliedOn: string;
  notes: string;
  attachments: CandidateAttachment[];
};

export type RecruitmentCandidate = CandidateDraft & {
  id: string;
  appointments: Partial<Record<InterviewRound, Appointment>>;
  assessments: Partial<Record<CandidateCheckpoint, Assessment>>;
  offeredOn?: string;
  employeeId?: string;
};

export type RecruitmentData = { requisitions: StaffRequisition[]; candidates: RecruitmentCandidate[] };
export type RecruitmentAction =
  | { type: 'create-requisition'; draft: RequisitionDraft }
  | { type: 'review-requisition'; requisitionId: string; decision: Decision; date: string; note: string }
  | { type: 'create-candidate'; draft: CandidateDraft }
  | { type: 'update-candidate'; candidateId: string; draft: CandidateDraft }
  | { type: 'schedule-interview'; candidateId: string; round: InterviewRound; interviewerId: string; date: string; time: string }
  | { type: 'assess-candidate'; candidateId: string; checkpoint: CandidateCheckpoint; reviewerId?: string; date: string; outcome: Outcome; note: string; score?: number };

export const emptyRecruitmentData: RecruitmentData = { requisitions: [], candidates: [] };
export const candidateFileTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/png', 'image/jpeg'];
export const maxCandidateFileSize = 250 * 1024;
export const maxRecruitmentSalary = 1_000_000_000;
const maxAttachmentTotal = 800 * 1024;
const checkpoints = ['first', 'second', 'medical'] as const;
const dateTimePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

const clean = (value: unknown, length: number) => typeof value === 'string' ? value.trim().slice(0, length) : '';
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const recruitmentAmount = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= maxRecruitmentSalary ? value : undefined;
const interviewScore = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : undefined;

function readRequisitionDraft(value: unknown): RequisitionDraft {
  const item = record(value);
  const skills: RequisitionDraft['skills'] = {};
  const ratings = record(item.skills);
  for (const skill of Object.keys(skillLabels) as Skill[]) {
    const rating = ratings[skill];
    if (rating === 'Good' || rating === 'Excellent') skills[skill] = rating;
  }
  const abilities = Array.isArray(item.abilities) ? item.abilities : [];
  return {
    position: clean(item.position, 100), department: clean(item.department, 200), team: clean(item.team, 200),
    requestDate: clean(item.requestDate, 10), startDate: clean(item.startDate, 10),
    vacancies: typeof item.vacancies === 'number' ? item.vacancies : 0, positionType: clean(item.positionType, 32), budgetedSalary: recruitmentAmount(item.budgetedSalary),
    gender: clean(item.gender, 50), reason: clean(item.reason, 1000), education: clean(item.education, 500),
    additionalRequirements: clean(item.additionalRequirements, 1000), experience: clean(item.experience, 500),
    duties: clean(item.duties, 1500), supervision: clean(item.supervision, 80), skills,
    abilities: recruitmentAbilities.filter(ability => abilities.includes(ability)),
    departmentOfficerId: clean(item.departmentOfficerId, 100), hrOfficerId: clean(item.hrOfficerId, 100),
  };
}

function validRequisition(draft: RequisitionDraft) {
  return Boolean(draft.position && draft.department && draft.reason && draft.departmentOfficerId && draft.hrOfficerId
    && requisitionTypes.some(type => type === draft.positionType) && Number.isInteger(draft.vacancies) && draft.vacancies > 0 && draft.vacancies <= 100
    && isCalendarDate(draft.requestDate) && isCalendarDate(draft.startDate) && draft.startDate >= draft.requestDate);
}

function readAttachment(value: unknown): CandidateAttachment | undefined {
  const { type, size, base64, name } = record(value);
  if (typeof type !== 'string' || !candidateFileTypes.includes(type) || typeof size !== 'number' || !Number.isInteger(size) || size < 1 || size > maxCandidateFileSize
    || typeof base64 !== 'string' || base64.length !== Math.ceil(size / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return undefined;
  const fileName = clean(name, 150).replace(/[\\/]/g, '_');
  return fileName ? { type, size, base64, name: fileName } : undefined;
}

function readCandidateDraft(value: unknown): CandidateDraft {
  const item = record(value);
  const attachments = Array.isArray(item.attachments) ? item.attachments.slice(0, 2).map(readAttachment).filter(item => item !== undefined) : [];
  return {
    requisitionId: clean(item.requisitionId, 100), name: clean(item.name, 100), email: clean(item.email, 150),
    phone: clean(item.phone, 40), gender: clean(item.gender, 32) || undefined, nrcNumber: clean(item.nrcNumber, 40) || undefined,
    expectedSalary: recruitmentAmount(item.expectedSalary), source: clean(item.source, 100), appliedOn: clean(item.appliedOn, 10),
    notes: clean(item.notes, 1500), attachments,
  };
}

function validCandidate(draft: CandidateDraft) {
  return Boolean(draft.requisitionId && draft.name && draft.source && isCalendarDate(draft.appliedOn) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email));
}

function readStaffReference(value: unknown) {
  const item = record(value);
  const id = clean(item.id, 100);
  const name = clean(item.name, 100);
  return id && name ? { id, name } : undefined;
}

export function restoreRecruitmentData(value: unknown): RecruitmentData {
  if (value === undefined) return initialRecruitmentData;
  const saved = record(value);
  const requisitions: StaffRequisition[] = [];
  const candidates: RecruitmentCandidate[] = [];
  for (const item of Array.isArray(saved.requisitions) ? saved.requisitions : []) {
    const raw = record(item);
    const id = clean(raw.id, 100);
    const draft = readRequisitionDraft(raw);
    const requester = readStaffReference(raw.requester);
    const departmentOfficer = readStaffReference(raw.departmentOfficer);
    const hrOfficer = readStaffReference(raw.hrOfficer);
    if (!id || requisitions.some(item => item.id === id) || !requester || departmentOfficer?.id !== draft.departmentOfficerId
      || hrOfficer?.id !== draft.hrOfficerId || !validRequisition(draft)) continue;
    const reviews: RequisitionReview[] = [];
    let status: RequisitionStatus = 'Department review';
    for (const item of Array.isArray(raw.reviews) ? raw.reviews.slice(0, 2) : []) {
      const { stage, decision, date, reviewedBy: rawReviewer, note: rawNote } = record(item);
      const reviewedBy = clean(rawReviewer, 100);
      const note = clean(rawNote, 1000);
      if ((stage !== 'Department' && stage !== 'HR') || status !== `${stage} review` || (decision !== 'Approved' && decision !== 'Rejected')
        || !isCalendarDate(date) || date < (reviews.at(-1)?.date ?? draft.requestDate) || !reviewedBy || (decision === 'Rejected' && !note)) break;
      reviews.push({ stage, decision, date, reviewedBy, note });
      status = stage === 'Department' && decision === 'Approved' ? 'HR review' : decision;
    }
    requisitions.push({ ...draft, id, requester, departmentOfficer, hrOfficer, reviews, status });
  }
  let attachmentTotal = 0;
  for (const item of Array.isArray(saved.candidates) ? saved.candidates : []) {
    const raw = record(item);
    const id = clean(raw.id, 100);
    const draft = readCandidateDraft(raw);
    const request = requisitions.find(item => item.id === draft.requisitionId);
    if (!id || candidates.some(item => item.id === id) || request?.status !== 'Approved' || !validCandidate(draft)) continue;
    if (draft.appliedOn < (request.reviews.at(-1)?.date ?? request.requestDate)) continue;
    draft.attachments = draft.attachments.filter(attachment => {
      if (attachmentTotal + attachment.size > maxAttachmentTotal) return false;
      attachmentTotal += attachment.size;
      return true;
    });
    const appointments: RecruitmentCandidate['appointments'] = {};
    const assessments: RecruitmentCandidate['assessments'] = {};
    let earliestDate = draft.appliedOn;
    for (const checkpoint of checkpoints) {
      if (checkpoint !== 'medical') {
        const { date, time, interviewer: rawInterviewer } = record(record(raw.appointments)[checkpoint]);
        const interviewer = readStaffReference(rawInterviewer);
        if (isCalendarDate(date) && date >= earliestDate && typeof time === 'string' && dateTimePattern.test(time) && interviewer) appointments[checkpoint] = { date, time, interviewer };
      }
      const { date, outcome, reviewer: rawReviewer, note: rawNote, score } = record(record(raw.assessments)[checkpoint]);
      const reviewer = clean(rawReviewer, 100);
      if (!isCalendarDate(date) || date < earliestDate || (outcome !== 'Pass' && outcome !== 'Fail') || !reviewer) break;
      assessments[checkpoint] = { date, outcome, reviewer, note: clean(rawNote, 1000), score: checkpoint === 'medical' ? undefined : interviewScore(score) };
      if (outcome === 'Fail') break;
      earliestDate = date;
    }
    const linkedEmployee = clean(raw.employeeId, 100);
    const hireCount = candidates.filter(item => item.requisitionId === draft.requisitionId && item.employeeId).length;
    const employeeId = assessments.medical?.outcome === 'Pass' && linkedEmployee && hireCount < request.vacancies
      && !candidates.some(item => item.employeeId === linkedEmployee) ? linkedEmployee : undefined;
    const offeredOn = assessments.medical?.outcome === 'Pass' && isCalendarDate(raw.offeredOn)
      && raw.offeredOn >= assessments.medical.date ? raw.offeredOn : undefined;
    candidates.push({ ...draft, id, appointments, assessments, offeredOn, employeeId });
  }
  return { requisitions, candidates };
}

export function recruitmentDirectoryFor(actor: RecruitmentActor): readonly RecruitmentDirectoryEntry[] {
  return actor.directory ?? actor.employees;
}

export function recruitmentReviewers(actor: RecruitmentActor, department: string) {
  const directory = recruitmentDirectoryFor(actor).filter(person => person.id !== actor.employeeId);
  return {
    departmentOfficers: directory.filter(person => person.department === department).sort((a, b) => Number(Boolean(b.isHod)) - Number(Boolean(a.isHod))),
    hrOfficers: directory.filter(person => person.isHrDepartment || /\bhr\b|human resources/i.test(`${person.department} ${person.role}`)),
  };
}

function canManageDepartment(actor: RecruitmentActor, department: string) {
  return actor.isWorkspaceAdmin || Boolean(actor.isAdministrator && actor.managedDepartments?.includes(department));
}

export function canReviewRequisition(actor: RecruitmentActor, requisition: StaffRequisition) {
  const isDepartmentReview = requisition.status === 'Department review';
  const isHrReview = requisition.status === 'HR review';
  if (!isDepartmentReview && !isHrReview) return false;
  const assigned = isDepartmentReview ? requisition.departmentOfficerId : requisition.hrOfficerId;
  return actor.isWorkspaceAdmin || Boolean(actor.employeeId && actor.employeeId === assigned && actor.userId !== requisition.requester.id);
}

export function canManageRecruitmentCandidates(actor: RecruitmentActor, requisition: StaffRequisition) {
  return canManageDepartment(actor, requisition.department) || Boolean(actor.employeeId && actor.employeeId === requisition.hrOfficerId);
}

export function getCandidateStage(candidate: RecruitmentCandidate): CandidateStage {
  if (candidate.employeeId) return 'Hired';
  const { first, second, medical } = candidate.assessments;
  if ([first, second, medical].some(item => item?.outcome === 'Fail')) return 'Unsuccessful';
  if (medical) return 'Ready to hire';
  if (second) return 'Medical check';
  return first ? 'Second interview' : 'First interview';
}

export function currentCandidateCheckpoint(candidate: RecruitmentCandidate): CandidateCheckpoint | undefined {
  const stage = getCandidateStage(candidate);
  return stage === 'First interview' ? 'first' : stage === 'Second interview' ? 'second' : stage === 'Medical check' ? 'medical' : undefined;
}

function reviewerAssigned(actor: RecruitmentActor, candidate: RecruitmentCandidate, round?: CandidateCheckpoint) {
  return Boolean(actor.employeeId && round && round !== 'medical' && candidate.appointments[round]?.interviewer.id === actor.employeeId);
}

export function canAssessRecruitmentCandidate(actor: RecruitmentActor, requisition: StaffRequisition, candidate: RecruitmentCandidate) {
  const checkpoint = currentCandidateCheckpoint(candidate);
  return Boolean(checkpoint && (canManageRecruitmentCandidates(actor, requisition) || reviewerAssigned(actor, candidate, checkpoint)));
}

export function scopeRecruitmentData(data: RecruitmentData, actor: RecruitmentActor): RecruitmentData {
  const filled = new Map<string, number>();
  for (const candidate of data.candidates) if (candidate.employeeId) {
    filled.set(candidate.requisitionId, (filled.get(candidate.requisitionId) ?? 0) + 1);
  }
  const candidates = data.candidates.flatMap(candidate => {
    const request = data.requisitions.find(item => item.id === candidate.requisitionId);
    if (!request) return [];
    if (canManageRecruitmentCandidates(actor, request)) return [candidate];
    const checkpoint = currentCandidateCheckpoint(candidate);
    if (!reviewerAssigned(actor, candidate, checkpoint)) return [];
    const round = checkpoint as InterviewRound;
    return [{ ...candidate, notes: '', attachments: [], nrcNumber: undefined, expectedSalary: undefined, appointments: { [round]: candidate.appointments[round] },
      assessments: Object.fromEntries(Object.entries(candidate.assessments).map(([key, assessment]) => [key, { ...assessment, note: '', reviewer: '—' }])) }];
  });
  const requisitions = data.requisitions.filter(item => canManageRecruitmentCandidates(actor, item) || item.requester.id === actor.userId
    || (actor.employeeId && item.departmentOfficerId === actor.employeeId) || candidates.some(candidate => candidate.requisitionId === item.id))
    .map(item => ({ ...item, filledVacancies: filled.get(item.id) ?? 0 }));
  return { requisitions, candidates };
}

function nextId(prefix: string, rows: readonly { id: string }[]) {
  const highest = Math.max(0, ...rows.map(item => item.id.startsWith(`${prefix}-`) ? Number(item.id.split('-')[1]) || 0 : 0));
  return `${prefix}-${String(highest + 1).padStart(4, '0')}`;
}

function applicantEarliestDate(candidate: RecruitmentCandidate, checkpoint: CandidateCheckpoint) {
  return (checkpoint === 'medical' ? candidate.assessments.second?.date : checkpoint === 'second' ? candidate.assessments.first?.date : undefined) ?? candidate.appliedOn;
}

function actorName(actor: RecruitmentActor) {
  return clean(actor.displayName, 100) || recruitmentDirectoryFor(actor).find(person => person.id === actor.employeeId)?.name || 'Workspace administrator';
}

export function applyRecruitmentAction(data: RecruitmentData, action: RecruitmentAction, actor: RecruitmentActor): RecruitmentData | string {
  const directory = recruitmentDirectoryFor(actor);
  if (action.type === 'create-requisition') {
    const draft = readRequisitionDraft(action.draft);
    if (!actor.departments.includes(draft.department)) return 'Choose a department within your staff access.';
    if (!validRequisition(draft)) return 'Enter the required requisition details and a valid intended start date.';
    if (action.draft.budgetedSalary !== undefined && draft.budgetedSalary === undefined) return 'Enter a budgeted salary from 0 to 1,000,000,000 MMK.';
    const reviewers = recruitmentReviewers(actor, draft.department);
    const departmentOfficer = reviewers.departmentOfficers.find(person => person.id === draft.departmentOfficerId);
    const hrOfficer = reviewers.hrOfficers.find(person => person.id === draft.hrOfficerId);
    if (!departmentOfficer || !hrOfficer) return 'Select a department officer and an HR officer.';
    return { ...data, requisitions: [...data.requisitions, {
      ...draft, id: nextId('REQ', data.requisitions), status: 'Department review', reviews: [], requester: { id: actor.userId, name: actorName(actor) },
      departmentOfficer: { id: departmentOfficer.id, name: departmentOfficer.name }, hrOfficer: { id: hrOfficer.id, name: hrOfficer.name },
    }] };
  }
  if (action.type === 'review-requisition') {
    const request = data.requisitions.find(item => item.id === action.requisitionId);
    if (!request || !canReviewRequisition(actor, request)) return 'This requisition is awaiting a different reviewer.';
    if ((action.decision !== 'Approved' && action.decision !== 'Rejected') || !isCalendarDate(action.date)
      || action.date < (request.reviews.at(-1)?.date ?? request.requestDate)) return 'Enter a decision and a review date on or after the prior step.';
    const note = clean(action.note, 1000);
    if (action.decision === 'Rejected' && !note) return 'Enter a reason for rejecting this requisition.';
    const stage = request.status === 'Department review' ? 'Department' : 'HR';
    const status = stage === 'Department' && action.decision === 'Approved' ? 'HR review' : action.decision;
    const review: RequisitionReview = { stage, decision: action.decision, date: action.date, reviewedBy: actorName(actor), note };
    return { ...data, requisitions: data.requisitions.map(item => item.id === request.id ? { ...request, status, reviews: [...request.reviews, review] } : item) };
  }

  if (action.type === 'create-candidate' || action.type === 'update-candidate') {
    const draft = readCandidateDraft(action.draft);
    const request = data.requisitions.find(item => item.id === draft.requisitionId);
    if (!request || request.status !== 'Approved' || !canManageRecruitmentCandidates(actor, request)) return 'Choose an approved requisition you can manage.';
    const previous = action.type === 'update-candidate' ? data.candidates.find(item => item.id === action.candidateId) : undefined;
    if (action.type === 'update-candidate' && (!previous || previous.requisitionId !== draft.requisitionId || previous.employeeId)) return 'This candidate can no longer be edited.';
    if (!validCandidate(draft)) return 'Enter the candidate name, email, source, and application date.';
    if (action.draft.expectedSalary !== undefined && draft.expectedSalary === undefined) return 'Enter an expected salary from 0 to 1,000,000,000 MMK.';
    if (draft.appliedOn < (request.reviews.at(-1)?.date ?? request.requestDate)) return 'The application date must follow requisition approval.';
    if (previous && [...Object.values(previous.appointments), ...Object.values(previous.assessments)].some(item => item.date < draft.appliedOn)) {
      return 'The application date cannot follow a scheduled or recorded assessment.';
    }
    if (data.candidates.some(item => item.id !== previous?.id && item.requisitionId === request.id && item.email.toLowerCase() === draft.email.toLowerCase())) {
      return 'This email already has a candidate profile for the requisition.';
    }
    if (!Array.isArray(action.draft.attachments) || draft.attachments.length !== action.draft.attachments.length) return 'Add up to two PDF, DOCX, PNG, or JPG files of 250 KB or less.';
    const otherAttachments = data.candidates.filter(item => item.id !== previous?.id).flatMap(item => item.attachments);
    if ([...draft.attachments, ...otherAttachments].reduce((total, file) => total + file.size, 0) > maxAttachmentTotal) {
      return 'Recruitment attachment storage is full. Remove an attachment before adding more.';
    }
    const candidate: RecruitmentCandidate = previous ? { ...previous, ...draft } : { ...draft, id: nextId('CAN', data.candidates), appointments: {}, assessments: {} };
    return { ...data, candidates: previous ? data.candidates.map(item => item.id === previous.id ? candidate : item) : [...data.candidates, candidate] };
  }

  const candidate = data.candidates.find(item => item.id === action.candidateId);
  const request = data.requisitions.find(item => item.id === candidate?.requisitionId);
  if (!candidate || !request) return 'This candidate is unavailable.';
  const checkpoint = currentCandidateCheckpoint(candidate);
  if (action.type === 'schedule-interview') {
    if (checkpoint !== action.round || !canManageRecruitmentCandidates(actor, request)) return 'This interview cannot be scheduled at the current stage.';
    const interviewer = directory.find(person => person.id === action.interviewerId);
    if (!interviewer || !isCalendarDate(action.date) || action.date < applicantEarliestDate(candidate, action.round) || !dateTimePattern.test(action.time)) {
      return 'Select an interviewer and an interview date and time after the prior step.';
    }
    const appointment = { date: action.date, time: action.time, interviewer: { id: interviewer.id, name: interviewer.name } };
    return { ...data, candidates: data.candidates.map(item => item.id === candidate.id ? { ...item, appointments: { ...item.appointments, [action.round]: appointment } } : item) };
  }

  if (checkpoint !== action.checkpoint || !canAssessRecruitmentCandidate(actor, request, candidate)) return 'This candidate is awaiting a different assessment.';
  if ((action.outcome !== 'Pass' && action.outcome !== 'Fail') || !isCalendarDate(action.date) || action.date < applicantEarliestDate(candidate, action.checkpoint)) {
    return 'Enter an outcome and an assessment date on or after the prior step.';
  }
  const interview = action.checkpoint !== 'medical';
  const score = interview ? interviewScore(action.score) : undefined;
  if (action.score !== undefined && score === undefined) return 'Enter an interview score from 0 to 100.';
  const appointment = interview ? candidate.appointments[action.checkpoint as InterviewRound] : undefined;
  const canManage = canManageRecruitmentCandidates(actor, request);
  const selectedReviewer = canManage ? directory.find(person => person.id === action.reviewerId) : undefined;
  const reviewer = interview ? selectedReviewer?.name ?? appointment?.interviewer.name : actorName(actor);
  if (!reviewer) return 'Select the interviewer before recording the outcome.';
  if (appointment && action.date < appointment.date) return 'The assessment date cannot precede the scheduled interview.';
  const assessment = { date: action.date, outcome: action.outcome, reviewer, note: clean(action.note, 1000), score };
  return { ...data, candidates: data.candidates.map(item => item.id === candidate.id
    ? { ...item, assessments: { ...item.assessments, [action.checkpoint]: assessment } } : item) };
}

export function recruitmentOpenVacancies(data: RecruitmentData, request: StaffRequisition) {
  const filled = request.filledVacancies ?? data.candidates.filter(candidate => candidate.requisitionId === request.id && candidate.employeeId).length;
  return Math.max(0, request.vacancies - filled);
}

export function recruitmentHireChoices(data: RecruitmentData) {
  return data.candidates.flatMap(candidate => {
    const request = data.requisitions.find(item => item.id === candidate.requisitionId);
    const medicalPassedOn = candidate.assessments.medical?.date;
    if (!request || request.status !== 'Approved' || !medicalPassedOn || getCandidateStage(candidate) !== 'Ready to hire' || !recruitmentOpenVacancies(data, request)) return [];
    return [{ id: candidate.id, name: candidate.name, email: candidate.email, phone: candidate.phone, gender: candidate.gender, nrcNumber: candidate.nrcNumber,
      expectedSalary: candidate.expectedSalary, department: request.department, team: request.team, position: request.position,
      medicalPassedOn, startDate: request.startDate }];
  });
}

export function completeRecruitmentHire(data: RecruitmentData, candidateId: string, employeeId: string): RecruitmentData | string {
  if (!employeeId || data.candidates.some(item => item.employeeId === employeeId) || !recruitmentHireChoices(data).some(item => item.id === candidateId)) {
    return 'The candidate is no longer available to hire for this requisition.';
  }
  return { ...data, candidates: data.candidates.map(item => item.id === candidateId ? { ...item, employeeId } : item) };
}

export function calculateRecruitmentMovement(employees: readonly Employee[], from: string, to: string) {
  const dated = employees.filter(item => isCalendarDate(item.joined));
  const opening = dated.filter(item => item.joined < from && (!item.employmentEndedOn || item.employmentEndedOn >= from)).length;
  const hired = dated.filter(item => item.joined >= from && item.joined <= to);
  const departures = dated.filter(item => isCalendarDate(item.employmentEndedOn) && item.employmentEndedOn >= from && item.employmentEndedOn <= to);
  return {
    opening, hired, departures, ending: opening + hired.length - departures.length,
    growth: opening ? hired.length / opening : null, turnover: opening ? departures.length / opening : null,
  };
}

// The recruitment material includes employee examples. These examples use fictional applicant records and demo staff IDs.
const hrOfficer = { id: 'EMP-0102', name: 'Sarah Chen' };
const adminOfficer = { id: 'EMP-0183', name: 'Maya Wilson' };
const financeOfficer = { id: 'EMP-0115', name: 'Daniel Lee' };
const sampleApproval: RequisitionReview[] = [
  { stage: 'Department', decision: 'Approved', reviewedBy: adminOfficer.name, date: '2026-11-04', note: '' },
  { stage: 'HR', decision: 'Approved', reviewedBy: hrOfficer.name, date: '2026-11-05', note: '' },
];
const sampleRequest: StaffRequisition = {
  id: 'REQ-0001', position: 'Office Support Assistant', department: 'Admin Team', team: 'Office Operations Team',
  requestDate: '2026-11-02', startDate: '2026-12-07', vacancies: 2, positionType: 'New position', gender: '', budgetedSalary: 650_000,
  reason: 'Support reception and records coordination as demand increases.', education: 'Diploma or equivalent', additionalRequirements: '',
  experience: 'One year in office administration', duties: 'Maintain registers, coordinate visitor appointments and help prepare onboarding packs.',
  supervision: 'No supervisory responsibility', skills: { communication: 'Good' }, abilities: ['Maintain confidentiality'],
  departmentOfficerId: adminOfficer.id, hrOfficerId: hrOfficer.id, status: 'Approved', requester: { id: 'EMP-0285', name: 'Olivia Tan' },
  departmentOfficer: adminOfficer, hrOfficer, reviews: sampleApproval,
};
const sampleCandidate: RecruitmentCandidate = {
  id: 'CAN-0001', requisitionId: sampleRequest.id, name: 'Avery Brooks', email: 'avery.brooks@example.test', phone: '',
  source: 'Job board', appliedOn: '2026-11-08', notes: 'Background in office coordination.', expectedSalary: 600_000,
  attachments: [], appointments: {}, assessments: {},
};
const sampleFirst: Assessment = { date: '2026-11-11', outcome: 'Pass', reviewer: adminOfficer.name, note: 'Handled the records exercise accurately.', score: 88 };
const demoOnboardingRequest: StaffRequisition = {
  ...sampleRequest, id: 'REQ-DEMO-ONBOARDING', position: 'Service Desk Assistant', vacancies: 2,
  requestDate: '2026-11-03', startDate: '2026-12-14', filledVacancies: 0,
  reason: 'Increase coverage at the staff service desk.',
  duties: 'Log service requests and prepare the weekly handover.',
};
const demoOnboardingCandidates: RecruitmentCandidate[] = [
  {
    ...sampleCandidate, id: 'CAN-DEMO-READY', requisitionId: demoOnboardingRequest.id,
    name: 'Noah Reed', email: 'noah.reed@example.test', phone: '+95 9 000 000 016', gender: 'Male',
    notes: 'Available for the December intake.', expectedSalary: 625_000, offeredOn: '2026-11-17',
    appointments: {
      first: { date: '2026-11-10', time: '10:00', interviewer: adminOfficer },
      second: { date: '2026-11-13', time: '13:30', interviewer: hrOfficer },
    },
    assessments: {
      first: { ...sampleFirst, date: '2026-11-10', score: 87 },
      second: { date: '2026-11-13', outcome: 'Pass', reviewer: hrOfficer.name, note: 'Explained how to prioritize service requests.', score: 91 },
      medical: { date: '2026-11-16', outcome: 'Pass', reviewer: hrOfficer.name, note: 'Cleared for onboarding.' },
    },
  },
  {
    ...sampleCandidate, id: 'CAN-DEMO-SECOND', requisitionId: demoOnboardingRequest.id,
    name: 'Leila Stone', email: 'leila.stone@example.test', phone: '+95 9 000 000 017', gender: 'Female',
    appliedOn: '2026-11-09', notes: 'Customer service and scheduling experience.', expectedSalary: 610_000,
    appointments: {
      first: { date: '2026-11-11', time: '11:00', interviewer: adminOfficer },
      second: { date: '2026-11-18', time: '14:00', interviewer: hrOfficer },
    },
    assessments: { first: { ...sampleFirst, score: 83, note: 'Completed the handover exercise.' } },
  },
];

export const initialRecruitmentData: RecruitmentData = {
  requisitions: [sampleRequest, {
    ...sampleRequest, id: 'REQ-0002', position: 'Finance Assistant', department: 'Finance & Account Dept', team: 'Accounts', requestDate: '2026-11-13',
    startDate: '2026-12-21', vacancies: 1, budgetedSalary: 800_000, reason: 'Support account reconciliation and month-end reporting.', education: 'Diploma in finance or related field',
    experience: 'Experience with reconciliations', duties: 'Prepare reconciliations and coordinate monthly reports.', status: 'Department review',
    departmentOfficerId: financeOfficer.id, departmentOfficer: financeOfficer, requester: { id: 'EMP-0291', name: 'Nathan Reed' }, reviews: [],
  }],
  candidates: [{ ...sampleCandidate, phone: '+95 9 000 000 001', gender: 'Female' }, {
    ...sampleCandidate, id: 'CAN-0002', name: 'Morgan Price', email: 'morgan.price@example.test', phone: '+95 9 000 000 002',
    source: 'Employee referral', notes: 'Experience coordinating office supplies.',
    appointments: { first: { date: '2026-11-11', time: '09:00', interviewer: adminOfficer } },
    assessments: { first: sampleFirst },
  }, {
    ...sampleCandidate, id: 'CAN-0003', name: 'Jamie Park', email: 'jamie.park@example.test', phone: '+95 9 000 000 003',
    source: 'Direct application', notes: 'Previously supported front desk operations.',
    appointments: {
      first: { date: '2026-11-11', time: '10:00', interviewer: adminOfficer },
      second: { date: '2026-11-14', time: '10:30', interviewer: hrOfficer },
    },
    assessments: { first: sampleFirst, second: { date: '2026-11-14', outcome: 'Pass', reviewer: hrOfficer.name, note: 'Recommended by the department head.', score: 92 } },
  }],
};

export function withRecruitmentDemoSamples(data: RecruitmentData): RecruitmentData {
  if (data.requisitions.some(request => request.id === demoOnboardingRequest.id)) return data;
  return {
    requisitions: [...data.requisitions, demoOnboardingRequest],
    candidates: [...data.candidates, ...demoOnboardingCandidates.filter(sample => !data.candidates.some(candidate => candidate.id === sample.id))],
  };
}

export function withRecruitmentPresentationSamples(data: RecruitmentData): RecruitmentData {
  const samples = new Map([...initialRecruitmentData.candidates, ...demoOnboardingCandidates].map((candidate, index) => [
    candidate.id, { ...candidate, reference: `DEMO-CAN-${String(index + 1).padStart(3, '0')}` },
  ]));
  return { ...data, candidates: data.candidates.map(candidate => {
    const sample = samples.get(candidate.id);
    if (!sample || candidate.name !== sample.name) return candidate;
    const offeredOn = candidate.offeredOn ?? (candidate.assessments.medical?.outcome === 'Pass' && sample.offeredOn
      && candidate.assessments.medical.date <= sample.offeredOn ? sample.offeredOn : undefined);
    return { ...candidate, phone: candidate.phone || sample.phone, nrcNumber: candidate.nrcNumber || sample.reference, offeredOn };
  }) };
}
