export const APP_NAME = "VoyaPro";
export const APP_TAGLINE = "Le pilotage de vos voyages";
export const APP_DESCRIPTION =
  "VoyaPro réunit réservations, hôtels, agences partenaires, clients et finances dans une PWA mobile-first, utilisable hors ligne.";

export const COMPANY = {
  name: "VoyaPro SARL",
  address: "12 rue du Lac Turkana, Les Berges du Lac, 1053 Tunis",
  country: "Tunisie",
  phone: "+216 71 000 000",
  email: "contact@voyapro.tn",
  taxId: "MF 1987654/A/M/000",
  bank: "BIAT — 08 123 4567890123456 78",
};

export const STORAGE_KEY = "voyapro.db.v1";
export const DB_VERSION = 1;

/** Shown when no account is signed in (local-only mode). */
export const GUEST_PROFILE = {
  name: "Visiteur",
  role: "Mode local",
} as const;
