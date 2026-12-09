import { lazy, Suspense, useState, type ReactNode } from 'react';
import { Badge } from '../components/ui';
import { Button } from '../components/ui/button';
import {
  DEMO_DATE, employeeBankAccount, employeeOptionName, employeeOvertimeRate, employeeShiftForDate, employeeShiftWeek, employeeTaxDetails,
  formatDate, formatShiftHours, isEmployeeOperator, money, statusTone,
  type Employee, type EmployeeOption, type EmployeeProfilePatch, type EmployeeTaxDetails,
} from '../data';
import { employeeCodeKey, type EmployeeCodeRecords } from '../employeeCodeSetup';
import { useStore } from '../store';
import { employmentStatuses, getEmploymentStatus, type EmploymentStatus } from '../leavePolicy';
import { defaultPayrollPayType } from '../payrollProcess';
import { InlineEmployeeProfileForm, ProfileActions, ProfileEditor, ProfileFields, ProfileRemoveDialog, type ProfileFormField } from './EmployeeProfileEditor';
import { useEmployeeProfileDraft } from './EmployeeProfileDraft';
import { employeeCatalogChoices } from './EmployeeCatalogField';
import { EmployeeAssetRecords, EmployeeEducationRecords, EmployeeFamilyRecords } from './EmployeeProfileLists';
import { EmployeeTaxStatusDetails } from './EmployeeProfileChanges';
import { EmployeeContractSummary } from './EmployeeContractSummary';
import { EmployeeWorkExperience } from './EmployeeStaffOperations';
import { EmployeeTaxPayroll, fixedPayrollPayBasis } from './EmployeeTaxPayroll';
import { WeeklyShiftSummary } from './WeeklyShiftSchedule';

const StaffInformationProfile = lazy(() => import('./StaffInformationProfile'));

export type EmployeeProfileTab = 'personal' | 'family' | 'job' | 'work-experience' | 'education' | 'tax' | 'bank' | 'assets' | 'shift';

const fullDate: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' };
const notRecorded = 'Not recorded';

const personalLabels = {
  name: 'အမည်', id: 'ဝန်ထမ်းအမှတ်', email: 'အလုပ်အီးမေးလ်', phone: 'ဖုန်းနံပါတ်',
  dateOfBirth: 'မွေးသက္ကရာဇ်', gender: 'လိင်', race: 'လူမျိုး', religion: 'ကိုးကွယ်သည့်ဘာသာ',
  maritalStatus: 'အိမ်ထောင်ရေးအခြေအနေ', nrcNumber: 'နိုင်ငံသားစိစစ်ရေးကတ်ပြားအမှတ်',
  nationality: 'နိုင်ငံသားဖြစ်မှု', cardType: 'ကတ်အမျိုးအစား',
};
const personalNotRecorded = 'မဖြည့်ရသေးပါ';
const genderLabels: Record<string, string> = {
  Female: 'မ', Male: 'ကျား', 'Non-binary': 'ကျား/မ သတ်မှတ်ချက်ပြင်ပ', Other: 'အခြား', 'Prefer not to say': 'မဖော်ပြလိုပါ',
};
const maritalStatusLabels: Record<string, string> = {
  Single: 'အိမ်ထောင်မရှိ', Married: 'အိမ်ထောင်ရှိ', Separated: 'ခွဲနေ', Divorced: 'ကွာရှင်းပြီး',
  Widowed: 'မုဆိုးဖို / မုဆိုးမ', 'Prefer not to say': 'မဖော်ပြလိုပါ',
};

function translatedChoices(labels: Record<string, string>) {
  return Object.entries(labels).map(([value, label]) => ({ value, label }));
}

function catalogChoices(items: readonly EmployeeOption[]) {
  return items.map(item => ({ value: item.id, label: item.name }));
}

