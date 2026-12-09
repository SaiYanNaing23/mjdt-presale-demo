import { lazy, Suspense, useId, useState, type ComponentProps } from 'react';
import { CalendarDays } from 'lucide-react';
import type { DateRange, DayPickerProps } from 'react-day-picker';
import { cn } from '../../lib/utils';
import { Button } from './button';
import { Input } from './input';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from './popover';

type PickerFieldProps = Omit<ComponentProps<'input'>, 'type' | 'children'> & {
  label: string;
  inputClassName?: string;
};

type DatePickerProps = Omit<PickerFieldProps, 'value' | 'defaultValue' | 'onChange' | 'min' | 'max'> & {
  value?: string;
  defaultValue?: string;
  min?: string;
  max?: string;
  weekStartsOn?: DayPickerProps['weekStartsOn'];
  onValueChange?: (value: string) => void;
};

export type DateRangeValue = { from: string; to: string };

type DateRangePickerProps = {
  label: string;
  placeholder?: string;
  value?: DateRangeValue;
  onValueChange: (value: DateRangeValue | undefined) => void;
  min?: string;
  max?: string;
  className?: string;
};

const pickerInput = 'h-10 min-w-0 border-line bg-surface font-normal focus-visible:ring-sidebar-ring';
const Calendar = lazy(() => import('./calendar').then(module => ({ default: module.Calendar })));
const rangeDateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function readDate(value?: string) {
  if (!value) return undefined;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function dateValue(date: Date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function DatePicker({ label, id, className, inputClassName, value, defaultValue = '', min, max, weekStartsOn, onValueChange, disabled, ...inputProps }: DatePickerProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [draft, setDraft] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const currentValue = value ?? draft;
  const selected = readDate(currentValue);
  const minimum = readDate(min);
  const maximum = readDate(max);
  const today = new Date();
  const preferredMonth = selected ?? today;
  let initialMonth = preferredMonth;
  if (minimum && preferredMonth < minimum) initialMonth = minimum;
  if (maximum && preferredMonth > maximum) initialMonth = maximum;
  const startMonth = minimum ?? new Date(Math.min(today.getFullYear() - 100, initialMonth.getFullYear()), 0);
  const endMonth = maximum ?? new Date(Math.max(today.getFullYear() + 10, initialMonth.getFullYear()), 11);

  function commit(next: string) {
    if (value === undefined) setDraft(next);
    onValueChange?.(next);
  }

  return <div className={cn('field', className)}>
    <label htmlFor={inputId}>{label}</label>
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div className="relative min-w-0">
          <Input {...inputProps} id={inputId} type="date" value={currentValue} min={min} max={max} disabled={disabled}
            className={cn(pickerInput, 'pr-10 [&::-webkit-calendar-picker-indicator]:hidden', inputClassName)}
            onChange={event => commit(event.currentTarget.value)} />
          <PopoverTrigger asChild>
            <Button type="button" variant="ghost" size="icon" disabled={disabled} aria-label={`Choose ${label.toLowerCase()}`}
              className="absolute right-1 top-1/2 size-8 -translate-y-1/2 text-brand hover:bg-brand-light focus-visible:ring-sidebar-ring">
              <CalendarDays aria-hidden="true" />
            </Button>
          </PopoverTrigger>
        </div>
      </PopoverAnchor>
      <PopoverContent align="start" className="w-[264px] p-0" aria-label={`${label} calendar`}
        onOpenAutoFocus={event => event.preventDefault()}>
        <Suspense fallback={<p className="p-3 text-sm text-ink/70" role="status">Loading calendar…</p>}>
          <Calendar mode="single" required captionLayout="dropdown" selected={selected} defaultMonth={initialMonth} weekStartsOn={weekStartsOn}
            startMonth={startMonth} endMonth={endMonth} autoFocus
            disabled={[...(minimum ? [{ before: minimum }] : []), ...(maximum ? [{ after: maximum }] : [])]}
            onSelect={date => {
              commit(dateValue(date));
              setOpen(false);
            }} />
        </Suspense>
      </PopoverContent>
    </Popover>
  </div>;
}

export function DateRangePicker({ label, placeholder = 'All dates', value, onValueChange, min, max, className }: DateRangePickerProps) {
  const descriptionId = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange>();
  const from = readDate(value?.from);
  const to = readDate(value?.to);
  const minimum = readDate(min);
  const maximum = readDate(max);
  let initialMonth = from ?? maximum ?? new Date();
  if (minimum && initialMonth < minimum) initialMonth = minimum;
  if (maximum && initialMonth > maximum) initialMonth = maximum;

  const rangeLabel = from && to
    ? value?.from === value?.to
      ? rangeDateFormat.format(from)
      : `${rangeDateFormat.format(from)} – ${rangeDateFormat.format(to)}`
    : placeholder;

  function commit(next?: DateRangeValue) {
    onValueChange(next);
    setOpen(false);
  }

  return <Popover modal open={open} onOpenChange={next => {
    if (next) setDraft(from ? { from, to } : undefined);
    setOpen(next);
  }}>
    <PopoverTrigger asChild>
      <Button type="button" variant="outline" aria-label={label} aria-describedby={descriptionId}
        className={cn('h-10 min-w-0 justify-start border-line bg-surface px-3 font-normal focus-visible:ring-sidebar-ring', className)}>
        <CalendarDays className="text-brand" aria-hidden="true" />
        <span id={descriptionId} className="truncate">{rangeLabel}</span>
      </Button>
    </PopoverTrigger>
    <PopoverContent align="end" className="w-[264px] p-0" aria-label={`${label} calendar`}
      onOpenAutoFocus={event => event.preventDefault()}>
      <Suspense fallback={<p className="p-3 text-sm text-ink/70" role="status">Loading calendar…</p>}>
        <Calendar mode="range" selected={draft} defaultMonth={initialMonth} startMonth={minimum} endMonth={maximum}
          disabled={[...(minimum ? [{ before: minimum }] : []), ...(maximum ? [{ after: maximum }] : [])]}
          showOutsideDays={false} autoFocus onSelect={(range, day) => {
            setDraft(draft?.from && !draft.to ? range : { from: day, to: undefined });
          }} />
      </Suspense>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line p-3">
        <p className="sr-only" aria-live="polite">{draft?.from && !draft.to ? 'Choose an end date.' : ''}</p>
        <Button type="button" size="sm" variant="outline" disabled={!value && !draft} onClick={() => commit()}>
          Clear dates
        </Button>
        <Button type="button" size="sm" disabled={!draft?.from || !draft?.to} onClick={() => {
          if (draft?.from && draft.to) commit({ from: dateValue(draft.from), to: dateValue(draft.to) });
        }}>
          Apply dates
        </Button>
      </div>
    </PopoverContent>
  </Popover>;
}

export function TimePicker({ label, id, className, inputClassName, ...inputProps }: PickerFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return <div className={cn('field', className)}>
    <label htmlFor={inputId}>{label}</label>
    <Input {...inputProps} id={inputId} type="time" className={cn(pickerInput, inputClassName)} />
  </div>;
}
