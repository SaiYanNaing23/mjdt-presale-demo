import { useRef, useState, type ComponentProps } from 'react';
import { Combobox as ComboboxPrimitive } from '@base-ui/react/combobox';
import { ChevronDown } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxItem, ComboboxList } from '../components/ui/combobox';
import { Input } from '../components/ui/input';

type CatalogOption = { value: string; label: string };

export function employeeCatalogChoices(records: readonly { id: string; name: string; code?: string }[], valueKey: 'id' | 'name' = 'id') {
  const options = new Map<string, CatalogOption>();
  for (const { id, name, code } of records) {
    const value = valueKey === 'id' ? id : name;
    if (!options.has(value)) options.set(value, { value, label: code && code !== name ? `${name} · ${code}` : name });
  }
  return [...options.values()];
}

type CatalogTextInputProps = Omit<ComponentProps<typeof Input>, 'onChange' | 'value'> & {
  label: string;
  options: readonly CatalogOption[];
  defaultValue: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onValueChange: (value: string) => void;
};

export function EmployeeCatalogTextInput({ label, options, defaultValue, open, onOpenChange, onValueChange, ...inputProps }: CatalogTextInputProps) {
  const [value, setValue] = useState(defaultValue);
  const container = useRef<HTMLDivElement>(null);

  function change(nextValue: string) {
    setValue(nextValue);
    onValueChange(nextValue);
  }

  return <div className="relative min-w-0" ref={container}>
    <Input {...inputProps} className="h-10 border-line bg-surface pr-10 font-normal focus-visible:ring-sidebar-ring"
      value={value} onChange={event => change(event.target.value)} />
    {options.length > 0 && <Combobox items={options} value={options.find(option => option.value === value) ?? null}
      open={open} onOpenChange={onOpenChange} autoHighlight
      isItemEqualToValue={(option, current) => option.value === current.value}
      onValueChange={option => { if (option) change(option.value); }}>
      <ComboboxPrimitive.Trigger aria-label={`Show ${label.toLowerCase()} options`}
        render={<Button type="button" variant="ghost" size="icon"
          className="absolute right-1 top-1/2 size-8 -translate-y-1/2 text-ink/60 hover:bg-brand-light focus-visible:ring-sidebar-ring" />}>
        <ChevronDown aria-hidden="true" />
      </ComboboxPrimitive.Trigger>
      <ComboboxContent container={container} className="w-56">
        <ComboboxPrimitive.Input aria-label={`Search ${label.toLowerCase()} options`} placeholder="Search options…"
          render={<Input className="h-10 rounded-none border-0 border-b border-line bg-surface font-normal" />} />
        <ComboboxEmpty>No matching options.</ComboboxEmpty>
        <ComboboxList>{(option: CatalogOption) => <ComboboxItem key={option.value} value={option}>
          <span className="min-w-0 break-words">{option.label}</span>
        </ComboboxItem>}</ComboboxList>
      </ComboboxContent>
    </Combobox>}
  </div>;
}
