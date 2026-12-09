import { useId, useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '../components/ui';
import { Input } from '../components/ui/input';
import { SearchableComboboxField } from '../components/ui/searchable-combobox-field';
import { prepareTaxRateDraft, type TaxRate, type TaxRateBand } from '../payrollTax';
import { useStore } from '../store';
import { PayrollRateListing, taxRateCurrencyName } from './PayrollRateListing';

const columns = [
  { field: 'lowerLimit', label: 'Lower Limit' }, { field: 'upperLimit', label: 'Upper Limit' },
  { field: 'rate', label: 'Tax Rate' }, { field: 'taxable', label: 'Taxable' },
] as const;
type BandInput = Record<keyof TaxRateBand, string>;
const emptyBand: BandInput = { lowerLimit: '', upperLimit: '', rate: '', taxable: '' };
const numberFormat = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 20 });

export function PayrollTaxRatesPage() {
  const { taxRates, removeTaxRates } = useStore();
  return <PayrollRateListing kind="tax" rates={taxRates} onRemove={removeTaxRates}
    renderEntry={(existing, onFinish, onAddAgain) => <TaxRateEntry key={existing?.id ?? 'new'}
      existing={existing} onFinish={onFinish} onAddAgain={onAddAgain} />} />;
}

function TaxRateEntry({ existing, onFinish, onAddAgain }: { existing?: TaxRate; onFinish: () => void; onAddAgain: () => void }) {
  const { organizationCurrencies, taxRates, saveTaxRate, toast } = useStore();
  const currencyFieldId = useId();
  const [currencyId, setCurrencyId] = useState(existing?.currencyId ?? '');
  const [bands, setBands] = useState(existing?.bands ?? []);
  const [editing, setEditing] = useState<{ index: number; input: BandInput } | null>(null);
  const [error, setError] = useState('');
  const activeCurrency = organizationCurrencies.find(currency => currency.id === currencyId);
  const availableCurrencies = organizationCurrencies.filter(currency => !taxRates.some(rate => rate.currencyId === currency.id));

  function updateBand() {
    if (!editing) return;
    const { lowerLimit, upperLimit, rate, taxable } = editing.input;
    if (!lowerLimit || !rate || !taxable) return setError('Enter the lower limit, tax rate and taxable amount.');
    const next = [...bands];
    next[editing.index] = {
      lowerLimit: Number(lowerLimit), upperLimit: upperLimit ? Number(upperLimit) : null, rate: Number(rate), taxable: Number(taxable),
    };
    const prepared = prepareTaxRateDraft({ currencyId, bands: next });
    if (typeof prepared === 'string') return setError(prepared);
    setBands(prepared.bands);
    setEditing(null);
    setError('');
  }

  function save(addAnother: boolean) {
    const failure = saveTaxRate({ currencyId, bands }, existing?.id);
    if (failure) return setError(failure);
    toast('Tax rate saved.');
    if (addAnother) {
      setCurrencyId('');
      setBands([]);
      setError('');
      onAddAgain();
    } else onFinish();
  }

  function editBand(index: number, band?: TaxRateBand) {
    const input = band ? {
      lowerLimit: String(band.lowerLimit), upperLimit: band.upperLimit?.toString() ?? '',
      rate: String(band.rate), taxable: String(band.taxable),
    } : emptyBand;
    setEditing({ index, input });
    setError('');
  }

  return <>
    <div className="page-heading"><h1 className="page-title">Tax Rate</h1></div>
    <form className="panel min-w-0 space-y-5 p-4 sm:p-5" aria-label="Tax Rate Entry"
      onSubmit={event => { event.preventDefault(); if (!editing) save(false); }}>
      <div className="max-w-sm">
        {existing ? <label className="field">Currency
          <Input disabled value={activeCurrency ? taxRateCurrencyName(activeCurrency) : currencyId} />
        </label> : <SearchableComboboxField id={currencyFieldId} label="Currency" value={currencyId} required
          options={availableCurrencies.map(currency => ({ value: currency.id, label: `${currency.code} · ${taxRateCurrencyName(currency)}` }))}
          onValueChange={value => { setCurrencyId(value); setError(''); }} />}
        {!existing && !availableCurrencies.length && <p className="mt-2 text-sm text-ink/70">
          All currencies already have a tax rate. Edit an existing rate or add a currency in Organization → Code Setup → Currency.
        </p>}
      </div>
      <div className="rounded-lg border border-line">
        <div className="table-wrap" role="region" tabIndex={0} aria-label="Tax rate bands">
          <table className="data-table" aria-label="Tax rate bands">
            <thead><tr>{columns.map(({ field, label }) => <th key={field} scope="col">{label}</th>)}
              <th scope="col"><span className="sr-only">Actions</span></th>
            </tr></thead>
            <tbody>{Array.from({ length: bands.length + Number(editing?.index === bands.length) }, (_, index) => {
              const band = bands[index];
              const active = editing?.index === index ? editing : null;
              return <tr key={index}>
                {columns.map(({ field, label }) => <td key={field} className="tabular-nums">
                  {active ? <Input type="number" inputMode="decimal" min={0} max={field === 'rate' ? 100 : undefined} step="any"
                    className="min-w-28" aria-label={label} value={active.input[field]} autoFocus={field === 'lowerLimit'}
                    onChange={event => {
                      setEditing({ ...active, input: { ...active.input, [field]: event.currentTarget.value } });
                      setError('');
                    }} /> : band[field] === null ? 'No limit' : `${numberFormat.format(band[field])}${field === 'rate' ? '%' : ''}`}
                </td>)}
                <td><div className="flex gap-2">
                  {active ? <>
                    <Button type="button" size="sm" onClick={updateBand}>Update</Button>
                    <Button type="button" size="sm" variant="outline" aria-label="Cancel band edit"
                      onClick={() => { setEditing(null); setError(''); }}>Cancel</Button>
                  </> : <>
                    <Button type="button" size="sm" variant="outline" disabled={Boolean(editing)} aria-label={`Edit band ${index + 1}`}
                      onClick={() => editBand(index, band)}>Edit</Button>
                    <Button type="button" size="sm" variant="ghost" disabled={Boolean(editing)} aria-label={`Delete band ${index + 1}`}
                      onClick={() => { setBands(bands.filter((_, position) => position !== index)); setError(''); }}>Delete</Button>
                  </>}
                </div></td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        <div className="p-3">
          <Button type="button" variant="outline" disabled={!currencyId || Boolean(editing)} onClick={() => editBand(bands.length)}>
            <Plus size={16} aria-hidden="true" /> Add band
          </Button>
        </div>
      </div>
      <p className="text-sm text-ink/70">Taxable is the tax charged when the entire band is used. Leave Upper Limit blank for an open-ended final band.</p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!currencyId || Boolean(editing)}>Save &amp; View List</Button>
        <Button type="button" variant="outline" disabled={!currencyId || Boolean(editing)} onClick={() => save(true)}>Save &amp; Add Another</Button>
        <Button type="button" variant="ghost" onClick={onFinish}>Cancel</Button>
      </div>
    </form>
  </>;
}
