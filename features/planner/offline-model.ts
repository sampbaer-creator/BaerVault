import type { Entry } from "./model";
export type PendingEdit = { entry: Entry; remove: boolean };
export const nextEntry = ({ entry, remove }: PendingEdit): Entry => ({
  ...entry,
  version: entry.version + 1,
  metadata: remove ? { ...entry.metadata, archived: true } : entry.metadata,
});
export function applyPending(base: Entry[], queue: PendingEdit[]): Entry[] {
  const byId = new Map(base.map((i) => [i.id, i]));
  for (const op of queue) {
    const next = nextEntry(op);
    const existing = byId.get(next.id);
    if (!existing || existing.version <= next.version) byId.set(next.id, next);
  }
  return [...byId.values()];
}
// A lost network response is safe to retry only when the exact new version and content exist.
export function matchesCommitted(op: PendingEdit, actual: Entry | undefined) {
  if (!actual) return false;
  const expected = nextEntry(op);
  const stable = (value: unknown): string =>
    JSON.stringify(value, (_, v) =>
      v && typeof v === "object" && !Array.isArray(v)
        ? Object.fromEntries(
            Object.entries(v)
              .filter(([, x]) => x !== undefined)
              .sort(([a], [b]) => a.localeCompare(b)),
          )
        : v,
    );
  return (
    stable({ ...expected, metadata: expected.metadata ?? {} }) ===
    stable({ ...actual, metadata: actual.metadata ?? {} })
  );
}
