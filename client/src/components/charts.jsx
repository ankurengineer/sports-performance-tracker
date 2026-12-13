import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

export const BLUE = '#3987e5';
export const TYPE_COLORS = {
  'Easy Run': '#3987e5', 'Long Run': '#199e70', 'Tempo Run': '#c98500', Interval: '#9085e9', Sprint: '#d55181',
};

const axis = { stroke: '#9aa7bc', fontSize: 12, tickLine: false, axisLine: false };
const tooltip = {
  contentStyle: { background: '#1e2736', border: '1px solid #2a3547', borderRadius: 10, fontSize: 13 },
  labelStyle: { color: '#eef2f8', fontWeight: 600 },
  itemStyle: { color: '#eef2f8' },
};

/** One measure, one axis. `format` is applied to ticks and tooltip values. */
export function Chart({ data, dataKey, name, kind = 'bar', color = BLUE, format = (v) => v, reversed, height = 240, xKey = 'label' }) {
  if (!data.some((d) => d[dataKey] != null && d[dataKey] !== 0)) {
    return <div style={{ height }} className="grid place-items-center text-sm text-muted">No runs in this period.</div>;
  }
  const Root = kind === 'bar' ? BarChart : LineChart;
  return (
    <div style={{ height }} role="img" aria-label={`${name} chart`}>
      <ResponsiveContainer width="100%" height="100%">
        <Root data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="#2a3547" vertical={false} />
          <XAxis dataKey={xKey} {...axis} minTickGap={12} />
          <YAxis {...axis} width={44} reversed={reversed} tickFormatter={format}
            domain={kind === 'bar' ? [0, 'auto'] : ['auto', 'auto']} />
          <Tooltip {...tooltip} cursor={kind === 'bar' ? { fill: '#ffffff0d' } : { stroke: '#9aa7bc' }} formatter={(v) => [format(v), name]} />
          {kind === 'bar'
            ? <Bar dataKey={dataKey} fill={color} radius={[4, 4, 0, 0]} maxBarSize={36} />
            : <Line dataKey={dataKey} stroke={color} strokeWidth={2} dot={{ r: 4, fill: color, stroke: '#161d29', strokeWidth: 2 }} connectNulls />}
        </Root>
      </ResponsiveContainer>
    </div>
  );
}
