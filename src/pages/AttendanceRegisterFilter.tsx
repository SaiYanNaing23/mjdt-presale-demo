import { useId, useState } from 'react';
import { DemoFilterHint } from '../components/DemoFilterHint';
import { Button } from '../components/ui/button';
import { DatePicker } from '../components/ui/date-time-picker';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { isCalendarDate } from '../data';
import { formatEmployeeCatalogDate } from '../lib/employee-record-date';

type FilterField<T> = { label: string; date?: boolean; read: (row: T) => string | undefined };
type Criteria = { field: string; query: string; fullText: boolean };

export function useAttendanceRegisterFilter<T>(fields: readonly FilterField<T>[], rows: readonly T[]) {
  const [applied, setApplied] = useState<Criteria | null>(null);
  const field = fields.find(item => item.label === applied?.field);
  const query = applied?.query.trim().toLowerCase() ?? '';
  const filtered = applied && field ? rows.filter(row => {
    if (!query) return true;
    const stored = field.read(row) ?? '';
    if (field.date) {
      const date = isCalendarDate(stored) ? stored : formatEmployeeCatalogDate(stored).slice(0, 10).split('/').reverse().join('-');
      return date === query;
    }
    const value = stored.trim().toLowerCase();
    return applied.fullText ? value === query : value.includes(query);
  }) : [];
  return { applied, filtered, setApplied };
}

export function AttendanceRegisterFilter<T>({ fields, onApply, sample }: {
  fields: readonly FilterField<T>[];
  onApply: (criteria: Criteria | null) => void;
  sample?: { label: string; field: string; query: string };
}) {
  const id = useId();
  const [field, setField] = useState(fields[0].label);
  const [query, setQuery] = useState('');
  const [fullText, setFullText] = useState(true);
  const isDate = fields.find(item => item.label === field)?.date;

  function changeQuery(value: string) {
    setQuery(value);
    onApply(null);
  }

  return <>{sample && <div className="px-4 pt-4 sm:px-6">
    <DemoFilterHint onApply={() => {
      setField(sample.field);
      setFullText(true);
      changeQuery(sample.query);
    }}>{sample.label}</DemoFilterHint>
  </div>}<form className="toolbar flex-wrap items-end gap-3" aria-label="Filter records" onSubmit={event => {
    event.preventDefault();
    onApply({ field, query, fullText });
  }}>
    <SearchableComboboxField id={`${id}-field`} label="Filter by" className="w-full sm:w-52" value={field}
      options={fields.map(({ label }) => ({ value: label, label }))}
      onValueChange={value => { if (value) { setField(value); changeQuery(''); } }} />
    {isDate ? <DatePicker label={field} value={query} onValueChange={changeQuery} className="w-full sm:w-48" />
      : <>
        <label className="field w-full sm:w-52">Search text
          <Input type="search" value={query} onChange={event => changeQuery(event.target.value)} />
        </label>
        <SearchableComboboxField id={`${id}-match`} label="Match" value={fullText ? 'full' : 'contains'} className="w-full sm:w-36"
          options={[{ value: 'full', label: 'Full Text' }, { value: 'contains', label: 'Contains' }]}
          onValueChange={value => { setFullText(value === 'full'); onApply(null); }} />
      </>}
    <div className="flex gap-2">
      <Button type="submit">Search</Button>
      <Button type="button" variant="outline" onClick={() => {
        setField(fields[0].label);
        changeQuery('');
        setFullText(true);
      }}>Clear</Button>
    </div>
  </form></>;
}
