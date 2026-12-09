import { useState, type FormEvent } from 'react';
import type { UserAccountDraft } from '../accessControl';
import { Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { useStore } from '../store';

export const userExtraFields = [
  { key: 'nrcNumber', label: 'NRC number', maxLength: 128 },
  { key: 'designation', label: 'Designation', maxLength: 128 },
  { key: 'mobile', label: 'Mobile', maxLength: 100, type: 'tel' },
] as const;

const blankDraft: UserAccountDraft = { username: '', name: '', email: '', phone: '', password: '' };
const entryFields = [
  { key: 'username', label: 'Username', maxLength: 60, autoComplete: 'off' },
  { key: 'name', label: 'Full name', maxLength: 100, autoComplete: 'name' },
  { key: 'email', label: 'Email', maxLength: 150, type: 'email', autoComplete: 'email' },
  { key: 'phone', label: 'Phone', maxLength: 40, type: 'tel', autoComplete: 'tel' },
  ...userExtraFields,
] as const;

export function UserAccountEntry({ onClose }: { onClose: () => void }) {
  const { createUserAccount, creatableUserEmployees, toast } = useStore();
  const [draft, setDraft] = useState(blankDraft);
  const [confirmation, setConfirmation] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function selectStaff(employeeId: string) {
    const employee = creatableUserEmployees.find(item => item.id === employeeId);
    setDraft(previous => employee ? {
      ...blankDraft, employeeId: employee.id, username: employee.id.toLowerCase(), name: employee.name,
      email: employee.email, phone: employee.phone ?? '', nrcNumber: employee.nrcNumber, designation: employee.role,
      password: previous.password,
    } : { ...blankDraft, password: previous.password });
    setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (draft.password !== confirmation) {
      setError('The passwords must match.');
      return;
    }
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const addAnother = submitter instanceof HTMLButtonElement && submitter.value === 'add-another';
    setSaving(true);
    try {
      const result = await createUserAccount(draft);
      if (result) {
        setError(result);
        return;
      }
      toast('User account created.');
      if (addAnother) {
        setDraft(blankDraft);
        setConfirmation('');
        setError('');
      } else onClose();
    } catch {
      setError('Account creation is unavailable in this browser.');
    } finally {
      setSaving(false);
    }
  }

  return <Modal open onOpenChange={open => { if (!open && !saving) onClose(); }} title="Add user"
    description="Create a sign-in account or link it to an existing staff record." className="sm:max-w-2xl">
    <form className="space-y-4" onSubmit={submit} onChange={() => setError('')}>
      <SearchableComboboxField id="new-user-staff" label="Staff no." value={draft.employeeId ?? ''} onValueChange={selectStaff}
        options={[{ value: '', label: 'No staff record' }, ...creatableUserEmployees.map(employee => ({ value: employee.id, label: `${employee.name} · ${employee.id}` }))]} />
      <div className="grid gap-4 sm:grid-cols-2">
        {entryFields.map(field => {
          const required = ['name', 'username', 'email'].some(key => field.key === key)
            || (!draft.employeeId && ['phone', 'nrcNumber', 'designation'].some(key => field.key === key));
          return <label key={field.key} className="field min-w-0">{field.label}
            <Input type={'type' in field ? field.type : 'text'} autoComplete={'autoComplete' in field ? field.autoComplete : undefined}
              value={draft[field.key] ?? ''} onChange={event => {
                const value = event.currentTarget.value;
                setDraft(previous => ({ ...previous, [field.key]: value }));
              }}
              maxLength={field.maxLength} required={required} disabled={saving} className="bg-surface" />
          </label>;
        })}
        <label className="field min-w-0">Password
          <Input type="password" name="password" value={draft.password} onChange={event => {
            const password = event.currentTarget.value;
            setDraft(previous => ({ ...previous, password }));
          }} autoComplete="new-password" required minLength={8} maxLength={128} disabled={saving} className="bg-surface" />
        </label>
        <label className="field min-w-0">Confirm password
          <Input type="password" name="confirmation" value={confirmation} onChange={event => setConfirmation(event.currentTarget.value)}
            autoComplete="new-password" required minLength={8} maxLength={128} disabled={saving} className="bg-surface" />
        </label>
      </div>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <div className="modal-actions flex-wrap">
        <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save & View List'}</Button>
        <Button type="submit" variant="outline" disabled={saving} value="add-another">Save &amp; Add Another</Button>
      </div>
    </form>
  </Modal>;
}
