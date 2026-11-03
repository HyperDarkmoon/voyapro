import { businessDate, daysBetween, toISODate } from "./format";
import { isBookingActive, resolveInvoiceStatus, roundMoney } from "./domain";
import type { Database, PaymentMethod } from "./types";

/** Current balances and dated ledger flows are deliberately separate. */
export function financeSummary(
  db: Database,
  from: string,
  to: string,
  now = new Date(),
) {
  const inRange = (date: string) =>
    businessDate(date) >= from && businessDate(date) <= to;
  const payments = db.payments.filter((row) => inRange(row.paidAt));
  const expenses = (db.expenses ?? []).filter((row) => inRange(row.date));
  const collected = roundMoney(
    payments
      .filter((row) => row.status === "paid" && row.method !== "agency_credit")
      .reduce((sum, row) => sum + row.amount, 0),
  );
  const refunded = roundMoney(
    payments
      .filter(
        (row) => row.status === "refunded" && row.method !== "agency_credit",
      )
      .reduce((sum, row) => sum + row.amount, 0),
  );
  const spent = roundMoney(expenses.reduce((sum, row) => sum + row.amount, 0));
  const openInvoices = db.invoices.filter(
    (row) =>
      ["sent", "overdue"].includes(resolveInvoiceStatus(row, now)) &&
      row.total > row.paid,
  );
  const buckets = [
    { label: "À échéance", amount: 0, count: 0 },
    { label: "1–30 jours", amount: 0, count: 0 },
    { label: "31–60 jours", amount: 0, count: 0 },
    { label: "61–90 jours", amount: 0, count: 0 },
    { label: "Plus de 90 jours", amount: 0, count: 0 },
  ];
  for (const invoice of openInvoices) {
    const days = daysBetween(invoice.dueAt, toISODate(now));
    const bucket =
      buckets[
        days <= 0 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : days <= 90 ? 3 : 4
      ];
    bucket.amount = roundMoney(
      bucket.amount + Math.max(0, invoice.total - invoice.paid),
    );
    bucket.count++;
  }
  const methodTotals = (
    Object.keys({
      card: 1,
      cash: 1,
      transfer: 1,
      agency_credit: 1,
    }) as PaymentMethod[]
  ).map((method) => ({
    method,
    amount: roundMoney(
      payments
        .filter((row) => row.method === method && row.status !== "pending")
        .reduce(
          (sum, row) =>
            sum + (row.status === "refunded" ? -row.amount : row.amount),
          0,
        ),
    ),
  }));
  const unbilled = db.bookings.filter(
    (row) =>
      isBookingActive(row) &&
      !db.invoices.some(
        (invoice) =>
          invoice.bookingId === row.id && invoice.status !== "cancelled",
      ),
  );
  const invoiced = db.invoices.filter(
    (row) =>
      !["draft", "cancelled"].includes(row.status) && inRange(row.issuedAt),
  );
  return {
    payments,
    expenses,
    agencyCredit: roundMoney(
      payments
        .filter(
          (row) => row.method === "agency_credit" && row.status !== "pending",
        )
        .reduce(
          (sum, row) =>
            sum + (row.status === "refunded" ? -row.amount : row.amount),
          0,
        ),
    ),
    collected,
    refunded,
    net: roundMoney(collected - refunded),
    spent,
    afterExpenses: roundMoney(collected - refunded - spent),
    buckets,
    openInvoices,
    methodTotals,
    unbilled,
    outstanding: roundMoney(
      openInvoices.reduce(
        (sum, row) => sum + Math.max(0, row.total - row.paid),
        0,
      ),
    ),
    overdue: roundMoney(
      openInvoices
        .filter((row) => resolveInvoiceStatus(row, now) === "overdue")
        .reduce((sum, row) => sum + Math.max(0, row.total - row.paid), 0),
    ),
    invoiced: roundMoney(invoiced.reduce((sum, row) => sum + row.total, 0)),
    vat: roundMoney(invoiced.reduce((sum, row) => sum + row.taxes, 0)),
  };
}

export function auditDatabase(db: Database) {
  const issues: { area: string; id: string; message: string }[] = [];
  const checkUnique = (area: string, rows: { id: string }[]) => {
    const ids = new Set<string>();
    for (const row of rows) {
      if (ids.has(row.id))
        issues.push({ area, id: row.id, message: "Identifiant dupliqué" });
      ids.add(row.id);
    }
  };
  for (const name of [
    "clients",
    "hotels",
    "agencies",
    "bookings",
    "payments",
    "invoices",
    "expenses",
    "umrahRegistrations",
  ] as const)
    checkUnique(name, db[name] ?? []);
  for (const booking of db.bookings) {
    if (
      !db.clients.some((row) => row.id === booking.clientId) ||
      !db.hotels.some((row) => row.id === booking.hotelId)
    )
      issues.push({
        area: "bookings",
        id: booking.id,
        message: "Référence client ou hôtel manquante",
      });
    const ledgerPaid = roundMoney(
      db.payments
        .filter(
          (row) => row.bookingId === booking.id && row.status !== "pending",
        )
        .reduce(
          (sum, row) =>
            sum + (row.status === "refunded" ? -row.amount : row.amount),
          0,
        ),
    );
    if (Math.abs(ledgerPaid - booking.paid) > 0.001)
      issues.push({
        area: "bookings",
        id: booking.id,
        message: "Solde encaissé différent du journal des paiements",
      });
    if (
      Math.abs(roundMoney(booking.subtotal + booking.taxes) - booking.total) >
      0.001
    )
      issues.push({
        area: "bookings",
        id: booking.id,
        message: "Total différent du sous-total et des taxes",
      });
  }
  for (const invoice of db.invoices) {
    const booking = db.bookings.find((row) => row.id === invoice.bookingId);
    if (!booking)
      issues.push({
        area: "invoices",
        id: invoice.id,
        message: "Réservation liée manquante",
      });
    else if (
      invoice.status !== "cancelled" &&
      Math.abs(invoice.paid - booking.paid) > 0.001
    )
      issues.push({
        area: "invoices",
        id: invoice.id,
        message: "Paiements différents entre facture et réservation",
      });
    if (invoice.status === "paid" && invoice.paid < invoice.total)
      issues.push({
        area: "invoices",
        id: invoice.id,
        message: "Facture marquée payée avec un solde restant",
      });
  }
  return issues;
}

/** RFC 4180 cells, spreadsheet-formula neutralization, UTF-8 BOM for Excel. */
export function csvDocument(rows: unknown[][]) {
  const cell = (value: unknown) => {
    let text = String(value ?? "");
    if (/^\s*[=+@\t\r]/.test(text) || /^-\D/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  return "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n");
}
