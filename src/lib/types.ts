export type ID = string;
/** Calendar date, `YYYY-MM-DD`. */
export type ISODate = string;
/** Timestamp, ISO-8601. */
export type ISODateTime = string;

export type ClientType = "individual" | "corporate";
export type LoyaltyTier = "standard" | "silver" | "gold";

export interface Client {
  id: ID;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  city: string;
  country: string;
  type: ClientType;
  tier: LoyaltyTier;
  agencyId: ID | null;
  notes: string;
  createdAt: ISODateTime;
}

export type AgencyStatus = "active" | "pending" | "suspended";

export interface Agency {
  id: ID;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  city: string;
  country: string;
  /** Commission negotiated with the partner, applied to booking revenue. */
  commissionRate: number;
  status: AgencyStatus;
  contractStart: ISODate;
  notes: string;
  createdAt: ISODateTime;
}

export type HotelStatus = "active" | "draft" | "archived";
export type HotelTone = "sea" | "sand" | "sunset" | "olive" | "night" | "rose";

export interface Hotel {
  id: ID;
  name: string;
  city: string;
  country: string;
  address: string;
  stars: number;
  description: string;
  amenities: string[];
  /** Public nightly rate for one room, before taxes. */
  basePrice: number;
  roomsTotal: number;
  rating: number;
  status: HotelStatus;
  tone: HotelTone;
  createdAt: ISODateTime;
}

export type BookingStatus =
  | "pending"
  | "confirmed"
  | "checked_in"
  | "checked_out"
  | "cancelled"
  | "no_show";

export type BookingChannel = "direct" | "agency" | "online";

export interface Booking {
  id: ID;
  reference: string;
  clientId: ID;
  hotelId: ID;
  agencyId: ID | null;
  checkIn: ISODate;
  checkOut: ISODate;
  guests: number;
  rooms: number;
  status: BookingStatus;
  /** Rate snapshot at booking time. */
  nightlyRate: number;
  subtotal: number;
  taxes: number;
  total: number;
  paid: number;
  channel: BookingChannel;
  notes: string;
  createdAt: ISODateTime;
  cancellation: {
    at: ISODateTime;
    reason: string;
    refund: number;
  } | null;
}

export type PaymentMethod = "card" | "cash" | "transfer" | "agency_credit";
export type PaymentStatus = "paid" | "pending" | "refunded";

export interface Payment {
  id: ID;
  reference: string;
  bookingId: ID;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  paidAt: ISODateTime;
  note: string;
  /** Set when the payment was collected by a payment provider. */
  gateway?: "stripe";
  gatewaySessionId?: string;
  gatewayPaymentIntentId?: string;
}

export type InvoiceStatus = "draft" | "sent" | "paid" | "overdue" | "cancelled";

export interface InvoiceLine {
  label: string;
  quantity: number;
  unitPrice: number;
}

export interface Invoice {
  id: ID;
  number: string;
  bookingId: ID;
  clientId: ID;
  issuedAt: ISODate;
  dueAt: ISODate;
  status: InvoiceStatus;
  lines: InvoiceLine[];
  subtotal: number;
  taxes: number;
  total: number;
  paid: number;
  notes: string;
}

/** Local write log, mirrored to the server once connectivity returns. */
export interface OutboxItem {
  id: ID;
  entity:
    | "booking"
    | "client"
    | "agency"
    | "hotel"
    | "payment"
    | "invoice"
    | "expense"
    | "umrahRegistration";
  action: "create" | "update" | "delete";
  label: string;
  at: ISODateTime;
  synced: boolean;
}

export interface Database {
  expenses?: Expense[];
  umrahRegistrations?: UmrahRegistration[];
  /** Saved preparation, guide counters and itinerary. Synced with the workspace. */
  umrah?: Record<string, string>;
  version: number;
  clients: Client[];
  agencies: Agency[];
  hotels: Hotel[];
  bookings: Booking[];
  payments: Payment[];
  invoices: Invoice[];
  outbox: OutboxItem[];
}

export interface Expense {
  id: ID;
  label: string;
  amount: number;
  date: ISODate;
  category: "hotel" | "transport" | "supplier" | "operations" | "other";
  supplier: string;
  notes: string;
  createdAt: ISODateTime;
}

export interface UmrahRegistration {
  id: ID;
  reference: string;
  clientId: ID;
  packageName: string;
  departureDate: ISODate;
  returnDate: ISODate;
  travellers: number;
  roomType: "double" | "triple" | "quad";
  status: "draft" | "confirmed" | "travelling" | "completed" | "cancelled";
  visaStatus: "pending" | "approved" | "rejected";
  permitStatus: "pending" | "approved";
  makkahHotel: string;
  madinahHotel: string;
  bookingId: ID | null;
  notes: string;
  createdAt: ISODateTime;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: string };
