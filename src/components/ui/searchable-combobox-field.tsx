import { useRef } from 'react';
import { cn } from '../../lib/utils';
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from './combobox';

type ComboboxOption = { value: string; label: string };

type SearchableComboboxFieldProps = {
  id: string;
  label: string;
  options: readonly ComboboxOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  name?: string;
  className?: string;
  autoFocus?: boolean;
};

export function SearchableComboboxField({
  id, label, options, value, defaultValue, onValueChange, placeholder, required, disabled, open, onOpenChange, name, className, autoFocus,
}: SearchableComboboxFieldProps) {
  const container = useRef<HTMLDivElement>(null);
  const selected = value === undefined ? undefined : options.find(option => option.value === value) ?? null;

  return <div ref={container} className={cn('field min-w-0', className)}>
    <label htmlFor={id}>{label}</label>
    <Combobox name={name} items={options} value={selected} defaultValue={options.find(option => option.value === defaultValue)}
      open={open} onOpenChange={onOpenChange} required={required} disabled={disabled} autoHighlight
      itemToStringLabel={option => option.label} itemToStringValue={option => option.value}
      isItemEqualToValue={(option, current) => option.value === current.value}
      onValueChange={option => onValueChange?.(option?.value ?? '')}>
      <ComboboxInput id={id} autoFocus={autoFocus} disabled={disabled} triggerLabel={`Show ${label.toLowerCase()} options`}
        placeholder={placeholder ?? `Search ${label.toLowerCase()}…`} />
      <ComboboxContent container={container}>
        <ComboboxEmpty>No matching options.</ComboboxEmpty>
        <ComboboxList>{(option: ComboboxOption) => <ComboboxItem key={option.value} value={option}>
          <span className="min-w-0 break-words">{option.label}</span>
        </ComboboxItem>}</ComboboxList>
      </ComboboxContent>
    </Combobox>
  </div>;
}
