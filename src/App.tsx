import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Bell, CalendarDays, ChevronRight, ClipboardCheck, Clock3, Search } from 'lucide-react';
import { AppSidebar } from './components/AppSidebar';
import { Avatar, Modal } from './components/ui';
import { Button } from './components/ui/button';
import { SidebarProvider, SidebarTrigger, useSidebar } from './components/ui/sidebar';
import { Pagination, usePagination } from './components/pagination';
import { activeWorkspaceMenu, applicationSettingsPath, attendanceRequestPath, canAccessWorkspacePath, currentDestination, moduleForPath, pagePaths, settingsModule, systemAdminMenuId, systemAdminProgramHref, workspaceMenuNavigation, type WorkspaceMenuLink } from './navigation';
import { systemAdminLabel, systemAdminPath } from './systemAdmin';
import { presentSystemMenuLink } from './systemAdminSite';
import { canReviewAttendanceRequest } from './attendanceRequests';
import { employeeProfileChangesPath } from './peopleManagement';
import { profileChangeLabels } from './employeeProfileChanges';
import { StoreProvider, useStore } from './store';
import { employeeOptionName, type Page } from './data';
import { isStaffMovementKind } from './staffMovement';
import { Dashboard } from './pages/Dashboard';
import { DepartmentsPage, OrganizationPage, EmployeesPage } from './pages/People';
import { OrganizationChartPage } from './pages/OrganizationChart';
import { OrganizationListingPage, OrganizationStructurePage } from './pages/OrganizationStructure';
import { OrganizationCurrencyPage, OrganizationExchangeRatesPage, OrganizationYearEndPage } from './pages/OrganizationManagement';
import { StaffStrengthPage } from './pages/StaffStrength';
import { AttendancePage, OvertimePage } from './pages/Operations';
import { AttendanceProgramPage, OvertimePlansPage, OvertimeSetupPage, OvertimeWeeklyPage } from './pages/AttendancePrograms';
import { OvertimeClassRatesPage } from './pages/OvertimeClassRates';
import { OvertimeWeeklyProcessPage } from './pages/OvertimeWeeklyProcess';
import { LeaveApproversPage } from './pages/ApproverAssignments';
import { AttendanceRecordsPage } from './pages/AttendanceRecords';
import { AttendanceReportsPage } from './pages/AttendanceReports';
import { OvertimeReportsPage } from './pages/OvertimeReports';
import { AttendancePeriodsPage, AttendanceRulesPage } from './pages/AttendanceManagementSetup';
import { LeaveEntitlementsPage } from './pages/LeaveEntitlements';
import { LeaveReportsPage } from './pages/LeaveReports';
import { AttendanceRequestsPage } from './pages/AttendanceRequests';
import { EmployeeReportsPage, MonthlyManpowerPage } from './pages/EmployeePrograms';
import { EmployeeProfileChangesPage } from './pages/EmployeeProfileChanges';
import { EmployeeCodeSetupPage } from './pages/EmployeeCodeSetup';
import { EmployeeStaffOperationsPage } from './pages/EmployeeStaffOperations';
import { EmployeeRegisterReportPage } from './pages/EmployeeRegisterReports';
import { EmployeeMovementReport } from './pages/EmployeeMovementReport';
import { StaffMovementPage } from './pages/StaffMovement';
import { MedicalCheckupsPage } from './pages/MedicalCheckups';
import { CompanyAssetsPage } from './pages/CompanyAssets';
import { TrainingTypesPage } from './pages/TrainingTypes';
import { ContractAlertsPage } from './pages/ContractAlerts';
import { ContractAlertReportPage } from './pages/ContractAlertReport';
import { LeavePage } from './pages/Leave';
import { LeaveHandoverAssignmentDialog } from './pages/LeaveHandover';
import { PayrollPage, ReportsPage } from './pages/Finance';
import { PayrollAdjustments } from './pages/PayrollAdjustments';
import { PayrollBonusPage, PayrollBonusSetupPage } from './pages/PayrollBonus';
import { PayrollFormulaPage } from './pages/PayrollFormula';
import { PayrollHistoryPage } from './pages/PayrollHistory';
import { PayrollInsuranceTypesPage } from './pages/PayrollInsuranceTypes';
import { PayrollProcessPage } from './pages/PayrollProcess';
import { PayrollPayTypesPage, PayrollPeriodsPage } from './pages/PayrollSetup';
import { PayrollSsbRatesPage } from './pages/PayrollSsbRates';
import { PayrollTaxAdjustmentPage } from './pages/PayrollTaxAdjustment';
import { PayrollTaxRatesPage } from './pages/PayrollTaxRates';
import { PerformanceManagementPage } from './pages/PerformanceManagement';
import { RecruitmentPage } from './pages/Recruitment';
import { EmployeePayslipsPage } from './pages/EmployeePayslips';
import { PayrollSettingsPage, PayrollTypeCatalogPage } from './pages/PayrollSettings';
import { EmployeeSettingsPage } from './pages/EmployeeSettings';
import { AttendanceSettingsPage } from './pages/AttendanceSettings';
import { LeaveSettingsPage } from './pages/LeaveSettings';
import { SignInPage } from './pages/UserAccount';
import { SystemAdminAccountPage } from './pages/SystemAdminAccount';
import { SystemAdminBackupPage, SystemAdminEventsPage, SystemAdminVolumePage } from './pages/SystemAdmin';
import { SystemAdminApplicationSettingsPage } from './pages/ApplicationSettings';
import { SystemAdminCulturePage, SystemAdminLanguagePage, SystemAdminResourceTextPage } from './pages/SystemAdminLocale';
import { SystemAdminApplicationPage, SystemAdminMenuGroupingPage, SystemAdminMenuPage } from './pages/SystemAdminSite';

