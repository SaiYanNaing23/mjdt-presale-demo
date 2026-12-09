import { useId, useState } from 'react';
import { Checkbox } from '../components/ui/checkbox';
import { defaultShiftWorkingDays, formatShiftHours, shiftWeekdays, type AttendanceShift, type ShiftWeekday, type WeeklyShiftSchedule } from '../data';
import { cn } from '../lib/utils';
import type { ProfileFormField } from './EmployeeProfileEditor';

const dayColors = 'border-line bg-background data-[working=true]:border-brand/25 data-[working=true]:bg-brand-light';

export function readShiftWorkingDays(value: string): ShiftWeekday[] | null {
  try {
    const days: unknown = JSON.parse(value);
    return Array.isArray(days) && days.every(day => shiftWeekdays.includes(day)) ? days : null;
  } catch {
    return null;
  }
}

export const shiftWorkingDaysField: ProfileFormField = {
  name: 'workingDays',
  label: 'Working days',
  renderControl: ({ name, defaultValue, onValueChange }) => <ShiftWorkingDays name={name}
    initialDays={readShiftWorkingDays(defaultValue) ?? defaultShiftWorkingDays} onValueChange={onValueChange} />,
};

function ShiftWorkingDays({ name, initialDays, onValueChange }: {
  name: string;
  initialDays: readonly ShiftWeekday[];
  onValueChange: () => void;
}) {
  const [days, setDays] = useState(initialDays);
  const id = useId();

  return <fieldset className="min-w-0 space-y-2">
    <legend className="text-sm font-semibold text-ink">Working days</legend>
    <input type="hidden" name={name} value={JSON.stringify(days)} />
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {shiftWeekdays.map(day => <div key={day} data-working={days.includes(day)}
        className={cn('flex min-w-0 items-center gap-2 rounded-md border px-3 py-2.5 transition-colors', dayColors)}>
        <Checkbox id={`${id}-${day}`} checked={days.includes(day)} className="shrink-0" onCheckedChange={checked => {
          setDays(current => checked ? [...current, day] : current.filter(item => item !== day));
          onValueChange();
        }} />
        <label htmlFor={`${id}-${day}`} className="cursor-pointer text-sm text-ink">{day}</label>
      </div>)}
    </div>
  </fieldset>;
}

export function WeeklyShiftSummary({ schedule, shifts, className }: {
  schedule: WeeklyShiftSchedule;
  shifts: readonly AttendanceShift[];
  className?: string;
}) {
  const byId = new Map(shifts.map(shift => [shift.id, shift]));
  return <dl aria-label="Weekly schedule" className={cn('grid min-w-56 grid-cols-4 gap-1.5', className)}>
    {shiftWeekdays.map(day => {
      const shift = byId.get(schedule[day]);
      return <div key={day} data-weekday={day} data-working={!!shift}
        className={cn('min-w-0 rounded-md border px-2 py-1.5', dayColors)}>
        <dt title={day} className="text-xs text-ink/70">{day.slice(0, 3)}</dt>
        <dd title={shift ? formatShiftHours(shift) : undefined}
          className={cn('mt-0.5 whitespace-normal break-words text-xs font-semibold', shift ? 'text-brand' : 'text-ink')}>
          {shift?.name ?? (schedule[day] ? 'Unavailable' : 'Off')}
        </dd>
      </div>;
    })}
  </dl>;
}
