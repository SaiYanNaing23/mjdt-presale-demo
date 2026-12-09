import { useState, type FormEvent } from 'react';
import { Leaf, LogOut } from 'lucide-react';
import { Avatar, Badge } from '../components/ui';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { DEFAULT_ADMIN_USERNAME, DEFAULT_ADMIN_PASSWORD, canAccessModule, type UserAccount } from '../accessControl';
import { employeeProfilePath } from '../navigation';
import { useStore } from '../store';
import { userExtraFields } from './UserAccountEntry';

const inputStyle = 'h-10 border-line bg-surface font-normal focus-visible:ring-sidebar-ring';
const labelStyle = 'grid min-w-0 gap-2 text-sm font-semibold text-ink';
const formText = (data: FormData, key: string) => String(data.get(key) ?? '');

export function SignInPage() {
  const { signIn } = useStore();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError('');
    try {
      const failure = await signIn(formText(form, 'username'), formText(form, 'password'));
      if (failure) setError(failure);
    } catch {
      setError('Sign-in is unavailable. Open the demo on localhost and try again.');
    } finally {
      setPending(false);
    }
  }

  return <main className="grid min-h-dvh place-items-center bg-background p-4 sm:p-8">
    <section className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
      <span className="mb-4 inline-flex size-10 items-center justify-center rounded-lg bg-brand text-white"><Leaf size={19} aria-hidden="true" /></span>
      <h1 className="page-title">Sign in to People HR</h1>
      <p className="mt-2 text-sm leading-relaxed text-ink/70">Use your account for this browser demo.</p>
      <form className="mt-5 space-y-4" onSubmit={submit} onChange={() => setError('')}>
        <label className={labelStyle}>Username
          <Input className={inputStyle} name="username" autoComplete="username" required autoFocus />
        </label>
        <label className={labelStyle}>Password
          <Input type="password" className={inputStyle} name="password" autoComplete="current-password" required />
        </label>
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
        <Button type="submit" className="w-full focus-visible:ring-sidebar-ring" disabled={pending}>
          {pending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <details className="mt-5 rounded-lg bg-background px-3 py-2 text-xs text-ink/70">
        <summary className="cursor-pointer font-semibold">Initial demo administrator</summary>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 break-words">
          <dt>Username</dt><dd className="font-mono">{DEFAULT_ADMIN_USERNAME}</dd>
          <dt>Password</dt><dd className="font-mono">{DEFAULT_ADMIN_PASSWORD}</dd>
        </dl>
      </details>
    </section>
  </main>;
}

function ProfileDetailsForm({ user }: { user: UserAccount }) {
  const { saveUserDetails, toast } = useStore();
  const [error, setError] = useState('');
  const extraFields = user.employeeId ? userExtraFields.filter(field => field.key === 'mobile') : userExtraFields;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const failure = saveUserDetails(user.id, {
      username: formText(form, 'username'), name: formText(form, 'name'),
      email: formText(form, 'email'), phone: formText(form, 'phone'),
      ...Object.fromEntries(extraFields.map(field => [field.key, formText(form, field.key)])),
    });
    setError(failure ?? '');
    if (!failure) toast('User details saved.');
  }

  return <form className="space-y-4 p-4 sm:p-6" onSubmit={submit} onChange={() => setError('')}>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className={labelStyle}>Full name
        <Input className={inputStyle} name="name" autoComplete="name" defaultValue={user.name} required maxLength={100} />
      </label>
      <label className={labelStyle}>Username
        <Input className={inputStyle} name="username" autoComplete="username" defaultValue={user.username} required maxLength={60} />
      </label>
      <label className={labelStyle}>Email
        <Input className={inputStyle} type="email" name="email" autoComplete="email" defaultValue={user.email} required maxLength={150} />
      </label>
      <label className={labelStyle}>Phone
        <Input className={inputStyle} type="tel" name="phone" autoComplete="tel" defaultValue={user.phone} maxLength={40} />
      </label>
      {extraFields.map(field => <label key={field.key} className={labelStyle}>{field.label}
        <Input className={inputStyle} type={'type' in field ? field.type : 'text'} name={field.key}
          defaultValue={user[field.key]} maxLength={field.maxLength} />
      </label>)}
    </div>
    {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
    <div className="flex justify-end"><Button type="submit">Save user details</Button></div>
  </form>;
}

