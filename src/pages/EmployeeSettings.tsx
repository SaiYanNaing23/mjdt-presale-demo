import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { Button } from '../components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { money } from '../data';
import { cn } from '../lib/utils';
import { staffInformationPresets } from '../staffInformation';
import { useStore } from '../store';
import type { ProfileFormField } from './EmployeeProfileEditor';
import { SettingsCatalog } from './SettingsCatalog';

function subscribeToSettingsTab(callback: () => void) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

function settingsTabFromLocation() {
  return new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('tab');
}

const overtimeRateFields: readonly ProfileFormField[] = [
  { name: 'overtimeRate', label: 'Overtime rate (MMK/hour)', type: 'number', min: 0, max: 1000000000, step: 1 },
];

function EmployeeCatalogs() {
  const {
    employeeClassTypes, employeeRaces, employeeReligions,
    saveEmployeeClassType, saveEmployeeRace, saveEmployeeReligion,
    removeEmployeeClassType, removeEmployeeRace, removeEmployeeReligion,
  } = useStore();

  return <div className="space-y-5">
    <SettingsCatalog label="Class type" heading="Class types" items={employeeClassTypes}
      description="The demo overtime amount uses actual hours × the employee’s class rate."
      extraFields={overtimeRateFields}
      extraValues={item => ({ overtimeRate: item.overtimeRate === null ? '' : String(item.overtimeRate) })}
      details={item => item.overtimeRate === null ? 'Overtime rate not configured' : `MMK ${money(item.overtimeRate)}/hour`}
      onSave={({ name, overtimeRate }, id) => saveEmployeeClassType(name, overtimeRate === '' ? null : Number(overtimeRate), id)}
      onRemove={removeEmployeeClassType} />
    <SettingsCatalog label="Race" heading="Races" items={employeeRaces}
      onSave={({ name }, id) => saveEmployeeRace(name, id)} onRemove={removeEmployeeRace} />
    <SettingsCatalog label="Religion" heading="Religions" items={employeeReligions}
      onSave={({ name }, id) => saveEmployeeReligion(name, id)} onRemove={removeEmployeeReligion} />
  </div>;
}

function StaffInformationConfiguration() {
  const { staffInformationPreset, setStaffInformationPreset, toast } = useStore();
  const [draftPreset, setDraftPreset] = useState(staffInformationPreset);
  const hasChanges = draftPreset !== staffInformationPreset;
  const activePreset = staffInformationPreset === null ? 'Standard fields' : `Staff info ${staffInformationPreset}`;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hasChanges) return;
    setStaffInformationPreset(draftPreset);
    toast('Staff information preset saved.');
  }

  return <form className="panel" aria-labelledby="staff-information-preset-heading" onSubmit={save}>
    <header className="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="staff-information-preset-heading" className="font-extrabold text-ink">Staff information preset</h2>
      <p className="mt-1 text-sm leading-relaxed text-ink/70">Choose the fields shown in Personal details and its editor for every staff profile.</p>
    </header>
    <fieldset aria-labelledby="staff-information-preset-heading" className="grid gap-3 px-4 py-4 sm:grid-cols-3 sm:px-6">
      {staffInformationPresets.map(preset => <label key={preset} className={cn(
        'flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm font-semibold text-ink transition-colors',
        draftPreset === preset
          ? 'border-brand/50 bg-brand-light text-brand'
          : 'border-line bg-surface hover:border-brand/40 hover:bg-background',
      )}>
        <input type="radio" name="staff-information-preset" value={preset} checked={draftPreset === preset}
          className="size-4 shrink-0 accent-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          onChange={() => setDraftPreset(preset)} />
        Staff info {preset}
      </label>)}
    </fieldset>
    <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-6">
      <p className="text-sm text-ink/70" aria-live="polite">
        {hasChanges ? draftPreset === null ? 'Unsaved changes. Standard fields selected.' : 'Unsaved changes.' : `${activePreset} active.`}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {staffInformationPreset !== null && draftPreset !== null && <Button type="button" size="sm" variant="outline"
          onClick={() => setDraftPreset(null)}>Use standard fields</Button>}
        {hasChanges && <Button type="button" size="sm" variant="outline"
          onClick={() => setDraftPreset(staffInformationPreset)}>Discard changes</Button>}
        <Button type="submit" size="sm" disabled={!hasChanges}>Save changes</Button>
      </div>
    </footer>
  </form>;
}

export function EmployeeSettingsPage() {
  const requestedTab = useSyncExternalStore(subscribeToSettingsTab, settingsTabFromLocation);
  const activeTab = requestedTab === 'configuration' ? 'configuration' : 'catalogs';

  return <>
    <div className="page-heading"><h1 className="page-title">Employee management</h1></div>
    <Tabs value={activeTab} onValueChange={tab => { window.location.hash = `/settings/employee?tab=${tab}`; }} className="max-w-6xl">
      <TabsList aria-label="Employee management" className="mb-2 flex h-auto flex-wrap justify-start gap-1 sm:w-fit">
        <TabsTrigger value="catalogs">Employee catalogs</TabsTrigger>
        <TabsTrigger value="configuration">Personal details setup</TabsTrigger>
      </TabsList>
      <TabsContent value="catalogs" className="max-w-3xl"><EmployeeCatalogs /></TabsContent>
      <TabsContent value="configuration" className="max-w-3xl"><StaffInformationConfiguration /></TabsContent>
    </Tabs>
  </>;
}
