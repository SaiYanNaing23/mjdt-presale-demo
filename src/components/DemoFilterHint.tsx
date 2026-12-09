import type { ReactNode } from 'react';
import { CalendarDays } from 'lucide-react';
import { Button } from './ui/button';

export function DemoFilterHint({ children, onApply, actionLabel = 'Use sample filters' }: {
  children: ReactNode;
  onApply?: () => void;
  actionLabel?: string;
}) {
  return <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-brand/20 bg-brand-light px-3 py-2 text-sm text-ink">
    <CalendarDays size={16} className="shrink-0 text-brand" aria-hidden="true" />
    <p className="min-w-0"><strong className="font-semibold text-brand">Sample data</strong> · {children}</p>
    {onApply && <Button type="button" size="sm" variant="outline" onClick={onApply} className="ml-auto">
      {actionLabel}
    </Button>}
  </div>;
}
