import { LabelList, Pie, PieChart, type LabelProps } from 'recharts';
import { ChartContainer, ChartTooltip } from './ui/chart';

const config = {
  present: { label: 'Present', color: '#176b57' },
  onLeave: { label: 'On leave', color: '#806199' },
  absent: { label: 'Absent', color: '#ab584c' },
};

type StatusKey = keyof typeof config;

function SliceLabel({ viewBox, value }: LabelProps) {
  if (!viewBox || !('outerRadius' in viewBox) || typeof value !== 'string') return null;
  const { cx = 0, cy = 0, outerRadius = 0, startAngle = 0, endAngle = 0 } = viewBox;
  const sweep = startAngle - endAngle;
  const radians = Math.PI / 180;
  const angle = (startAngle + endAngle) * radians / 2;
  const radius = sweep >= 359.99 ? 0 : outerRadius * (sweep < 60 ? 0.74 : 0.45);
  const x = radius * Math.cos(angle);
  const y = -radius * Math.sin(angle);
  const fontSize = outerRadius < 90 ? 10 : 12;

  // Keep the whole label inside its slice. Small slices still have a row in the breakdown.
  const halfWidth = value.length * fontSize * 0.25;
  const halfHeight = fontSize / 2;
  const fits = [-halfWidth, halfWidth].every(dx => [-halfHeight, halfHeight].every(dy => {
    const cornerAngle = Math.atan2(-(y + dy), x + dx) / radians;
    const offset = ((startAngle - cornerAngle) % 360 + 360) % 360;
    return Math.hypot(x + dx, y + dy) < outerRadius && offset <= sweep;
  }));
  if (!fits) return null;
  return <text x={cx + x} y={cy + y} textAnchor="middle" dominantBaseline="central"
    fill="#fff" fontSize={fontSize} fontWeight={600} pointerEvents="none">{value}</text>;
}

export default function AttendanceByStatus({ counts, total }: { counts: Record<StatusKey, number>; total: number }) {
  const statuses = (Object.keys(config) as StatusKey[]).map(key => ({
    ...config[key],
    fill: `var(--color-${key})`,
    count: counts[key],
    share: total ? Math.round(counts[key] * 100 / total) : 0,
  }));
  const slices = statuses.filter(status => status.count > 0);
  const startAngle = slices.length ? slices[0].count / total * 180 : 0;

  return <div className="attendance-breakdown" role="group" aria-label="Attendance by status">
    {slices.length ? <ChartContainer config={config} className="mx-auto aspect-square w-full max-w-[216px]">
      <PieChart accessibilityLayer aria-label="Attendance status pie chart" margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
        <ChartTooltip isAnimationActive={false} separator=" · " itemStyle={{ color: '#304d42' }}
          contentStyle={{ border: '1px solid #dce6df', borderRadius: 8, fontSize: 12 }} />
        <Pie data={slices} dataKey="count" nameKey="label" outerRadius="98%" startAngle={startAngle}
          endAngle={startAngle - 360} stroke="#fff" strokeWidth={1.5} isAnimationActive={false}>
          <LabelList dataKey="label" content={<SliceLabel />} />
        </Pie>
      </PieChart>
    </ChartContainer> : <p className="text-center text-sm text-muted" role="status">No employees</p>}
    <table className="attendance-breakdown-table">
      <caption className="sr-only">Attendance breakdown</caption>
      <thead><tr><th scope="col">Status</th><th scope="col">Count</th><th scope="col">Share</th></tr></thead>
      <tbody>{statuses.map(({ label, color, count, share }) =>
        <tr key={label}>
          <th scope="row"><span className="attendance-status-dot" style={{ backgroundColor: color }} />{label}</th>
          <td>{count}</td><td>{share}%</td>
        </tr>
      )}</tbody>
    </table>
  </div>;
}
