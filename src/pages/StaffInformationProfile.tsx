import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Pagination, usePagination } from '../components/pagination';
import { Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { isCalendarDate, money, type Employee, type EmployeeOption, type EmployeeProfilePatch } from '../data';
import {
  staffInformationCatalogLabel, staffInformationFields,
  type StaffInformationControl, type StaffInformationPoint, type StaffInformationPreset, type StaffInformationValues,
} from '../staffInformation';
import { useStore } from '../store';
import { EmployeeCatalogTextInput, employeeCatalogChoices } from './EmployeeCatalogField';
import { useEmployeeProfileDraft } from './EmployeeProfileDraft';
import { ProfileActions, profileSecondaryButton } from './EmployeeProfileEditor';
import { EmployeeProfilePhotoField } from './EmployeeProfilePhotoField';

type StaffRow = Record<string, string>;
type EditableRow = { id: string; values: StaffRow };
type Catalogs = Record<NonNullable<StaffInformationControl['catalog']>, readonly EmployeeOption[]>;

const dateDisplay = new Intl.DateTimeFormat('my-MM', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const rowNumber = new Intl.NumberFormat('my-MM');
const inputStyle = 'h-10 border-line bg-surface font-normal focus-visible:ring-sidebar-ring';
const editLabel = 'Edit personal details';
const saveLabel = 'Save personal details';

function readValue(employee: Employee, field: StaffInformationControl, canViewStaffSalary: boolean) {
  if (field.binding === 'salary' && !canViewStaffSalary) return '';
  const value = field.binding ? employee[field.binding] : employee.staffInformation?.[field.key];
  return typeof value === 'number' || typeof value === 'string' ? String(value) : '';
}

function readRows(employee: Employee, point: StaffInformationPoint): StaffRow[] {
  const value = employee.staffInformation?.[point.key];
  return Array.isArray(value) ? value : [];
}

function fieldOptions(field: StaffInformationControl, catalogs: Catalogs) {
  if (!field.catalog) return field.options ?? [];
  const catalog = field.catalog;
  return catalogs[catalog].map(option => ({
    value: option.id,
    label: staffInformationCatalogLabel(catalog, option.name),
  }));
}

function displayValue(value: string, field: StaffInformationControl, catalogs: Catalogs) {
  if (!value) return 'မဖြည့်ရသေးပါ';
  if (field.type === 'date' && isCalendarDate(value)) return dateDisplay.format(new Date(value));
  if (field.binding === 'salary') return `${money(Number(value))} ကျပ်`;
  if (field.type === 'choice') return fieldOptions(field, catalogs).find(option => option.value === value)?.label ?? value;
  return value;
}

function isReadOnly(field: StaffInformationControl) {
  return field.readOnly || field.binding === 'id' || field.binding === 'role' || field.binding === 'department'
    || field.binding === 'salary' || field.binding === 'joined';
}

function FieldValues({ fields, getValue, catalogs }: {
  fields: readonly StaffInformationControl[];
  getValue: (field: StaffInformationControl) => string;
  catalogs: Catalogs;
}) {
  return <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
    {fields.map(field => <div key={field.key} className="min-w-0">
      <dt className="break-words text-xs leading-relaxed text-ink/70">{field.label}</dt>
      <dd className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">
        {displayValue(getValue(field), field, catalogs)}
      </dd>
    </div>)}
  </dl>;
}

function PointRecords({ point, records, catalogs }: {
  point: StaffInformationPoint;
  records: readonly StaffRow[];
  catalogs: Catalogs;
}) {
  const paging = usePagination(records, point.key);
  if (!records.length) return <p className="mt-1 text-sm text-ink/70">မှတ်တမ်းမရှိပါ</p>;

  return <div className="mt-2 overflow-hidden rounded-lg border border-line">
    <ul className="divide-y divide-line" aria-label={point.label}>
      {paging.items.map((row, index) => <li key={`${paging.page}:${index}`} className="p-3 sm:p-4">
        <FieldValues fields={point.fields} getValue={field => row[field.key] ?? ''} catalogs={catalogs} />
      </li>)}
    </ul>
    {paging.total > paging.pageSize && <Pagination {...paging} />}
  </div>;
}

function StaffInformationSummary({ employee, preset, catalogs }: {
  employee: Employee;
  preset: StaffInformationPreset;
  catalogs: Catalogs;
}) {
  const { canViewStaffSalary } = useStore();
  const headingPrefix = useId();
  return <div lang="my" data-staff-info-preset={preset} className="grid gap-x-6 sm:grid-cols-2 xl:grid-cols-3">
    {staffInformationFields[preset].map(point => {
      const headingId = `${headingPrefix}-${point.key}`;
      const singleField = point.fields.length === 1 ? point.fields[0] : undefined;
      const isGroup = point.repeatable || !singleField;
      return <section key={point.key} data-staff-info-point={point.key} aria-labelledby={headingId}
        className={`min-w-0 border-b border-line py-3.5 ${isGroup ? 'sm:col-span-2 xl:col-span-3' : ''}`}>
        <h3 id={headingId} className="break-words text-sm font-semibold leading-relaxed text-ink/80">{point.label}</h3>
        {point.repeatable ? <PointRecords point={point} records={readRows(employee, point)} catalogs={catalogs} />
          : singleField ? <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">
            {displayValue(readValue(employee, singleField, canViewStaffSalary), singleField, catalogs)}
          </p>
          : <div className="mt-2"><FieldValues fields={point.fields} getValue={field => readValue(employee, field, canViewStaffSalary)} catalogs={catalogs} /></div>}
      </section>;
    })}
  </div>;
}

function StaffInformationInput({ field, name, value, catalogs, focusName, openChoice, onChoiceOpenChange, onValueChange }: {
  field: StaffInformationControl;
  name: string;
  value: string;
  catalogs: Catalogs;
  focusName: boolean;
  openChoice: string;
  onChoiceOpenChange: (name: string, open: boolean) => void;
  onValueChange: () => void;
}) {
  const id = useId();
  const labelStyle = 'grid min-w-0 gap-2 break-words text-sm font-semibold leading-relaxed text-ink';

  if (isReadOnly(field)) {
    return <div className={labelStyle}>
      <span>{field.label}</span>
      <p className="rounded-md bg-background px-3 py-2.5 font-normal">{displayValue(value, field, catalogs)}</p>
    </div>;
  }
  if (field.type === 'text' && field.catalog) {
    return <div className={labelStyle}>
      <label htmlFor={id}>{field.label}</label>
      <EmployeeCatalogTextInput id={id} name={name} label={field.label} defaultValue={value} maxLength={250}
        options={employeeCatalogChoices(catalogs[field.catalog], 'name')} open={openChoice === name}
        onOpenChange={open => onChoiceOpenChange(name, open)} onValueChange={onValueChange} />
    </div>;
  }
  if (field.type === 'choice') {
    const options = fieldOptions(field, catalogs);
    const choices = value && !options.some(option => option.value === value) ? [...options, { value, label: value }] : options;
    return <SearchableComboboxField id={id} label={field.label} name={name} options={choices} placeholder="ရှာဖွေရန်"
      defaultValue={value} open={openChoice === name} onOpenChange={open => onChoiceOpenChange(name, open)}
      onValueChange={onValueChange} className={labelStyle} />;
  }
  if (field.type === 'date') {
    return <DatePicker id={id} name={name} label={field.label} defaultValue={value} onValueChange={onValueChange} className={labelStyle} />;
  }
  return <label htmlFor={id} className={labelStyle}>
    <span>{field.label}</span>
    {field.type === 'textarea'
      ? <textarea id={id} name={name} defaultValue={value} rows={2} maxLength={1500}
        className="min-h-20 w-full resize-y rounded-md border border-line bg-surface px-3 py-2 text-sm font-normal leading-relaxed focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sidebar-ring" />
      : <Input id={id} name={name} type={field.type === 'number' ? 'number' : 'text'} defaultValue={value}
        autoFocus={focusName && field.binding === 'name'} required={field.binding === 'name'} min={field.type === 'number' ? 0 : undefined}
        step={field.type === 'number' ? 'any' : undefined}
        maxLength={field.binding === 'name' ? 100 : field.binding === 'nrcNumber' ? 80 : 250}
        className={inputStyle} />}
  </label>;
}

function fieldName(point: StaffInformationPoint, field: StaffInformationControl, rowId?: string) {
  return rowId ? `${point.key}.${rowId}.${field.key}` : `${point.key}.${field.key}`;
}

function StaffInformationEditor({ employee, preset, catalogs, inline = false, onClose }: {
  employee: Employee;
  preset: StaffInformationPreset;
  catalogs: Catalogs;
  inline?: boolean;
  onClose?: () => void;
}) {
  const { updateEmployeeProfile, toast, canViewStaffSalary } = useStore();
  const registerForm = useEmployeeProfileDraft()?.registerForm;
  const formRef = useRef<HTMLFormElement>(null);
  const points = staffInformationFields[preset];
  const [rows, setRows] = useState<Record<string, EditableRow[]>>(() => Object.fromEntries(
    points.filter(point => point.repeatable).map(point => [point.key, readRows(employee, point).map(values => ({
      id: crypto.randomUUID(), values,
    }))]),
  ));
  const [error, setError] = useState('');
  const [openChoice, setOpenChoice] = useState('');
  const [preparing, setPreparing] = useState(false);

  function appendRow(pointKey: string) {
    const row = { id: crypto.randomUUID(), values: {} };
    setRows(current => ({ ...current, [pointKey]: [...current[pointKey], row] }));
  }

  function removeRow(pointKey: string, rowId: string) {
    setRows(current => ({ ...current, [pointKey]: current[pointKey].filter(row => row.id !== rowId) }));
  }

  function readDraft(element: HTMLFormElement) {
    const form = new FormData(element);
    const updates: StaffInformationValues = {};
    const patch: EmployeeProfilePatch = { photo: String(form.get('photo') ?? '') };

    function submittedValue(point: StaffInformationPoint, field: StaffInformationControl, rowId?: string) {
      return String(form.get(fieldName(point, field, rowId)) ?? '').trim();
    }

    for (const point of points) {
      if (point.repeatable) {
        updates[point.key] = rows[point.key].map(row => {
          // The other presets may display additional columns for this same record.
          const values = { ...row.values };
          for (const field of point.fields) {
            if (!isReadOnly(field)) values[field.key] = submittedValue(point, field, row.id);
          }
          return values;
        }).filter(values => Object.values(values).some(Boolean));
        continue;
      }
      for (const field of point.fields) {
        if (isReadOnly(field)) continue;
        const value = submittedValue(point, field);
        switch (field.binding) {
          case 'name': patch.name = value; break;
          case 'dateOfBirth': patch.dateOfBirth = value; break;
          case 'nrcNumber': patch.nrcNumber = value; break;
          case 'race': patch.race = value; break;
          case 'religion': patch.religion = value; break;
          default: updates[field.key] = value;
        }
      }
    }

    return { patch, updates };
  }

  function save(patch: EmployeeProfilePatch, updates: StaffInformationValues) {
    if (patch.name !== undefined && !patch.name) return 'အမည် ဖြည့်ပါ။';
    return updateEmployeeProfile(employee.id, current => ({
      ...patch, ...(Object.keys(updates).length > 0 ? { staffInformation: { ...current.staffInformation, ...updates } } : {}),
    }));
  }

  const latest = useRef({ readDraft, save, preparing });
  const original = useRef<ReturnType<typeof readDraft>>(undefined);
  useLayoutEffect(() => {
    latest.current = { readDraft, save, preparing };
  });

  useLayoutEffect(() => {
    const form = formRef.current;
    if (!inline || !form || !registerForm) return;
    const initial = original.current ??= latest.current.readDraft(form);

    return registerForm('personal', () => {
      const current = latest.current;
      if (current.preparing) return 'Wait for the profile photo to finish preparing.';
      const { patch, updates } = current.readDraft(form);
      const changedPatch = Object.fromEntries(Object.entries(patch).filter(([key, value]) =>
        initial.patch[key as keyof EmployeeProfilePatch] !== value));
      const changedUpdates = Object.fromEntries(Object.entries(updates).filter(([key, value]) =>
        JSON.stringify(initial.updates[key]) !== JSON.stringify(value)));
      if (!Object.keys(changedPatch).length && !Object.keys(changedUpdates).length) return null;
      if (changedPatch.name === '') return 'အမည် ဖြည့်ပါ။';
      const invalid = form.querySelector<HTMLInputElement>('input:invalid');
      if (invalid) return invalid.validationMessage;
      return current.save(changedPatch, changedUpdates);
    });
  }, [inline, registerForm]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inline || preparing) return;
    const { patch, updates } = readDraft(event.currentTarget);
    const result = save(patch, updates);
    if (result) setError(result);
    else {
      toast('Personal details saved.');
      onClose?.();
    }
  }

  function input(point: StaffInformationPoint, field: StaffInformationControl, row?: EditableRow) {
    return <StaffInformationInput key={field.key} field={field} name={fieldName(point, field, row?.id)}
      value={row ? row.values[field.key] ?? '' : readValue(employee, field, canViewStaffSalary)} catalogs={catalogs} focusName={!inline}
      openChoice={openChoice} onChoiceOpenChange={(name, open) => setOpenChoice(current => open ? name : current === name ? '' : current)}
      onValueChange={() => setError('')} />;
  }

  const content = <form ref={formRef} className="space-y-5" onSubmit={submit} onChange={() => setError('')}>
      <EmployeeProfilePhotoField initialPhoto={employee.photo ?? ''} preparing={preparing} onPreparingChange={setPreparing} />
      <div lang="my" data-staff-info-preset={preset} className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        {points.map(point => {
          if (!point.repeatable && point.fields.length === 1) {
            return <div key={point.key} data-staff-info-point={point.key} className="min-w-0">{input(point, point.fields[0])}</div>;
          }
          return <fieldset key={point.key} data-staff-info-point={point.key} className="min-w-0 space-y-3 rounded-lg border border-line px-3 pb-3 pt-1 sm:col-span-2 sm:px-4">
            <legend className="max-w-full break-words px-1 text-sm font-semibold leading-relaxed text-ink">{point.label}</legend>
            {point.repeatable ? <>
              {rows[point.key].map((row, index) => <div key={row.id} className="space-y-2 rounded-lg bg-background p-3">
                <div className="flex justify-end">
                  <Button type="button" variant="ghost" size="icon" className="text-red-700 hover:bg-red-50"
                    aria-label={`${point.label} မှတ်တမ်း ${rowNumber.format(index + 1)} ဖယ်ရှားရန်`} onClick={() => removeRow(point.key, row.id)}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">{point.fields.map(field => input(point, field, row))}</div>
              </div>)}
              <Button type="button" variant="outline" size="sm" className={profileSecondaryButton}
                aria-label={`${point.label} မှတ်တမ်းထည့်ရန်`} onClick={() => appendRow(point.key)}>
                <Plus aria-hidden="true" /> မှတ်တမ်းထည့်ရန်
              </Button>
            </> : <div className="grid gap-3 sm:grid-cols-2">{point.fields.map(field => input(point, field))}</div>}
          </fieldset>;
        })}
      </div>
      {!inline && <div className="sticky bottom-0 z-10 space-y-2 bg-surface pb-1">
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
        <div className="modal-actions">
          <Button type="button" variant="outline" className={profileSecondaryButton} onClick={onClose}>Cancel</Button>
          <Button type="submit" className="focus-visible:ring-sidebar-ring" disabled={preparing}>{saveLabel}</Button>
        </div>
      </div>}
    </form>;

  if (inline) return content;
  return <Modal open onOpenChange={open => { if (!open) onClose?.(); }} title={editLabel} description={employee.name}
    className="sm:max-w-2xl" onEscapeKeyDown={event => {
      if (openChoice) {
        event.preventDefault();
        setOpenChoice('');
      }
    }}>
    {content}
  </Modal>;
}

export default function StaffInformationProfile({ employee, preset, actionHost, inline = false }: {
  employee: Employee;
  preset: StaffInformationPreset;
  actionHost: HTMLElement | null;
  inline?: boolean;
}) {
  const { employeeRaces, employeeReligions, departments, employeeCodeRecords } = useStore();
  const [editing, setEditing] = useState(false);
  const catalogs: Catalogs = {
    race: employeeRaces,
    religion: employeeReligions,
    department: departments.map(name => ({ id: name, name })),
    nationality: employeeCodeRecords.nationality,
    occupation: employeeCodeRecords.occupation,
    country: employeeCodeRecords.country,
    subject: employeeCodeRecords.subject,
    course: employeeCodeRecords.course,
  };

  if (inline) return <StaffInformationEditor employee={employee} preset={preset} catalogs={catalogs} inline />;

  return <>
    <ProfileActions host={actionHost}>
      <Button type="button" size="sm" className="focus-visible:ring-sidebar-ring" aria-label={editLabel} onClick={() => setEditing(true)}>
        <span className="sm:hidden">Edit details</span><span className="hidden sm:inline">{editLabel}</span>
      </Button>
    </ProfileActions>
    <StaffInformationSummary employee={employee} preset={preset} catalogs={catalogs} />
    {editing && <StaffInformationEditor employee={employee} preset={preset} catalogs={catalogs} onClose={() => setEditing(false)} />}
  </>;
}