function personalFields(races: readonly EmployeeOption[], religions: readonly EmployeeOption[], catalogs: EmployeeCodeRecords): ProfileFormField[] {
  return [
    { name: 'name', label: personalLabels.name, required: true, maxLength: 100 },
    { name: 'email', label: personalLabels.email, type: 'email', required: true, maxLength: 150 },
    { name: 'phone', label: personalLabels.phone, type: 'tel', maxLength: 40 },
    { name: 'dateOfBirth', label: personalLabels.dateOfBirth, type: 'date' },
    { name: 'gender', label: personalLabels.gender, options: translatedChoices(genderLabels), searchable: true },
    { name: 'race', label: personalLabels.race, options: employeeCatalogChoices(races), searchable: true },
    { name: 'religion', label: personalLabels.religion, options: employeeCatalogChoices(religions), searchable: true },
    { name: 'nationalityId', label: personalLabels.nationality, options: employeeCatalogChoices(catalogs.nationality), searchable: true },
    { name: 'maritalStatus', label: personalLabels.maritalStatus, options: translatedChoices(maritalStatusLabels), searchable: true },
    { name: 'cardTypeId', label: personalLabels.cardType, options: employeeCatalogChoices(catalogs['card-type']), searchable: true },
    { name: 'nrcNumber', label: personalLabels.nrcNumber, maxLength: 80 },
  ];
}

const payFields: ProfileFormField[] = [
  { name: 'salary', label: 'Basic salary (MMK)', type: 'number', min: 0, max: 1000000000, step: 1, required: true },
  { name: 'allowance', label: 'Monthly allowance (MMK)', type: 'number', min: 0, max: 1000000000, step: 1, required: true },
  { name: 'deduction', label: 'Monthly deduction (MMK)', type: 'number', min: 0, max: 1000000000, step: 1, required: true },
];

const spouseInsuranceLabels: Record<EmployeeTaxDetails['spouseInsurance'], string> = {
  '': notRecorded,
  'employee-and-spouse': 'Employee + spouse',
  'employee-only': 'Employee only',
};
const taxFields: ProfileFormField[] = [
  { name: 'taxpayerId', label: 'Taxpayer identification number', maxLength: 80 },
  { name: 'spouseInsurance', label: 'Spouse insurance', options: Object.entries(spouseInsuranceLabels).map(([value, label]) => ({ value, label })) },
];
const ssbFields: ProfileFormField[] = [
  { name: 'ssbStatus', label: 'SSB Status', type: 'checkbox' },
  { name: 'ssbNumber', label: 'SSB No', maxLength: 50 },
];

function changedProfileFields(patch: EmployeeProfilePatch, changed?: ReadonlySet<string>): EmployeeProfilePatch {
  return changed ? Object.fromEntries(Object.entries(patch).filter(([field]) => changed.has(field))) : patch;
}

