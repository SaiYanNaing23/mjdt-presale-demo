import * as React from 'react';
import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import { Check } from 'lucide-react';
import { cn } from '../../lib/utils';

export const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(({ className, ...props }, ref) => <CheckboxPrimitive.Root
  {...props}
  ref={ref}
  className={cn(
    'size-4 shrink-0 rounded border border-brand bg-surface text-white shadow-sm',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring',
    'disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-brand data-[state=indeterminate]:bg-brand',
    className,
  )}
>
  <CheckboxPrimitive.Indicator className="grid size-full place-items-center">
    <Check className="size-3.5" aria-hidden="true" />
  </CheckboxPrimitive.Indicator>
</CheckboxPrimitive.Root>);
Checkbox.displayName = CheckboxPrimitive.Root.displayName;
