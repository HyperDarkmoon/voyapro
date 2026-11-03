import type { Database } from "@/lib/types";
/** Redacts known workspace identifiers before a free-text question leaves the server. */
export function redactCopilotQuestion(question: string, db: Database) {
  const values = db.clients
    .flatMap((row) => [
      `${row.firstName} ${row.lastName}`,
      row.firstName,
      row.lastName,
      row.email,
      row.phone,
    ])
    .concat(db.bookings.map((row) => row.reference));
  let safe = question;
  for (const value of values
    .filter((value) => value.trim().length >= 3)
    .sort((a, b) => b.length - a.length))
    safe = safe.replace(
      new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"),
      "[redacted]",
    );
  return safe
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted email]")
    .replace(/\+?\d[\d\s()-]{7,}\d/g, "[redacted number]");
}
