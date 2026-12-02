import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, Legend,
  BarChart, Bar, Cell,
} from 'recharts';
import type { StrategyResult, StateComparison } from '../engine';
import { usd, usdShort } from './format';
import { seriesColor, type Theme } from './theme';

type TipItem = { name?: string | number; value?: number | string; color?: string; dataKey?: string | number };

function LineTooltip({ active, payload, label, xLabel }: { active?: boolean; payload?: TipItem[]; label?: string | number; xLabel: string }) {
  if (!active || !payload?.length) return null;
  const items = [...payload].sort((a, b) => Number(b.value) - Number(a.value));
  return (
    <div className="tip">
      <div className="tip-head">{xLabel} {label}</div>
      {items.map((p) => (
        <div className="tip-row" key={String(p.dataKey)}>
          <span className="tip-key" style={{ background: p.color }} />
          <strong>{usd(Number(p.value))}</strong>
          <span className="tip-label">{p.name}</span>
        </div>
      ))}
    </div>
  );
}

function mergeByAge(results: StrategyResult[], pick: (r: StrategyResult['rows'][number]) => number, deflate: boolean, inflation: number) {
  const rows = results[0]?.rows ?? [];
  return rows.map((row, i) => {
    const o: Record<string, number> = { age: row.age + 1 };
    for (const r of results) {
      const v = pick(r.rows[i]);
      o[r.strategy.id] = deflate ? v / Math.pow(1 + inflation, i) : v;
    }
    return o;
  });
}

function EndLabel(props: { x?: number; y?: number; index?: number; value?: number; total: number; text: string; color: string }) {
  const { x, y, index, total, text, color } = props;
  if (index !== total - 1 || x == null || y == null) return null;
  return (
    <g>
      <circle cx={x} cy={y} r={4} fill={color} />
      <text x={x + 8} y={y + 4} fontSize={12} fill="currentColor">{text}</text>
    </g>
  );
}

export type Dollars = 'real' | 'nominal';

export function StrategyLineChart({ results, theme, retirementAge, kind, inflation, dollars = 'real' }: {
  results: StrategyResult[]; theme: Theme; retirementAge: number; kind: 'networth' | 'tax'; inflation: number; dollars?: Dollars;
}) {
  const real = dollars === 'real';
  const data = kind === 'networth'
    ? mergeByAge(results, (r) => (real ? r.afterTaxNetWorthReal : r.afterTaxNetWorth), false, inflation)
    : mergeByAge(results, (r) => r.totalTax, real, inflation);
  const shortName = (id: string, label: string) => (id === 'trad' ? 'Traditional' : id === 'roth' ? 'Roth' : label);
  return (
    <ResponsiveContainer width="100%" height={340}>
      <LineChart data={data} margin={{ top: 12, right: kind === 'networth' ? 140 : 24, bottom: 8, left: 8 }}>
        <CartesianGrid vertical={false} stroke={theme.grid} />
        <XAxis dataKey="age" tick={{ fill: theme.axis, fontSize: 12 }} tickLine={false} axisLine={{ stroke: theme.grid }} minTickGap={24} />
        <YAxis tickFormatter={usdShort} tick={{ fill: theme.axis, fontSize: 12 }} tickLine={false} axisLine={false} width={64} />
        <Tooltip content={<LineTooltip xLabel="Age" />} cursor={{ stroke: theme.axis, strokeDasharray: '3 3' }} />
        <Legend verticalAlign="top" align="left" iconType="plainline" wrapperStyle={{ fontSize: 13, paddingBottom: 8, color: theme.text }} />
        <ReferenceLine x={retirementAge} stroke={theme.axis} strokeDasharray="4 4" label={{ value: 'Retire', position: 'insideTopLeft', fill: theme.axis, fontSize: 12 }} />
        {results.map((r) => {
          const color = seriesColor(theme, r.strategy.id);
          const last = data[data.length - 1]?.[r.strategy.id] ?? 0;
          return (
            <Line
              key={r.strategy.id} type="monotone" dataKey={r.strategy.id} name={r.strategy.label}
              stroke={color} strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: theme.surface, strokeWidth: 2 }}
              isAnimationActive={false}
              label={(p: { x?: number | string; y?: number | string; index?: number }) => (
                <EndLabel x={Number(p.x)} y={Number(p.y)} index={p.index} total={data.length} color={color} text={kind === 'networth' ? `${shortName(r.strategy.id, r.strategy.label)} ${usdShort(last)}` : ''} />
              )}
            />
          );
        })}
      </LineChart>
    </ResponsiveContainer>
  );
}

function StateTooltip({ active, payload }: { active?: boolean; payload?: { payload: StateComparison }[] }) {
  if (!active || !payload?.length) return null;
  const s = payload[0].payload;
  const winner = s.rothAdvantage >= 0 ? 'Roth' : 'Traditional';
  return (
    <div className="tip">
      <div className="tip-head">Retire in {s.name}</div>
      <div className="tip-row"><strong>{usd(Math.abs(s.rothAdvantage))}</strong><span className="tip-label">more with {winner}</span></div>
      <div className="tip-row muted">Traditional {usd(s.trad)} · Roth {usd(s.roth)}</div>
    </div>
  );
}

export function StateComparisonChart({ data, theme, selected }: { data: StateComparison[]; theme: Theme; selected: string }) {
  const sorted = [...data].sort((a, b) => a.rothAdvantage - b.rothAdvantage);
  return (
    <ResponsiveContainer width="100%" height={320}>
      <BarChart data={sorted} margin={{ top: 8, right: 8, bottom: 8, left: 8 }} barCategoryGap={2}>
        <CartesianGrid vertical={false} stroke={theme.grid} />
        <XAxis dataKey="code" interval={0} tick={{ fill: theme.axis, fontSize: 9 }} tickLine={false} axisLine={{ stroke: theme.grid }} angle={-90} textAnchor="end" height={36} dx={-4} />
        <YAxis tickFormatter={usdShort} tick={{ fill: theme.axis, fontSize: 12 }} tickLine={false} axisLine={false} width={64}
          domain={[(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)]} />
        <ReferenceLine y={0} stroke={theme.axis} />
        <Tooltip content={<StateTooltip />} cursor={{ fill: theme.grid, opacity: 0.5 }} />
        <Bar dataKey="rothAdvantage" isAnimationActive={false} radius={[2, 2, 2, 2]}>
          {sorted.map((s) => (
            <Cell
              key={s.code}
              fill={s.rothAdvantage >= 0 ? theme.roth : theme.trad}
              fillOpacity={s.code === selected ? 1 : 0.55}
              stroke={s.code === selected ? theme.text : 'none'}
              strokeWidth={s.code === selected ? 1.5 : 0}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function DollarsToggle({ value, onChange }: { value: Dollars; onChange: (v: Dollars) => void }) {
  return (
    <div className="seg" role="group" aria-label="Dollar basis">
      <button className={value === 'real' ? 'active' : ''} aria-pressed={value === 'real'} onClick={() => onChange('real')}>Today's dollars</button>
      <button className={value === 'nominal' ? 'active' : ''} aria-pressed={value === 'nominal'} onClick={() => onChange('nominal')}>Future dollars</button>
    </div>
  );
}
