/** Helpers shared by the map renderers (no map library imports). */

/** True when both are null, or both hold the same ids. */
export function sameIdSet(a: ReadonlySet<string> | null, b: ReadonlySet<string> | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.size !== b.size) return false;
  for (const id of a) if (!b.has(id)) return false;
  return true;
}
