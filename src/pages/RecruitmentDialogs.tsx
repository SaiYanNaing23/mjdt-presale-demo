import { useId, useState, type ComponentProps, type FormEvent } from 'react';
import { ArrowUpRight, Download } from 'lucide-react';
import { downloadBlob } from '../lib/utils';
import { DEMO_DATE, formatDate, money } from '../data';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { DatePicker, TimePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { Badge, Modal } from '../components/ui';
import {
  canAssessRecruitmentCandidate, canManageRecruitmentCandidates, canReviewRequisition, candidateFileTypes, currentCandidateCheckpoint,
  getCandidateStage, maxCandidateFileSize, maxRecruitmentSalary, recruitmentAbilities, recruitmentDirectoryFor, recruitmentReviewers, recruitmentSources,
  requisitionTypes, skillLabels, supervisionLevels, type CandidateAttachment, type CandidateDraft, type RecruitmentAction,
  type RecruitmentActor, type RecruitmentCandidate, type RecruitmentDirectoryEntry, type RequisitionDraft, type StaffRequisition,
} from '../recruitment';

type LookupProps = ComponentProps<typeof SearchableComboboxField>;
type DialogProps = { close: () => void; save: (action: RecruitmentAction) => string | null };

export const shortRecruitmentDate = (date: string) => formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' });
export const recruitmentSalary = (salary: number | undefined) => salary === undefined ? 'Not provided' : `${money(salary)} MMK`;
export const labelOptions = (values: readonly string[]) => values.map(value => ({ value, label: value }));
const staffOptions = (values: readonly RecruitmentDirectoryEntry[]) => values.map(item => ({ value: item.id, label: `${item.name} · ${item.id}` }));
const withDate = (date: string) => date > DEMO_DATE ? date : DEMO_DATE;

export function RecruitmentLookup(props: Omit<LookupProps, 'id'>) {
  const id = useId();
  return <SearchableComboboxField {...props} id={id} />;
}

export function RecruitmentBadge({ status }: { status: string }) {
  const tone = status === 'Rejected' || status === 'Unsuccessful' ? 'red' : status === 'Approved' || status === 'Hired' || status === 'Ready to hire'
    ? 'green' : status === 'Department review' || status === 'HR review' ? 'orange' : 'purple';
  return <Badge tone={tone}>{status}</Badge>;
}

function Field({ label, ...props }: ComponentProps<typeof Input> & { label: string }) {
  return <label className="field min-w-0">{label}<Input {...props} /></label>;
}

function Note({ label, ...props }: ComponentProps<'textarea'> & { label: string }) {
  return <label className="field min-w-0">{label}<textarea rows={3} {...props} className="input w-full resize-y py-2" /></label>;
}

function FormActions({ error, close, submitLabel, busy = false }: { error: string; close: () => void; submitLabel: string; busy?: boolean }) {
  return <>
    {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
    <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
      <Button variant="outline" type="button" onClick={close}>Cancel</Button>
      <Button type="submit" disabled={busy}>{busy ? 'Saving…' : submitLabel}</Button>
    </div>
  </>;
}

export function RequisitionEditor({ actor, close, save }: DialogProps & { actor: RecruitmentActor }) {
  const [draft, setDraft] = useState<RequisitionDraft>({
    position: '', department: '', team: '', requestDate: DEMO_DATE, startDate: '', vacancies: 1, positionType: 'New position', gender: '',
    reason: '', education: '', additionalRequirements: '', experience: '', duties: '', supervision: '', skills: {}, abilities: [], departmentOfficerId: '', hrOfficerId: '',
  });
  const [error, setError] = useState('');
  const reviewers = recruitmentReviewers(actor, draft.department);
  const set = <K extends keyof RequisitionDraft>(key: K, value: RequisitionDraft[K]) => setDraft(item => ({ ...item, [key]: value }));

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = save({ type: 'create-requisition', draft });
    if (result) setError(result);
    else close();
  }

  return <Modal open onOpenChange={open => { if (!open) close(); }} title="New staff requisition"
    description="Plan for one month of lead time before the intended start date." className="sm:!max-w-3xl">
    <form onSubmit={submit} className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="mb-2.5 text-sm font-bold">Role and headcount</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Position title" value={draft.position} onChange={event => set('position', event.currentTarget.value)} required maxLength={100} />
          <RecruitmentLookup label="Department" options={labelOptions(actor.departments)} value={draft.department} required
            onValueChange={department => setDraft(item => ({ ...item, department, departmentOfficerId: '' }))} />
          <Field label="Team" value={draft.team} onChange={event => set('team', event.currentTarget.value)} maxLength={100} />
          <Field label="Number of vacancies" type="number" min={1} max={100} value={draft.vacancies || ''}
            onChange={event => set('vacancies', Number(event.currentTarget.value))} required />
          <DatePicker label="Request date" value={draft.requestDate} onValueChange={value => set('requestDate', value)} required />
          <DatePicker label="Intended start date" value={draft.startDate} min={draft.requestDate} onValueChange={value => set('startDate', value)} required />
          <RecruitmentLookup label="Position type" options={labelOptions(requisitionTypes)} value={draft.positionType} onValueChange={value => set('positionType', value)} required />
          <RecruitmentLookup label="Gender preference (optional)" options={labelOptions(['Any', 'Female', 'Male'])} value={draft.gender} onValueChange={value => set('gender', value)} />
          <Field label="Budgeted salary (MMK)" type="number" min={0} max={maxRecruitmentSalary} step={1} value={draft.budgetedSalary ?? ''}
            onChange={event => set('budgetedSalary', event.currentTarget.value ? event.currentTarget.valueAsNumber : undefined)} />
        </div>
        <Note label={draft.positionType === 'Replacement' ? 'Person leaving and reason' : 'Reason for request'} value={draft.reason}
          onChange={event => set('reason', event.currentTarget.value)} required maxLength={1000} />
      </fieldset>
      <fieldset className="space-y-3 border-t border-line pt-3">
        <legend className="pr-3 text-sm font-bold">Requirements</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Education" value={draft.education} onChange={event => set('education', event.currentTarget.value)} maxLength={500} />
          <Field label="Experience" value={draft.experience} onChange={event => set('experience', event.currentTarget.value)} maxLength={500} />
          <Note label="Main duties" value={draft.duties} onChange={event => set('duties', event.currentTarget.value)} maxLength={1500} />
          <Note label="Additional requirements" value={draft.additionalRequirements} onChange={event => set('additionalRequirements', event.currentTarget.value)} maxLength={1000} />
          <RecruitmentLookup label="Supervisory responsibility" options={labelOptions(supervisionLevels)} value={draft.supervision}
            onValueChange={value => set('supervision', value)} className="sm:col-span-2" />
        </div>
        <details className="rounded-lg border border-line px-3 py-2.5">
          <summary className="cursor-pointer font-semibold text-brand">Skills and abilities</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {(Object.keys(skillLabels) as (keyof typeof skillLabels)[]).map(key => <RecruitmentLookup key={key} label={skillLabels[key]}
              options={labelOptions(['Good', 'Excellent'])} value={draft.skills[key] ?? ''} onValueChange={value => {
                setDraft(item => ({ ...item, skills: { ...item.skills, [key]: value || undefined } }));
              }} />)}
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {recruitmentAbilities.map(ability => <label key={ability} className="flex items-center gap-2">
              <Checkbox checked={draft.abilities.includes(ability)} onCheckedChange={checked => {
                setDraft(item => ({ ...item, abilities: checked === true ? [...item.abilities, ability] : item.abilities.filter(value => value !== ability) }));
              }} />{ability}
            </label>)}
          </div>
        </details>
      </fieldset>
      <fieldset className="border-t border-line pt-3">
        <legend className="pr-3 text-sm font-bold">Reviewers</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <RecruitmentLookup label="Department officer" options={staffOptions(reviewers.departmentOfficers)} value={draft.departmentOfficerId}
            onValueChange={value => set('departmentOfficerId', value)} placeholder="Select department first" required />
          <RecruitmentLookup label="HR officer" options={staffOptions(reviewers.hrOfficers)} value={draft.hrOfficerId} onValueChange={value => set('hrOfficerId', value)} required />
        </div>
      </fieldset>
      <FormActions error={error} close={close} submitLabel="Submit requisition" />
    </form>
  </Modal>;
}

export function RequisitionDetails({ request, actor, close, save, createCandidate }: DialogProps & {
  request: StaffRequisition; actor: RecruitmentActor; createCandidate: () => void;
}) {
  const [decision, setDecision] = useState('Approve');
  const firstDate = request.reviews.at(-1)?.date ?? request.requestDate;
  const [date, setDate] = useState(withDate(firstDate));
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const canReview = canReviewRequisition(actor, request);
  const nextReviewer = request.status === 'Department review' ? request.departmentOfficer.name : request.status === 'HR review' ? request.hrOfficer.name : undefined;
  const recipients = [...new Set(nextReviewer ? [nextReviewer, request.requester.name] : [request.requester.name, request.departmentOfficer.name, request.hrOfficer.name])];
  const fields = [
    ['Department', request.department], ['Team', request.team], ['Position type', request.positionType], ['Gender preference', request.gender],
    ['Vacancies', request.vacancies], ['Budgeted salary', request.budgetedSalary === undefined ? '' : recruitmentSalary(request.budgetedSalary)],
    ['Request date', shortRecruitmentDate(request.requestDate)], ['Intended start', shortRecruitmentDate(request.startDate)],
    ['Requester', request.requester.name], ['Department officer', request.departmentOfficer.name], ['HR officer', request.hrOfficer.name],
  ];
  const notes = [['Reason', request.reason], ['Education', request.education], ['Experience', request.experience], ['Main duties', request.duties],
    ['Additional requirements', request.additionalRequirements], ['Supervisory responsibility', request.supervision],
    ...Object.entries(request.skills).map(([key, value]) => [skillLabels[key as keyof typeof skillLabels], value]),
    ['Abilities', request.abilities.join(' · ')]];

  function submit(event: FormEvent) {
    event.preventDefault();
    if (decision !== 'Approve' && decision !== 'Reject') return;
    const result = save({ type: 'review-requisition', requisitionId: request.id, decision: decision === 'Approve' ? 'Approved' : 'Rejected', date, note });
    if (result) setError(result);
    else close();
  }

  return <Modal open onOpenChange={open => { if (!open) close(); }} title={request.position} description={`${request.id} · Staff requisition`} className="sm:!max-w-2xl">
    <div className="space-y-4">
      <RecruitmentBadge status={request.status} />
      <dl className="grid grid-cols-2 gap-3 rounded-xl bg-background p-3 sm:grid-cols-3">
        {fields.filter(([, value]) => value !== '').map(([label, value]) => <div key={label} className="min-w-0">
          <dt className="text-xs text-ink/65">{label}</dt><dd className="break-words font-semibold">{value}</dd>
        </div>)}
      </dl>
      <dl className="grid gap-3 sm:grid-cols-2">
        {notes.filter(([, value]) => value).map(([label, value]) => <div key={label} className="min-w-0">
          <dt className="text-xs text-ink/65">{label}</dt><dd className="whitespace-pre-wrap break-words">{value}</dd>
        </div>)}
      </dl>
      {request.reviews.length > 0 && <section className="space-y-2 border-t border-line pt-3">
        <h3 className="text-sm font-bold">Review history</h3>
        {request.reviews.map(review => <div key={review.stage} className="rounded-lg border border-line p-3">
          <p className="flex flex-wrap items-center gap-2"><strong>{review.stage} · {review.reviewedBy}</strong><RecruitmentBadge status={review.decision} /></p>
          <p className="text-xs text-ink/65">{shortRecruitmentDate(review.date)}</p>
          {review.note && <p className="mt-1 break-words">{review.note}</p>}
        </div>)}
      </section>}
      <details className="rounded-lg border border-line px-3 py-2.5">
        <summary className="cursor-pointer font-semibold text-brand">Email draft</summary>
        <p className="mt-2 break-words">To {recipients.join(', ')}</p>
        <p className="break-words">{request.id} · {request.position} · {request.status}</p>
        <p className="mt-2">{nextReviewer ? `${nextReviewer} can review the requisition.` : `The requisition was ${request.status.toLowerCase()}.`}</p>
      </details>
      {canReview ? <form className="space-y-3 border-t border-line pt-4" onSubmit={submit}>
        <div className="grid gap-3 sm:grid-cols-2">
          <RecruitmentLookup label="Decision" options={labelOptions(['Approve', 'Reject'])} value={decision} onValueChange={setDecision} required />
          <DatePicker label="Review date" value={date} min={firstDate} onValueChange={setDate} required />
        </div>
        <Note label={decision === 'Reject' ? 'Rejection reason' : 'Review notes'} value={note} onChange={event => setNote(event.currentTarget.value)} required={decision === 'Reject'} maxLength={1000} />
        <FormActions error={error} close={close} submitLabel="Save decision" />
      </form> : request.status === 'Approved' && canManageRecruitmentCandidates(actor, request) &&
        <Button type="button" onClick={createCandidate}>Add candidate</Button>}
    </div>
  </Modal>;
}

async function readFile(file: File): Promise<CandidateAttachment> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let contents = '';
  for (let start = 0; start < bytes.length; start += 8192) contents += String.fromCharCode(...bytes.subarray(start, start + 8192));
  return { name: file.name, size: file.size, type: file.type, base64: btoa(contents) };
}