export function EmployeeProfileTabContent({ employee, tab, actionHost, onOpenPayroll }: {
  employee: Employee; tab: EmployeeProfileTab; actionHost: HTMLElement | null; onOpenPayroll: () => void;
}) {
  const { departments, employeeClassTypes, employeeRaces, employeeReligions, employeeCodeRecords, attendanceShifts, staffInformationPreset, recruitment,
    updateEmployeeProfile, toast, isWorkspaceAdmin, currentUser, canViewStaffSalary, payrollPayTypes } = useStore();
  const ownProfile = !isWorkspaceAdmin && currentUser?.employeeId === employee.id;
  const draft = useEmployeeProfileDraft();

  function save(changes: EmployeeProfilePatch, message: string) {
    const result = updateEmployeeProfile(employee.id, changes);
    if (!result && !draft) toast(message);
    return result;
  }

  switch (tab) {
    case 'personal':
      if (staffInformationPreset) {
        return <Suspense fallback={<p className="text-sm text-ink/70" role="status">ကိုယ်ရေးအချက်အလက်များ ဖွင့်နေသည်…</p>}>
          <StaffInformationProfile key={`${employee.id}:${staffInformationPreset}`}
            employee={employee} preset={staffInformationPreset} actionHost={ownProfile ? null : actionHost} inline={!!draft && !ownProfile} />
        </Suspense>;
      }
      return <EditableProfileSection tab="personal" draftEnabled={!ownProfile} actionHost={ownProfile ? null : actionHost} label="personal details" employeeName={employee.name}
        fields={personalFields(employeeRaces, employeeReligions, employeeCodeRecords).filter(field => !draft || ownProfile || field.name !== 'phone')}
        initialPhoto={employee.photo ?? ''}
        values={{
          name: employee.name, email: employee.email, phone: employee.phone ?? '', dateOfBirth: employee.dateOfBirth ?? '',
          gender: employee.gender ?? '', race: employee.race ?? '', religion: employee.religion ?? '',
          maritalStatus: employee.maritalStatus ?? '', nrcNumber: employee.nrcNumber ?? '',
          nationalityId: employee.nationalityId ?? '', cardTypeId: employee.cardTypeId ?? '',
        }}
        onSave={({ name, email, phone, dateOfBirth, gender, race, religion, nationalityId, maritalStatus, cardTypeId, nrcNumber, photo }, changed) => save(changedProfileFields({
          name, email: email.toLowerCase(), phone, dateOfBirth, gender, race, religion, nationalityId, maritalStatus, cardTypeId, nrcNumber, photo,
        }, changed), 'Personal details saved.')}>
        <ProfileFields fields={{
          [personalLabels.name]: employee.name,
          [personalLabels.id]: employee.staffNo || employee.id,
          [personalLabels.email]: employee.email,
          [personalLabels.phone]: employee.phone || personalNotRecorded,
          [personalLabels.dateOfBirth]: employee.dateOfBirth ? formatDate(employee.dateOfBirth, fullDate) : personalNotRecorded,
          [personalLabels.gender]: employee.gender ? genderLabels[employee.gender] ?? employee.gender : personalNotRecorded,
          [personalLabels.race]: employee.race ? employeeOptionName(employee.race, employeeRaces) : personalNotRecorded,
          [personalLabels.religion]: employee.religion ? employeeOptionName(employee.religion, employeeReligions) : personalNotRecorded,
          [personalLabels.nationality]: employeeCodeRecords.nationality.find(item => item.id === employee.nationalityId)?.name ?? personalNotRecorded,
          [personalLabels.maritalStatus]: employee.maritalStatus
            ? maritalStatusLabels[employee.maritalStatus] ?? employee.maritalStatus : personalNotRecorded,
          [personalLabels.cardType]: employeeCodeRecords['card-type'].find(item => item.id === employee.cardTypeId)?.name ?? personalNotRecorded,
          [personalLabels.nrcNumber]: employee.nrcNumber || personalNotRecorded,
        }} />
      </EditableProfileSection>;
    case 'family':
      return <EmployeeFamilyRecords employee={employee} actionHost={actionHost} />;
    case 'job': {
      const overtimeRate = employeeOvertimeRate(employee, employeeClassTypes);
      const payType = payrollPayTypes.find(item => item.id === employee.payTypeId) ?? defaultPayrollPayType;
      const medicalDate = recruitment.candidates.find(candidate => candidate.employeeId === employee.id)?.assessments.medical?.date;
      const jobFields: ProfileFormField[] = [
        ...(isWorkspaceAdmin ? [
          { name: 'role', label: 'Position', required: true, maxLength: 100 },
          { name: 'positionCodeId', label: 'Position code', searchable: true, options: [
            { value: '', label: 'Use the position name above' }, ...employeeCodeRecords.position.map(item => ({ value: item.id, label: `${item.name} · ${item.code}` })),
          ] },
          { name: 'gradeCodeId', label: 'Grade', searchable: true, options: [
            { value: '', label: 'No grade' }, ...catalogChoices(employeeCodeRecords.grade),
          ] },
          { name: 'department', label: 'Department', required: true, searchable: true, options: departments.map(value => ({ value, label: value })) },
        ] : []),
        { name: 'classType', label: 'Employee class', required: true, options: catalogChoices(employeeClassTypes) },
        { name: 'employmentStatus', label: 'Employment status', required: true, searchable: true,
          options: employmentStatuses.map(value => ({ value, label: value })) },
        { name: 'joined', label: 'Joining date', type: 'date', required: true, min: medicalDate,
          max: medicalDate ? undefined : employee.joined > DEMO_DATE ? employee.joined : DEMO_DATE },
        ...(canViewStaffSalary ? [
          { name: 'payTypeId', label: 'Pay Type', required: true, searchable: true, options: catalogChoices(payrollPayTypes) },
          ...payFields,
        ] : []),
        { name: 'isHod', label: 'Is HOD', type: 'checkbox' },
        { name: 'isOperator', label: 'Operator', type: 'checkbox' },
        { name: 'excludeFromPayroll', label: 'Not include payroll', type: 'checkbox' },
      ];
      const related = <>
        {canViewStaffSalary && <EmployeeTravelAllowance employee={employee} onManage={onOpenPayroll} />}
        <EmployeeContractSummary employeeId={employee.id} />
      </>;
      return <EditableProfileSection tab="job" actionHost={actionHost} label="job information" employeeName={employee.name} fields={jobFields}
        values={{
          role: employee.role, positionCodeId: employee.positionCodeId ?? '', gradeCodeId: employee.gradeCodeId ?? '',
          department: employee.department, classType: employee.classType, joined: employee.joined,
          employmentStatus: getEmploymentStatus(employee),
          ...(canViewStaffSalary ? { payTypeId: payType.id, salary: String(employee.salary), allowance: String(employee.allowance), deduction: String(employee.deduction) } : {}),
          isHod: employee.isHod ? 'on' : '', isOperator: isEmployeeOperator(employee) ? 'on' : '',
          excludeFromPayroll: employee.excludeFromPayroll ? 'on' : '',
        }}
        onSave={({ role, positionCodeId, gradeCodeId, department, classType, employmentStatus, joined, payTypeId, salary, allowance, deduction, isHod, isOperator, excludeFromPayroll }, changed) => {
          const position = employeeCodeRecords.position.find(item => item.id === positionCodeId)?.name ?? role;
          const patch = changedProfileFields({
            ...(isWorkspaceAdmin ? { role: position, positionCodeId, gradeCodeId, department } : {}),
            classType, joined, employmentStatus: employmentStatus as EmploymentStatus,
            ...(canViewStaffSalary ? { payTypeId, salary: Number(salary), allowance: Number(allowance), deduction: Number(deduction) } : {}),
            isHod: isHod === 'on', isOperator: isOperator === 'on', excludeFromPayroll: excludeFromPayroll === 'on',
          }, changed);
          if (isWorkspaceAdmin && changed?.has('positionCodeId')) patch.role = position;
          return save(patch, 'Job information saved.');
        }} draftDetails={<>
          <ProfileFields fields={{
            ...(!isWorkspaceAdmin ? {
              Position: employee.role,
              Grade: employee.gradeCodeId ? employeeOptionName(employee.gradeCodeId, employeeCodeRecords.grade) : notRecorded,
              Department: employee.department,
            } : {}),
            ...(employee.organizationAssignment?.team ? { Team: employee.organizationAssignment.team } : {}),
            ...(employee.organizationAssignment?.section ? { Section: employee.organizationAssignment.section } : {}),
            ...(employee.employmentEndedOn ? { 'Employment end date': formatDate(employee.employmentEndedOn, fullDate) } : {}),
            ...(canViewStaffSalary ? { 'Overtime rate': overtimeRate === null ? 'Not configured' : `MMK ${money(overtimeRate)}/hour` } : {}),
          }} />
          {!canViewStaffSalary && <p className="mt-2 text-sm text-ink/70">Salary information is hidden for this account.</p>}
          {related}
        </>}>
        <ProfileFields fields={{
          Position: employee.role,
          Grade: employee.gradeCodeId ? employeeOptionName(employee.gradeCodeId, employeeCodeRecords.grade) : notRecorded,
          Department: employee.department,
          ...(employee.organizationAssignment?.team ? { Team: employee.organizationAssignment.team } : {}),
          ...(employee.organizationAssignment?.section ? { Section: employee.organizationAssignment.section } : {}),
          'Employee class': employeeOptionName(employee.classType, employeeClassTypes),
          'Employment status': getEmploymentStatus(employee),
          'Joining date': formatDate(employee.joined, fullDate),
          ...(employee.employmentEndedOn ? { 'Employment end date': formatDate(employee.employmentEndedOn, fullDate) } : {}),
          'Is HOD': employee.isHod ? 'Yes' : 'No',
          Operator: isEmployeeOperator(employee) ? 'Yes' : 'No',
        }} />
        <h2 className="mt-6 text-base font-bold text-ink">Pay settings</h2>
        {!canViewStaffSalary && <p className="mt-2 text-sm text-ink/70">Salary information is hidden for this account.</p>}
        <ProfileFields fields={{
          ...(canViewStaffSalary ? {
            'Pay Type': payType.name,
            'Basic salary': `MMK ${money(employee.salary)}`,
            'Monthly allowance': `MMK ${money(employee.allowance)}`,
            'Monthly deduction': `MMK ${money(employee.deduction)}`,
            'Overtime rate': overtimeRate === null ? 'Not configured' : `MMK ${money(overtimeRate)}/hour`,
          } : {}),
          'Not include payroll': employee.excludeFromPayroll ? 'Yes' : 'No',
        }} />
        {related}
      </EditableProfileSection>;
    }
    case 'work-experience':
      return <EmployeeWorkExperience employee={employee} actionHost={actionHost} />;
    case 'education':
      return <EmployeeEducationRecords employee={employee} actionHost={actionHost} />;
    case 'tax': {
      const tax = employeeTaxDetails(employee);
      const hasSsb = canViewStaffSalary && Boolean(employee.ssbStatus || employee.ssbNumber);
      const related = <>
        <EmployeeTaxStatusDetails employee={employee} />
        {canViewStaffSalary && <EmployeeTaxPayroll employee={employee} />}
      </>;
      return <EditableProfileSection tab="tax" draftEnabled={!ownProfile} actionHost={ownProfile ? null : actionHost} label="tax information" compactLabel="tax" employeeName={employee.name}
        fields={canViewStaffSalary ? [...taxFields, ...ssbFields] : taxFields}
        hasRecord={!!tax || hasSsb} values={{
          taxpayerId: tax?.taxpayerId ?? '', spouseInsurance: tax?.spouseInsurance ?? '',
          ...(canViewStaffSalary ? { ssbStatus: employee.ssbStatus ? 'on' : '', ssbNumber: employee.ssbNumber ?? '' } : {}),
        }}
        onSave={({ taxpayerId, spouseInsurance, ssbStatus, ssbNumber }, changed) => {
          const taxDetails = taxpayerId || spouseInsurance
            ? { taxpayerId, spouseInsurance: spouseInsurance as EmployeeTaxDetails['spouseInsurance'] } : null;
          const enrollment = canViewStaffSalary ? { ssbStatus: ssbStatus === 'on', ssbNumber: ssbNumber.trim() } : {};
          if (!changed && !taxDetails && !hasSsb && !enrollment.ssbStatus && !enrollment.ssbNumber) {
            return 'Enter a taxpayer identification number, select spouse insurance coverage, or add SSB information.';
          }
          const taxPatch = !changed || changed.has('taxpayerId') || changed.has('spouseInsurance') ? { taxDetails } : {};
          return save({ ...taxPatch, ...changedProfileFields(enrollment, changed) }, 'Tax information saved.');
        }}
        onRemove={tax ? () => save({ taxDetails: null }, 'Tax information removed.') : undefined}
        draftDetails={<>
          <ProfileFields fields={{ 'Tax jurisdiction': 'Myanmar', 'Tax calculation': 'Not configured' }} />
          {related}
        </>}>
        <ProfileFields fields={{
          'Tax jurisdiction': 'Myanmar',
          'Taxpayer identification number': tax?.taxpayerId || notRecorded,
          'Spouse insurance': spouseInsuranceLabels[tax?.spouseInsurance ?? ''],
          'Tax calculation': 'Not configured',
          ...(canViewStaffSalary ? { 'SSB Status': employee.ssbStatus ? 'Yes' : 'No', 'SSB No': employee.ssbNumber || notRecorded } : {}),
        }} />
        {related}
      </EditableProfileSection>;
    }
    case 'bank':
      return <EmployeeBankProfile employee={employee} actionHost={actionHost} catalogs={employeeCodeRecords} save={save} />;
    case 'assets':
      return <EmployeeAssetRecords employee={employee} actionHost={actionHost} />;
    case 'shift': {
      const schedule = employeeShiftWeek(employee, attendanceShifts);
      const assignedShift = attendanceShifts.find(shift => shift.id === employeeShiftForDate(employee, DEMO_DATE, attendanceShifts));
      const savedScheduleValue = '__saved_weekly_schedule__';
      const namedShift = employeeOptionName(employee.shift, attendanceShifts);
      const shiftFields: ProfileFormField[] = [
        { name: 'shift', label: 'Assigned shift', options: [
          { value: '', label: 'No shift assigned' },
          ...(employee.shiftSchedule ? [{ value: savedScheduleValue, label: 'Saved weekly schedule' }] : []),
          ...catalogChoices(attendanceShifts),
        ] },
        { name: 'attendanceCardNumber', label: 'Attendance card no.', maxLength: 80 },
        { name: 'overtimeInformation', label: 'Overtime information', maxLength: 250 },
        { name: 'noFingerprint', label: 'No fingerprint (auto attendance)', type: 'checkbox' },
      ];
      const week = employee.shift && <div className="mt-4 space-y-2">
        <h2 className="text-sm font-semibold text-ink">Weekly schedule</h2>
        <WeeklyShiftSummary schedule={schedule} shifts={attendanceShifts} className="sm:grid-cols-7" />
      </div>;
      const attendance = <>
        <h2 className="mt-6 text-base font-bold text-ink">Attendance on {formatDate(DEMO_DATE, fullDate)}</h2>
        <ProfileFields fields={{
          Status: <Badge tone={statusTone(employee.status)}>{employee.status}</Badge>,
          'Check-in': employee.checkIn === '—' ? notRecorded : employee.checkIn,
          'Check-out': employee.checkOut === '—' ? notRecorded : employee.checkOut,
        }} />
      </>;
      return <EditableProfileSection tab="shift" actionHost={actionHost} label="shift" addVerb="Assign" employeeName={employee.name} fields={shiftFields}
        hasRecord={!!employee.shift} values={{
          shift: employee.shiftSchedule ? savedScheduleValue : employee.shift,
          attendanceCardNumber: employee.attendanceCardNumber ?? '', overtimeInformation: employee.overtimeInformation ?? '',
          noFingerprint: employee.noFingerprint ? 'on' : '',
        }}
        onSave={({ shift, attendanceCardNumber, overtimeInformation, noFingerprint }, changed) => save(changedProfileFields({
          ...(shift === savedScheduleValue ? {} : { shift }), attendanceCardNumber, overtimeInformation, noFingerprint: noFingerprint === 'on',
        }, changed), 'Shift and attendance settings saved.')}
        onRemove={() => save({ shift: '' }, 'Shift assignment removed.')}
        draftDetails={<>
          <ProfileFields fields={{ 'Fingerprint ID': employee.fingerprintId || notRecorded }} />
          {week}
          {attendance}
        </>}>
        {employee.shift ? <>
          <ProfileFields fields={{
            'Assigned shift': employee.shiftSchedule ? 'Saved weekly schedule' : `${namedShift} shift`,
            ...((employee.shiftSchedule || !assignedShift) ? { [`Shift on ${formatDate(DEMO_DATE)}`]: assignedShift ? `${assignedShift.name} shift` : 'Off' } : {}),
            ...(assignedShift ? { 'Scheduled hours': formatShiftHours(assignedShift) } : {}),
          }} />
          {week}
        </> : <p className="rounded-lg border border-dashed border-line bg-background p-5 text-sm text-ink/70">No shift assigned</p>}
        <ProfileFields fields={{
          'No fingerprint (auto attendance)': employee.noFingerprint ? 'Yes' : 'No',
          'Fingerprint ID': employee.fingerprintId || notRecorded,
          'Overtime information': employee.overtimeInformation || notRecorded,
          'Attendance card no.': employee.attendanceCardNumber || notRecorded,
        }} />
        {attendance}
      </EditableProfileSection>;
    }
  }
}