function PasswordForm({ user }: { user: UserAccount }) {
  const { changeUserPassword, toast } = useStore();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const target = event.currentTarget;
    const form = new FormData(target);
    const password = formText(form, 'password');
    if (password !== formText(form, 'confirmation')) {
      setError('The passwords must match.');
      return;
    }
    setPending(true);
    setError('');
    try {
      const failure = await changeUserPassword(user.id, password, formText(form, 'currentPassword') || undefined);
      if (failure) setError(failure);
      else {
        target.reset();
        toast('Password changed.');
      }
    } catch {
      setError('Password changes are unavailable. Open the demo on localhost and try again.');
    } finally {
      setPending(false);
    }
  }

  return <section className="panel p-4 sm:p-6" aria-labelledby="user-password-heading">
    <h2 id="user-password-heading" className="font-extrabold text-ink">Change password</h2>
    <form className="mt-4 space-y-4" onSubmit={submit} onChange={() => setError('')}>
      {user.hasPassword && <label className={labelStyle}>Current password
        <Input type="password" className={inputStyle} name="currentPassword" autoComplete="current-password" required />
      </label>}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelStyle}>New password
          <Input type="password" className={inputStyle} name="password" autoComplete="new-password" required minLength={8} maxLength={128} />
        </label>
        <label className={labelStyle}>Confirm password
          <Input type="password" className={inputStyle} name="confirmation" autoComplete="new-password" required minLength={8} maxLength={128} />
        </label>
      </div>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <div className="flex justify-end"><Button type="submit" variant="outline" disabled={pending}>
        {pending ? 'Saving…' : 'Save password'}
      </Button></div>
    </form>
  </section>;
}

export function UserDetails({ includeStaffIdentity = false }: { includeStaffIdentity?: boolean } = {}) {
  const { currentUser, currentRole, accessRoles, employees, signOut } = useStore();
  if (!currentUser) return null;
  const employee = includeStaffIdentity ? employees.find(person => person.id === currentUser.employeeId) : undefined;
  const roleNames = currentUser.roleIds.flatMap(id => accessRoles.find(role => role.id === id)?.name ?? []);

  return <div className="space-y-4">
    <section className="panel" aria-label="My account">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 sm:p-6">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={currentUser.name} />
          <div className="min-w-0">
            <h2 className="break-words text-base font-extrabold text-ink">{currentUser.name}</h2>
            {currentUser.employeeId && <p className="text-xs text-ink/70">{currentUser.employeeId}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {roleNames.map(role => <Badge key={role}>{role}</Badge>)}
          <Button type="button" variant="outline" size="sm" onClick={() => { window.location.hash = '/overview'; signOut(); }}>
            <LogOut aria-hidden="true" /> Sign out
          </Button>
        </div>
      </div>
      <ProfileDetailsForm key={JSON.stringify([currentUser.id, currentUser.username, currentUser.name, currentUser.email, currentUser.phone,
        currentUser.nrcNumber, currentUser.designation, currentUser.mobile])} user={currentUser} />
      {employee && <section className="border-t border-line p-4 sm:p-6" aria-label="Staff identity">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-ink">Staff identity</h3>
          {canAccessModule(currentRole, 'employees') && <a className="text-sm font-semibold text-brand underline underline-offset-2"
            href={`#/${employeeProfilePath(employee.id)}`}>Open employee profile</a>}
        </div>
        <dl className="mt-3 grid gap-3 sm:grid-cols-3">
          {[
            ['Staff no.', employee.id], ['Designation', employee.role], ['NRC', employee.nrcNumber],
          ].map(([label, value]) => <div className="min-w-0" key={label}>
            <dt className="text-xs text-ink/70">{label}</dt>
            <dd className="mt-1 break-words text-sm font-semibold text-ink">{value || 'Not recorded'}</dd>
          </div>)}
        </dl>
      </section>}
    </section>
    <PasswordForm user={currentUser} />
    <p className="px-1 text-xs text-ink/70">Demo accounts are stored in this browser.</p>
  </div>;
}
