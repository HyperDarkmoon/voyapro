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

/** Sellable room category with its own inventory and rack rate. */
export interface HotelRoomType {
  id: ID;
  name: string;
  /** Short code, unique within the hotel (STD, DLX, STE…). */
  code: string;
  /** Physical rooms of this category. */
  inventory: number;
  maxGuests: number;
  /** Nightly rate for one room, before taxes. */
  basePrice: number;
  description: string;
  amenities: string[];
  /** Inactive categories keep their existing bookings but are closed to new sales. */
  active: boolean;
}

export type HotelRateMode = "fixed" | "percentage";

/** Rate plan / restriction rule applied night by night. */
export interface HotelRateRule {
  id: ID;
  name: string;
  startDate: ISODate;
  /** Inclusive: the rule applies to the night starting on `endDate`. */
  endDate: ISODate;
  active: boolean;
  priority: number;
  /** 0 = Sunday … 6 = Saturday. Empty means every day. */
  daysOfWeek: number[];
  /** `fixed`: nightly price in TND. `percentage`: adjustment of the base rate (25 = +25 %). */
  mode: HotelRateMode;
  value: number;
  /** Restricts the rule to one room type; `null` applies to every category. */
  roomTypeId?: ID | null;
  minStay: number | null;
  closedToArrival: boolean;
  closedToDeparture: boolean;
}

export type HotelBlockoutType = "maintenance" | "renovation" | "out_of_order" | "owner_use" | "other";

/** Rooms temporarily removed from sale. */
export interface HotelBlockout {
  id: ID;
  /** `null` blocks rooms of the hotel without a specific category. */
  roomTypeId?: ID | null;
  startDate: ISODate;
  /** Exclusive, like a check-out: rooms are back in service on this date. */
  endDate: ISODate;
  rooms: number;
  type: HotelBlockoutType;
  reason: string;
  notes: string;
}

export interface HotelCostProfile {
  variableCostPerOccupiedRoom: number;
  housekeepingCostPerStay: number;
  fixedMonthlyCost: number;
}

export interface HotelLocation {
  latitude: number;
  longitude: number;
  displayName?: string;
  countryCode?: string;
  geocodedAt?: ISODateTime;
}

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
  /** Absent on historical hotels: a virtual "Standard" category is derived. */
  roomTypes?: HotelRoomType[];
  rateRules?: HotelRateRule[];
  blockouts?: HotelBlockout[];
  costProfile?: HotelCostProfile;
  location?: HotelLocation | null;
}

export type BookingStatus =
  | "pending"
  | "confirmed"
  | "checked_in"
  | "checked_out"
  | "cancelled"
  | "no_show";

export type BookingChannel = "direct" | "agency" | "online";
export type WaitlistStatus = "waiting" | "booked" | "cancelled";

/** A stay requested while the room type was full. The price is the quote at signup. */
export interface WaitlistEntry {
  id: ID;
  hotelId: ID;
  clientId: ID;
  agencyId: ID | null;
  roomTypeId: ID | null;
  roomTypeName?: string;
  checkIn: ISODate;
  checkOut: ISODate;
  guests: number;
  rooms: number;
  channel: BookingChannel;
  notes: string;
  nightlyRate: number;
  nightlyRates: number[];
  subtotal: number;
  taxes: number;
  total: number;
  status: WaitlistStatus;
  createdAt: ISODateTime;
  bookingId: ID | null;
}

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
  /** Absent or `null` on historical bookings, which use the hotel-wide capacity. */
  roomTypeId?: ID | null;
  /** Category name snapshot, kept if the category is later renamed. */
  roomTypeName?: string;
  /** Rate snapshot at booking time (average per room night when rates vary). */
  nightlyRate: number;
  /** Per-night rate snapshot for one room, in stay order. */
  nightlyRates?: number[];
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
    | "umrahRegistration"
    | "waitlist";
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
  /** Absent on snapshots saved before the waitlist. Treated as an empty list. */
  waitlist?: WaitlistEntry[];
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
  /** Departure this dossier was opened from, when known. */
  departureId?: ID;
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