function EmployeeTravelAllowance({ employee, onManage }: { employee: Employee; onManage: () => void }) {
  const { payrollAllowanceTypes, canManageUsers, isPayrollEmployeeRestricted } = useStore();
  const allowanceTypes = new Map(payrollAllowanceTypes.map(type => [type.id, type]));
  const allowances = (employee.allowanceAssignments ?? []).filter(({ typeId }) => typeId === 'travel-allowance'
    || /^travel(?:ling|ing)? allowance$/i.test(allowanceTypes.get(typeId)?.name.trim() ?? ''));
  const canEdit = canManageUsers && !isPayrollEmployeeRestricted(employee);
  return <section className="mt-6 space-y-2" aria-label="Travel allowance">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-base font-bold text-ink">Travel allowance</h2>
      {canEdit && <Button type="button" size="sm" variant="outline" onClick={onManage}>Manage allowances</Button>}
    </div>
    {allowances.length ? allowances.map(assignment => {
      const type = allowanceTypes.get(assignment.typeId);
      const base = assignment.percentageOfBasicPay !== undefined || assignment.multiplyBasicPayWith !== undefined
        ? fixedPayrollPayBasis(assignment) : `MMK ${fixedPayrollPayBasis(assignment)}`;
      return <ProfileFields key={assignment.typeId} fields={{
        'Allowance type': type?.name ?? 'Travel Allowance',
        'Effective from': assignment.startDate ? formatDate(assignment.startDate, fullDate) : 'Immediately',
        'Amount or pay basis': type?.payMethod === 'Multiply By Attendance Day' ? `${base} per attendance day` : base,
        ...(assignment.additionalAmount ? { 'Additional amount': `MMK ${money(assignment.additionalAmount)}` } : {}),
        ...(assignment.changedAmount === undefined ? {} : {
          'Updated amount': `MMK ${money(assignment.changedAmount)}`,
          'Updated amount from': assignment.targetDate ? formatDate(assignment.targetDate, fullDate) : 'Immediately',
        }),
        ...(type?.includeInPayroll === false ? { Status: 'Excluded from payroll' } : {}),
      }} />;
    }) : <p className="text-sm text-ink/70">No travel allowance assigned.</p>}
  </section>;
}

