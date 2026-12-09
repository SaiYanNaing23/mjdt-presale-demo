import type { Employee } from './data';

export type AttendanceRequest = {
  id: string;
  employeeId: string;
  approverId: string;
  action: 'Check-in' | 'Check-out';
  date: string;
  time: string;
  shift: Employee['shift'];
  location: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  reason?: string;
  submittedById?: string;
  decisionNote?: string;
};

export type AttendanceRequestDraft = Pick<
  AttendanceRequest,
  'employeeId' | 'approverId' | 'action' | 'date' | 'time' | 'location' | 'reason'
>;

export const ATTENDANCE_REVIEWER_ID = 'EMP-0102';

export function canReviewAttendanceRequest(request: AttendanceRequest, reviewerId = ATTENDANCE_REVIEWER_ID) {
  return request.status === 'Pending' && request.approverId === reviewerId
    && request.employeeId !== reviewerId;
}

// Fictional Free check-in/out submissions, separate from day-end processing.
export const initialAttendanceRequests: AttendanceRequest[] = [
  { id: 'AR-0101', employeeId: 'EMP-0248', approverId: ATTENDANCE_REVIEWER_ID, action: 'Check-in', date: '2026-11-18', time: '08:52', shift: 'Day', location: 'Client office, Yangon', status: 'Pending' },
  { id: 'AR-0102', employeeId: 'EMP-0206', approverId: ATTENDANCE_REVIEWER_ID, action: 'Check-out', date: '2026-11-17', time: '18:06', shift: 'Day', location: 'Community center, Thanlyin', status: 'Pending' },
  { id: 'AR-0103', employeeId: 'EMP-0256', approverId: ATTENDANCE_REVIEWER_ID, action: 'Check-in', date: '2026-11-18', time: '08:49', shift: 'Day', location: 'Power station office, Thilawa', status: 'Pending' },
  { id: 'AR-0104', employeeId: 'EMP-0234', approverId: ATTENDANCE_REVIEWER_ID, action: 'Check-out', date: '2026-11-17', time: '16:02', shift: 'Early', location: 'Environmental monitoring site, Thilawa', status: 'Pending' },
  { id: 'AR-0105', employeeId: 'EMP-0183', approverId: ATTENDANCE_REVIEWER_ID, action: 'Check-in', date: '2026-11-17', time: '09:12', shift: 'Day', location: 'Project office, Yangon', status: 'Pending' },
  { id: 'AR-0106', employeeId: 'EMP-0291', approverId: ATTENDANCE_REVIEWER_ID, action: 'Check-out', date: '2026-11-16', time: '18:10', shift: 'Day', location: 'Bank office, Yangon', status: 'Pending' },
  { id: 'AR-0107', employeeId: 'EMP-0301', approverId: ATTENDANCE_REVIEWER_ID, action: 'Check-in', date: '2026-11-17', time: '06:53', shift: 'Early', location: 'Water treatment plant, Thilawa', status: 'Approved' },
  { id: 'AR-0108', employeeId: 'EMP-0285', approverId: ATTENDANCE_REVIEWER_ID, action: 'Check-out', date: '2026-11-16', time: '18:00', shift: 'Day', location: 'Submitted location, Yangon', status: 'Rejected', decisionNote: 'The submitted location does not match the approved work location. Please confirm the details with your manager.' },
];
