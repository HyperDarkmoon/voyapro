import { addDays, daysBetween, parseDate, toISODate } from "./format";
import { financeSummary } from "./finance";
import type { Database } from "./types";

/** Calendar buckets are inclusive and clipped to the selected reporting range. */
export function cashFlowSeries(db: Database, from: string, to: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(from) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(to) ||
    from > to
  )
    return [];
  if (toISODate(parseDate(from)) !== from || toISODate(parseDate(to)) !== to)
    return [];
  const days = daysBetween(from, to) + 1;
  const monthSpan =
    (parseDate(to).getFullYear() - parseDate(from).getFullYear()) * 12 +
    parseDate(to).getMonth() -
    parseDate(from).getMonth() +
    1;
  const monthsPerBucket = Math.max(1, Math.ceil(monthSpan / 24));
  const rows = [];
  let cursor = from;
  while (cursor <= to && rows.length < 36) {
    const date = parseDate(cursor);
    const next =
      days <= 35
        ? addDays(date, 1)
        : days <= 140
          ? addDays(date, 7)
          : new Date(date.getFullYear(), date.getMonth() + monthsPerBucket, 1);
    const end = toISODate(addDays(next, -1));
    const until = end < to ? end : to;
    const summary = financeSummary(db, cursor, until);
    rows.push({
      from: cursor,
      to: until,
      collected: summary.collected,
      refunded: summary.refunded,
      spent: summary.spent,
      net: summary.afterExpenses,
    });
    cursor = toISODate(next);
  }
  return rows;
}
