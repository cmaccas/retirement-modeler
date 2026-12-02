import { useEffect, useMemo, useRef, useState } from 'react';
import { STATES, type Inputs } from '../engine';
import { usd, usdShort } from './format';
import { DIVERGING, type Theme } from './theme';
import { diverging } from './color';
import { useWidth } from './useWidth';

const LABEL = 26;

export function StateHeatmap({ inputs, theme }: { inputs: Inputs; theme: Theme }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [grid, setGrid] = useState<(number[] | null)[]>(() => STATES.map(() => null));
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const reqId = useRef(0);

  useEffect(() => {
    const w = new Worker(new URL('./heatmap.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = w;
    w.onmessage = (e: MessageEvent<{ id: number; rowIndex: number; row: number[] }>) => {
      if (e.data.id !== reqId.current) return;
      setGrid((g) => {
        const next = g.slice();
        next[e.data.rowIndex] = e.data.row;
        return next;
      });
    };
    return () => w.terminate();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      reqId.current += 1;
      setGrid(STATES.map(() => null));
      workerRef.current?.postMessage({ id: reqId.current, inputs });
    }, 250);
    return () => clearTimeout(t);
  }, [inputs]);

  const done = grid.filter(Boolean).length;
  const maxAbs = useMemo(() => Math.max(1, ...grid.flatMap((r) => (r ? r.map(Math.abs) : []))), [grid]);
  const pal = theme.dark ? DIVERGING.dark : DIVERGING.light;
  const color = useMemo(() => diverging(pal.neg, pal.mid, pal.pos), [pal]);
  const cell = Math.max(6, Math.min(16, (width - LABEL - 4) / STATES.length));
  const size = LABEL + cell * STATES.length;
  const ui = STATES.findIndex((s) => s.code === inputs.current.state);
  const uj = STATES.findIndex((s) => s.code === inputs.retirement.state);
  const showEvery = cell >= 11 ? 1 : 2;
  const hv = hover && grid[hover.r] ? grid[hover.r]![hover.c] : null;

  return (
    <div ref={ref} className="heatmap">
      <div className="legend-row small muted">
        <span>Traditional wins by {usdShort(maxAbs)}</span>
        <span className="gradient" style={{ background: `linear-gradient(90deg, ${color(-1)}, ${color(-0.5)}, ${color(0)}, ${color(0.5)}, ${color(1)})` }} />
        <span>Roth wins by {usdShort(maxAbs)}</span>
        {done < STATES.length && <span>· Calculating {done}/{STATES.length}</span>}
      </div>
      <svg width={size} height={size} role="img" aria-label="Roth advantage by work state (rows) and retirement state (columns)" onMouseLeave={() => setHover(null)}>
        {STATES.map((s, j) => (j % showEvery === 0 || j === uj) && (
          <text key={'c' + s.code} x={LABEL + j * cell + cell / 2} y={LABEL - 4} fontSize={Math.min(9, cell * 0.75)} textAnchor="middle"
            fill={j === uj ? theme.text : theme.axis} fontWeight={j === uj ? 700 : 400}>{s.code}</text>
        ))}
        {STATES.map((s, i) => (
          <g key={s.code}>
            {(i % showEvery === 0 || i === ui) && (
              <text x={LABEL - 4} y={LABEL + i * cell + cell * 0.72} fontSize={Math.min(9, cell * 0.75)} textAnchor="end"
                fill={i === ui ? theme.text : theme.axis} fontWeight={i === ui ? 700 : 400}>{s.code}</text>
            )}
            {grid[i]?.map((v, j) => (
              <rect key={j} x={LABEL + j * cell} y={LABEL + i * cell} width={cell - 1} height={cell - 1}
                fill={color(v / maxAbs)} onMouseEnter={() => setHover({ r: i, c: j })} />
            ))}
          </g>
        ))}
        {ui >= 0 && uj >= 0 && (
          <rect x={LABEL + uj * cell - 1.5} y={LABEL + ui * cell - 1.5} width={cell + 2} height={cell + 2} fill="none" stroke={theme.text} strokeWidth={2} />
        )}
        {hover && (
          <rect x={LABEL + hover.c * cell - 1} y={LABEL + hover.r * cell - 1} width={cell + 1} height={cell + 1} fill="none" stroke={theme.text} strokeWidth={1} />
        )}
      </svg>
      <p className="small readout" aria-live="polite">
        {hover && hv != null ? (
          <>Work in <strong>{STATES[hover.r].name}</strong>, retire in <strong>{STATES[hover.c].name}</strong>:{' '}
            {hv >= 0 ? 'Roth' : 'Traditional'} wins by <strong>{usd(Math.abs(hv))}</strong>.</>
        ) : <span className="muted">Rows: where you work. Columns: where you retire. Outlined: your plan. Hover any cell for details.</span>}
      </p>
    </div>
  );
}
