import { useId, useState } from 'react';
import { Button } from '../components/ui';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { prepareSsbRateDraft, type SsbRate, type SsbRateBand, type SsbRateDraft } from '../payrollSsb';
import { useStore } from '../store';
import { PayrollRateListing } from './PayrollRateListing';

const bandFormat = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 20 });
const bandFields = ['lowerLimit', 'upperLimit', 'employee', 'employer'] as const;
type BandInput = Record<keyof SsbRateBand, string>;
type EditingBand = { index: number; input: BandInput };
const emptyBand: BandInput = { lowerLimit: '', upperLimit: '', employee: '', employer: '' };
const modes = [{ value: 'amount', label: 'By Amount' }, { value: 'percentage', label: 'By Percentage' }] as const;

export function PayrollSsbRatesPage() {
  const { ssbRates, removeSsbRates } = useStore();
  return <PayrollRateListing kind="ssb" rates={ssbRates} onRemove={removeSsbRates}
    renderEntry={(existing, onFinish, onAddAgain) => <SsbRateEntry key={existing?.id ?? 'new'}
      existing={existing} onFinish={onFinish} onAddAgain={onAddAgain} />} />;
}

function SsbRateEntry({ existing, onFinish, onAddAgain }: { existing?: SsbRate; onFinish: () => void; onAddAgain: () => void }) {
  const { organizationCurrencies, saveSsbRate, toast } = useStore();
  const id = useId();
  const [currencyId, setCurrencyId] = useState(existing?.currencyId ?? '');
  const [mode, setMode] = useState<SsbRateDraft['mode'] | ''>(existing?.mode ?? '');
  const [bandsByMode, setBandsByMode] = useState<Record<SsbRateDraft['mode'], SsbRateBand[]>>({
    amount: existing?.mode === 'amount' ? existing.bands : [],
    percentage: existing?.mode === 'percentage' ? existing.bands : [],
  });
  const [editing, setEditing] = useState<EditingBand | null>(null);
  const [error, setError] = useState('');
  const bands = mode ? bandsByMode[mode] : [];
  const activeCurrency = organizationCurrencies.find(currency => currency.id === currencyId);
  const contributionLabel = mode === 'percentage' ? 'Percent' : 'Amount';
  const bandLabels = {
    lowerLimit: 'Lower Limit', upperLimit: 'Upper Limit',
    employee: `Employee ${contributionLabel}`, employer: `Employer ${contributionLabel}`,
  };

  function updateBand() {
    if (!editing || !mode) return;
    if (Object.values(editing.input).some(value => !value.trim())) return setError('Complete all four band fields.');
    const band: SsbRateBand = {
      lowerLimit: Number(editing.input.lowerLimit), upperLimit: Number(editing.input.upperLimit),
      employee: Number(editing.input.employee), employer: Number(editing.input.employer),
    };
    const next = [...bands];
    next[editing.index] = band;
    const validated = prepareSsbRateDraft({ currencyId, mode, bands: next });
    if (typeof validated === 'string') return setError(validated);
    setBandsByMode({ ...bandsByMode, [mode]: validated.bands });
    setEditing(null);
    setError('');
  }

  function save(addAgain: boolean) {
    if (editing) return setError('Update or cancel the band before saving.');
    if (!mode) return setError('Choose By Amount or By Percentage.');
    const failure = saveSsbRate({ currencyId, mode, bands }, existing?.id);
    if (failure) return setError(failure);
    toast('SSB rate saved.');
    if (addAgain) {
      setCurrencyId('');
      setMode('');
      setBandsByMode({ amount: [], percentage: [] });
      setError('');
      onAddAgain();
    } else onFinish();
  }

  return <>
    <div className="page-heading"><h1 className="page-title">SSB Rate</h1></div>
    <form className="panel space-y-5 p-4 sm:p-5 min-w-0" aria-label="SSB Rate Entry"
      onSubmit={event => { event.preventDefault(); save(false); }}>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {existing ? <label className="field">Currency
          <Input disabled value={activeCurrency ? `${activeCurrency.code} · ${activeCurrency.name}` : currencyId} />
        </label> : <SearchableComboboxField id={`${id}-currency`} label="Currency" value={currencyId} required
          options={organizationCurrencies.map(currency => ({ value: currency.id, label: `${currency.code} · ${currency.name}` }))}
          onValueChange={value => { setCurrencyId(value); setError(''); }} />}
        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-semibold text-ink">SSB Rate</legend>
          <div className="flex flex-wrap gap-3">
            {modes.map(option => <label key={option.value} className="flex items-center gap-2 text-sm text-ink">
              <input type="radio" name={`${id}-mode`} className="accent-brand" checked={mode === option.value} disabled={Boolean(editing)}
                onChange={() => { setMode(option.value); setError(''); }} />
              {option.label}
            </label>)}
          </div>
        </fieldset>
      </div>
      {mode && <div className="rounded-lg border border-line">
        <div className="table-wrap" role="region" tabIndex={0} aria-label="SSB rate bands">
          <table className="data-table" aria-label="SSB rate bands">
            <thead><tr>{bandFields.map(field => <th key={field} scope="col">{bandLabels[field]}</th>)}
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr></thead>
            <tbody>{Array.from({ length: bands.length + Number(editing?.index === bands.length) }, (_, index) => {
              const band = bands[index];
              const active = editing?.index === index ? editing : null;
              return <tr key={index}>
                {bandFields.map(field => <td key={field} className="tabular-nums">
                  {active ? <Input type="number" inputMode="decimal" min={0} step="any" className="min-w-24"
                    aria-label={bandLabels[field]} value={active.input[field]} autoFocus={field === 'lowerLimit'}
                    onChange={event => setEditing({ ...active, input: { ...active.input, [field]: event.currentTarget.value } })} />
                    : bandFormat.format(band[field])}
                </td>)}
                <td><div className="flex gap-2">
                  {active ? <>
                    <Button type="button" size="sm" onClick={updateBand}>Update</Button>
                    <Button type="button" size="sm" variant="outline" aria-label="Cancel band edit"
                      onClick={() => { setEditing(null); setError(''); }}>Cancel</Button>
                  </> : <>
                    <Button type="button" size="sm" variant="outline" disabled={Boolean(editing)} aria-label={`Edit band ${index + 1}`}
                      onClick={() => {
                        const { lowerLimit, upperLimit, employee, employer } = band;
                        setEditing({ index, input: { lowerLimit: String(lowerLimit), upperLimit: String(upperLimit),
                          employee: String(employee), employer: String(employer) } });
                        setError('');
                      }}>Edit</Button>
                    <Button type="button" size="sm" variant="ghost" disabled={Boolean(editing)} aria-label={`Delete band ${index + 1}`}
                      onClick={() => { setBandsByMode({ ...bandsByMode, [mode]: bands.filter((_, position) => position !== index) }); setError(''); }}>
                      Delete
                    </Button>
                  </>}
                </div></td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        {!bands.length && !editing && <p className="px-4 py-3 text-sm text-ink/70">Add at least one pay band.</p>}
        <div className="border-t border-line p-3">
          <Button type="button" variant="outline" disabled={!currencyId || Boolean(editing)}
            onClick={() => { setEditing({ index: bands.length, input: emptyBand }); setError(''); }}>Add</Button>
        </div>
      </div>}
      <p className="text-sm text-ink/70">Payroll uses the saved MMK band for Basic Pay when the formula includes SSB and the employee has SSB Status enabled.</p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={Boolean(editing)}>Save &amp; View List</Button>
        <Button type="button" variant="outline" disabled={Boolean(editing)} onClick={() => save(true)}>Save &amp; Add Again</Button>
        <Button type="button" variant="ghost" onClick={onFinish}>Cancel</Button>
      </div>
    </form>
  </>;
}
