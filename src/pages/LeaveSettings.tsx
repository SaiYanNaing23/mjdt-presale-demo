import { useId, useState, type FormEvent } from 'react';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { TimePicker } from '../components/ui/date-time-picker';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { useStore } from '../store';
import { LeaveRequestAlert } from './LeaveRequestAlert';
import { LeaveTypes } from './LeaveTypes';

function HalfDayRules() {
  const { leaveRules, saveLeaveRules, toast } = useStore();
  const [draft, setDraft] = useState(leaveRules);
  const [error, setError] = useState('');
  const id = useId();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextRules = {
      ...draft,
      morningCutoff: draft.enforceMorningCutoff ? draft.morningCutoff : draft.morningCutoff || leaveRules.morningCutoff,
      earlyDepartureCutoff: draft.requireFullDayForEarlyDeparture ? draft.earlyDepartureCutoff : draft.earlyDepartureCutoff || leaveRules.earlyDepartureCutoff,
    };
    const message = saveLeaveRules(nextRules);
    setError(message ?? '');
    if (!message) {
      setDraft(nextRules);
      toast('Leave rules saved.');
    }
  }

  return <section className="panel" aria-labelledby={`${id}-heading`}>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-6">
      <div className="min-w-0 flex-1">
        <h2 id={`${id}-heading`} className="font-extrabold text-ink">Half-day rules</h2>
        <p className="mt-1 text-sm text-ink/70">Cutoff times use Myanmar time.</p>
      </div>
      <Button type="submit" form={`${id}-form`} className="focus-visible:ring-sidebar-ring">Save leave rules</Button>
    </div>
    <form id={`${id}-form`} onSubmit={save} onChange={() => setError('')} noValidate className="divide-y divide-line px-4 sm:px-6">
      <div className="grid min-w-0 gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_10rem] sm:items-start">
        <div>
          <div className="flex items-start gap-3">
            <Checkbox id={`${id}-morning`} checked={draft.enforceMorningCutoff} className="mt-0.5" onCheckedChange={checked => {
              setDraft(current => ({ ...current, enforceMorningCutoff: checked === true }));
              setError('');
            }} />
            <label htmlFor={`${id}-morning`} className="cursor-pointer text-sm font-semibold text-ink">Enforce morning submission cutoff</label>
          </div>
          <p className="ml-7 mt-1 text-sm text-ink/70">Submit before the cutoff on the leave date. Advance requests are allowed.</p>
        </div>
        <TimePicker label="Morning cutoff" value={draft.morningCutoff} disabled={!draft.enforceMorningCutoff}
          required={draft.enforceMorningCutoff} onChange={event => setDraft(current => ({ ...current, morningCutoff: event.target.value }))} />
      </div>
      <div className="py-4">
        <div className="flex items-start gap-3">
          <Checkbox id={`${id}-fingerprint`} checked={draft.requireAfternoonFingerprint} className="mt-0.5" onCheckedChange={checked => {
            setDraft(current => ({ ...current, requireAfternoonFingerprint: checked === true }));
            setError('');
          }} />
          <label htmlFor={`${id}-fingerprint`} className="cursor-pointer text-sm font-semibold text-ink">Require afternoon fingerprint check-in</label>
        </div>
        <p className="ml-7 mt-1 text-sm text-ink/70">Require a fingerprint check-in on the requested date to take afternoon half-day leave.</p>
      </div>
      <div className="grid min-w-0 gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_10rem] sm:items-start">
        <div>
          <div className="flex items-start gap-3">
            <Checkbox id={`${id}-departure`} checked={draft.requireFullDayForEarlyDeparture} className="mt-0.5" onCheckedChange={checked => {
              setDraft(current => ({ ...current, requireFullDayForEarlyDeparture: checked === true }));
              setError('');
            }} />
            <label htmlFor={`${id}-departure`} className="cursor-pointer text-sm font-semibold text-ink">Require full day after early departure</label>
          </div>
          <p className="ml-7 mt-1 text-sm text-ink/70">An employee who checks in and then checks out by the cutoff on the same date must request a full day. The demo uses 10:00 for the 9–10 AM rule.</p>
        </div>
        <TimePicker label="Early departure cutoff" value={draft.earlyDepartureCutoff} disabled={!draft.requireFullDayForEarlyDeparture}
          required={draft.requireFullDayForEarlyDeparture} onChange={event => setDraft(current => ({ ...current, earlyDepartureCutoff: event.target.value }))} />
      </div>
    </form>
    <LeaveRequestAlert error={error} onClose={() => setError('')} title="Unable to save leave rules" />
  </section>;
}

export function LeaveSettingsPage() {
  return <>
    <div className="page-heading"><h1 className="page-title">Leave settings</h1></div>
    <Tabs defaultValue="types" className="max-w-6xl">
      <TabsList aria-label="Leave settings" className="mb-2 flex h-auto flex-wrap justify-start gap-1 sm:w-fit">
        <TabsTrigger value="types">Leave types</TabsTrigger>
        <TabsTrigger value="rules">Half-day rules</TabsTrigger>
      </TabsList>
      <TabsContent value="types"><LeaveTypes /></TabsContent>
      <TabsContent value="rules"><HalfDayRules /></TabsContent>
    </Tabs>
  </>;
}
