import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '../components/ui';
import { DatePicker } from '../components/ui/date-time-picker';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { DEMO_DATE, employmentStatuses, type EmploymentStatus } from '../data';
import { companyForDepartment } from '../organizationGroups';
import { recruitmentHireChoices } from '../recruitment';
import { useStore } from '../store';

type HireCandidate = ReturnType<typeof recruitmentHireChoices>[number];

type EntryProps = {
  initialCandidateId?: string;
  defaultDepartment: string;
  defaultClass?: string;
  lockDepartment?: boolean;
  onSaved: (email: string) => void;
  onCancel: () => void;
};

export function EmployeeEntryForm({ initialCandidateId, ...props }: EntryProps) {
  const { recruitment } = useStore();
  const candidates = recruitmentHireChoices(recruitment).filter(item => !props.lockDepartment || item.department === props.defaultDepartment);
  const [candidateId, setCandidateId] = useState(initialCandidateId ?? '');
  const id = useId();
  const candidate = candidates.find(item => item.id === candidateId);

  return <StaffEntry key={candidateId} {...props} candidateId={candidateId} candidate={candidate}>
    {candidates.length > 0 && <SearchableComboboxField id={`${id}-candidate`} label="Candidate no."
      value={candidateId} onValueChange={setCandidateId}
      options={[{ value: '', label: 'Enter details manually' },
        ...candidates.map(item => ({ value: item.id, label: `${item.id} · ${item.name}` }))]} />}
  </StaffEntry>;
}

