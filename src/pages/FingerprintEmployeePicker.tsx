import { useId, useRef, useState } from 'react';
import { Button } from '../components/ui/button';
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from '../components/ui/combobox';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import type { Employee } from '../data';
import { sortByStaffNumber } from '../lib/staff-order';

export default function FingerprintEmployeePicker({ name, defaultValue, autoFocus, onValueChange, employees, departments, open, onOpenChange, onUseStaffNo }: {
  name: string;
  defaultValue: string;
  autoFocus: boolean;
  onValueChange: () => void;
  employees: Employee[];
  departments: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUseStaffNo: (employee: Employee) => string | null;
}) {
  const id = useId();
  const popupContainer = useRef<HTMLDivElement>(null);
  const [department, setDepartment] = useState('');
  const [employeeId, setEmployeeId] = useState(defaultValue);
  const [error, setError] = useState('');
  const employee = employees.find(person => person.id === employeeId) ?? null;
  const options = sortByStaffNumber(employees.filter(person => !department || person.department === department));

  return <div ref={popupContainer} className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
    <SearchableComboboxField id={`${id}-department`} label="Department" value={department} className="min-w-0 content-start"
      options={[{ value: '', label: 'All departments' }, ...departments.map(value => ({ value, label: value }))]}
      onValueChange={next => {
        setDepartment(next);
        if (next && employee && employee.department !== next) setEmployeeId('');
        setError('');
        onValueChange();
      }} />
    <div className="grid min-w-0 content-start gap-2">
      <label htmlFor={`${id}-employee`} className="text-sm font-semibold text-ink">Staff No<span aria-hidden="true" className="ml-1 text-brand">*</span></label>
      <input type="hidden" name={name} value={employee?.id ?? ''} />
      <Combobox items={options} value={employee} open={open} onOpenChange={onOpenChange} itemToStringLabel={person => `${person.name} · ${person.staffNo || person.id}${person.staffNo ? ` · ${person.id}` : ''}`}
        itemToStringValue={person => person.id} isItemEqualToValue={(item, value) => item.id === value.id}
        onValueChange={person => { setEmployeeId(person?.id ?? ''); setError(''); onValueChange(); }}>
        <ComboboxInput id={`${id}-employee`} autoFocus={autoFocus} aria-label="Staff No" aria-required="true"
          placeholder="Search name or staff number…" triggerLabel="Show employees" />
        <ComboboxContent container={popupContainer}>
          <ComboboxEmpty>No matching employees.</ComboboxEmpty>
          <ComboboxList aria-label="Available employees">
            {(person: Employee) => <ComboboxItem key={person.id} value={person}>
              <div className="min-w-0">
                <span className="block break-words font-semibold">{person.name}</span>
                <span className="block break-words text-xs text-ink/70">{person.staffNo || person.id} · {person.department}</span>
              </div>
            </ComboboxItem>}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
    <label className="field min-w-0 sm:col-span-2">Staff Name <Input readOnly value={employee?.name ?? ''} /></label>
    <Button type="button" variant="outline" disabled={!employee} className="w-fit sm:col-span-2"
      onClick={() => { if (employee) setError(onUseStaffNo(employee) ?? ''); }}>Use Staff No as Finger Print No</Button>
    {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}
  </div>;
}
