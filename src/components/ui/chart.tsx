import type { ComponentProps, CSSProperties } from 'react';
import { ResponsiveContainer, Tooltip } from 'recharts';
import { cn } from '../../lib/utils';

// The shadcn/ui chart container, adapted to the dashboard's single color theme.
type ChartConfig = Record<string, { label: string; color: string }>;
type ChartContainerProps = Omit<ComponentProps<'div'>, 'children'> & {
  config: ChartConfig;
  children: ComponentProps<typeof ResponsiveContainer>['children'];
};

export function ChartContainer({ config, children, style, className, ...props }: ChartContainerProps) {
  const colors = Object.fromEntries(
    Object.entries(config).map(([key, series]) => [`--color-${key}`, series.color]),
  );

  return <div data-slot="chart" className={cn('min-w-0 text-xs', className)}
    style={{ ...colors, ...style } as CSSProperties} {...props}>
    <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 175 }}>
      {children}
    </ResponsiveContainer>
  </div>;
}

export { Tooltip as ChartTooltip };