function StaffEntry({ candidateId, candidate, defaultDepartment, defaultClass, lockDepartment, onSaved, onCancel, children }: Omit<EntryProps, 'initialCandidateId'> & {
  candidateId: string;
  candidate?: HireCandidate;
  children: ReactNode;
}) {
  const { organization, organizationGroups, employeeCodeRecords, employeeClassTypes, attendanceShifts, addEmployee } = useStore();
  const companies = organizationGroups.filter(item => item.kind === 'company');
  const initialDepartment = organization.find(item => item.name === (candidate?.department ?? defaultDepartment))
    ?? (lockDepartment ? undefined : organization[0]);
  const [companyId, setCompanyId] = useState(companyForDepartment(organizationGroups, initialDepartment)?.id ?? companies[0]?.id ?? '');
  const visibleDepartments = organization.filter(unit => !companyId || companyForDepartment(organizationGroups, unit)?.id === companyId);
  const [department, setDepartment] = useState(initialDepartment?.name ?? '');
  const departmentRecord = visibleDepartments.find(item => item.name === department);
  const [team, setTeam] = useState(departmentRecord?.teams?.find(item => item.name === candidate?.team)?.name ?? '');
  const [section, setSection] = useState('');
  const teamRecord = departmentRecord?.teams?.find(item => item.name === team);
  const positions = employeeCodeRecords.position.filter(item => !candidate || item.name === candidate.position);
  const [positionCodeId, setPositionCodeId] = useState(positions.find(item => candidate && item.name === candidate.position)?.id ?? '');
  const [role, setRole] = useState(candidate?.position ?? '');
  const [salary, setSalary] = useState(candidate?.expectedSalary?.toString() ?? '');
  const [error, setError] = useState('');
  const id = useId();
  const joiningDate = candidate ? (candidate.startDate >= candidate.medicalPassedOn ? candidate.startDate : candidate.medicalPassedOn) : DEMO_DATE;

  function changePosition(positionId: string) {
    setPositionCodeId(positionId);
    setError('');
    const position = positions.find(item => item.id === positionId);
    if (!position) return;
    setRole(candidate?.position ?? position.name);
    if (position.basicPay !== undefined) setSalary(String(Math.round(position.basicPay)));
  }

  function changeDepartment(value: string) {
    setDepartment(value);
    setTeam('');
    setSection('');
    setError('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const text = (field: string) => String(values.get(field) ?? '').trim();
    if (!departmentRecord) return setError('Choose a department in the selected company.');
    const email = text('email').toLowerCase();
    const failure = addEmployee({
      staffNo: text('staffNo') || undefined, name: text('name'), role: text('role'), email, department,
      positionCodeId: positionCodeId || undefined, gradeCodeId: text('grade') || undefined,
      ...(team ? { organizationAssignment: { department, team, section: section || undefined } } : {}),
      joined: text('joined'), shift: text('shift'), classType: text('classType'), employmentStatus: text('employmentStatus') as EmploymentStatus,
      salary: Number(text('salary')), allowance: Number(text('allowance')), deduction: Number(text('deduction')),
      status: 'Absent', checkIn: '—', checkOut: '—',
    }, candidateId || undefined);
    if (failure) return setError(failure);
    onSaved(email);
  }

  return <form onSubmit={submit} className="modal-form">
    {children}
    {error && <p className="rounded-lg bg-red-50 p-3 text-red-700" role="alert">{error}</p>}
    <div className="form-grid">
      <label className="field">Staff no.<input name="staffNo" className="input" maxLength={50} placeholder="Assigned automatically if blank" /></label>
      <label className="field">Full name<input name="name" className="input" required maxLength={100} placeholder="e.g. Jamie Rivera" defaultValue={candidate?.name} /></label>
      <label className="field">Email address<input name="email" type="email" className="input" required maxLength={150} placeholder="jamie@company.com" defaultValue={candidate?.email} /></label>
      {positions.length > 0 && <SearchableComboboxField id={`${id}-position`} label="Position code" value={positionCodeId} onValueChange={changePosition}
        options={[{ value: '', label: 'Enter the position manually' }, ...positions.map(item => ({ value: item.id, label: `${item.name} · ${item.code}` }))]} />}
      <label className="field">Position<input name="role" className="input" required maxLength={100} placeholder="e.g. HR Executive"
        value={role} readOnly={Boolean(positionCodeId)} onChange={event => setRole(event.target.value)} /></label>
      {employeeCodeRecords.grade.length > 0 && <SearchableComboboxField id={`${id}-grade`} label="Grade" name="grade" defaultValue=""
        options={[{ value: '', label: 'No grade' }, ...employeeCodeRecords.grade.map(item => ({ value: item.id, label: `${item.name} · ${item.code}` }))]} />}
      {companies.length > 1 && (lockDepartment
        ? <label className="field">Company<input className="input" value={companies.find(item => item.id === companyId)?.description ?? ''} readOnly /></label>
        : <SearchableComboboxField id={`${id}-company`} label="Company" value={companyId} required
          options={companies.map(item => ({ value: item.id, label: item.description }))} onValueChange={value => { setCompanyId(value); changeDepartment(''); }} />)}
      {lockDepartment
        ? <label className="field">Department<input className="input" value={department} readOnly /></label>
        : <SearchableComboboxField id={`${id}-department`} label="Department" required value={department}
          options={visibleDepartments.map(item => ({ value: item.name, label: item.name }))} onValueChange={changeDepartment} />}
      {Boolean(departmentRecord?.teams?.length) && <SearchableComboboxField id={`${id}-team`} label="Team" value={team}
        options={[{ value: '', label: 'No team' }, ...(departmentRecord?.teams ?? []).map(item => ({ value: item.name, label: item.name }))]}
        onValueChange={value => { setTeam(value); setSection(''); }} />}
      {Boolean(teamRecord?.sections?.length) && <SearchableComboboxField id={`${id}-section`} label="Section" value={section}
        options={[{ value: '', label: 'No section' }, ...(teamRecord?.sections ?? []).map(item => ({ value: item.name, label: item.name }))]} onValueChange={setSection} />}
      <DatePicker label="Joining date" name="joined" required min={candidate?.medicalPassedOn} max={candidate ? undefined : DEMO_DATE} defaultValue={joiningDate} />
      <SearchableComboboxField id={`${id}-status`} label="Employment status" name="employmentStatus" required defaultValue="Permanent"
        options={employmentStatuses.map(value => ({ value, label: value }))} />
      <SearchableComboboxField id={`${id}-class`} label="Employee class" name="classType" required
        defaultValue={defaultClass ?? employeeClassTypes[0]?.id}
        options={employeeClassTypes.map(item => ({ value: item.id, label: item.name }))} />
      <SearchableComboboxField id={`${id}-shift`} label="Shift" name="shift" defaultValue={attendanceShifts[0]?.id ?? ''}
        options={[{ value: '', label: 'Unassigned' }, ...attendanceShifts.map(item => ({ value: item.id, label: item.name }))]} />
      <label className="field">Basic salary (MMK)<input name="salary" type="number" min="0" max="1000000000" step="1" className="input" required
        placeholder="850000" value={salary} onChange={event => setSalary(event.target.value)} /></label>
      <label className="field">Monthly allowance (MMK)<input name="allowance" type="number" min="0" max="1000000000" step="1" className="input" required defaultValue="0" /></label>
      <label className="field">Monthly deduction (MMK)<input name="deduction" type="number" min="0" max="1000000000" step="1" className="input" required defaultValue="0" /></label>
    </div>
    <div className="modal-actions"><Button type="button" variant="outline" onClick={onCancel}>Cancel</Button><Button type="submit"><Plus size={16} />Add employee</Button></div>
  </form>;
}
