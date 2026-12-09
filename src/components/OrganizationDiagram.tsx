import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { BriefcaseBusiness, Building, Building2, ChevronDown, Layers3, Users } from 'lucide-react';
import {
  type OrganizationDepartment,
  type OrganizationTeam,
} from '../organizationChart';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible';
import '../organizationDiagram.css';

const headcount = (count: number) => `${count} ${count === 1 ? 'employee' : 'employees'}`;
const employeesPerPrintSheet = 5;

function lastOrAppend<T extends { name: string }>(siblings: T[], name: string, create: () => T): T {
  const last = siblings.at(-1);
  if (last?.name === name) return last;
  const next = create();
  siblings.push(next);
  return next;
}

function departmentPrintSheets(department: OrganizationDepartment): OrganizationDepartment[] {
  const sheets: OrganizationDepartment[] = [];
  let employeeCount = 0;
  for (const team of department.teams) {
    for (const section of team.sections) {
      for (const position of section.positions) {
        for (const employee of position.employees) {
          if (employeeCount % employeesPerPrintSheet === 0) sheets.push({ ...department, teams: [] });
          const sheet = sheets[sheets.length - 1];
          const teamBranch = lastOrAppend(sheet.teams, team.name, () => ({ ...team, sections: [] }));
          const sectionBranch = lastOrAppend(teamBranch.sections, section.name, () => ({ ...section, positions: [] }));
          const positionBranch = lastOrAppend(sectionBranch.positions, position.name, () => ({ ...position, employees: [] }));
          positionBranch.employees.push(employee);
          employeeCount += 1;
        }
      }
    }
  }
  if (!sheets.length) return [department];
  const printTeams = sheets.flatMap(sheet => sheet.teams);
  for (const team of department.teams) {
    if (!team.employeeCount) {
      sheets[0].teams.push(team);
    } else {
      const branch = printTeams.find(item => item.name === team.name);
      branch?.sections.push(...team.sections.filter(section => !section.employeeCount));
    }
  }
  return sheets;
}

function DiagramNode({ level, name, detail, icon, children, interactive, defaultOpen }: {
  level: 'company' | 'department' | 'team' | 'section' | 'position' | 'employee';
  name: string;
  detail: string;
  icon: ReactNode;
  children?: ReactNode;
  interactive?: boolean;
  defaultOpen?: boolean;
}) {
  const card = <>
    <span className="org-diagram-icon" aria-hidden="true">{icon}</span>
    <span className="org-diagram-text">
      <small>{level}</small>
      <strong>{name}</strong>
      <span className="org-diagram-detail">{detail}</span>
    </span>
  </>;

  if (interactive && children) return <Collapsible render={<li data-level={level} />} defaultOpen={defaultOpen}>
    <CollapsibleTrigger type="button" className="org-diagram-card">
      {card}
      <ChevronDown className="org-diagram-chevron" size={16} aria-hidden="true" />
    </CollapsibleTrigger>
    <CollapsibleContent render={<ul />}>{children}</CollapsibleContent>
  </Collapsible>;

  return <li data-level={level}>
    <div className="org-diagram-card">{card}</div>
    {children && <ul>{children}</ul>}
  </li>;
}

function TeamNode({ team, interactive }: { team: OrganizationTeam; interactive: boolean }) {
  return <DiagramNode level="team" name={team.name} detail={headcount(team.employeeCount)} icon={<Users size={18} />} interactive={interactive}>
    {team.sections.length > 0 && team.sections.map(section => <DiagramNode key={section.name} level="section"
      name={section.name} detail={headcount(section.employeeCount)} icon={<Layers3 size={18} />} interactive={interactive}>
      {section.positions.length > 0 && section.positions.map(position => <DiagramNode key={position.name} level="position"
        name={position.name} detail={headcount(position.employeeCount)} icon={<BriefcaseBusiness size={18} />} interactive={interactive}>
        {position.employees.length > 0 && position.employees.map(employee =>
          <DiagramNode key={employee.id} level="employee" name={employee.name} detail={employee.id}
            icon={employee.name.trim().split(/\s+/u).slice(0, 2).map(part => part[0]).join('').toUpperCase() || '?'} />
        )}
      </DiagramNode>)}
    </DiagramNode>)}
  </DiagramNode>;
}