export function CandidateEditor({ requests, candidate, requisitionId, close, save }: DialogProps & {
  requests: readonly StaffRequisition[]; candidate?: RecruitmentCandidate; requisitionId?: string;
}) {
  const [draft, setDraft] = useState<CandidateDraft>(candidate ?? {
    requisitionId: requisitionId ?? '', name: '', email: '', phone: '', source: '',
    appliedOn: withDate(requests.find(item => item.id === requisitionId)?.reviews.at(-1)?.date ?? DEMO_DATE), notes: '', attachments: [],
  });
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = <K extends keyof CandidateDraft>(key: K, value: CandidateDraft[K]) => setDraft(item => ({ ...item, [key]: value }));
  const request = requests.find(item => item.id === draft.requisitionId);
  const approvalDate = request?.reviews.at(-1)?.date;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (draft.attachments.length + files.length > 2 || files.some(file => !candidateFileTypes.includes(file.type) || file.size > maxCandidateFileSize || file.size === 0)) {
      setError('Add up to two PDF, DOCX, PNG, or JPG files of 250 KB or less.');
      return;
    }
    setBusy(true);
    try {
      const next = { ...draft, attachments: [...draft.attachments, ...await Promise.all(files.map(readFile))] };
      const result = save(candidate ? { type: 'update-candidate', candidateId: candidate.id, draft: next } : { type: 'create-candidate', draft: next });
      if (result) setError(result);
      else close();
    } catch {
      setError('The attachment could not be read. Select the file again.');
    } finally {
      setBusy(false);
    }
  }

  return <Modal open onOpenChange={open => { if (!open && !busy) close(); }} title={candidate ? 'Edit candidate profile' : 'New candidate'}
    description="The candidate profile follows both interviews and the medical check." className="sm:!max-w-2xl">
    <form onSubmit={submit} className="space-y-4">
      {candidate ? <p className="font-semibold">{request?.position}</p> : <RecruitmentLookup label="Approved staff requisition" required
        options={requests.map(item => ({ value: item.id, label: `${item.position} · ${item.id}` }))} value={draft.requisitionId}
        onValueChange={requisitionId => {
          const approvedOn = requests.find(item => item.id === requisitionId)?.reviews.at(-1)?.date;
          setDraft(item => ({ ...item, requisitionId, appliedOn: approvedOn && item.appliedOn < approvedOn ? approvedOn : item.appliedOn }));
        }} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Candidate name" value={draft.name} onChange={event => set('name', event.currentTarget.value)} required maxLength={100} />
        <Field label="Email" type="email" value={draft.email} onChange={event => set('email', event.currentTarget.value)} required maxLength={150} />
        <Field label="Phone" type="tel" value={draft.phone} onChange={event => set('phone', event.currentTarget.value)} maxLength={40} />
        <Field label="NRC number" value={draft.nrcNumber ?? ''} onChange={event => set('nrcNumber', event.currentTarget.value)} maxLength={40} />
        <RecruitmentLookup label="Gender" options={[{ value: '', label: 'Unspecified' }, ...labelOptions(['Female', 'Male', 'Other'])]}
          value={draft.gender ?? ''} onValueChange={value => set('gender', value)} />
        <Field label="Expected salary (MMK)" type="number" min={0} max={maxRecruitmentSalary} step={1} value={draft.expectedSalary ?? ''}
          onChange={event => set('expectedSalary', event.currentTarget.value ? event.currentTarget.valueAsNumber : undefined)} />
        <RecruitmentLookup label="Candidate source" options={labelOptions(recruitmentSources)} value={draft.source} onValueChange={value => set('source', value)} required />
        <DatePicker label="Application date" value={draft.appliedOn} min={approvalDate} onValueChange={value => set('appliedOn', value)} required />
      </div>
      <Note label="Candidate notes" value={draft.notes} onChange={event => set('notes', event.currentTarget.value)} maxLength={1500} />
      <div className="space-y-2">
        <Field label="Attachments" type="file" multiple accept={candidateFileTypes.join(',')} onChange={event => setFiles(Array.from(event.currentTarget.files ?? []))} />
        <p className="text-xs text-ink/65">Up to two PDF, DOCX, PNG, or JPG files of 250 KB each. Files are saved in this browser.</p>
        {draft.attachments.map((attachment, index) => <div key={`${attachment.name}-${index}`} className="flex items-center justify-between gap-3 rounded-md border border-line px-3 py-2">
          <span className="min-w-0 break-all">{attachment.name}</span>
          <Button variant="ghost" size="sm" type="button" onClick={() => set('attachments', draft.attachments.filter((_, position) => position !== index))}>Remove</Button>
        </div>)}
      </div>
      <FormActions error={error} close={close} busy={busy} submitLabel="Save candidate" />
    </form>
  </Modal>;
}

