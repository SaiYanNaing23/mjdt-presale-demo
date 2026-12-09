import { useRef, useState } from 'react';
import { ChevronRight, ChevronsUpDown, Leaf, LogOut, UserRound, X } from 'lucide-react';
import { Avatar } from './ui';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu';
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarHeader, SidebarMenu,
  SidebarMenuButton, SidebarMenuItem, SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem,
  useSidebar,
} from './ui/sidebar';
import { dashboardDestination, modules, settingsModule, systemAdminMenuId, userDetailsPath, type WorkspaceMenuLink, type WorkspaceMenuRoot } from '../navigation';
import { useStore } from '../store';
import { systemAdminLabel } from '../systemAdmin';
export function AppSidebar({ navigation, activeRoot, activeLink }: {
  navigation: readonly WorkspaceMenuRoot[]; activeRoot?: string; activeLink?: string;
}) {
  const { currentUser, currentRole, settings, systemAdminLocale, signOut } = useStore();
  const companyLogo = settings.companyProfile.logo;
  const { state, isMobile, setOpen, setOpenMobile } = useSidebar();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const footerRef = useRef<HTMLDivElement>(null);
  const compact = !isMobile && state === 'collapsed';

  function moduleToggle(label: string) {
    if (compact) {
      setOpen(true);
      setExpanded(label);
    } else {
      setExpanded(current => current === label ? null : label);
    }
  }
  function closeMobile() {
    if (isMobile) setOpenMobile(false);
  }
  function linkProps(item: WorkspaceMenuLink) {
    return { href: item.href, target: item.external ? '_blank' : undefined, rel: item.external ? 'noopener noreferrer' : undefined,
      'aria-current': activeLink === item.id ? 'page' as const : undefined, onClick: closeMobile };
  }

  function directLink(root: WorkspaceMenuRoot, item: WorkspaceMenuLink) {
    return <SidebarMenuItem key={root.id}>
      <SidebarMenuButton asChild isActive={activeLink === item.id} tooltip={root.label}>
        <a {...linkProps(item)} aria-label={root.label}>
          <root.icon /><span>{root.label}</span>
        </a>
      </SidebarMenuButton>
    </SidebarMenuItem>;
  }

  function moduleItem(root: WorkspaceMenuRoot) {
    if (!root.links.length && root.primary) return directLink(root, root.primary);
    const usesSettingsLabels = root.id === settingsModule.label || root.id === systemAdminMenuId;
    const label = (value: string) => usesSettingsLabels ? systemAdminLabel(systemAdminLocale, value) : value;
    const visibleLinks = root.primary ? [{ ...root.primary, label: `Open ${root.label}` }, ...root.links] : root.links;
    const open = !compact && expanded === root.id;
    const menuId = `menu-${root.id.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`;
    const sections = new Map<string, WorkspaceMenuLink[]>();
    for (const link of visibleLinks) {
      const section = link.section ?? '';
      const links = sections.get(section) ?? [];
      links.push(link);
      sections.set(section, links);
    }

    function subLink(link: WorkspaceMenuLink) {
      return <SidebarMenuSubItem key={link.id}>
        <SidebarMenuSubButton {...linkProps(link)} isActive={activeLink === link.id}>
          <span>{label(link.label)}</span>
        </SidebarMenuSubButton>
      </SidebarMenuSubItem>;
    }

    function sectionItem([section, links]: [string, WorkspaceMenuLink[]], index: number) {
      if (!section) return links.map(subLink);
      const id = `${menuId}-section-${index}`;
      const sectionKey = JSON.stringify([root.id, section]);
      const sectionOpen = expandedSections[sectionKey] ?? false;
      const trigger = <button type="button" aria-expanded={sectionOpen} aria-controls={id}
        aria-label={modules.some(item => item.label === section) ? `${section} programs` : undefined}
        className={usesSettingsLabels ? 'w-full text-left' : 'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs font-bold text-sidebar-foreground hover:bg-sidebar-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-sidebar-ring'}
        onClick={() => setExpandedSections(current => ({ ...current, [sectionKey]: !current[sectionKey] }))}>
        <span className="min-w-0 break-words">{label(section)}</span><ChevronRight size={13} className={`nav-chevron ${sectionOpen ? 'is-open' : ''}`} aria-hidden="true" />
      </button>;
      return <SidebarMenuSubItem key={section}>
        {usesSettingsLabels ? <SidebarMenuSubButton asChild>{trigger}</SidebarMenuSubButton> : trigger}
        <div id={id} hidden={!sectionOpen}>
          <SidebarMenuSub className="mx-1.5 pl-1.5 pr-0">{links.map(subLink)}</SidebarMenuSub>
        </div>
      </SidebarMenuSubItem>;
    }

    return <SidebarMenuItem key={root.id}>
      <SidebarMenuButton tooltip={label(root.label)} aria-label={label(root.label)} aria-controls={menuId}
        aria-expanded={open} onClick={() => moduleToggle(root.id)} isActive={activeRoot === root.id}>
        <root.icon /><span>{label(root.label)}</span>
        {!compact && <ChevronRight className={`nav-chevron ${open ? 'is-open' : ''}`} />}
      </SidebarMenuButton>
      <div id={menuId} hidden={!open}>
        <SidebarMenuSub>{[...sections].map(sectionItem)}</SidebarMenuSub>
      </div>
    </SidebarMenuItem>;
  }

  return <Sidebar collapsible="icon" className="hr-sidebar">
    <SidebarHeader>
      <a href={`#/${dashboardDestination.path}`} className="hr-brand" aria-label={`People HR ${dashboardDestination.label}`} onClick={closeMobile}>
        {companyLogo ? <img src={companyLogo} alt={`${settings.company} logo`} className="company-brand-icon" />
          : <span className="brand-icon"><Leaf size={20} fill="currentColor" /></span>}
        {!compact && <span className="flex min-w-0 items-baseline">
          <strong className="truncate" title={settings.company}>{settings.company}</strong><small className="shrink-0">People HR</small>
        </span>}
      </a>
      {isMobile && <button type="button" aria-label="Close navigation" className="drawer-close" onClick={closeMobile}><X size={18} /></button>}
    </SidebarHeader>
    <SidebarContent>
      <SidebarGroup>
        <nav aria-label="Workspace modules">
          <SidebarMenu>
            {navigation.map(moduleItem)}
          </SidebarMenu>
        </nav>
      </SidebarGroup>
    </SidebarContent>
    <SidebarFooter ref={footerRef}>
      {currentUser && <DropdownMenu modal={false}>
        <DropdownMenuTrigger type="button" openOnHover={!isMobile} closeDelay={150}
          className="sidebar-account w-full shrink-0 rounded-md text-left hover:bg-sidebar-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-sidebar-ring data-[popup-open]:bg-sidebar-accent"
          aria-label={`Account menu for ${currentUser.name}`}>
          <Avatar name={currentUser.name} small index={1} />
          {!compact && <>
            <span className="min-w-0 flex-1"><strong className="truncate">{currentUser.name}</strong><small className="truncate">{currentRole?.name}</small></span>
            <ChevronsUpDown size={13} className="shrink-0 text-muted" aria-hidden="true" />
          </>}
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" container={isMobile ? footerRef : undefined} className="w-[var(--anchor-width)]" aria-label="Account actions">
          <DropdownMenuItem render={<a href={`#/${userDetailsPath}`} />} onClick={closeMobile}>
            <UserRound size={15} aria-hidden="true" /> Profile settings
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => { window.location.hash = '/overview'; signOut(); }}>
            <LogOut size={15} aria-hidden="true" /> Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>}
    </SidebarFooter>
  </Sidebar>;
}
