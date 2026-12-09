import type { ComponentProps } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';

function NativeSelect({ className, ...props }: Omit<ComponentProps<'select'>, 'size'>) {
  return <div className="relative min-w-0" data-slot="native-select-wrapper">
    <select data-slot="native-select"
      className={cn('h-10 w-full min-w-0 appearance-none rounded-md border border-line bg-surface py-2 pl-3 pr-9 text-sm font-normal text-ink shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-sidebar-ring disabled:cursor-not-allowed disabled:opacity-50', className)}
      {...props} />
    <ChevronDown aria-hidden="true" data-slot="native-select-icon"
      className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink/60" />
  </div>;
}

function NativeSelectOption({ className, ...props }: ComponentProps<'option'>) {
  return <option data-slot="native-select-option" className={cn('bg-[Canvas] text-[CanvasText]', className)} {...props} />;
}

export { NativeSelect, NativeSelectOption };
