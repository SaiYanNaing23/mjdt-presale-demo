import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Avatar } from '../components/ui';
import { Button } from '../components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { formatDate, type Employee } from '../data';
import { canViewEmployeeWorkExperience, pagePaths } from '../navigation';
import { useStore } from '../store';
import { ProfileFields, profileSecondaryButton } from './EmployeeProfileEditor';
import { EmployeeContactDetails } from './EmployeeProfileChanges';
import { EmployeeProfileDraft, useEmployeeProfileDraft } from './EmployeeProfileDraft';
import { EmployeeProfileTabContent, type EmployeeProfileTab } from './EmployeeProfileTabs';

const profileTabs: { id: EmployeeProfileTab; label: string }[] = [
  { id: 'personal', label: 'Personal details' },
  { id: 'family', label: 'Family Information' },
  { id: 'job', label: 'Job Information' },
  { id: 'work-experience', label: 'Work Experience' },
  { id: 'education', label: 'Education' },
  { id: 'tax', label: 'Tax Information (Myanmar)' },
  { id: 'bank', label: 'Bank Account' },
  { id: 'assets', label: 'Assets' },
  { id: 'shift', label: 'Attendance shift' },
];

type EmployeeProfileProps = { employee?: Employee; onMove: (employee: Employee) => void };

export function EmployeeProfilePage({ employee, onMove }: EmployeeProfileProps) {
  const { canManageUsers, isWorkspaceAdmin, currentUser } = useStore();
  const ownProfile = currentUser?.employeeId === employee?.id && !isWorkspaceAdmin;
  if (!employee || (!canManageUsers && !ownProfile)) return <EmployeeProfile employee={employee} onMove={onMove} />;

  return <EmployeeProfileDraft employee={employee}>
    {draftEmployee => <EmployeeProfile employee={draftEmployee} onMove={() => onMove(employee)} />}
  </EmployeeProfileDraft>;
}