function EmployeeBankProfile({ employee, actionHost, catalogs, save }: {
  employee: Employee;
  actionHost: HTMLElement | null;
  catalogs: EmployeeCodeRecords;
  save: (changes: EmployeeProfilePatch, message: string) => string | null;
}) {
  const draft = useEmployeeProfileDraft();
  const bank = employeeBankAccount(employee);
  const bankName = catalogs.bank.find(item => item.id === bank?.bankId)?.name ?? bank?.bankName ?? '';
  const [nameDraft, setNameDraft] = useState(bankName);
  const findBankId = (name: string) => catalogs.bank.find(item => employeeCodeKey(item.name) === employeeCodeKey(name))?.id;
  const bankId = findBankId(nameDraft);
  const branches = catalogs['bank-branches'].filter(item => !item.bankId || item.bankId === bankId);
  const branch = catalogs['bank-branches'].find(item => item.id === bank?.branchId);
  const accountType = catalogs['bank-account-type'].find(item => item.id === bank?.accountTypeId);
  const fields: ProfileFormField[] = [
    { name: 'bankName', label: 'Bank name', required: !draft, maxLength: 120, catalogText: true,
      options: catalogs.bank.map(item => ({ value: item.name, label: item.name })), onInputChange: setNameDraft },
    { name: 'accountReference', label: 'Account reference', required: !draft, maxLength: 100 },
    { name: 'branchId', label: 'Bank branch', searchable: true, optionScope: bankId,
      options: [{ value: '', label: 'No branch' }, ...employeeCatalogChoices(branches)] },
    { name: 'accountTypeId', label: 'Bank account type', searchable: true,
      options: [{ value: '', label: 'No account type' }, ...catalogs['bank-account-type'].map(item => ({ value: item.id, label: item.name }))] },
  ];

  return <EditableProfileSection tab="bank" actionHost={actionHost} label="bank account" compactLabel="bank" employeeName={employee.name} fields={fields}
    hasRecord={!!bank} onEditStart={() => setNameDraft(bankName)} values={{
      bankName, accountReference: bank?.accountReference ?? '', accountTypeId: accountType?.id ?? '',
      branchId: branches.find(item => item.id === branch?.id)?.id ?? '',
    }}
    onSave={({ bankName, accountReference, accountTypeId, branchId }) => {
      if (draft && bank && !bankName && !accountReference) return save({ bankAccount: null }, 'Bank account removed.');
      if (!bankName) return 'Enter the bank name.';
      if (!accountReference) return 'Enter the account reference.';
      return save({ bankAccount: {
        bankName, accountReference, bankId: findBankId(bankName), accountTypeId: accountTypeId || undefined, branchId: branchId || undefined,
      } }, 'Bank account saved.');
    }}
    onRemove={() => save({ bankAccount: null }, 'Bank account removed.')}>
    {bank ? <>
      <ProfileFields fields={{ 'Bank name': bankName, 'Account reference': bank.accountReference,
        'Bank branch': branch?.name ?? notRecorded, 'Bank account type': accountType?.name ?? notRecorded }} />
      {employee.bankAccount === undefined && <p className="mt-3 text-xs text-ink/70">Fictional account reference for the payroll demo.</p>}
    </> : <p className="rounded-lg border border-dashed border-line bg-background p-5 text-sm text-ink/70">No bank account recorded</p>}
  </EditableProfileSection>;
}

