import type { Database } from "./types";

export const SYNC_COLLECTIONS = [
  "clients",
  "agencies",
  "hotels",
  "bookings",
  "payments",
  "invoices",
  "expenses",
  "umrahRegistrations",
  "waitlist",
] as const;
export interface SyncConflict {
  collection: string;
  id: string;
}
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, canonical(item)]),
    );
  return value;
}
const equal = (a: unknown, b: unknown) =>
  JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

/** Three-way, record-level merge. Concurrent edits to one record require review. */
export function mergeDatabases(
  base: Database,
  local: Database,
  remote: Database,
) {
  const merged = { ...remote, outbox: local.outbox };
  const conflicts: SyncConflict[] = [];
  const umrah: Record<string, string> = {};
  for (const id of new Set([
    ...Object.keys(base.umrah ?? {}),
    ...Object.keys(local.umrah ?? {}),
    ...Object.keys(remote.umrah ?? {}),
  ])) {
    const b = base.umrah?.[id],
      l = local.umrah?.[id],
      r = remote.umrah?.[id];
    if (l !== b && r !== b && l !== r)
      conflicts.push({ collection: "umrah", id });
    const value = l !== b ? l : r;
    if (value !== undefined) umrah[id] = value;
  }
  merged.umrah = umrah;
  for (const name of SYNC_COLLECTIONS) {
    const rowsOf = (database: Database) => database[name] ?? [];
    const before = new Map(rowsOf(base).map((row) => [row.id, row]));
    const ours = new Map(rowsOf(local).map((row) => [row.id, row]));
    const theirs = new Map(rowsOf(remote).map((row) => [row.id, row]));
    const rows = [];
    for (const id of new Set([
      ...before.keys(),
      ...ours.keys(),
      ...theirs.keys(),
    ])) {
      const b = before.get(id),
        l = ours.get(id),
        r = theirs.get(id);
      const changedHere = !equal(b, l),
        changedThere = !equal(b, r);
      if (changedHere && changedThere && !equal(l, r))
        conflicts.push({ collection: name, id });
      const row = changedHere ? l : r;
      if (row) rows.push(row);
    }
    Object.assign(merged, { [name]: rows });
  }
  return { database: merged, conflicts };
}
