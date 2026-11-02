import { z } from "zod";
import type { Database } from "@/lib/types";
import type { CollectionName } from "./collections";

const id = z.string().min(1);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const timestamp = z.string().min(1);
const email = z.string().email();

export const clientSchema = z
  .object({
    id,
    firstName: z.string(),
    lastName: z.string(),
    email,
    phone: z.string(),
    city: z.string(),
    country: z.string(),
    type: z.enum(["individual", "corporate"]),
    tier: z.enum(["standard", "silver", "gold"]),
    agencyId: id.nullable(),
    notes: z.string(),
    createdAt: timestamp,
  })
  .strict();

export const agencySchema = z
  .object({
    id,
    name: z.string(),
    contactName: z.string(),
    email,
    phone: z.string(),
    city: z.string(),
    country: z.string(),
    commissionRate: z.number().min(0).max(0.5),
    status: z.enum(["active", "pending", "suspended"]),
    contractStart: date,
    notes: z.string(),
    createdAt: timestamp,
  })
  .strict();

export const hotelSchema = z
  .object({
    id,
    name: z.string(),
    city: z.string(),
    country: z.string(),
    address: z.string(),
    stars: z.number().int().min(0).max(7),
    description: z.string(),
    amenities: z.array(z.string()),
    basePrice: z.number().nonnegative(),
    roomsTotal: z.number().int().nonnegative(),
    rating: z.number().min(0).max(5),
    status: z.enum(["active", "draft", "archived"]),
    tone: z.enum(["sea", "sand", "sunset", "olive", "night", "rose"]),
    createdAt: timestamp,
  })
  .strict();

export const bookingSchema = z
  .object({
    id,
    reference: z.string().min(1),
    clientId: id,
    hotelId: id,
    agencyId: id.nullable(),
    checkIn: date,
    checkOut: date,
    guests: z.number().int().positive(),
    rooms: z.number().int().positive(),
    status: z.enum(["pending", "confirmed", "checked_in", "checked_out", "cancelled", "no_show"]),
    nightlyRate: z.number().nonnegative(),
    subtotal: z.number().nonnegative(),
    taxes: z.number().nonnegative(),
    total: z.number().nonnegative(),
    paid: z.number().nonnegative(),
    channel: z.enum(["direct", "agency", "online"]),
    notes: z.string(),
    createdAt: timestamp,
    cancellation: z
      .object({
        at: timestamp,
        reason: z.string(),
        refund: z.number().nonnegative(),
      })
      .strict()
      .nullable(),
  })
  .strict();

export const paymentSchema = z
  .object({
    id,
    reference: z.string().min(1),
    bookingId: id,
    amount: z.number().nonnegative(),
    method: z.enum(["card", "cash", "transfer", "agency_credit"]),
    status: z.enum(["paid", "pending", "refunded"]),
    paidAt: timestamp,
    note: z.string(),
    gateway: z.enum(["stripe"]).optional(),
    gatewaySessionId: z.string().optional(),
    gatewayPaymentIntentId: z.string().optional(),
  })
  .strict();

export const invoiceSchema = z
  .object({
    id,
    number: z.string().min(1),
    bookingId: id,
    clientId: id,
    issuedAt: date,
    dueAt: date,
    status: z.enum(["draft", "sent", "paid", "overdue", "cancelled"]),
    lines: z.array(
      z
        .object({
          label: z.string(),
          quantity: z.number(),
          unitPrice: z.number(),
        })
        .strict(),
    ),
    subtotal: z.number().nonnegative(),
    taxes: z.number().nonnegative(),
    total: z.number().nonnegative(),
    paid: z.number().nonnegative(),
    notes: z.string(),
  })
  .strict();

export const outboxSchema = z
  .object({
    id,
    entity: z.enum(["booking", "client", "agency", "hotel", "payment", "invoice"]),
    action: z.enum(["create", "update", "delete"]),
    label: z.string(),
    at: timestamp,
    synced: z.boolean(),
  })
  .strict();

export const databaseSchema: z.ZodType<Database> = z
  .object({
    umrah: z.record(z.string(), z.string().max(20000)).optional(),
    version: z.number().int().nonnegative(),
    clients: z.array(clientSchema),
    agencies: z.array(agencySchema),
    hotels: z.array(hotelSchema),
    bookings: z.array(bookingSchema),
    payments: z.array(paymentSchema),
    invoices: z.array(invoiceSchema),
    outbox: z.array(outboxSchema),
  })
  .strict();

export const syncRequestSchema = z
  .object({
    database: databaseSchema,
  })
  .strict();

export const collectionSchemas = {
  clients: clientSchema,
  agencies: agencySchema,
  hotels: hotelSchema,
  bookings: bookingSchema,
  payments: paymentSchema,
  invoices: invoiceSchema,
  outbox: outboxSchema,
} satisfies Record<CollectionName, z.ZodTypeAny>;

export function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length ? issue.path.join(".") : "corps";
      return `${path}: ${issue.message}`;
    })
    .join(" · ");
}