function EditableProfileSection({ tab, draftEnabled = true, actionHost, label, compactLabel = label, employeeName, fields, values, initialPhoto,
  hasRecord = true, addVerb = 'Add', onEditStart, onSave, onRemove, draftDetails, children }: {
  tab: EmployeeProfileTab;
  draftEnabled?: boolean;
  actionHost: HTMLElement | null;
  label: string;
  compactLabel?: string;
  employeeName: string;
  fields: readonly ProfileFormField[];
  values: Record<string, string>;
  initialPhoto?: string;
  hasRecord?: boolean;
  addVerb?: string;
  onEditStart?: () => void;
  onSave: (values: Record<string, string>, changed?: ReadonlySet<string>) => string | null;
  onRemove?: () => string | null;
  draftDetails?: ReactNode;
  children: ReactNode;
}) {
  const draft = useEmployeeProfileDraft();
  const { canManageUsers } = useStore();
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const editVerb = hasRecord ? 'Edit' : addVerb;
  const editLabel = `${editVerb} ${label}`;
  const removeLabel = `Remove ${label}`;

  if (draft && draftEnabled && canManageUsers) return <div className="space-y-4">
    <InlineEmployeeProfileForm tab={tab} fields={fields} values={values} initialPhoto={initialPhoto} onSave={onSave} />
    {draftDetails}
  </div>;

  return <>
    <ProfileActions host={actionHost}>
      {onRemove && hasRecord && <Button type="button" variant="outline" size="sm" className="border-red-200 bg-red-50 text-red-700 hover:bg-red-100 hover:text-red-800 focus-visible:ring-sidebar-ring" aria-label={removeLabel} onClick={() => setRemoving(true)}>
        <span className="sm:hidden">Remove {compactLabel}</span><span className="hidden sm:inline">{removeLabel}</span>
      </Button>}
      <Button type="button" size="sm" className="focus-visible:ring-sidebar-ring" aria-label={editLabel} onClick={() => { onEditStart?.(); setEditing(true); }}>
        <span className="sm:hidden">{editVerb} {compactLabel}</span><span className="hidden sm:inline">{editLabel}</span>
      </Button>
    </ProfileActions>
    {children}
    <ProfileEditor open={editing} onOpenChange={setEditing} title={editLabel} description={employeeName} fields={fields} values={values} initialPhoto={initialPhoto} saveLabel={`Save ${label}`} onSave={onSave} />
    {onRemove && <ProfileRemoveDialog open={removing} onOpenChange={setRemoving} title={removeLabel}
      description={`Remove the saved ${label} for ${employeeName}?`} removeLabel={removeLabel} onRemove={onRemove} />}
  </>;
}
