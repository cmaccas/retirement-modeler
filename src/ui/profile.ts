import type { FilingStatus, Location } from '../engine';

/** Basics shared across tools so visitors don't re-enter them. Stored in this browser only. */
export type Profile = { filingStatus: FilingStatus; salary: number; location: Location };
const KEY = 'tax-smart-tools.profile.v1';

export function readProfile(): Profile | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return p && typeof p.salary === 'number' && p.location?.state ? p : null;
  } catch {
    return null;
  }
}

export function writeProfile(p: Profile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable */
  }
}
