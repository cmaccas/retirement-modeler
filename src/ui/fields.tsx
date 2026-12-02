import { useEffect, useState, type ReactNode } from 'react';
import type { Location } from '../engine';
import { STATES } from '../engine';

type NumProps = { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; hint?: string };

function NumberInput({ value, onChange, min, max, step, scale = 1, prefix, suffix }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; scale?: number; prefix?: string; suffix?: string }) {
  const shown = +(value * scale).toFixed(4);
  const [text, setText] = useState(String(shown));
  useEffect(() => { if (Number(text) !== shown) setText(String(shown)); }, [shown]);
  return (
    <span className="num">
      {prefix && <span className="affix">{prefix}</span>}
      <input
        type="number" inputMode="decimal" value={text} min={min} max={max} step={step}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== '' && Number.isFinite(n)) onChange(n / scale);
        }}
      />
      {suffix && <span className="affix">{suffix}</span>}
    </span>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}{hint && <span className="hint" title={hint}>?</span>}</span>
      {children}
    </label>
  );
}

export const Money = (p: NumProps) => (
  <Field label={p.label} hint={p.hint}><NumberInput {...p} prefix="$" step={p.step ?? 1000} /></Field>
);
export const Percent = (p: NumProps) => (
  <Field label={p.label} hint={p.hint}><NumberInput {...p} scale={100} suffix="%" step={p.step ?? 0.5} /></Field>
);
export const Num = (p: NumProps & { suffix?: string }) => (
  <Field label={p.label} hint={p.hint}><NumberInput {...p} step={p.step ?? 1} suffix={p.suffix} /></Field>
);

export function Select<T extends string>({ label, value, options, onChange, hint }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; hint?: string }) {
  return (
    <Field label={label} hint={hint}>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>{hint && <span className="hint" title={hint}>?</span>}
    </label>
  );
}

export function LocationField({ label, value, onChange }: { label: string; value: Location; onChange: (v: Location) => void }) {
  const localKind = value.local.kind;
  return (
    <div className="location">
      <Select
        label={`${label} state`} value={value.state}
        options={STATES.map((s) => ({ value: s.code, label: s.name }))}
        onChange={(state) => onChange({ state, local: state !== 'NY' && value.local.kind === 'nyc' ? { kind: 'none' } : value.local })}
      />
      <Select
        label="Local income tax" value={localKind}
        options={[
          { value: 'none', label: 'None' },
          ...(value.state === 'NY' ? [{ value: 'nyc' as const, label: 'New York City' }] : []),
          { value: 'flat', label: 'Custom flat rate' },
        ]}
        onChange={(k) => onChange({ ...value, local: k === 'flat' ? { kind: 'flat', rate: 0.01 } : { kind: k } as Location['local'] })}
      />
      {value.local.kind === 'flat' && (
        <Percent label="Local rate" value={value.local.rate} step={0.1} onChange={(rate) => onChange({ ...value, local: { kind: 'flat', rate } })} />
      )}
    </div>
  );
}

export function Section({ title, children, defaultOpen = true }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  return (
    <details className="section" open={defaultOpen}>
      <summary>{title}</summary>
      <div className="section-body">{children}</div>
    </details>
  );
}