function DiagramSheet({ departments, company, logo, media, page = 1, pageCount = 1, departmentCount, scale = 1, defaultCompanyOpen }: {
  departments: readonly OrganizationDepartment[];
  company: string;
  logo?: string;
  media: 'screen' | 'print';
  page?: number;
  pageCount?: number;
  departmentCount: number;
  scale?: number;
  defaultCompanyOpen?: boolean;
}) {
  const department = departments[0];
  const interactive = media === 'screen';
  return <div className="org-diagram-sheet" data-active={interactive || undefined} data-media={media}
    style={interactive ? { transform: `scale(${scale})` } : undefined}>
    {media === 'print' && <div className="org-diagram-print-title">
      {logo && <img src={logo} alt="Company logo" className="org-chart-company-logo" />}
      <h2>{department ? `${company} · ${department.name}` : company}</h2>
      {pageCount > 1 && <span>Page {page} of {pageCount}</span>}
    </div>}
    <ul className="org-diagram-root">
      <DiagramNode level="company" name={company} detail={`${departmentCount} ${departmentCount === 1 ? 'department' : 'departments'}`}
        icon={<Building2 size={20} />} interactive={interactive} defaultOpen={defaultCompanyOpen}>
        {departments.length > 0 && departments.map(unit => <DiagramNode key={unit.name} level="department" name={unit.name}
          detail={headcount(unit.employeeCount)} icon={<Building size={20} />} interactive={interactive}>
          {unit.teams.length > 0 && unit.teams.map(team => <TeamNode team={team} key={team.name} interactive={interactive} />)}
        </DiagramNode>)}
      </DiagramNode>
    </ul>
  </div>;
}

export function OrganizationDiagram({ departments, scale, company, logo, defaultCompanyOpen }: {
  departments: readonly OrganizationDepartment[];
  scale: number;
  company: string;
  logo?: string;
  defaultCompanyOpen?: boolean;
}) {
  const printSheets = useMemo(() => departments.length
    ? departments.flatMap(department => departmentPrintSheets(department).map(sheet => [sheet])) : [[]], [departments]);
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const previousLayout = useRef<{ scale: number; viewportWidth: number }>(null);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const canvas = canvasRef.current;
    const sheet = canvas?.firstElementChild;
    if (!viewport || !canvas || !sheet) return;

    const fitCanvas = () => {
      const { width, height } = sheet.getBoundingClientRect();
      if (!width || !height) return;
      const viewportWidth = viewport.clientWidth;
      const previous = previousLayout.current;
      const center = previous && canvas.clientWidth > previous.viewportWidth
        ? (viewport.scrollLeft + previous.viewportWidth / 2) / previous.scale
        : width / (2 * scale);
      canvas.style.width = `${Math.ceil(width)}px`;
      canvas.style.height = `${Math.ceil(height)}px`;
      viewport.scrollLeft = center * scale - viewportWidth / 2;

      const focusedCard = canvas.querySelector('button.org-diagram-card:focus');
      if (focusedCard) {
        const card = focusedCard.getBoundingClientRect();
        const viewportLeft = viewport.getBoundingClientRect().left;
        const viewportRight = viewportLeft + viewportWidth;
        if (card.left < viewportLeft || card.right > viewportRight) {
          viewport.scrollLeft += (card.left + card.right - viewportLeft - viewportRight) / 2;
        }
      }
      previousLayout.current = { scale, viewportWidth };
    };

    fitCanvas();
    const resize = new ResizeObserver(fitCanvas);
    resize.observe(sheet);
    resize.observe(viewport);
    return () => resize.disconnect();
  }, [scale]);

  return <div ref={viewportRef} className="org-diagram-viewport" role="region" aria-label="Organization diagram" tabIndex={0}>
    <div ref={canvasRef} className="org-diagram-canvas">
      <DiagramSheet departments={departments} company={company} media="screen" scale={scale} departmentCount={departments.length}
        defaultCompanyOpen={defaultCompanyOpen} />
    </div>
    {printSheets.map((sheet, index) => <DiagramSheet key={index} departments={sheet} company={company} logo={logo}
      media="print" page={index + 1} pageCount={printSheets.length} departmentCount={departments.length} />)}
  </div>;
}