export function CandidateDetails({ candidate, request, actor, canHire, close, edit }: {
  candidate: RecruitmentCandidate; request: StaffRequisition; actor: RecruitmentActor; canHire: boolean; close: () => void; edit: () => void;
}) {
  const stage = getCandidateStage(candidate);
  const editable = !candidate.employeeId && canManageRecruitmentCandidates(actor, request);
  return <Modal open onOpenChange={open => { if (!open) close(); }} title={candidate.name} description={`${candidate.id} · ${request.position}`}>
    <div className="space-y-4">
      <RecruitmentBadge status={stage} />
      <dl className="grid grid-cols-2 gap-3 rounded-xl bg-background p-3">
        {[
          ['Department', request.department], ['Source', candidate.source], ['Application date', shortRecruitmentDate(candidate.appliedOn)],
          ['Email', candidate.email], ['Phone', candidate.phone], ['Gender', candidate.gender], ['NRC number', candidate.nrcNumber],
          ['Expected salary', candidate.expectedSalary === undefined ? '' : recruitmentSalary(candidate.expectedSalary)], ['Employee ID', candidate.employeeId],
        ].filter(([, value]) => value).map(([label, value]) => <div key={label} className="min-w-0">
          <dt className="text-xs text-ink/65">{label}</dt><dd className="break-words font-semibold">{value}</dd>
        </div>)}
      </dl>
      {candidate.notes && <p className="whitespace-pre-wrap break-words">{candidate.notes}</p>}
      {candidate.attachments.length > 0 && <section className="space-y-2">
        <h3 className="text-sm font-bold">Attachments</h3>
        {candidate.attachments.map((file, index) => <Button variant="outline" size="sm" type="button" className="mr-2 max-w-full" key={`${file.name}-${index}`}
          onClick={() => downloadBlob(file.name, new Blob([Uint8Array.from(atob(file.base64), character => character.charCodeAt(0))], { type: file.type }))}>
          <Download aria-hidden size={14} /><span className="truncate">{file.name}</span>
        </Button>)}
      </section>}
      <section className="space-y-2 border-t border-line pt-3">
        <h3 className="text-sm font-bold">Assessment history</h3>
        {(['first', 'second', 'medical'] as const).map((step, index) => {
          const result = candidate.assessments[step];
          const appointment = step === 'medical' ? undefined : candidate.appointments[step];
          return <div key={step} className="rounded-lg border border-line p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">{['First interview', 'Second interview', 'Medical check'][index]}</p>
              {result ? <Badge tone={result.outcome === 'Pass' ? 'green' : 'red'}>{result.outcome}</Badge> : <span className="text-xs text-ink/65">{appointment ? 'Scheduled' : 'Pending'}</span>}
            </div>
            {result ? <><p className="text-xs text-ink/70">{shortRecruitmentDate(result.date)} · {result.reviewer}</p>
              {result.score !== undefined && <p className="mt-1 font-semibold">{result.score} / 100</p>}
              {result.note && <p className="mt-1 break-words">{result.note}</p>}</>
              : appointment && <p className="text-xs text-ink/70">{shortRecruitmentDate(appointment.date)} · {appointment.time} · {appointment.interviewer.name}</p>}
          </div>;
        })}
      </section>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
        {editable && <Button variant="outline" type="button" onClick={edit}>Edit profile</Button>}
        {canHire && <Button asChild><a href={`#/employees?candidate=${encodeURIComponent(candidate.id)}`}>Create employee <ArrowUpRight aria-hidden size={15} /></a></Button>}
      </div>
    </div>
  </Modal>;
}

