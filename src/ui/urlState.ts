import type { Inputs } from '../engine';
import { DEFAULT_INPUTS } from '../engine';

/** Scenario lives in the URL hash so any view can be shared. Only non-default fields are stored. */
export function readInputsFromHash(): Inputs {
  try {
    const h = window.location.hash.slice(1);
    if (!h) return DEFAULT_INPUTS;
    const diff = JSON.parse(decodeURIComponent(atob(h)));
    return { ...DEFAULT_INPUTS, ...diff };
  } catch {
    return DEFAULT_INPUTS;
  }
}

export function writeInputsToHash(inputs: Inputs) {
  const diff: Record<string, unknown> = {};
  for (const k of Object.keys(inputs) as (keyof Inputs)[]) {
    if (JSON.stringify(inputs[k]) !== JSON.stringify(DEFAULT_INPUTS[k])) diff[k] = inputs[k];
  }
  const hash = Object.keys(diff).length ? '#' + btoa(encodeURIComponent(JSON.stringify(diff))) : '';
  history.replaceState(null, '', window.location.pathname + window.location.search + hash);
}
