import { Badge } from '../components/ui';
import { Button } from '../components/ui/button';
import { contractAlertDate, isContractReviewDue } from '../contractPolicy';
import { formatDate } from '../data';
import { canAccessWorkspacePath } from '../navigation';
import { currentMovementDate } from '../staffMovement';
import { useStore } from '../store';
import { ProfileFields, profileSecondaryButton } from './EmployeeProfileEditor';

const dateFormat: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };

export function EmployeeContractSummary({ employeeId }: { employeeId: string }) {
  const { contractAlerts, canManageUsers, currentRole, currentUser, isWorkspaceAdmin } = useStore();
  const contract = contractAlerts.find(record => record.employeeId === employeeId);
  const alertDate = contract && contractAlertDate(contract.expires);
  const showAction = canManageUsers && canAccessWorkspacePath('employees/contracts', currentRole, isWorkspaceAdmin, currentUser?.employeeId);

  return <section className="mt-6 border-t border-line pt-5" aria-label="Employment contract">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-base font-bold text-ink">Employment contract</h2>
      {showAction && <Button asChild size="sm" variant="outline" className={profileSecondaryButton}>
        <a href={`#/employees/contracts?employee=${encodeURIComponent(employeeId)}`}>{contract ? 'Manage contract' : 'Add contract'}</a>
      </Button>}
    </div>
    {contract ? <ProfileFields fields={{
      'Contract start date': contract.starts ? formatDate(contract.starts, dateFormat) : 'Not recorded',
      'Contract end date': formatDate(contract.expires, dateFormat),
      'Alert date': alertDate ? formatDate(alertDate, dateFormat) : 'Not recorded',
      Status: <span className="flex flex-wrap items-center gap-2">{contract.status}
        {isContractReviewDue(contract, currentMovementDate()) && <Badge tone="orange">Alert active</Badge>}</span>,
    }} /> : <p className="mt-2 text-sm text-ink/70">No contract recorded.</p>}
  </section>;
}