type SearchMatch = { key: string; name: string; kind: string; item?: WorkspaceMenuLink };
const PayrollReportsPage = lazy(() => import('./pages/PayrollReports').then(module => ({ default: module.PayrollReportsPage })));
const PayrollAdjustmentUpload = lazy(() => import('./pages/PayrollAdjustmentUpload').then(module => ({ default: module.PayrollAdjustmentUpload })));


export default function App() {
  return <StoreProvider><SignedInWorkspace /></StoreProvider>;
}

function SignedInWorkspace() {
  const { currentUser } = useStore();
  if (!currentUser) return <SignInPage />;
  return <SidebarProvider defaultOpen={!document.cookie.split('; ').includes('sidebar_state=false')}>
    <Workspace key={currentUser.id} />
  </SidebarProvider>;
}

function Workspace() {
  const [hash, setHash] = useState(() => window.location.hash);
  const { isMobile, open, openMobile } = useSidebar();
  const { employees, leaves, leaveHandoverAssignments, overtime, overtimePlans, attendanceRequests, attendanceShifts, employeeProfileChanges, currentUser, currentRole, isWorkspaceAdmin, canManageUsers, canApproveRequests,
    canReviewOvertimeEntry, canReviewOvertimeRequest, settings, systemAdminLocale, systemAdminSite } = useStore();
  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [personId, setPersonId] = useState('');
  const [inbox, setInbox] = useState(false);
  const [handoverId, setHandoverId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const hadDrawer = useRef(false);
  const employeeId = currentUser?.employeeId;
  const navigation = useMemo(() => workspaceMenuNavigation(systemAdminSite, currentRole, isWorkspaceAdmin, employeeId),
    [systemAdminSite, currentRole, isWorkspaceAdmin, employeeId]);
  const requestedRoute = currentDestination(hash, systemAdminSite);
  const legacyAdminHref = requestedRoute.path === systemAdminPath()
    && canAccessWorkspacePath(requestedRoute.path, currentRole, isWorkspaceAdmin, employeeId)
    ? systemAdminProgramHref(navigation, new URLSearchParams(hash.split('?')[1]).get('section')) : undefined;
  const route = legacyAdminHref ? currentDestination(legacyAdminHref, systemAdminSite) : requestedRoute;

  useEffect(() => {
    function refreshRoute() {
      setHash(window.location.hash);
      setSearch('');
      setSearchFocused(false);
      window.scrollTo(0, 0);
    }
    function searchShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener('hashchange', refreshRoute);
    window.addEventListener('keydown', searchShortcut);
    return () => {
      window.removeEventListener('hashchange', refreshRoute);
      window.removeEventListener('keydown', searchShortcut);
    };
  }, []);
  useEffect(() => {
    if (isMobile && !openMobile && hadDrawer.current) toggleRef.current?.focus();
    hadDrawer.current = openMobile;
  }, [openMobile, isMobile]);
  useEffect(() => {
    if (!legacyAdminHref || window.location.hash !== hash) return;
    window.history.replaceState(window.history.state, '', legacyAdminHref);
    setHash(legacyAdminHref);
  }, [hash, legacyAdminHref]);

  function go(path: string) {
    window.location.hash = '/' + path;
    setSearch('');
    setSearchFocused(false);
    setInbox(false);
  }
  const query = search.trim().toLowerCase();
  const navigationPath = route.employeeProfileId === undefined ? route.path : pagePaths.Employees;
  const group = moduleForPath(navigationPath);
  const routeParams = new URLSearchParams((legacyAdminHref ?? hash).split('?')[1]);
  const menuId = routeParams.get('menu');
  const activeMenu = (menuId && activeWorkspaceMenu(navigation, route.path, menuId))
    || activeWorkspaceMenu(navigation, navigationPath, null);
  const activeRoot = activeMenu ? (activeMenu.root.links.length ? activeMenu.root.id : undefined) : group?.label;
  const activeAlias = activeMenu?.link.configured && menuId === activeMenu.link.id ? activeMenu : undefined;
  const currentLabel = activeAlias ? activeAlias.link.label
    : group === settingsModule ? systemAdminLabel(systemAdminLocale, route.label)
      : !group && activeMenu?.root.primary === activeMenu?.link ? activeMenu?.link.label ?? route.label
        : presentSystemMenuLink(group?.label ?? '', route, systemAdminSite).label;
  const groupLabel = activeAlias && activeAlias.root.primary !== activeAlias.link ? activeAlias.root.label : group === settingsModule
    ? systemAdminLabel(systemAdminLocale, activeMenu?.root.label ?? group.label) : group && (activeMenu?.root.label ?? group.label);
  useEffect(() => { document.title = `${currentLabel} · ${settings.company} · People HR`; }, [currentLabel, settings.company]);
  const canOpen = (path: string) => canAccessWorkspacePath(path, currentRole, isWorkspaceAdmin, employeeId);
  const canSeeEmployees = canOpen('employees');
  const canViewRoute = route.demoApplication ? Boolean(isWorkspaceAdmin || activeMenu)
    : canOpen(navigationPath) && (route.employeeProfileId === undefined || isWorkspaceAdmin
      || employees.some(employee => employee.id === route.employeeProfileId));
  const selectedPerson = canSeeEmployees ? employees.find(e => e.id === personId) : undefined;
  const matches: SearchMatch[] = query ? [
    ...navigation.flatMap(root => [...(root.primary ? [root.primary] : []), ...root.links].flatMap(item => {
      if (item.shortcut) return [];
      const label = root.id === settingsModule.label || root.id === systemAdminMenuId ? systemAdminLabel(systemAdminLocale, item.label) : item.label;
      const name = label === item.label ? item.searchLabel ?? label : label;
      return name.toLowerCase().includes(query) || label.toLowerCase().includes(query) || item.searchLabel?.toLowerCase().includes(query)
        ? [{ key: item.id, name, kind: 'Page', item }] : [];
    })),
    ...(canSeeEmployees ? employees.filter(e => [e.name, e.department, e.id, e.staffNo].join(' ').toLowerCase().includes(query))
      .map(e => ({ key: e.id, name: e.name, kind: e.department })) : []),
  ] : [];
  const searchPage = usePagination(matches, query, 5);
  const reviewerId = isWorkspaceAdmin ? undefined : currentUser?.employeeId;
  const canReview = (request: { employeeId: string; status: string }) => request.status === 'Pending'
    && (isWorkspaceAdmin || request.employeeId !== currentUser?.employeeId);
  const pendingReviews = canManageUsers ? [
    ...(canOpen(employeeProfileChangesPath) ? employeeProfileChanges.filter(canReview) : []).map(request => ({
      id: request.id, employee: request.employeeId, label: `${profileChangeLabels[request.change.kind]} update`,
      path: `${employeeProfileChangesPath}?request=${encodeURIComponent(request.id)}`, icon: ClipboardCheck,
    })),
    ...(canApproveRequests && canOpen('leave') ? leaves.filter(canReview) : []).map(r => ({ id: r.id, employee: r.employeeId, label: r.type, path: 'leave', icon: CalendarDays })),
    ...(canApproveRequests && canOpen('overtime/pending') ? overtime.filter(canReviewOvertimeRequest) : [])
      .map(r => ({ id: r.id, employee: r.employeeId, label: 'Overtime', path: 'overtime/pending', icon: Clock3 })),
    ...(canApproveRequests && canOpen('overtime/plan-approvals') ? overtimePlans.filter(plan => plan.status === 'Pending'
      && canReviewOvertimeEntry(plan.employeeId, plan.approverId, plan.approval)) : [])
      .map(plan => ({ id: plan.id, employee: plan.employeeId, label: 'Overtime plan', path: 'overtime/plan-approvals', icon: Clock3 })),
    ...(canOpen('attendance') ? attendanceRequests.filter(request => canReviewAttendanceRequest(request, reviewerId)) : []).map(r => ({
      id: r.id, employee: r.employeeId, label: r.action, path: attendanceRequestPath(r.id), icon: Clock3,
    })),
  ] : [];
  const handover = leaveHandoverAssignments.find(assignment => assignment.id === handoverId);
  const handoverCount = leaveHandoverAssignments.length;
  const inboxSummary = `${pendingReviews.length} pending reviews${handoverCount ? `, ${handoverCount} leave ${handoverCount === 1 ? 'handover' : 'handovers'}` : ''}`;
  const queue = [
    ...leaveHandoverAssignments.map(assignment => ({ id: assignment.id, label: 'Leave handover', icon: CalendarDays, assignment })),
    ...pendingReviews,
  ];
  const inboxPage = usePagination(queue, String(inbox), 5);

  return <>
    <a href="#main-content" className="skip-link" onClick={event => { event.preventDefault(); document.getElementById('main-content')?.focus(); }}>Skip to content</a>
    <AppSidebar navigation={navigation} activeRoot={activeRoot} activeLink={activeMenu?.link.id} />
    <div className="hr-workspace">
      <header className="topbar">
        <div className="workspace-location">
          <SidebarTrigger ref={toggleRef} aria-label={isMobile ? 'Open navigation' : open ? 'Collapse navigation' : 'Expand navigation'}
            aria-expanded={isMobile ? openMobile : open} />
          {route.path === applicationSettingsPath ? <nav className="breadcrumb" aria-label="Breadcrumb">
            <span>{systemAdminLabel(systemAdminLocale, 'System Admin')}</span>
            <ChevronRight size={13} aria-hidden="true" />
            <span>{systemAdminLabel(systemAdminLocale, 'System')}</span>
            <ChevronRight size={13} aria-hidden="true" /><strong aria-current="page">{currentLabel}</strong>
          </nav> : <div className="breadcrumb"><span>{groupLabel ?? 'Workspace'}</span><ChevronRight size={13} /><strong>{currentLabel}</strong></div>}
        </div>
        <div className="topbar-right">
          <div className="global-search" onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setSearchFocused(false);
          }} onKeyDown={event => { if (event.key === 'Escape') setSearchFocused(false); }}>
            <Search size={16} /><input ref={searchRef} aria-label="Search workspace" placeholder="Search workspace"
              value={search} onFocus={() => setSearchFocused(true)} onChange={event => { setSearch(event.target.value); setSearchFocused(true); }} /><kbd>Ctrl K</kbd>
            {query && searchFocused && <div className="search-results">
              {searchPage.items.map(match => <button key={match.key} onClick={() => {
                if (match.item) {
                  if (match.item.external) {
                    window.open(match.item.href, '_blank', 'noopener,noreferrer');
                    setSearch('');
                  } else go(match.item.href.slice(2));
                } else { setPersonId(match.key); setSearch(''); }
              }}>
                <span>{match.name}<small>{match.kind}</small></span><ArrowRight size={14} />
              </button>)}
              {!matches.length && <p>No matches.</p>}
              <Pagination {...searchPage} />
            </div>}
          </div>
          <span className="demo-chip"><span />Demo</span>
          <button className="notification-button" aria-label={`Open notifications, ${inboxSummary}`} onClick={() => setInbox(true)}>
            <Bell size={19} />{queue.length > 0 && <i />}
          </button>
        </div>
      </header>
      <main id="main-content" className={route.path === 'employees' ? 'main-content employee-directory-main' : 'main-content'} tabIndex={-1}>
        {canViewRoute ? <Content key={navigationPath} route={{ ...route, label: currentLabel }} query={routeParams}
          navigate={page => go(pagePaths[page])} /> : <section className="panel max-w-xl space-y-3 p-6">
          <h1 className="page-title">Access restricted</h1>
          <p className="text-sm text-ink/70">This page is outside your role or staff access.</p>
          <Button asChild variant="outline"><a href="#/overview">Go to dashboard</a></Button>
        </section>}
      </main>
    </div>
    <Modal open={inbox} onOpenChange={setInbox} title={handoverCount ? 'Notifications' : 'Pending reviews'}
      description={handoverCount ? inboxSummary : `${pendingReviews.length} requests`}>
      <div className="inbox-list">{inboxPage.items.map(r => <button key={'assignment' in r ? `handover:${r.id}` : r.id} onClick={() => {
        if ('assignment' in r) {
          setInbox(false);
          setHandoverId(r.assignment.id);
        } else go(r.path);
      }}>
        <span className="inbox-icon"><r.icon size={17} /></span>
        <span><strong>{'assignment' in r ? r.assignment.employeeName : employees.find(e => e.id === r.employee)?.name}</strong>
          <p>{r.label} · {r.id}</p></span><ChevronRight size={15} />
      </button>)}</div>
      <Pagination {...inboxPage} />
    </Modal>
    {handover && <LeaveHandoverAssignmentDialog key={handover.id} assignment={handover} onClose={() => setHandoverId(null)} />}
    <Modal open={!!selectedPerson} onOpenChange={value => { if (!value) setPersonId(''); }} title={selectedPerson?.name ?? 'Employee'} description={selectedPerson?.role ?? ''}>
      {selectedPerson && <div className="search-person-detail"><Avatar name={selectedPerson.name} />
        <dl>{[['Employee ID', selectedPerson.id], ['Department', selectedPerson.department], ['Email', selectedPerson.email],
          ['Shift', selectedPerson.shift ? employeeOptionName(selectedPerson.shift, attendanceShifts) : 'Unassigned']].map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </div>}
    </Modal>
  </>;
}

