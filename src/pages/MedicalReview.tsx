import { useId, useState } from 'react';
import { Modal } from '../components/ui';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { Pagination, usePagination } from '../components/pagination';
import { DEMO_DATE, formatDate } from '../data';
import { sortByStaffNumber } from '../lib/staff-order';
import { medicalReviewCandidates, medicalReviewCutoff } from '../medicalReview';
import { useStore } from '../store';

const demoYear = Number(DEMO_DATE.slice(0, 4));
const years = Array.from({ length: 5 }, (_, index) => demoYear - 2 + index);
const periods = [{ value: '03', label: 'March' }, { value: '09', label: 'September' }];

export function MedicalReview() {
  const { employees, medicalCheckups, scheduleMedicalReview, toast } = useStore();
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(String(demoYear));
  const [month, setMonth] = useState<'03' | '09'>('09');
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState('');
  const id = useId();
  const cutoff = medicalReviewCutoff(Number(year), month);
  const candidates = sortByStaffNumber(medicalReviewCandidates(employees, medicalCheckups, cutoff));
  const paging = usePagination(candidates, cutoff);

  function clearSelection() {
    setSelected([]);
    setError('');
  }

  function changeOpen(next: boolean) {
    if (!next) clearSelection();
    setOpen(next);
  }

  function save() {
    const result = scheduleMedicalReview(cutoff, selected);
    if (result) return setError(result);
    toast(`Scheduled ${selected.length} staff checkups.`);
    changeOpen(false);
  }

  return <>
    <Button type="button" variant="outline" onClick={() => setOpen(true)}>Schedule March or September review</Button>
    <Modal open={open} onOpenChange={changeOpen} title="Medical review schedule"
      description="This demo includes staff with less than one year of service. A completed March checkup removes that staff member from the September list.">
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <SearchableComboboxField id={`${id}-year`} label="Year" value={year}
            options={years.map(value => ({ value: String(value), label: String(value) }))}
            onValueChange={value => { if (value) { setYear(value); clearSelection(); } }} />
          <SearchableComboboxField id={`${id}-month`} label="Review month" value={month} options={periods}
            onValueChange={value => { if (value === '03' || value === '09') { setMonth(value); clearSelection(); } }} />
        </div>
        <p className="text-sm text-muted">Review cutoff {formatDate(cutoff, { dateStyle: 'long' })}</p>
        {paging.total ? <div className="table-wrap">
          <table className="data-table" aria-label="Eligible staff for medical review">
            <thead><tr><th scope="col">Select</th><th scope="col">Staff No</th><th scope="col">Staff Name</th>
              <th scope="col">Position</th><th scope="col">Joining date</th></tr></thead>
            <tbody>{paging.items.map(employee => <tr key={employee.id}>
              <td><Checkbox aria-label={`Select ${employee.name}`} checked={selected.includes(employee.id)}
                onCheckedChange={checked => setSelected(current => checked === true ? [...current, employee.id] : current.filter(value => value !== employee.id))} /></td>
              <td>{employee.staffNo || employee.id}</td><td>{employee.name}</td><td>{employee.role}</td><td>{formatDate(employee.joined)}</td>
            </tr>)}</tbody>
          </table>
        </div> : <p className="text-sm text-muted">No staff are eligible for this period.</p>}
        {paging.total > paging.pageSize && <Pagination {...paging} />}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="modal-actions">
          <Button type="button" variant="outline" onClick={() => changeOpen(false)}>Cancel</Button>
          <Button type="button" disabled={!selected.length} onClick={save}>Schedule selected</Button>
        </div>
      </div>
    </Modal>
  </>;
}
