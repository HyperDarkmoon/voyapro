export const COLLECTION_NAMES = [
  "clients",
  "agencies",
  "hotels",
  "bookings",
  "payments",
  "invoices",
  "outbox",
] as const;

export type CollectionName = (typeof COLLECTION_NAMES)[number];

export const ID_PREFIX: Record<CollectionName, string> = {
  clients: "c",
  agencies: "a",
  hotels: "h",
  bookings: "b",
  payments: "p",
  invoices: "inv",
  outbox: "op",
};

export function isCollectionName(value: string): value is CollectionName {
  return (COLLECTION_NAMES as readonly string[]).includes(value);
}