export function CandidateStepDialog({ candidate, actor, request, schedule, close, save }: DialogProps & {
  candidate: RecruitmentCandidate; actor: RecruitmentActor; request: StaffRequisition; schedule: boolean;
}) {
  const checkpoint = currentCandidateCheckpoint(candidate);
  const appointment = checkpoint === 'first' || checkpoint === 'second' ? candidate.appointments[checkpoint] : undefined;
  const previousDate = (checkpoint === 'medical' ? candidate.assessments.second?.date : checkpoint === 'second' ? candidate.assessments.first?.date : undefined) ?? candidate.appliedOn;
  const minimumDate = !schedule && appointment?.date && appointment.date > previousDate ? appointment.date : previousDate;
  const [date, setDate] = useState(appointment?.date ?? withDate(previousDate));
  const [time, setTime] = useState(appointment?.time ?? '09:00');
  const [reviewerId, setReviewerId] = useState(appointment?.interviewer.id ?? '');
  const [outcome, setOutcome] = useState('Pass');
  const [score, setScore] = useState<number>();
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const manage = canManageRecruitmentCandidates(actor, request);
  const title = schedule ? 'Schedule interview' : checkpoint === 'medical' ? 'Record medical result' : 'Record interview outcome';

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!checkpoint || (schedule && checkpoint === 'medical') || (outcome !== 'Pass' && outcome !== 'Fail')) return;
    const result = save(schedule && checkpoint !== 'medical' ? { type: 'schedule-interview', candidateId: candidate.id, round: checkpoint, interviewerId: reviewerId, date, time }
      : { type: 'assess-candidate', candidateId: candidate.id, checkpoint, reviewerId, date, outcome, note, score });
    if (result) setError(result);
    else close();
  }

  if (!checkpoint || (schedule ? !manage : !canAssessRecruitmentCandidate(actor, request, candidate))) return null;
  return <Modal open onOpenChange={open => { if (!open) close(); }} title={title} description={`${candidate.name} · ${getCandidateStage(candidate)}`}>
    <form onSubmit={submit} className="space-y-4">
      {checkpoint !== 'medical' && manage && <RecruitmentLookup label="Interviewer" options={staffOptions(recruitmentDirectoryFor(actor))}
        value={reviewerId} onValueChange={setReviewerId} required />}
      {!manage && appointment && <p className="font-semibold">Interviewer · {appointment.interviewer.name}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <DatePicker label={schedule ? 'Interview date' : 'Assessment date'} value={date} min={minimumDate} onValueChange={setDate} required />
        {schedule ? <TimePicker label="Interview time" value={time} onChange={event => setTime(event.currentTarget.value)} required />
          : <RecruitmentLookup label="Outcome" options={labelOptions(['Pass', 'Fail'])} value={outcome} onValueChange={setOutcome} required />}
      </div>
      {!schedule && checkpoint !== 'medical' && <Field label="Score (out of 100)" type="number" min={0} max={100} step="any" required
        value={score ?? ''} onChange={event => setScore(event.currentTarget.value ? event.currentTarget.valueAsNumber : undefined)} />}
      {!schedule && <Note label="Assessment notes" value={note} onChange={event => setNote(event.currentTarget.value)} maxLength={1000} />}
      <FormActions error={error} close={close} submitLabel={schedule ? 'Save interview' : 'Save outcome'} />
    </form>
  </Modal>;
}
