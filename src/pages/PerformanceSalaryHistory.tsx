import { Pagination, usePagination } from '../components/pagination';
import { formatDate, isCalendarDate, money } from '../data';
import { staffMovementTypes } from '../peopleManagement';
import { calculatePerformanceScore, type PerformanceAppraisal, type PerformanceCycle } from '../performance';
import { useStore } from '../store';

const dateText = (date: string) => formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' });
const scoreFormatter = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });

function serviceLength(joined: string, asOf: string) {
  if (!isCalendarDate(joined) || !isCalendarDate(asOf) || asOf < joined) return '—';
  const [startYear, startMonth, startDay] = joined.split('-').map(Number);
  const [endYear, endMonth, endDay] = asOf.split('-').map(Number);
  const months = (endYear - startYear) * 12 + endMonth - startMonth - Number(endDay < startDay);
  const years = Math.floor(months / 12);
  const remainingMonths = months % 12;
  return `${years} ${years === 1 ? 'year' : 'years'}, ${remainingMonths} ${remainingMonths === 1 ? 'month' : 'months'}`;
}

export function PerformanceSalaryHistory({ appraisal, cycle }: { appraisal: PerformanceAppraisal; cycle: PerformanceCycle }) {
  const { performance, staffMovements, canViewStaffSalary } = useStore();
  const cyclesById = new Map(performance.cycles.map(item => [item.id, item]));
  const published = performance.appraisals.flatMap(item => {
    const reviewCycle = cyclesById.get(item.cycleId);
    return reviewCycle && item.employeeId === appraisal.employeeId && item.stage === 'published' ? [{ item, reviewCycle }] : [];
  }).sort((left, right) => right.reviewCycle.endDate.localeCompare(left.reviewCycle.endDate));
  const movements = staffMovements.filter(item => item.employeeId === appraisal.employeeId)
    .sort((left, right) => right.date.localeCompare(left.date));
  const publishedPage = usePagination(published, appraisal.employeeId);
  const movementPage = usePagination(movements, appraisal.employeeId);
  const showApprovedPay = canViewStaffSalary && published.some(({ item }) => Boolean(item.compensation));
  const showRecordedPay = canViewStaffSalary && appraisal.baseSalary !== null;
  const terminationDate = movements.find(item => item.kind === 'termination'
    && item.date >= appraisal.joined && item.date <= cycle.endDate)?.date;
  const employment = [
    ['Position', appraisal.position],
    ['Joining date', isCalendarDate(appraisal.joined) ? dateText(appraisal.joined) : '—'],
    [terminationDate ? 'Service at termination' : 'Service at cycle end', serviceLength(appraisal.joined, terminationDate ?? cycle.endDate)],
  ];

  return <div className="grid min-w-0 gap-4">
    <section className="panel min-w-0">
      <h2 className="border-b border-line px-4 py-3 text-sm font-bold text-ink sm:px-5">Employment summary</h2>
      <dl className="grid gap-4 p-4 sm:grid-cols-3 sm:p-5">
        {employment.map(([label, value]) => <div key={label} className="min-w-0">
          <dt className="text-xs text-muted">{label}</dt>
          <dd className="mt-1 break-words text-sm font-semibold text-ink">{value}</dd>
        </div>)}
      </dl>
    </section>
    <section className="panel min-w-0">
      <h2 className="px-4 py-3 text-sm font-bold text-ink sm:px-5">Published appraisals</h2>
      {published.length ? <>
        <div className="table-wrap" role="region" aria-label="Published appraisals" tabIndex={0}>
          <table className="data-table" aria-label="Published appraisal results">
            <thead><tr>
              <th scope="col">Cycle</th><th scope="col">Cycle end</th><th scope="col">Score</th><th scope="col">Grade</th>
              {showApprovedPay && <><th scope="col">Approved increment (MMK)</th><th scope="col">Approved salary (MMK)</th></>}
            </tr></thead>
            <tbody>{publishedPage.items.map(({ item, reviewCycle }) => {
              const score = item.publishedScore ?? calculatePerformanceScore(item);
              return <tr key={item.id}>
                <td>{reviewCycle.name}</td><td>{dateText(reviewCycle.endDate)}</td>
                <td>{score ? `${scoreFormatter.format(score.total)}%` : '—'}</td><td>{score?.grade ?? '—'}</td>
                {showApprovedPay && <>
                  <td>{item.compensation ? money(item.compensation.increment) : '—'}</td>
                  <td>{item.compensation ? <>
                    {money(item.compensation.increasedSalary)}
                    {isCalendarDate(item.compensation.increaseEffectiveDate) && <span className="block text-muted">
                      Effective {dateText(item.compensation.increaseEffectiveDate)}
                    </span>}
                  </> : '—'}</td>
                </>}
              </tr>;
            })}</tbody>
          </table>
        </div>
        {publishedPage.total > publishedPage.pageSize && <Pagination {...publishedPage} />}
      </> : <p className="px-4 pb-4 text-sm text-muted sm:px-5">No published appraisals for this employee.</p>}
    </section>
    <section className="panel min-w-0">
      <h2 className="px-4 py-3 text-sm font-bold text-ink sm:px-5">Recorded staff movements</h2>
      {movements.length ? <>
        <div className="table-wrap" role="region" aria-label="Recorded staff movements" tabIndex={0}>
          <table className="data-table" aria-label="Staff movement records">
            <thead><tr>
              <th scope="col">Effective date</th><th scope="col">Movement</th>
              <th scope="col">Prior assignment</th><th scope="col">New assignment</th>
              {showRecordedPay && <>
                <th scope="col">Prior basic pay (MMK)</th><th scope="col">Change (MMK)</th><th scope="col">Recorded basic pay (MMK)</th>
              </>}
            </tr></thead>
            <tbody>{movementPage.items.map(item => {
              const salaryChange = item.after.salary - item.before.salary;
              return <tr key={item.id}>
                <td>{dateText(item.date)}</td>
                <td>{staffMovementTypes.find(type => type.id === item.kind)?.label ?? item.kind}
                  {item.order && <span className="block text-muted">{item.order}</span>}
                </td>
                <td>{item.before.role || '—'}<span className="block text-muted">{item.before.department}</span></td>
                <td>{item.kind === 'termination' ? item.terminationType || '—' : <>
                  {item.after.role || '—'}<span className="block text-muted">{item.after.department}</span>
                </>}</td>
                {showRecordedPay && <>
                  <td>{salaryChange ? money(item.before.salary) : '—'}</td>
                  <td>{salaryChange ? `${salaryChange > 0 ? '+' : ''}${money(salaryChange)}` : '—'}</td>
                  <td>{salaryChange ? money(item.after.salary) : '—'}</td>
                </>}
              </tr>;
            })}</tbody>
          </table>
        </div>
        {movementPage.total > movementPage.pageSize && <Pagination {...movementPage} />}
      </> : <p className="px-4 pb-4 text-sm text-muted sm:px-5">No staff movements recorded for this employee.</p>}
    </section>
  </div>;
}
