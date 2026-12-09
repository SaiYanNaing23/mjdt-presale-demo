import * as React from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import { DayPicker, getDefaultClassNames, type DayButton } from 'react-day-picker';
import { cn } from '../../lib/utils';
import { Button, buttonVariants, type ButtonProps } from './button';

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  captionLayout = 'label',
  buttonVariant = 'ghost',
  formatters,
  components,
  ...props
}: React.ComponentProps<typeof DayPicker> & { buttonVariant?: ButtonProps['variant'] }) {
  const defaults = getDefaultClassNames();
  const navButton = cn(buttonVariants({ variant: buttonVariant, size: 'icon' }),
    'pointer-events-auto size-[var(--cell-size)] p-0 text-ink/70 hover:bg-brand-light hover:text-brand aria-disabled:opacity-40 focus-visible:ring-sidebar-ring');

  return <DayPicker
    showOutsideDays={showOutsideDays}
    captionLayout={captionLayout}
    className={cn('p-3 text-ink [--cell-size:2.125rem]', className)}
    formatters={{
      formatMonthDropdown: (date, dateLib) => dateLib?.format(date, 'LLL') ?? date.toLocaleString(undefined, { month: 'short' }),
      ...formatters,
    }}
    classNames={{
      root: cn(defaults.root, 'w-fit'),
      months: cn(defaults.months, 'relative flex flex-col gap-4 md:flex-row'),
      month: cn(defaults.month, 'flex flex-col gap-2'),
      nav: cn(defaults.nav, 'pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between'),
      button_previous: cn(defaults.button_previous, navButton),
      button_next: cn(defaults.button_next, navButton),
      month_caption: cn(defaults.month_caption, 'flex h-[var(--cell-size)] items-center justify-center px-[var(--cell-size)]'),
      dropdowns: cn(defaults.dropdowns, 'flex items-center justify-center gap-1 text-sm font-semibold'),
      dropdown_root: cn(defaults.dropdown_root, 'relative rounded-md border border-line bg-surface focus-within:ring-2 focus-within:ring-sidebar-ring'),
      dropdown: cn(defaults.dropdown, 'absolute inset-0 z-10 w-full cursor-pointer opacity-0 disabled:cursor-default'),
      caption_label: cn(defaults.caption_label, 'select-none text-sm font-semibold', captionLayout !== 'label' && 'flex items-center gap-1 px-1.5 py-1'),
      month_grid: cn(defaults.month_grid, 'w-full table-fixed border-collapse'),
      weekday: cn(defaults.weekday, 'h-7 text-center text-xs font-medium text-ink/60'),
      week_number_header: cn(defaults.week_number_header, 'w-[var(--cell-size)]'),
      week_number: cn(defaults.week_number, 'text-center text-xs text-ink/60'),
      day: cn(defaults.day, 'p-0 text-center'),
      range_start: cn(defaults.range_start, 'rounded-l-md bg-brand-light'),
      range_middle: cn(defaults.range_middle, 'bg-brand-light'),
      range_end: cn(defaults.range_end, 'rounded-r-md bg-brand-light'),
      today: cn(defaults.today, 'rounded-md bg-background font-bold text-brand'),
      outside: cn(defaults.outside, 'text-ink/50'),
      disabled: cn(defaults.disabled, 'opacity-40'),
      hidden: cn(defaults.hidden, 'invisible'),
      ...classNames,
    }}
    components={{
      Chevron: ({ className, orientation, size = 16 }) => {
        const Icon = orientation === 'left' ? ChevronLeft : orientation === 'right' ? ChevronRight : orientation === 'up' ? ChevronUp : ChevronDown;
        return <Icon size={size} className={className} aria-hidden="true" />;
      },
      DayButton: CalendarDayButton,
      ...components,
    }}
    {...props}
  />;
}

function CalendarDayButton({ className, day, modifiers, ...props }: React.ComponentProps<typeof DayButton>) {
  const ref = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (modifiers.focused) ref.current?.focus();
  }, [modifiers.focused]);

  return <Button
    ref={ref}
    variant="ghost"
    size="icon"
    data-day={day.date.toLocaleDateString()}
    data-selected={modifiers.selected && !modifiers.range_middle}
    className={cn(
      'size-[var(--cell-size)] rounded-md p-0 font-normal hover:bg-brand-light hover:text-brand focus-visible:ring-2 focus-visible:ring-sidebar-ring',
      'data-[selected=true]:bg-brand data-[selected=true]:text-white',
      modifiers.today && 'font-semibold',
      className,
    )}
    {...props}
  />;
}

export { Calendar };
