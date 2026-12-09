import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '../components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { employeeShiftWeek, formatDate, formatShiftHours } from '../data';
import { useStore } from '../store';
import { ApproverAssignments } from './ApproverAssignments';
import { FingerprintAssignments, ShiftAssignments } from './AttendanceEmployeeAssignments';
import { AttendanceHolidays } from './AttendanceHolidays';
import { ProfileEditor, ProfileFields, profileSecondaryButton, type ProfileFormField } from './EmployeeProfileEditor';
import { SettingsCatalog } from './SettingsCatalog';
import { readShiftWorkingDays, shiftWorkingDaysField, WeeklyShiftSummary } from './WeeklyShiftSchedule';

const dateFormat = { day: 'numeric', month: 'short', year: 'numeric' } as const;
const attendanceTabs = [
  { id: 'financial-year', label: 'Financial year' },
  { id: 'holidays', label: 'Holidays' },
  { id: 'shifts', label: 'Shifts' },
  { id: 'fingerprints', label: 'Fingerprint assignments' },
  { id: 'approvers', label: 'Approvers' },
] as const;
const financialYearFields: readonly ProfileFormField[] = [
  { name: 'startDate', label: 'Start date', type: 'date', required: true },
  { name: 'endDate', label: 'End date', type: 'date', required: true },
];
const shiftFields: readonly ProfileFormField[] = [
  { name: 'startTime', label: 'Start time', type: 'time', required: true },
  { name: 'endTime', label: 'End time', type: 'time', required: true },
  { name: 'fullDay', label: '24-hour shift', type: 'checkbox' },
  shiftWorkingDaysField,
];

function subscribeToHashChange(listener: () => void) {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}

export function AttendanceSettingsPage() {
  const {
    financialYear, saveFinancialYear,
    attendanceShifts, saveAttendanceShift, removeAttendanceShift, toast,
  } = useStore();
  const [editingYear, setEditingYear] = useState(false);
  const assignmentsSection = useRef<HTMLElement>(null);
  const yearAction = financialYear ? 'Edit financial year' : 'Set financial year';
  const hash = useSyncExternalStore(subscribeToHashChange, () => window.location.hash);
  const params = new URLSearchParams(hash.split('?')[1]);
  const requestedTab = params.get('tab');
  const showAssignments = requestedTab === 'shift-assignments' || (requestedTab === 'shifts' && params.get('section') === 'assignments');
  const initialTab = showAssignments ? 'shifts' : attendanceTabs.find(tab => tab.id === requestedTab)?.id ?? 'financial-year';

  useEffect(() => {
    if (!showAssignments) return;
    const frame = window.requestAnimationFrame(() => {
      const section = assignmentsSection.current;
      section?.focus({ preventScroll: true });
      section?.scrollIntoView({ block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [hash, showAssignments]);

  return <>
    <div className="page-heading"><h1 className="page-title">Attendance settings</h1></div>
    <Tabs key={hash} defaultValue={initialTab} className="max-w-3xl">
      <TabsList aria-label="Attendance settings" className="mb-2 flex h-auto flex-wrap justify-start gap-1 sm:w-fit">
        {attendanceTabs.map(tab => <TabsTrigger key={tab.id} value={tab.id} className="text-xs sm:text-sm">{tab.label}</TabsTrigger>)}
      </TabsList>
      <TabsContent value="financial-year">
        <section className="panel" aria-labelledby="attendance-financial-year">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-6">
            <h2 id="attendance-financial-year" className="text-base font-extrabold text-ink">Financial year</h2>
            <Button type="button" variant={financialYear ? 'outline' : 'default'} className={financialYear ? profileSecondaryButton : undefined}
              onClick={() => setEditingYear(true)}>{yearAction}</Button>
          </div>
          <div className="px-4 py-4 sm:px-6">
            {financialYear ? <ProfileFields fields={{
              'Start date': formatDate(financialYear.startDate, dateFormat),
              'End date': formatDate(financialYear.endDate, dateFormat),
            }} /> : <p className="text-sm text-ink/70">Set the start and end dates for your financial year.</p>}
          </div>
        </section>
      </TabsContent>
      <TabsContent value="holidays"><AttendanceHolidays /></TabsContent>
      <TabsContent value="shifts" className="space-y-5">
        <SettingsCatalog label="Shift" heading="Shift definitions" items={attendanceShifts}
          description="An earlier end time means the shift ends the next day. For a 24-hour shift, select the option and use the same start and end time."
          extraFields={shiftFields} extraValues={shift => ({ startTime: shift.startTime, endTime: shift.endTime,
            fullDay: shift.fullDay ? 'on' : '', workingDays: JSON.stringify(shift.workingDays) })}
          details={formatShiftHours}
          itemPreview={shift => <WeeklyShiftSummary schedule={employeeShiftWeek({ shift: shift.id }, attendanceShifts)}
            shifts={attendanceShifts} className="max-w-xl sm:grid-cols-7" />}
          onSave={({ name, startTime, endTime, workingDays, fullDay }, id) => {
            const days = readShiftWorkingDays(workingDays);
            return days ? saveAttendanceShift({ name, startTime, endTime, workingDays: days, fullDay: fullDay === 'on' }, id) : 'Choose the working days for this shift.';
          }} onRemove={removeAttendanceShift} />
        <ShiftAssignments sectionRef={assignmentsSection} />
      </TabsContent>
      <TabsContent value="fingerprints"><FingerprintAssignments /></TabsContent>
      <TabsContent value="approvers"><ApproverAssignments /></TabsContent>
    </Tabs>
    <ProfileEditor open={editingYear} onOpenChange={setEditingYear} title={yearAction}
      description="Set the company’s financial reporting period." fields={financialYearFields}
      values={financialYear ?? {}} saveLabel="Save financial year" onSave={({ startDate, endDate }) => {
        const error = saveFinancialYear({ startDate, endDate });
        if (!error) toast('Financial year saved.');
        return error;
      }} />
  </>;
}
