type AttendanceProgramLink = { label: string; path: string; hidden?: boolean };

export const attendanceManagementSections: readonly {
  id: string;
  title: string;
  links: readonly AttendanceProgramLink[];
}[] = [
  {
    id: 'code-setup', title: 'Code Setup',
    links: [
      { label: 'Attendance Period', path: 'attendance/periods' },
      { label: 'Public Holiday', path: 'settings/attendance?tab=holidays' },
      { label: 'Shift', path: 'settings/attendance?tab=shifts' },
      { label: 'Attendance Rule', path: 'attendance/rules' },
    ],
  },
  {
    id: 'assign', title: 'Assign',
    links: [
      { label: 'Finger Print Assign', path: 'settings/attendance?tab=fingerprints' },
      { label: 'Shift Assign Calendar', path: 'settings/attendance?tab=shifts&section=assignments' },
      { label: 'Leave/Overtime Approver (By Group)', path: 'settings/attendance?tab=approvers' },
    ],
  },
  {
    id: 'attendance', title: 'Attendance',
    links: [
      { label: 'Attendance Manual Upload (Driver Excel)', path: 'attendance/driver-imports' },
      { label: 'Attendance Day End', path: 'attendance/day-end' },
      { label: 'Attendance Approve Entry', path: 'attendance/attendance-approvals', hidden: true },
      { label: 'Attendance Checking', path: 'attendance/checking' },
      { label: 'Daily attendance', path: 'attendance' },
      { label: 'Attendance records', path: 'attendance/records' },
      { label: 'Shift assignments', path: 'attendance/shifts' },
      { label: 'Fingerprint attendance', path: 'attendance/fingerprints' },
      { label: 'Attendance requests', path: 'attendance/requests' },
    ],
  },
  {
    id: 'overtime', title: 'Overtime',
    links: [
      { label: 'Overtime setup', path: 'overtime/setup' },
      { label: 'Overtime Rate Setup', path: 'overtime/class-rates' },
      { label: 'Overtime plans', path: 'overtime/plans' },
      { label: 'Plan approvals', path: 'overtime/plan-approvals' },
      { label: 'Overtime requests', path: 'overtime' },
      { label: 'Overtime approvals', path: 'overtime/pending' },
      { label: 'OT Weekly Process', path: 'overtime/weekly-process' },
    ],
  },
  {
    id: 'leave', title: 'Leave',
    links: [
      { label: 'Leave Type', path: 'settings/leave' },
      { label: 'Leave Entitle', path: 'leave/entitlements' },
      { label: 'Leave Request', path: 'leave' },
      { label: 'Leave Request (Operator, Housekeeping)', path: 'leave/operations' },
      { label: 'Leave Approve', path: 'leave/approve' },
      { label: 'Leave Approve/Reject Check', path: 'leave/decisions' },
    ],
  },
  {
    id: 'attendance-report', title: 'Attendance Report',
    links: [
      { label: 'Attendance Board', path: 'attendance/reports?report=attendance-board' },
      { label: 'Daily In/Out Listing', path: 'attendance/reports?report=attendance' },
      { label: 'Staff Attendance Sheet', path: 'attendance/reports?report=staff-attendance' },
      { label: 'Fingerprint In Out Report', path: 'attendance/reports?report=finger-in-out' },
      { label: 'Late Staff Listing By Month', path: 'attendance/reports?report=late-staff' },
      { label: 'Missing Punch Report', path: 'attendance/reports?report=missing-punch' },
      { label: 'Early Out Report', path: 'attendance/reports?report=early-out' },
    ],
  },
  {
    id: 'leave-report', title: 'Leave Report',
    links: [
      { label: 'Daily Leave Report', path: 'leave/reports?report=daily-leave' },
      { label: 'By Staff No.', path: 'leave/reports?report=leave-by-staff' },
      { label: 'By Department', path: 'leave/reports?report=leave-by-department' },
      { label: 'Leave Balance Listing', path: 'leave/reports?report=leave-balance' },
      { label: 'Leave Summary List', path: 'leave/reports?report=leave-summary' },
      { label: 'Monthly Leave Report', path: 'leave/reports?report=monthly-leave' },
    ],
  },
  {
    id: 'overtime-report', title: 'Overtime Report',
    links: [
      { label: 'Overtime Detail Report', path: 'overtime/reports?report=overtime-detail' },
      { label: 'Overtime Plan Report', path: 'overtime/reports?report=overtime-plan' },
      { label: 'Weekly Hours Report', path: 'overtime/weekly' },
    ],
  },
];
