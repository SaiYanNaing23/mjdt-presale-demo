import { initialEmployees, type Employee, type EmployeeFamilyMember, type LeaveRequest, type PayrollGroup } from './data';
import type { EmployeeProfileChangeRequest } from './employeeProfileChanges';
import { legacyPayrollDemoIdentity, payrollDemoEmployee } from './payrollDemo';
import { withEnglishEmployeeProfileSamples } from './peopleDemoSamples';
import type { PerformanceData } from './performance';
import type { RecruitmentData } from './recruitment';
import type { StaffMovement } from './staffMovement';

const legacyIdentities = new Map([
  ['EMP-0301', { name: 'Lin Wai', email: 'lin.wai@studio.demo' }],
  ['EMP-0302', { name: 'May Hnin', email: 'may.hnin@studio.demo' }],
  ['EMP-0206', { name: 'Thiri Aung', email: 'thiri.aung@studio.demo' }],
  ['EMP-0234', { name: 'Su Myat Noe', email: 'su.myat@studio.demo' }],
  ['EMP-0256', { name: 'Aung Khant', email: 'aung.khant@studio.demo' }],
  ['EMP-0279', { name: 'Min Htet', email: 'min.htet@studio.demo' }],
  ['EMP-0291', { name: 'Nay Lin', email: 'nay.lin@studio.demo' }],
  [payrollDemoEmployee.id, legacyPayrollDemoIdentity],
]);
const demoEmployees = new Map([...initialEmployees, payrollDemoEmployee].map(employee => [employee.id, employee]));
const legacySampleHandovers = new Map([
  ['LR-0103', 'EMP-0234'], ['LR-0105', 'EMP-0206'], ['LR-0106', 'EMP-0256'],
]);

type DemoEmployeeNameData = {
  employees: Employee[];
  employeeProfileChanges: EmployeeProfileChangeRequest[];
  leaves: LeaveRequest[];
  payrollGroups: PayrollGroup[];
  performance: PerformanceData;
  recruitment: RecruitmentData;
  staffMovements: StaffMovement[];
  demoEmployeeNamesVersion?: 1;
};

function renameDemoEmployee(employeeId: string, savedName: string) {
  const original = legacyIdentities.get(employeeId);
  return original?.name === savedName ? demoEmployees.get(employeeId)?.name ?? savedName : savedName;
}

function renameDemoRelative(employeeId: string, member: EmployeeFamilyMember) {
  const original = legacyIdentities.get(employeeId);
  const replacement = demoEmployees.get(employeeId);
  if (!original || !replacement || member.id !== `demo-family-${employeeId}`
    || member.name !== `Jamie ${original.name.split(' ').at(-1)}`) return member;
  return { ...member, name: `Jamie ${replacement.name.split(' ').at(-1)}` };
}

function renameRecruitmentEmployees(recruitment: RecruitmentData): RecruitmentData {
  const renameReference = ({ id, name }: { id: string; name: string }) => ({ id, name: renameDemoEmployee(id, name) });
  return {
    requisitions: recruitment.requisitions.map(request => ({
      ...request,
      requester: renameReference(request.requester),
      departmentOfficer: renameReference(request.departmentOfficer),
      hrOfficer: renameReference(request.hrOfficer),
      reviews: request.reviews.map(review => ({ ...review, reviewedBy: renameDemoEmployee(
        review.stage === 'Department' ? request.departmentOfficerId : request.hrOfficerId, review.reviewedBy,
      ) })),
    })),
    candidates: recruitment.candidates.map(candidate => {
      const appointments = { ...candidate.appointments };
      const assessments = { ...candidate.assessments };
      for (const round of ['first', 'second'] as const) {
        const appointment = appointments[round];
        if (!appointment) continue;
        appointments[round] = { ...appointment, interviewer: renameReference(appointment.interviewer) };
        const assessment = assessments[round];
        if (assessment) assessments[round] = { ...assessment, reviewer: renameDemoEmployee(appointment.interviewer.id, assessment.reviewer) };
      }
      return { ...candidate, appointments, assessments };
    }),
  };
}

export function withEnglishDemoEmployeeNames<T extends DemoEmployeeNameData>(data: T): T {
  if (data.demoEmployeeNamesVersion === 1) return data;
  const occupiedEmails = new Set(data.employees.map(employee => typeof employee.email === 'string' ? employee.email.toLowerCase() : ''));

  return withEnglishEmployeeProfileSamples({
    ...data,
    demoEmployeeNamesVersion: 1,
    employees: data.employees.map(employee => {
      const original = legacyIdentities.get(employee.id);
      const replacement = demoEmployees.get(employee.id);
      if (!original || !replacement || employee.name !== original.name) return employee;
      const email = employee.email === original.email && !occupiedEmails.has(replacement.email) ? replacement.email : employee.email;
      return { ...employee, name: replacement.name, email };
    }),
    leaves: data.leaves.map(leave => {
      const handoverId = leave.handoverId ?? legacySampleHandovers.get(leave.id);
      return handoverId && leave.handover ? { ...leave, handover: renameDemoEmployee(handoverId, leave.handover) } : leave;
    }),
    payrollGroups: data.payrollGroups.map(group => group?.status !== 'Draft' && Array.isArray(group?.rows)
      ? { ...group, rows: group.rows.map(row => row && typeof row.name === 'string'
        ? { ...row, name: renameDemoEmployee(row.employeeId, row.name) } : row) } : group),
    performance: { ...data.performance, appraisals: data.performance.appraisals.map(appraisal => ({
      ...appraisal, employeeName: renameDemoEmployee(appraisal.employeeId, appraisal.employeeName),
    })) },
    recruitment: renameRecruitmentEmployees(data.recruitment),
    staffMovements: data.staffMovements.map(movement => movement.employeeName
      ? { ...movement, employeeName: renameDemoEmployee(movement.employeeId, movement.employeeName) } : movement),
  }, renameDemoRelative);
}
