export const CHECKLIST = {
  documents: "Préparer les documents",
  bagages: "Préparer les bagages",
  ihram: "Préparer l’ihram",
  tawaf: "Accomplir le tawaf",
  sai: "Accomplir le sa’i",
  fin: "Terminer les rites",
} as const;

export interface Departure {
  id: string;
  reference: string;
  packageName: string;
  departureDate: string;
  returnDate: string;
  guideId: string;
  makkahHotel: string;
  madinahHotel: string;
  transport: string;
  /** Amount required to submit an Omra request. Falls back server-side. */
  depositAmount?: number;
  schedule: { date: string; time: string; title: string }[];
  status: "draft" | "confirmed" | "travelling" | "completed" | "cancelled";
}

export interface PortalAssignment {
  userId: string;
  kind: "pilgrim" | "client" | "partnerships";
  targetId: string;
  departureId?: string;
  emergencyContact?: string;
  passport?: string;
  visa?: string;
}

export interface RoomSummary {
  id: string;
  departureId: string;
  label: string;
  kind: "group" | "direct";
  unread: boolean;
  unreadCount?: number;
  lastMessage?: string;
  lastAt?: string;
  lastAuthor?: string;
}

export interface ChatMessage {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
  deleted?: boolean;
}

export interface Badge {
  id: string;
  name: string;
  reference: string;
  departureDate: string;
  returnDate: string;
  makkahHotel: string;
  madinahHotel: string;
  emergencyContact?: string;
  token: string;
  issuedAt: string;
  expiresAt: string;
}