function Content({ route, query, navigate }: { route: ReturnType<typeof currentDestination>; query: URLSearchParams; navigate: (page: Page) => void }) {
  const { path, employeeProfileId } = route;
  if (route.demoApplication) return <>
    <div className="page-heading"><h1 className="page-title">{route.label}</h1></div>
    <section className="panel max-w-2xl space-y-3 p-5 sm:p-6">
      <p className="text-sm text-ink/75">This route is registered for the demo.</p>
      <p className="break-all font-mono text-sm text-ink">#/{route.demoApplication.path}</p>
    </section>
  </>;
  const [module, view, program] = path.split('/');
  if (module === 'attendance' && view === 'reports') return <AttendanceReportsPage query={query} />;
  if (module === 'leave' && view === 'reports') return <LeaveReportsPage query={query} />;
  if (module === 'overtime' && view === 'reports') {
    const report = query.get('report');
    return report === 'overtime-plan' || report === 'overtime-detail'
      ? <OvertimeReportsPage key={query.toString()} query={query} />
      : <ReportsPage initialCategory="Overtime" />;
  }
  switch (module) {
    case 'organization':
      if (view === 'departments') return <DepartmentsPage />;
      if (view === 'hierarchy') return <OrganizationChartPage />;
      if (view === 'monthly') return <MonthlyManpowerPage />;
      if (view === 'listing') return <OrganizationListingPage />;
      if (view === 'teams' || view === 'sections') return <OrganizationStructurePage key={view} level={view} />;
      if (view === 'currencies') return <OrganizationCurrencyPage />;
      if (view === 'exchange-rates') return <OrganizationExchangeRatesPage />;
      if (view === 'year-end') return <OrganizationYearEndPage />;
      if (view === 'strength') return <StaffStrengthPage view={program === 'organization' ? 'organization' : 'month-year'} />;
      return <OrganizationPage />;
    case 'employees':
      if (path === employeeProfileChangesPath) return <EmployeeProfileChangesPage key={query.get('request')} initialRequestId={query.get('request')} />;
      if (employeeProfileId !== undefined || !view) return <EmployeesPage key={route.recruitmentCandidateId}
        employeeProfileId={employeeProfileId} recruitmentCandidateId={route.recruitmentCandidateId} />;
      if (view === 'medical') return <MedicalCheckupsPage />;
      if (view === 'assets') return <CompanyAssetsPage />;
      if (view === 'training') return <TrainingTypesPage />;
      if (view === 'contracts') return <ContractAlertsPage key={query.get('employee')} targetEmployeeId={query.get('employee')} />;
      if (view === 'code-setup') return <EmployeeCodeSetupPage catalog={program} />;
      if (view === 'movement' && isStaffMovementKind(program)) return <StaffMovementPage kind={program} />;
      if (view === 'movement-report' && !program) return <StaffMovementPage report />;
      if (view === 'movement-report' || view === 'promotion-report') {
        return <EmployeeMovementReport key={path} view={program} promotion={view === 'promotion-report'} />;
      }
      if (view === 'staff-report' && ['award', 'disciplinary', 'work-experience', 'travel'].includes(program)) {
        return <EmployeeStaffOperationsPage register={program} report />;
      }
      if (view === 'staff-report' && program === 'contract-alerts') return <ContractAlertReportPage />;
      if (view === 'staff-report') return <EmployeeRegisterReportPage view={program} />;
      if (view === 'training-report') return <EmployeeRegisterReportPage view={program === 'year' ? 'training-year' : 'training-organization'} />;
      if (['award', 'disciplinary', 'travel', 'activities', 'staff-welfare'].includes(view)) {
        return <EmployeeStaffOperationsPage register={view} />;
      }
      return <EmployeeReportsPage />;
    case 'attendance':
      if (view === 'periods') return <AttendancePeriodsPage />;
      if (view === 'rules') return <AttendanceRulesPage />;
      if (view === 'checking') return <AttendanceRecordsPage checking />;
      if (view === 'records') return <AttendanceRecordsPage />;
      if (view === 'requests') return <AttendanceRequestsPage />;
      return !view || view === 'shifts' ? <AttendancePage view={view} /> : <AttendanceProgramPage view={view} />;
    case 'leave':
      if (view === 'entitlements') return <LeaveEntitlementsPage />;
      if (view === 'approvers') return <LeaveApproversPage />;
      const requestId = view === 'approve' ? query.get('request') : null;
      return <LeavePage key={requestId} view={view} requestId={requestId} />;
    case 'overtime':
      if (view === 'plans' || view === 'plan-approvals') return <OvertimePlansPage approvals={view === 'plan-approvals'} />;
      if (view === 'setup') return <OvertimeSetupPage requestedTab={query.get('tab')} />;
      if (view === 'class-rates') return <OvertimeClassRatesPage />;
      if (view === 'weekly-process') return <OvertimeWeeklyProcessPage />;
      if (view === 'weekly') return <OvertimeWeeklyPage />;
      return <OvertimePage view={view} />;
    case 'payroll': {
      if (view === 'reports') {
        const filters = new URLSearchParams(query);
        if (program) filters.set('report', program);
        return <Suspense fallback={<p className="text-sm text-muted" role="status">Loading payroll report…</p>}>
          <PayrollReportsPage query={filters} />
        </Suspense>;
      }
      if (view === 'periods') return <PayrollPeriodsPage />;
      if (view === 'ssb-rates') return <PayrollSsbRatesPage />;
      if (view === 'pay-types') return <PayrollPayTypesPage />;
      if (view === 'formula') return <PayrollFormulaPage />;
      if (view === 'allowance-types' || view === 'deduction-types') return <PayrollTypeCatalogPage kind={view === 'allowance-types' ? 'allowance' : 'deduction'} />;
      if (view === 'insurance-types') return <PayrollInsuranceTypesPage />;
      if (view === 'tax-adjustment') return <PayrollTaxAdjustmentPage />;
      if (view === 'tax-rates') return <PayrollTaxRatesPage />;
      if (view === 'allowance-upload-by-type' || view === 'deduction-upload-by-type' || view === 'fixed-allowance-upload') {
        return <Suspense fallback={<p className="text-sm text-muted" role="status">Loading payroll upload…</p>}>
          <PayrollAdjustmentUpload kind={view === 'deduction-upload-by-type' ? 'deduction' : 'allowance'} fixed={view === 'fixed-allowance-upload'} />
        </Suspense>;
      }
      if (view === 'process') return <PayrollProcessPage />;
      if (view === 'history-update') return <PayrollHistoryPage />;
      if (view === 'bonus' || view === 'bonus-listing') return <PayrollBonusPage listing={view === 'bonus-listing'} query={query} />;
      if (view === 'bonus-setup') return <PayrollBonusSetupPage />;
      if (view === 'allowances' || view === 'fixed-allowances' || view === 'deductions' || view === 'fixed-deductions') {
        return <PayrollAdjustments view={view} />;
      }
      const groupId = query.get('group');
      return <PayrollPage key={groupId} view={view} initialGroupId={groupId} />;
    }
    case 'performance': return <PerformanceManagementPage view={view} />;
    case 'recruitment': return <RecruitmentPage view={view} />;
    case 'payslips': return <EmployeePayslipsPage />;
    case 'reports': return <ReportsPage />;
    case 'settings':
      if (view === 'system-admin') {
        if (program === 'users' || program === 'roles' || program === 'user-detail') return <SystemAdminAccountPage view={program} />;
        if (program === 'culture') return <SystemAdminCulturePage />;
        if (program === 'language') return <SystemAdminLanguagePage />;
        if (program === 'resource-text') return <SystemAdminResourceTextPage />;
        if (program === 'menu') return <SystemAdminMenuPage />;
        if (program === 'application') return <SystemAdminApplicationPage />;
        if (program === 'menu-grouping') return <SystemAdminMenuGroupingPage />;
        if (program === 'application-settings') return <SystemAdminApplicationSettingsPage />;
        if (program === 'events' || program === 'log') return <SystemAdminEventsPage log={program === 'log'} />;
        if (program === 'employee-volume' || program === 'mobile-volume') return <SystemAdminVolumePage mobile={program === 'mobile-volume'} />;
        if (program === 'backup') return <SystemAdminBackupPage />;
      }
      if (view === 'payroll') return <PayrollSettingsPage />;
      if (view === 'employee') return <EmployeeSettingsPage />;
      if (view === 'attendance') return <AttendanceSettingsPage />;
      if (view === 'leave') return <LeaveSettingsPage />;
      break;
  }
  return <Dashboard navigate={navigate} />;
}
