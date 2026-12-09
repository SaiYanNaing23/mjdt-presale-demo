import { lazy, Suspense } from 'react';
import { UserDetails } from './UserAccount';

const RolePermissions = lazy(() => import('./RolePermissions').then(module => ({ default: module.RolePermissions })));
const SystemAdminUsersPage = lazy(() => import('./SystemAdminUsers').then(module => ({ default: module.SystemAdminUsersPage })));

type AccountAdminView = 'users' | 'roles' | 'user-detail';

const headings: Record<AccountAdminView, string> = {
  users: 'User',
  roles: 'Role',
  'user-detail': 'User Detail',
};

export function SystemAdminAccountPage({ view }: { view: AccountAdminView }) {
  return <>
    <div className="page-heading"><h1 className="page-title">{headings[view]}</h1></div>
    {view === 'user-detail' ? <div className="max-w-3xl"><UserDetails includeStaffIdentity /></div> :
      <Suspense fallback={<p role="status" className="p-4 text-sm text-ink/70">Loading {view}…</p>}>
        {view === 'roles' ? <RolePermissions /> : <SystemAdminUsersPage />}
      </Suspense>}
  </>;
}
