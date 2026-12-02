import { useState } from 'react';
import type { SensitivityRow } from '../engine';
import { usd, usdShort } from './format';
import type { Theme } from './theme';
import { useWidth } from './useWidth';

const ROW_H = 30;
const LABEL_W = 250;
const PAD_R = 64;
const PAD_L = 56;

function niceTicks(min: number, max: number, count = 5) {
  const span = max - min || 1;
  const step0 = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) ticks.push(Math.round(v));
  return ticks;
}

export function Tornado({ base, rows, theme }: { base: number; rows: SensitivityRow[]; theme: Theme }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const narrow = width < 560;
  const labelW = narrow ? 0 : LABEL_W;
  const rowH = narrow ? ROW_H + 18 : ROW_H;
  const all = rows.flatMap((r) => [r.low, r.high]).concat([0, base]);
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pad = (hi - lo) * 0.04;
  const ticks = niceTicks(lo - pad, hi + pad);
  const dMin = Math.min(lo - pad, ticks[0]);
  const dMax = Math.max(hi + pad, ticks[ticks.length - 1]);
  const plotW = Math.max(100, width - labelW - PAD_L - PAD_R);
  const x = (v: number) => labelW + PAD_L + ((v - dMin) / (dMax - dMin)) * plotW;
  const top = 26;
  const height = top + rows.length * rowH + 30;
  const lowFill = theme.dark ? '#5e5e5e' : '#c4c4c4';
  const highFill = theme.dark ? '#a3a3a3' : '#7a7a7a';
  const h = hover != null ? rows[hover] : null;

  return (
    <div ref={ref} className="tornado">
      <div className="legend-row small muted">
        <span className="legend-inline"><span className="swatch" style={{ background: lowFill }} />Lower input</span>
        <span className="legend-inline"><span className="swatch" style={{ background: highFill }} />Higher input</span>
        <span>Line: your plan ({base >= 0 ? 'Roth' : 'Traditional'} +{usdShort(Math.abs(base))})</span>
      </div>
      <svg width={width} height={height} role="img" aria-label="Sensitivity of the Roth advantage to each input">
        <text x={x(0) - 6} y={14} textAnchor="end" fontSize={11} fill={theme.trad}>← Traditional wins</text>
        <text x={x(0) + 6} y={14} fontSize={11} fill={theme.roth}>Roth wins →</text>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={top - 4} y2={height - 26} stroke={theme.grid} />
            <text x={x(t)} y={height - 10} textAnchor="middle" fontSize={11} fill={theme.axis}>{usdShort(t)}</text>
          </g>
        ))}
        <line x1={x(0)} x2={x(0)} y1={top - 4} y2={height - 26} stroke={theme.axis} />
        {rows.map((r, i) => {
          const y = top + i * rowH + (narrow ? 18 : 0);
          const barY = y + 6;
          const barH = ROW_H - 12;
          const seg = (v: number, fill: string) => {
            const a = Math.min(x(v), x(base));
            const w = Math.max(1, Math.abs(x(v) - x(base)));
            return <rect x={a} y={barY} width={w} height={barH} rx={3} fill={fill} />;
          };
          const spanMin = Math.min(r.low, r.high, base);
          const spanMax = Math.max(r.low, r.high, base);
          const ends = [{ v: r.low, t: r.lowLabel }, { v: r.high, t: r.highLabel }];
          const leftEnds = ends.filter((e) => e.v < base || (e.v === base && e.v === spanMin && r.low !== r.high && e === ends[0])).sort((a, b) => a.v - b.v);
          const rightEnds = ends.filter((e) => !leftEnds.includes(e)).sort((a, b) => b.v - a.v);
          const leftText = leftEnds.map((e) => e.t).join(' · ');
          const rightText = rightEnds.map((e) => e.t).join(' · ');
          return (
            <g key={r.key} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} style={{ cursor: 'default' }}>
              <rect x={0} y={y - (narrow ? 18 : 0)} width={width} height={rowH} fill={hover === i ? theme.grid : 'transparent'} opacity={0.5} />
              {narrow
                ? <text x={PAD_L} y={y - 4} fontSize={12} fill={theme.text}>{r.label}</text>
                : <text x={labelW - 8} y={barY + barH / 2 + 4} textAnchor="end" fontSize={12} fill={theme.text}>{r.label}</text>}
              {Math.abs(r.low - base) >= Math.abs(r.high - base)
                ? <>{seg(r.low, lowFill)}{seg(r.high, highFill)}</>
                : <>{seg(r.high, highFill)}{seg(r.low, lowFill)}</>}
              {leftText && <text x={x(spanMin) - 6} y={barY + barH / 2 + 4} textAnchor="end" fontSize={11} fill={theme.axis}>{leftText}</text>}
              {rightText && <text x={x(spanMax) + 6} y={barY + barH / 2 + 4} fontSize={11} fill={theme.axis}>{rightText}</text>}
            </g>
          );
        })}
        <line x1={x(base)} x2={x(base)} y1={top - 4} y2={height - 26} stroke={theme.text} strokeWidth={2} />
      </svg>
      <p className="small readout" aria-live="polite">
        {h ? (
          <>
            <strong>{h.label}:</strong> at {h.lowLabel}, {h.low >= 0 ? 'Roth' : 'Traditional'} wins by {usd(Math.abs(h.low))}; at {h.highLabel},{' '}
            {h.high >= 0 ? 'Roth' : 'Traditional'} wins by {usd(Math.abs(h.high))}.
          </>
        ) : <span className="muted">Hover a row to see the outcome at each end.</span>}
      </p>
    </div>
  );
}
