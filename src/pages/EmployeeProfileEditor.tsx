import { useId, useLayoutEffect, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { DatePicker, TimePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { EmployeeCatalogTextInput } from './EmployeeCatalogField';
import { useEmployeeProfileDraft } from './EmployeeProfileDraft';
import { EmployeeProfilePhotoField } from './EmployeeProfilePhotoField';
import type { EmployeeProfileTab } from './EmployeeProfileTabs';

type ProfileFieldControl = {
  name: string;
  defaultValue: string;
  autoFocus: boolean;
  onValueChange: () => void;
};

export type ProfileFormField = {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'date' | 'time' | 'number' | 'tel' | 'checkbox';
  required?: boolean;
  maxLength?: number;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  inputMode?: 'numeric' | 'tel';
  pattern?: string;
  placeholder?: string;
  options?: readonly { value: string; label: string }[];
  searchable?: boolean;
  catalogText?: boolean;
  optionScope?: string;
  onInputChange?: (value: string) => void;
  renderControl?: (control: ProfileFieldControl) => ReactNode;
};

type ProfileDialog = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
};

type ProfileFormValues = Record<string, string>;
type ProfileFormFields = {
  fields: readonly ProfileFormField[];
  values: Record<string, string | undefined>;
  initialPhoto?: string;
};

type ProfileEditorProps = ProfileDialog & ProfileFormFields & {
  dialogProps?: Pick<ComponentProps<typeof Modal>, 'className' | 'onEscapeKeyDown'>;
  saveLabel: string;
  onSave: (values: ProfileFormValues) => string | null;
};

export const profileSecondaryButton = 'border-line bg-surface text-ink hover:bg-brand-light hover:text-brand focus-visible:ring-sidebar-ring';

export function ProfileActions({ host, children }: { host: HTMLElement | null; children: ReactNode }) {
  return host ? createPortal(children, host) : null;
}

export function ProfileFields({ fields }: { fields: Record<string, ReactNode> }) {
  return <dl className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
    {Object.entries(fields).map(([label, value]) => <div key={label} className="min-w-0 border-b border-line py-3">
      <dt className="text-sm text-ink/70">{label}</dt>
      <dd className="mt-1 break-words text-sm font-semibold text-ink">{value}</dd>
    </div>)}
  </dl>;
}

function readProfileForm(form: HTMLFormElement, fields: readonly ProfileFormField[], withPhoto: boolean): ProfileFormValues {
  const data = new FormData(form);
  const values = Object.fromEntries(fields.map(({ name }) => [name, String(data.get(name) ?? '').trim()]));
  if (withPhoto) values.photo = String(data.get('photo') ?? '');
  return values;
}

function requiredFieldError(fields: readonly ProfileFormField[], values: ProfileFormValues) {
  const missing = fields.find(({ name, required }) => required && !values[name]);
  return missing ? `Enter ${missing.label.toLowerCase()}.` : null;
}

function ProfileInputs({ fields, values, inline = false, openSearchField, onSearchFieldChange, onChange }: Omit<ProfileFormFields, 'initialPhoto'> & {
  inline?: boolean;
  openSearchField: string;
  onSearchFieldChange: (name: string, open: boolean) => void;
  onChange?: () => void;
}) {
  const formId = useId();
  return <div className="grid gap-4 sm:grid-cols-2">
    {fields.map(({ name, label, options, searchable, catalogText, optionScope, renderControl, onInputChange, ...inputProps }, index) => {
      const defaultValue = values[name] ?? '';
      const autoFocus = !inline && index === 0;
      const id = `${formId}-${name}`;
      const changeSearchOpen = (next: boolean) => onSearchFieldChange(name, next);
      const changeValue = (value: string) => { onChange?.(); onInputChange?.(value); };
      if (renderControl) {
        return <div key={name} className="min-w-0 sm:col-span-2">
          {renderControl({ name, defaultValue, autoFocus, onValueChange: () => onChange?.() })}
        </div>;
      }
      if (inputProps.type === 'date') {
        return <DatePicker key={name} name={name} label={label} defaultValue={defaultValue}
          required={inputProps.required} autoFocus={autoFocus} onValueChange={onChange}
          min={typeof inputProps.min === 'string' ? inputProps.min : undefined}
          max={typeof inputProps.max === 'string' ? inputProps.max : undefined}
          className="grid min-w-0 gap-2 text-sm font-semibold text-ink" />;
      }
      if (inputProps.type === 'time') {
        return <TimePicker key={name} name={name} label={label} defaultValue={defaultValue}
          required={inputProps.required} autoFocus={autoFocus}
          className="grid min-w-0 gap-2 text-sm font-semibold text-ink" />;
      }
      if (inputProps.type === 'checkbox') {
        return <div key={name} className="flex min-w-0 items-center gap-2 rounded-md border border-line bg-background px-3 py-2.5">
          <Checkbox id={id} name={name} value="on" defaultChecked={defaultValue === 'on'} required={inputProps.required} autoFocus={autoFocus}
            onCheckedChange={onInputChange && (checked => changeValue(checked ? 'on' : ''))} />
          <label htmlFor={id} className="cursor-pointer text-sm font-semibold text-ink">{label}</label>
        </div>;
      }
      if (options && catalogText) {
        return <div key={name} className="grid min-w-0 gap-2 text-sm font-semibold text-ink">
          <label htmlFor={id}>{label}{inputProps.required && <span aria-hidden="true" className="ml-1 text-brand">*</span>}</label>
          <EmployeeCatalogTextInput {...inputProps} id={id} name={name} label={label} options={options}
            defaultValue={defaultValue} autoFocus={autoFocus} open={openSearchField === name}
            onOpenChange={changeSearchOpen} onValueChange={changeValue} />
        </div>;
      }
      if (options && (searchable || inline)) {
        return <SearchableComboboxField key={`${name}:${optionScope ?? ''}`} id={id} name={name} label={label} options={options}
          defaultValue={defaultValue} autoFocus={autoFocus} required={inputProps.required}
          open={openSearchField === name} onOpenChange={changeSearchOpen} onValueChange={changeValue} />;
      }

      return <label key={name} className="grid min-w-0 gap-2 text-sm font-semibold text-ink">
        <span>{label}{inputProps.required && <span aria-hidden="true" className="ml-1 text-brand">*</span>}</span>
        {options ? <select
          name={name}
          className="select min-w-0 text-sm font-normal focus-visible:outline-brand"
          defaultValue={defaultValue}
          required={inputProps.required}
          autoFocus={autoFocus}
        >
          {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select> : <Input
          {...inputProps}
          name={name}
          defaultValue={defaultValue}
          autoFocus={autoFocus}
          onChange={onInputChange && (event => onInputChange(event.target.value))}
          className="h-10 border-line bg-surface font-normal focus-visible:ring-sidebar-ring"
        />}
      </label>;
    })}
  </div>;
}

export function ProfileEditor({ open, onOpenChange, title, description, fields, values, initialPhoto, dialogProps, saveLabel, onSave }: ProfileEditorProps) {
  const [error, setError] = useState('');
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [openSearchField, setOpenSearchField] = useState('');

  function changeOpen(nextOpen: boolean) {
    setError('');
    setPreparingPhoto(false);
    setOpenSearchField('');
    onOpenChange(nextOpen);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preparingPhoto) return;
    const submitted = readProfileForm(event.currentTarget, fields, initialPhoto !== undefined);
    const result = requiredFieldError(fields, submitted) ?? onSave(submitted);
    if (result) setError(result);
    else changeOpen(false);
  }

  return <Modal open={open} onOpenChange={changeOpen} title={title} description={description} {...dialogProps}
    onEscapeKeyDown={event => {
      if (openSearchField) {
        event.preventDefault();
        setOpenSearchField('');
      } else {
        dialogProps?.onEscapeKeyDown?.(event);
      }
    }}>
    {open && <form className="space-y-5" onSubmit={submit} onChange={() => setError('')}>
      {initialPhoto !== undefined && <EmployeeProfilePhotoField initialPhoto={initialPhoto} preparing={preparingPhoto} onPreparingChange={setPreparingPhoto} />}
      <ProfileInputs fields={fields} values={values} openSearchField={openSearchField}
        onSearchFieldChange={(name, next) => setOpenSearchField(current => next ? name : current === name ? '' : current)}
        onChange={() => setError('')} />
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <div className="modal-actions">
        <Button type="button" variant="outline" className={profileSecondaryButton} onClick={() => changeOpen(false)}>Cancel</Button>
        <Button type="submit" className="focus-visible:ring-sidebar-ring" disabled={preparingPhoto}>{saveLabel}</Button>
      </div>
    </form>}
  </Modal>;
}

export function InlineEmployeeProfileForm({ tab, fields, values, initialPhoto, onSave }: ProfileFormFields & {
  tab: EmployeeProfileTab;
  onSave: (values: ProfileFormValues, changed: ReadonlySet<string>) => string | null;
}) {
  const registerForm = useEmployeeProfileDraft()?.registerForm;
  const formRef = useRef<HTMLFormElement>(null);
  const originalRef = useRef<ProfileFormValues>(undefined);
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [openSearchField, setOpenSearchField] = useState('');
  const current = useRef({ fields, withPhoto: initialPhoto !== undefined, onSave, preparingPhoto });

  useLayoutEffect(() => {
    current.current = { fields, withPhoto: initialPhoto !== undefined, onSave, preparingPhoto };
  }, [fields, initialPhoto, onSave, preparingPhoto]);

  useLayoutEffect(() => {
    const form = formRef.current;
    if (!form || !registerForm) return;
    originalRef.current ??= readProfileForm(form, current.current.fields, current.current.withPhoto);
    const original = originalRef.current;

    return registerForm(tab, () => {
      const latest = current.current;
      if (latest.preparingPhoto) return 'Wait for the profile photo to finish preparing.';
      const submitted = readProfileForm(form, latest.fields, latest.withPhoto);
      const changed = new Set(Object.keys(submitted).filter(name => submitted[name] !== original[name]));
      const invalid = [...form.elements].find((field): field is HTMLInputElement => field instanceof HTMLInputElement
        && (field.validity.badInput || (changed.has(field.name) && !field.validity.valid)));
      if (invalid) return invalid.validationMessage || 'Check the highlighted field.';
      if (!changed.size) return null;
      return requiredFieldError(latest.fields.filter(field => changed.has(field.name)), submitted) ?? latest.onSave(submitted, changed);
    });
  }, [registerForm, tab]);

  return <form ref={formRef} className="space-y-5" onSubmit={event => event.preventDefault()}>
    {initialPhoto !== undefined && <EmployeeProfilePhotoField initialPhoto={initialPhoto}
      preparing={preparingPhoto} onPreparingChange={setPreparingPhoto} />}
    <ProfileInputs fields={fields} values={values} inline openSearchField={openSearchField}
      onSearchFieldChange={(name, next) => setOpenSearchField(currentName => next ? name : currentName === name ? '' : currentName)} />
  </form>;
}

export function ProfileRemoveDialog({ open, onOpenChange, title, description, removeLabel, onRemove }: ProfileDialog & {
  removeLabel: string;
  onRemove: () => string | null;
}) {
  const [error, setError] = useState('');

  function changeOpen(nextOpen: boolean) {
    setError('');
    onOpenChange(nextOpen);
  }

  function remove() {
    const result = onRemove();
    if (result) setError(result);
    else changeOpen(false);
  }

  return <Modal open={open} onOpenChange={changeOpen} title={title} description={description}>
    {error && <p className="mb-4 text-sm text-red-700" role="alert">{error}</p>}
    <div className="modal-actions">
      <Button type="button" variant="outline" className={profileSecondaryButton} autoFocus onClick={() => changeOpen(false)}>Cancel</Button>
      <Button type="button" className="bg-danger text-white hover:bg-danger/90 focus-visible:ring-sidebar-ring" onClick={remove}>{removeLabel}</Button>
    </div>
  </Modal>;
}
