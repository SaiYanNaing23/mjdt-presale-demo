import { Combobox as ComboboxPrimitive } from '@base-ui/react/combobox';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Button } from './button';
import { Input } from './input';

const Combobox = ComboboxPrimitive.Root;

function ComboboxInput({ className, disabled, triggerLabel = 'Show options', ...props }:
  Omit<ComboboxPrimitive.Input.Props, 'className' | 'render'> & { className?: string; triggerLabel?: string }) {
  return <ComboboxPrimitive.InputGroup className="relative min-w-0">
    <ComboboxPrimitive.Input data-slot="combobox-input" disabled={disabled} {...props}
      render={<Input className={cn('h-10 min-w-0 border-line bg-surface pr-10 font-normal focus-visible:ring-sidebar-ring', className)} />} />
    <ComboboxPrimitive.Trigger data-slot="combobox-trigger" disabled={disabled} aria-label={triggerLabel}
      render={<Button type="button" variant="ghost" size="icon"
        className="absolute right-1 top-1/2 size-8 -translate-y-1/2 text-ink/60 hover:bg-brand-light focus-visible:ring-sidebar-ring" />}>
      <ChevronDown aria-hidden="true" />
    </ComboboxPrimitive.Trigger>
  </ComboboxPrimitive.InputGroup>;
}

function ComboboxContent({ className, container, ...props }: Omit<ComboboxPrimitive.Popup.Props, 'className'> & {
  className?: string;
  container?: ComboboxPrimitive.Portal.Props['container'];
}) {
  return <ComboboxPrimitive.Portal container={container}>
    <ComboboxPrimitive.Positioner align="start" sideOffset={6} collisionPadding={8} className="isolate z-[80]">
      <ComboboxPrimitive.Popup data-slot="combobox-content"
        className={cn('w-[var(--anchor-width)] max-w-[var(--available-width)] overflow-hidden rounded-lg border border-line bg-surface text-ink shadow-md', className)}
        {...props} />
    </ComboboxPrimitive.Positioner>
  </ComboboxPrimitive.Portal>;
}

function ComboboxEmpty({ children, className, ...props }: Omit<ComboboxPrimitive.Empty.Props, 'className'> & { className?: string }) {
  return <ComboboxPrimitive.Empty data-slot="combobox-empty" {...props}>
    <div className={cn('px-3 py-2 text-sm text-ink/70', className)}>{children}</div>
  </ComboboxPrimitive.Empty>;
}

function ComboboxList({ className, ...props }: Omit<ComboboxPrimitive.List.Props, 'className'> & { className?: string }) {
  return <ComboboxPrimitive.List data-slot="combobox-list"
    className={cn('max-h-[min(16rem,var(--available-height))] scroll-py-1 overflow-y-auto overscroll-contain p-1 data-[empty]:p-0', className)}
    {...props} />;
}

function ComboboxItem({ className, children, ...props }: Omit<ComboboxPrimitive.Item.Props, 'className'> & { className?: string }) {
  return <ComboboxPrimitive.Item data-slot="combobox-item"
    className={cn('relative flex cursor-default select-none items-center gap-2 rounded-md py-2 pl-2 pr-8 text-sm outline-none data-[highlighted]:bg-brand-light data-[highlighted]:text-brand data-[disabled]:opacity-50', className)}
    {...props}>
    {children}
    <ComboboxPrimitive.ItemIndicator data-slot="combobox-item-indicator"
      className="pointer-events-none absolute right-2 flex items-center text-brand">
      <Check aria-hidden="true" size={16} />
    </ComboboxPrimitive.ItemIndicator>
  </ComboboxPrimitive.Item>;
}

export { Combobox, ComboboxInput, ComboboxContent, ComboboxEmpty, ComboboxList, ComboboxItem };