function EmployeeProfile({ employee, onMove }: EmployeeProfileProps) {
  const { canManageUsers, isWorkspaceAdmin, currentRole, currentUser, staffInformationPreset } = useStore();
  const draft = useEmployeeProfileDraft();
  const ownProfile = Boolean(employee && currentUser?.employeeId === employee.id && !isWorkspaceAdmin);
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const tabListRef = useRef<HTMLDivElement>(null);
  const [activeTab, setActiveTab] = useState('personal');
  const [openedTabs, setOpenedTabs] = useState(() => new Set(['personal']));
  const [actionHost, setActionHost] = useState<HTMLDivElement | null>(null);
  const showWorkExperience = canViewEmployeeWorkExperience(currentRole, isWorkspaceAdmin);
  const tabs = showWorkExperience ? profileTabs : profileTabs.filter(tab => tab.id !== 'work-experience');
  const selectedTab = activeTab === 'work-experience' && !showWorkExperience ? 'personal' : activeTab;
  const showActions = canManageUsers || ownProfile && (selectedTab === 'family' || selectedTab === 'education');

  function openTab(tab: string) {
    setActiveTab(tab);
    if (draft) setOpenedTabs(current => current.has(tab) ? current : new Set([...current, tab]));
  }

  function saveProfile() {
    const tab = draft?.saveChanges();
    if (tab) openTab(tab);
  }

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    const list = tabListRef.current;
    const selected = list?.querySelector('[role="tab"][aria-selected="true"]');
    if (!list || !selected || list.scrollWidth <= list.clientWidth) return;

    const viewport = list.getBoundingClientRect();
    const tab = selected.getBoundingClientRect();
    if (tab.left < viewport.left) list.scrollLeft += tab.left - viewport.left;
    else if (tab.right > viewport.right) list.scrollLeft += tab.right - viewport.right;
  }, [selectedTab]);

  return <div>
    <a className="mb-3 inline-block rounded-sm text-sm font-semibold text-brand underline-offset-4 hover:underline" href={`#/${pagePaths.Employees}`}>
      Back to employees
    </a>
    <section className="panel" aria-labelledby={headingId}>
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {employee && <Avatar name={employee.name} photo={employee.photo} />}
          <div className="min-w-0">
            <h1 className="break-words text-xl font-extrabold text-ink sm:text-2xl" id={headingId} ref={headingRef} tabIndex={-1}>
              {employee?.name ?? 'Employee not found'}
            </h1>
            {employee && <p className="mt-1 break-words text-sm text-ink/70">{employee.role} · {employee.staffNo || employee.id}</p>}
          </div>
        </div>
        {employee && showActions && <div className="flex min-w-0 flex-wrap items-center gap-2">
          {isWorkspaceAdmin && <Button type="button" variant="outline" size="sm" className={profileSecondaryButton} aria-label="Move employee" onClick={() => onMove(employee)}>
            <span className="sm:hidden">Move</span><span className="hidden sm:inline">Move employee</span>
          </Button>}
          <div ref={setActionHost} className="flex min-w-0 flex-wrap items-center gap-2" role="group" aria-label="Current tab actions" />
        </div>}
      </header>
      {employee ? <Tabs value={selectedTab} onValueChange={openTab} className="border-t border-line">
        <div className="px-4 pt-1 sm:px-6">
          <TabsList ref={tabListRef} aria-label="Employee information"
            className="flex h-auto w-full justify-start overflow-x-auto overscroll-x-contain rounded-none border-b border-line bg-transparent p-0 [scrollbar-color:#b5cbc0_transparent] [scrollbar-width:thin]">
            {tabs.map(({ id, label }) => <TabsTrigger key={id} value={id}
              className="min-h-11 shrink-0 rounded-none border-b-2 border-transparent px-2.5 py-2 text-[13px] font-semibold focus-visible:ring-inset data-[state=active]:border-brand data-[state=active]:bg-transparent data-[state=active]:shadow-none">
              {label}
            </TabsTrigger>)}
          </TabsList>
        </div>
        {tabs.map(({ id }) => <TabsContent key={`${id}:${draft?.revision ?? 0}`} value={id} className="mt-0 p-4 sm:p-6"
          forceMount={draft && openedTabs.has(id) ? true : undefined} hidden={selectedTab !== id}>
          {(selectedTab === id || draft && openedTabs.has(id)) && <>
            <EmployeeProfileTabContent employee={employee} tab={id} actionHost={showActions && selectedTab === id ? actionHost : null}
              onOpenPayroll={() => openTab('tax')} />
            {id === 'personal' && <>
              {ownProfile && <ProfileFields fields={{
                'Joining date': formatDate(employee.joined),
                ...(staffInformationPreset ? {
                  'NRC number': employee.nrcNumber || 'Not recorded',
                  'Date of birth': employee.dateOfBirth ? formatDate(employee.dateOfBirth) : 'Not recorded',
                } : {}),
              }} />}
              <EmployeeContactDetails employee={employee} />
            </>}
          </>}
        </TabsContent>)}
      </Tabs> : <p className="border-t border-line px-4 py-5 text-sm text-ink/70 sm:px-6">Choose an employee from the directory.</p>}
    </section>
    {draft && <div className="sticky bottom-0 z-20 mt-3 flex flex-wrap items-center justify-end gap-3 rounded-lg border border-line bg-surface px-4 py-3 shadow-sm sm:px-6"
      role="group" aria-label="Profile draft actions">
      {draft.error && <p className="min-w-0 flex-1 basis-full text-sm text-red-700 sm:basis-auto" role="alert">{draft.error}</p>}
      <Button type="button" variant="outline" className={profileSecondaryButton} onClick={draft.cancelChanges}>Cancel</Button>
      <Button type="button" onClick={saveProfile}>Save changes</Button>
    </div>}
  </div>;
}
