import { addDays, daysBetween, toISODate } from "./format";
import {
  invoiceTotals,
  quoteStay,
  resolveInvoiceStatus,
  roundMoney,
} from "./domain";
import type {
  Agency,
  Booking,
  BookingStatus,
  Client,
  Database,
  Hotel,
  Invoice,
  Payment,
  WaitlistEntry,
} from "./types";

const NOW = new Date();

function day(offset: number): string {
  return toISODate(addDays(NOW, offset));
}

function stamp(offsetDays: number, hour = 10): string {
  const date = addDays(NOW, offsetDays);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

/** Current or next July–August, so the demo always shows a high season. */
const SUMMER_YEAR = NOW.getMonth() >= 8 ? NOW.getFullYear() + 1 : NOW.getFullYear();

const hotels: Hotel[] = [
  {
    id: "h_azur",
    name: "Azur Palace",
    city: "Tunis",
    country: "Tunisie",
    address: "Avenue Habib Bourguiba, Tunis Centre",
    stars: 5,
    description:
      "Palace contemporain au cœur de Tunis, rooftop panoramique, spa et accès direct au quartier d’affaires.",
    amenities: [
      "Wi-Fi",
      "Spa",
      "Piscine",
      "Rooftop",
      "Parking",
      "Salle de réunion",
    ],
    basePrice: 320,
    roomsTotal: 60,
    rating: 4.8,
    status: "active",
    tone: "sea",
    createdAt: stamp(-420),
    roomTypes: [
      { id: "rt_azur_std", name: "Chambre Standard", code: "STD", inventory: 30, maxGuests: 2, basePrice: 320, description: "Lit queen, vue ville, 28 m²", amenities: ["Wi-Fi", "Minibar"], active: true },
      { id: "rt_azur_dlx", name: "Chambre Deluxe", code: "DLX", inventory: 20, maxGuests: 3, basePrice: 390, description: "Lit king, balcon, 36 m²", amenities: ["Wi-Fi", "Minibar", "Balcon"], active: true },
      { id: "rt_azur_ste", name: "Suite Exécutive", code: "STE", inventory: 10, maxGuests: 4, basePrice: 560, description: "Salon séparé, accès lounge, 60 m²", amenities: ["Wi-Fi", "Lounge", "Baignoire"], active: true },
    ],
    rateRules: [
      { id: "rr_azur_weekend", name: "Week-end loisirs", startDate: day(-400), endDate: day(400), active: true, priority: 5, daysOfWeek: [5, 6], mode: "percentage", value: -10, roomTypeId: null, minStay: null, closedToArrival: false, closedToDeparture: false },
      { id: "rr_azur_congres", name: "Congrès médical", startDate: day(30), endDate: day(36), active: true, priority: 20, daysOfWeek: [], mode: "percentage", value: 20, roomTypeId: null, minStay: 3, closedToArrival: false, closedToDeparture: false },
    ],
    blockouts: [
      { id: "blk_azur_clim", roomTypeId: "rt_azur_dlx", startDate: day(8), endDate: day(11), rooms: 2, type: "maintenance", reason: "Maintenance climatisation", notes: "Intervention du prestataire HVAC, étage 4." },
    ],
    costProfile: { variableCostPerOccupiedRoom: 65, housekeepingCostPerStay: 25, fixedMonthlyCost: 42000 },
    location: { latitude: 36.8008, longitude: 10.18, displayName: "Avenue Habib Bourguiba, Tunis", countryCode: "TN" },
  },
  {
    id: "h_medina",
    name: "Riad El Medina",
    city: "Tunis",
    country: "Tunisie",
    address: "Impasse Sidi Ben Arous, Médina",
    stars: 4,
    description:
      "Maison d’hôtes restaurée dans la médina, patio fleuri et petit-déjeuner tunisien fait maison.",
    amenities: ["Wi-Fi", "Patio", "Petit-déjeuner", "Terrasse"],
    basePrice: 210,
    roomsTotal: 24,
    rating: 4.6,
    status: "active",
    tone: "sand",
    createdAt: stamp(-380),
  },
  {
    id: "h_yasmine",
    name: "Yasmine Beach Resort",
    city: "Hammamet",
    country: "Tunisie",
    address: "Zone touristique Yasmine Hammamet",
    stars: 5,
    description:
      "Resort familial en bord de mer : trois piscines, club enfants, animation et accès plage privée.",
    amenities: [
      "Wi-Fi",
      "Plage privée",
      "Piscine",
      "Club enfants",
      "All-inclusive",
      "Salle de sport",
    ],
    basePrice: 280,
    roomsTotal: 120,
    rating: 4.5,
    status: "active",
    tone: "sunset",
    createdAt: stamp(-350),
    roomTypes: [
      { id: "rt_yas_dbl", name: "Double vue jardin", code: "DBL", inventory: 70, maxGuests: 2, basePrice: 280, description: "Deux lits ou lit double, terrasse", amenities: ["Wi-Fi", "Terrasse"], active: true },
      { id: "rt_yas_fam", name: "Familiale", code: "FAM", inventory: 30, maxGuests: 4, basePrice: 360, description: "Chambre parentale + espace enfants", amenities: ["Wi-Fi", "Kit bébé"], active: true },
      { id: "rt_yas_jst", name: "Junior Suite vue mer", code: "JST", inventory: 20, maxGuests: 3, basePrice: 450, description: "Vue mer frontale, coin salon", amenities: ["Wi-Fi", "Vue mer", "Peignoirs"], active: true },
    ],
    rateRules: [
      { id: "rr_yas_summer", name: "Haute saison été", startDate: `${SUMMER_YEAR}-07-01`, endDate: `${SUMMER_YEAR}-08-31`, active: true, priority: 30, daysOfWeek: [], mode: "percentage", value: 25, roomTypeId: null, minStay: 3, closedToArrival: false, closedToDeparture: false },
      { id: "rr_yas_weekend", name: "Week-end balnéaire", startDate: day(-365), endDate: day(365), active: true, priority: 10, daysOfWeek: [5, 6], mode: "percentage", value: 15, roomTypeId: null, minStay: null, closedToArrival: false, closedToDeparture: false },
      { id: "rr_yas_gala", name: "Soirée de gala privée", startDate: day(25), endDate: day(25), active: true, priority: 0, daysOfWeek: [], mode: "percentage", value: 0, roomTypeId: null, minStay: null, closedToArrival: true, closedToDeparture: false },
    ],
    blockouts: [
      { id: "blk_yas_fam", roomTypeId: "rt_yas_fam", startDate: day(15), endDate: day(20), rooms: 6, type: "renovation", reason: "Rénovation salles de bain", notes: "Bloc B, chambres 210 à 215." },
    ],
    costProfile: { variableCostPerOccupiedRoom: 85, housekeepingCostPerStay: 30, fixedMonthlyCost: 95000 },
    location: { latitude: 36.372, longitude: 10.542, displayName: "Yasmine Hammamet", countryCode: "TN" },
  },
  {
    id: "h_djerba",
    name: "Djerba Lagoon",
    city: "Djerba",
    country: "Tunisie",
    address: "Route touristique, Midoun",
    stars: 4,
    description:
      "Éco-lodge les pieds dans l’eau, bungalows disséminés dans les palmiers et dîners les pieds dans le sable.",
    amenities: ["Wi-Fi", "Piscine", "Plage", "Vélos", "Restaurant"],
    basePrice: 190,
    roomsTotal: 80,
    rating: 4.3,
    status: "active",
    tone: "olive",
    createdAt: stamp(-300),
    costProfile: { variableCostPerOccupiedRoom: 55, housekeepingCostPerStay: 20, fixedMonthlyCost: 38000 },
    location: { latitude: 33.8076, longitude: 10.9925, displayName: "Midoun, Djerba", countryCode: "TN" },
  },
  {
    id: "h_sousse",
    name: "Sousse Marina",
    city: "Sousse",
    country: "Tunisie",
    address: "Port El Kantaoui, Sousse",
    stars: 3,
    description:
      "Hôtel urbain lumineux à deux pas de la marina, idéal pour les escapades courts séjours.",
    amenities: ["Wi-Fi", "Petit-déjeuner", "Terrasse", "Parking"],
    basePrice: 140,
    roomsTotal: 40,
    rating: 4.1,
    status: "active",
    tone: "rose",
    createdAt: stamp(-260),
  },
  {
    id: "h_paris",
    name: "Hôtel Lumière",
    city: "Paris",
    country: "France",
    address: "18 rue de Rivoli, 75004 Paris",
    stars: 4,
    description:
      "Boutique-hôtel parisien face aux toits de Marais, chambres silencieuses et bar à vins naturel.",
    amenities: ["Wi-Fi", "Bar", "Petit-déjeuner", "Conciergerie", "Vélos"],
    basePrice: 420,
    roomsTotal: 32,
    rating: 4.7,
    status: "active",
    tone: "night",
    createdAt: stamp(-200),
  },
  {
    id: "h_tozeur",
    name: "Oasis Tozeur",
    city: "Tozeur",
    country: "Tunisie",
    address: "Route de l’oasis, Tozeur",
    stars: 4,
    description:
      "Hôtel de charme aux portes du désert, piscine à débordement et excursions 4x4 dans le Sahara.",
    amenities: ["Wi-Fi", "Piscine", "Spa", "Excursions", "Restaurant"],
    basePrice: 175,
    roomsTotal: 36,
    rating: 4.2,
    status: "draft",
    tone: "sand",
    createdAt: stamp(-30),
  },
];

const agencies: Agency[] = [
  {
    id: "a_medina",
    name: "Medina Travel",
    contactName: "Salma Ben Youssef",
    email: "salma@medinatravel.tn",
    phone: "+216 71 245 890",
    city: "Tunis",
    country: "Tunisie",
    commissionRate: 0.12,
    status: "active",
    contractStart: day(-540),
    notes: "Partenaire historique, volume corporate élevé.",
    createdAt: stamp(-540),
  },
  {
    id: "a_sahara",
    name: "Sahara Tours",
    contactName: "Karim Trabelsi",
    email: "karim@saharatours.tn",
    phone: "+216 74 220 115",
    city: "Sfax",
    country: "Tunisie",
    commissionRate: 0.1,
    status: "active",
    contractStart: day(-320),
    notes: "Spécialiste circuits sud tunisien.",
    createdAt: stamp(-320),
  },
  {
    id: "a_carthage",
    name: "Carthage Voyages",
    contactName: "Ines Gharbi",
    email: "ines@carthage-voyages.com",
    phone: "+216 71 980 441",
    city: "Tunis",
    country: "Tunisie",
    commissionRate: 0.15,
    status: "active",
    contractStart: day(-210),
    notes: "Clientèle affaires et séminaires.",
    createdAt: stamp(-210),
  },
  {
    id: "a_levant",
    name: "Levant Escapes",
    contactName: "Omar Haddad",
    email: "omar@levantescapes.com",
    phone: "+961 1 445 220",
    city: "Beyrouth",
    country: "Liban",
    commissionRate: 0.08,
    status: "pending",
    contractStart: day(0),
    notes: "Contrat envoyé, en attente de signature et de vérification KYC.",
    createdAt: stamp(-12),
  },
  {
    id: "a_atlas",
    name: "Atlas Getaways",
    contactName: "Nadia Cherkaoui",
    email: "nadia@atlasgetaways.ma",
    phone: "+212 522 118 900",
    city: "Casablanca",
    country: "Maroc",
    commissionRate: 0.1,
    status: "suspended",
    contractStart: day(-400),
    notes: "Suspendue : deux factures impayées depuis 60 jours.",
    createdAt: stamp(-400),
  },
];

const clients: Client[] = [
  {
    id: "c_benali",
    firstName: "Amine",
    lastName: "Ben Ali",
    email: "amine.benali@gmail.com",
    phone: "+216 98 112 334",
    city: "Tunis",
    country: "Tunisie",
    type: "individual",
    tier: "gold",
    agencyId: null,
    notes: "Préfère les chambres hautes et le check-in tardif.",
    createdAt: stamp(-500),
  },
  {
    id: "c_dupont",
    firstName: "Claire",
    lastName: "Dupont",
    email: "claire.dupont@outlook.fr",
    phone: "+33 6 12 44 78 21",
    city: "Lyon",
    country: "France",
    type: "individual",
    tier: "silver",
    agencyId: "a_carthage",
    notes: "Voyage régulièrement pour affaires, facture au nom de sa société.",
    createdAt: stamp(-280),
  },
  {
    id: "c_khemiri",
    firstName: "Yassine",
    lastName: "Khemiri",
    email: "y.khemiri@medinatravel.tn",
    phone: "+216 55 887 210",
    city: "Sousse",
    country: "Tunisie",
    type: "corporate",
    tier: "gold",
    agencyId: "a_medina",
    notes: "Réserve pour les séminaires Medina Travel.",
    createdAt: stamp(-460),
  },
  {
    id: "c_moreau",
    firstName: "Julien",
    lastName: "Moreau",
    email: "julien.moreau@gmail.com",
    phone: "+33 7 88 20 11 45",
    city: "Paris",
    country: "France",
    type: "individual",
    tier: "standard",
    agencyId: "a_carthage",
    notes: "",
    createdAt: stamp(-90),
  },
  {
    id: "c_farah",
    firstName: "Farah",
    lastName: "Mansour",
    email: "farah.mansour@yahoo.com",
    phone: "+216 22 445 889",
    city: "Sfax",
    country: "Tunisie",
    type: "individual",
    tier: "silver",
    agencyId: "a_sahara",
    notes: "Voyage avec deux enfants, demande un lit d’appoint.",
    createdAt: stamp(-210),
  },
  {
    id: "c_rossi",
    firstName: "Marco",
    lastName: "Rossi",
    email: "marco.rossi@libero.it",
    phone: "+39 340 552 118",
    city: "Milan",
    country: "Italie",
    type: "individual",
    tier: "standard",
    agencyId: null,
    notes: "",
    createdAt: stamp(-60),
  },
  {
    id: "c_bouzid",
    firstName: "Sonia",
    lastName: "Bouzid",
    email: "sonia.bouzid@carthage-voyages.com",
    phone: "+216 71 334 556",
    city: "Tunis",
    country: "Tunisie",
    type: "corporate",
    tier: "gold",
    agencyId: "a_carthage",
    notes: "Contact achats chez Carthage Voyages.",
    createdAt: stamp(-190),
  },
  {
    id: "c_lefevre",
    firstName: "Hélène",
    lastName: "Lefèvre",
    email: "helene.lefevre@gmail.com",
    phone: "+33 6 70 21 90 33",
    city: "Bordeaux",
    country: "France",
    type: "individual",
    tier: "silver",
    agencyId: null,
    notes: "Allergie aux fruits à coque, prévenir la cuisine.",
    createdAt: stamp(-320),
  },
  {
    id: "c_trabelsi",
    firstName: "Mehdi",
    lastName: "Trabelsi",
    email: "mehdi.trabelsi@gmail.com",
    phone: "+216 97 660 124",
    city: "Djerba",
    country: "Tunisie",
    type: "individual",
    tier: "standard",
    agencyId: "a_sahara",
    notes: "",
    createdAt: stamp(-45),
  },
  {
    id: "c_gharbi",
    firstName: "Lina",
    lastName: "Gharbi",
    email: "lina.gharbi@gmail.com",
    phone: "+216 50 221 778",
    city: "Hammamet",
    country: "Tunisie",
    type: "individual",
    tier: "gold",
    agencyId: null,
    notes: "Cliente fidèle, surclassement offert si possible.",
    createdAt: stamp(-600),
  },
  {
    id: "c_wagner",
    firstName: "Lukas",
    lastName: "Wagner",
    email: "lukas.wagner@web.de",
    phone: "+49 151 220 8844",
    city: "Munich",
    country: "Allemagne",
    type: "individual",
    tier: "standard",
    agencyId: "a_carthage",
    notes: "",
    createdAt: stamp(-15),
  },
  {
    id: "c_baccouche",
    firstName: "Nour",
    lastName: "Baccouche",
    email: "nour.baccouche@gmail.com",
    phone: "+216 26 774 310",
    city: "Bizerte",
    country: "Tunisie",
    type: "corporate",
    tier: "standard",
    agencyId: "a_medina",
    notes: "Réserve pour l’équipe marketing.",
    createdAt: stamp(-120),
  },
];

interface BookingSeed {
  id: string;
  ref: string;
  clientId: string;
  hotelId: string;
  agencyId?: string;
  checkIn: number;
  checkOut: number;
  guests: number;
  rooms: number;
  status: BookingStatus;
  channel?: Booking["channel"];
  paidRate?: number;
  createdAt: number;
  notes?: string;
  cancel?: { reason: string; refundRate: number };
  roomTypeId?: string;
}

const bookingSeeds: BookingSeed[] = [
  {
    id: "b_1001",
    ref: "VPY-2026-1001",
    clientId: "c_benali",
    hotelId: "h_azur",
    checkIn: -2,
    checkOut: 1,
    guests: 2,
    rooms: 1,
    status: "checked_in",
    paidRate: 0.5,
    createdAt: -18,
    notes: "Chambre haute demandée, arrivée tardive.",
  },
  {
    id: "b_1002",
    ref: "VPY-2026-1002",
    clientId: "c_dupont",
    hotelId: "h_yasmine",
    agencyId: "a_carthage",
    checkIn: 3,
    checkOut: 6,
    guests: 2,
    rooms: 1,
    status: "confirmed",
    channel: "agency",
    paidRate: 0.3,
    createdAt: -12,
  },
  {
    id: "b_1003",
    ref: "VPY-2026-1003",
    clientId: "c_khemiri",
    hotelId: "h_djerba",
    agencyId: "a_medina",
    checkIn: 10,
    checkOut: 14,
    guests: 4,
    rooms: 2,
    status: "confirmed",
    channel: "agency",
    paidRate: 0.3,
    createdAt: -9,
    notes: "Séminaire équipe commerciale.",
  },
  {
    id: "b_1004",
    ref: "VPY-2026-1004",
    clientId: "c_moreau",
    hotelId: "h_medina",
    agencyId: "a_carthage",
    checkIn: 1,
    checkOut: 4,
    guests: 2,
    rooms: 1,
    status: "pending",
    channel: "agency",
    paidRate: 0,
    createdAt: -2,
    notes: "Option posée jusqu’à demain.",
  },
  {
    id: "b_1005",
    ref: "VPY-2026-1005",
    clientId: "c_farah",
    hotelId: "h_sousse",
    checkIn: -6,
    checkOut: -3,
    guests: 3,
    rooms: 1,
    status: "checked_out",
    paidRate: 1,
    createdAt: -30,
    notes: "Lit d’appoint ajouté.",
  },
  {
    id: "b_1006",
    ref: "VPY-2026-1006",
    clientId: "c_lefevre",
    hotelId: "h_paris",
    agencyId: "a_carthage",
    checkIn: -20,
    checkOut: -17,
    guests: 2,
    rooms: 1,
    status: "checked_out",
    channel: "agency",
    paidRate: 1,
    createdAt: -60,
  },
  {
    id: "b_1007",
    ref: "VPY-2026-1007",
    clientId: "c_rossi",
    hotelId: "h_azur",
    checkIn: 6,
    checkOut: 8,
    guests: 1,
    rooms: 1,
    status: "cancelled",
    paidRate: 0.3,
    createdAt: -14,
    cancel: { reason: "Vol annulé par la compagnie.", refundRate: 1 },
  },
  {
    id: "b_1008",
    ref: "VPY-2026-1008",
    clientId: "c_bouzid",
    hotelId: "h_azur",
    checkIn: -1,
    checkOut: 1,
    guests: 2,
    rooms: 1,
    status: "no_show",
    paidRate: 0.3,
    createdAt: -10,
    notes: "Aucune présentation, chambre libérée à 18 h.",
  },
  {
    id: "b_1009",
    ref: "VPY-2026-1009",
    clientId: "c_trabelsi",
    hotelId: "h_azur",
    agencyId: "a_sahara",
    checkIn: 0,
    checkOut: 2,
    guests: 2,
    rooms: 2,
    status: "confirmed",
    channel: "agency",
    paidRate: 0.3,
    createdAt: -4,
  },
  {
    id: "b_1010",
    ref: "VPY-2026-1010",
    clientId: "c_gharbi",
    hotelId: "h_yasmine",
    agencyId: "a_sahara",
    checkIn: -45,
    checkOut: -40,
    guests: 4,
    rooms: 2,
    status: "checked_out",
    channel: "agency",
    paidRate: 1,
    createdAt: -75,
  },
  {
    id: "b_1011",
    ref: "VPY-2026-1011",
    clientId: "c_wagner",
    hotelId: "h_yasmine",
    checkIn: 5,
    checkOut: 8,
    guests: 2,
    rooms: 1,
    status: "confirmed",
    channel: "online",
    paidRate: 0.3,
    createdAt: -20,
  },
  {
    id: "b_1012",
    ref: "VPY-2026-1012",
    clientId: "c_baccouche",
    hotelId: "h_paris",
    agencyId: "a_medina",
    checkIn: 12,
    checkOut: 15,
    guests: 2,
    rooms: 1,
    status: "pending",
    channel: "agency",
    paidRate: 0,
    createdAt: -3,
  },
  {
    id: "b_1013",
    ref: "VPY-2026-1013",
    clientId: "c_benali",
    hotelId: "h_djerba",
    agencyId: "a_medina",
    checkIn: -90,
    checkOut: -85,
    guests: 2,
    rooms: 1,
    status: "checked_out",
    channel: "agency",
    paidRate: 1,
    createdAt: -120,
  },
  {
    id: "b_1014",
    ref: "VPY-2026-1014",
    clientId: "c_dupont",
    hotelId: "h_azur",
    agencyId: "a_carthage",
    checkIn: 2,
    checkOut: 5,
    guests: 1,
    rooms: 1,
    status: "confirmed",
    channel: "agency",
    paidRate: 1,
    createdAt: -6,
    notes: "Facture société demandée.",
  },
  {
    id: "b_1015",
    ref: "VPY-2026-1015",
    clientId: "c_khemiri",
    hotelId: "h_sousse",
    checkIn: -10,
    checkOut: -8,
    guests: 2,
    rooms: 1,
    status: "cancelled",
    paidRate: 0.3,
    createdAt: -22,
    cancel: { reason: "Report du déplacement professionnel.", refundRate: 0.5 },
  },
  {
    id: "b_1016",
    ref: "VPY-2026-1016",
    clientId: "c_moreau",
    hotelId: "h_medina",
    agencyId: "a_carthage",
    checkIn: -30,
    checkOut: -27,
    guests: 2,
    rooms: 1,
    status: "checked_out",
    channel: "agency",
    paidRate: 1,
    createdAt: -55,
  },
  {
    id: "b_1017",
    ref: "VPY-2026-1017",
    clientId: "c_farah",
    hotelId: "h_sousse",
    checkIn: 7,
    checkOut: 9,
    guests: 2,
    rooms: 1,
    status: "confirmed",
    paidRate: 0.3,
    createdAt: -5,
  },
  {
    id: "b_1018",
    ref: "VPY-2026-1018",
    clientId: "c_lefevre",
    hotelId: "h_yasmine",
    agencyId: "a_sahara",
    checkIn: 18,
    checkOut: 21,
    guests: 3,
    rooms: 1,
    status: "pending",
    channel: "agency",
    paidRate: 0,
    createdAt: -1,
  },
  { id: "b_1001", ref: "VPY-2026-1001", clientId: "c_benali", hotelId: "h_azur", checkIn: -2, checkOut: 1, guests: 2, rooms: 1, status: "checked_in", paidRate: 0.5, createdAt: -18, notes: "Chambre haute demandée, arrivée tardive." },
  { id: "b_1002", roomTypeId: "rt_yas_dbl", ref: "VPY-2026-1002", clientId: "c_dupont", hotelId: "h_yasmine", agencyId: "a_carthage", checkIn: 3, checkOut: 6, guests: 2, rooms: 1, status: "confirmed", channel: "agency", paidRate: 0.3, createdAt: -12 },
  { id: "b_1003", ref: "VPY-2026-1003", clientId: "c_khemiri", hotelId: "h_djerba", agencyId: "a_medina", checkIn: 10, checkOut: 14, guests: 4, rooms: 2, status: "confirmed", channel: "agency", paidRate: 0.3, createdAt: -9, notes: "Séminaire équipe commerciale." },
  { id: "b_1004", ref: "VPY-2026-1004", clientId: "c_moreau", hotelId: "h_medina", agencyId: "a_carthage", checkIn: 1, checkOut: 4, guests: 2, rooms: 1, status: "pending", channel: "agency", paidRate: 0, createdAt: -2, notes: "Option posée jusqu’à demain." },
  { id: "b_1005", ref: "VPY-2026-1005", clientId: "c_farah", hotelId: "h_sousse", checkIn: -6, checkOut: -3, guests: 3, rooms: 1, status: "checked_out", paidRate: 1, createdAt: -30, notes: "Lit d’appoint ajouté." },
  { id: "b_1006", ref: "VPY-2026-1006", clientId: "c_lefevre", hotelId: "h_paris", agencyId: "a_carthage", checkIn: -20, checkOut: -17, guests: 2, rooms: 1, status: "checked_out", channel: "agency", paidRate: 1, createdAt: -60 },
  { id: "b_1007", roomTypeId: "rt_azur_std", ref: "VPY-2026-1007", clientId: "c_rossi", hotelId: "h_azur", checkIn: 6, checkOut: 8, guests: 1, rooms: 1, status: "cancelled", paidRate: 0.3, createdAt: -14, cancel: { reason: "Vol annulé par la compagnie.", refundRate: 1 } },
  { id: "b_1008", roomTypeId: "rt_azur_std", ref: "VPY-2026-1008", clientId: "c_bouzid", hotelId: "h_azur", checkIn: -1, checkOut: 1, guests: 2, rooms: 1, status: "no_show", paidRate: 0.3, createdAt: -10, notes: "Aucune présentation, chambre libérée à 18 h." },
  { id: "b_1009", roomTypeId: "rt_azur_dlx", ref: "VPY-2026-1009", clientId: "c_trabelsi", hotelId: "h_azur", agencyId: "a_sahara", checkIn: 0, checkOut: 2, guests: 2, rooms: 2, status: "confirmed", channel: "agency", paidRate: 0.3, createdAt: -4 },
  { id: "b_1010", roomTypeId: "rt_yas_fam", ref: "VPY-2026-1010", clientId: "c_gharbi", hotelId: "h_yasmine", agencyId: "a_sahara", checkIn: -45, checkOut: -40, guests: 4, rooms: 2, status: "checked_out", channel: "agency", paidRate: 1, createdAt: -75 },
  { id: "b_1011", roomTypeId: "rt_yas_jst", ref: "VPY-2026-1011", clientId: "c_wagner", hotelId: "h_yasmine", checkIn: 5, checkOut: 8, guests: 2, rooms: 1, status: "confirmed", channel: "online", paidRate: 0.3, createdAt: -20 },
  { id: "b_1012", ref: "VPY-2026-1012", clientId: "c_baccouche", hotelId: "h_paris", agencyId: "a_medina", checkIn: 12, checkOut: 15, guests: 2, rooms: 1, status: "pending", channel: "agency", paidRate: 0, createdAt: -3 },
  { id: "b_1013", ref: "VPY-2026-1013", clientId: "c_benali", hotelId: "h_djerba", agencyId: "a_medina", checkIn: -90, checkOut: -85, guests: 2, rooms: 1, status: "checked_out", channel: "agency", paidRate: 1, createdAt: -120 },
  { id: "b_1014", roomTypeId: "rt_azur_std", ref: "VPY-2026-1014", clientId: "c_dupont", hotelId: "h_azur", agencyId: "a_carthage", checkIn: 2, checkOut: 5, guests: 1, rooms: 1, status: "confirmed", channel: "agency", paidRate: 1, createdAt: -6, notes: "Facture société demandée." },
  { id: "b_1015", ref: "VPY-2026-1015", clientId: "c_khemiri", hotelId: "h_sousse", checkIn: -10, checkOut: -8, guests: 2, rooms: 1, status: "cancelled", paidRate: 0.3, createdAt: -22, cancel: { reason: "Report du déplacement professionnel.", refundRate: 0.5 } },
  { id: "b_1016", ref: "VPY-2026-1016", clientId: "c_moreau", hotelId: "h_medina", agencyId: "a_carthage", checkIn: -30, checkOut: -27, guests: 2, rooms: 1, status: "checked_out", channel: "agency", paidRate: 1, createdAt: -55 },
  { id: "b_1017", ref: "VPY-2026-1017", clientId: "c_farah", hotelId: "h_sousse", checkIn: 7, checkOut: 9, guests: 2, rooms: 1, status: "confirmed", paidRate: 0.3, createdAt: -5 },
  { id: "b_1018", roomTypeId: "rt_yas_fam", ref: "VPY-2026-1018", clientId: "c_lefevre", hotelId: "h_yasmine", agencyId: "a_sahara", checkIn: 18, checkOut: 21, guests: 3, rooms: 1, status: "pending", channel: "agency", paidRate: 0, createdAt: -1 },
];

const hotelById = new Map(hotels.map((hotel) => [hotel.id, hotel]));

const bookings: Booking[] = bookingSeeds.map((seed) => {
  const hotel = hotelById.get(seed.hotelId);
  if (!hotel) throw new Error(`Unknown hotel ${seed.hotelId}`);
  const checkIn = day(seed.checkIn);
  const checkOut = day(seed.checkOut);
  const roomType = hotel.roomTypes?.find((type) => type.id === seed.roomTypeId);
  const quote = quoteStay(hotel, checkIn, checkOut, seed.rooms, roomType?.id ?? null);
  const paid = roundMoney(quote.total * (seed.paidRate ?? 0));
  const refund = seed.cancel ? roundMoney(paid * seed.cancel.refundRate) : 0;
  return {
    id: seed.id,
    reference: seed.ref,
    clientId: seed.clientId,
    hotelId: seed.hotelId,
    agencyId: seed.agencyId ?? null,
    checkIn,
    checkOut,
    guests: seed.guests,
    rooms: seed.rooms,
    status: seed.status,
    roomTypeId: roomType?.id ?? null,
    ...(roomType ? { roomTypeName: roomType.name } : {}),
    nightlyRate: quote.nightlyRate,
    nightlyRates: quote.breakdown.map((night) => night.rate),
    subtotal: quote.subtotal,
    taxes: quote.taxes,
    total: quote.total,
    paid: seed.status === "cancelled" ? roundMoney(paid - refund) : paid,
    channel: seed.channel ?? (seed.agencyId ? "agency" : "direct"),
    notes: seed.notes ?? "",
    createdAt: stamp(seed.createdAt),
    cancellation: seed.cancel
      ? {
          at: stamp(seed.createdAt + 2, 14),
          reason: seed.cancel.reason,
          refund,
        }
      : null,
  };
});

function makePayments(): Payment[] {
  const payments: Payment[] = [];
  let index = 0;

  for (const booking of bookings) {
    const amount = roundMoney(
      booking.paid + (booking.cancellation?.refund ?? 0),
    );
    if (amount <= 0) continue;
    index += 1;

    const createdOffset = daysBetween(
      toISODate(NOW),
      booking.createdAt.slice(0, 10),
    );
    const checkOutOffset = daysBetween(toISODate(NOW), booking.checkOut);
    let at = Math.min(-1, createdOffset + 2);
    if (booking.status === "checked_out") at = Math.min(-2, checkOutOffset - 1);
    if (booking.status === "checked_in") at = Math.min(-1, checkOutOffset - 4);
    if (booking.status === "cancelled") at = Math.min(-1, createdOffset + 2);

    const methods: Payment["method"][] = [
      "card",
      "transfer",
      "card",
      "agency_credit",
    ];
    payments.push({
      id: `p_${index}`,
      reference: `PAY-${booking.reference.slice(-4)}-${index}`,
      bookingId: booking.id,
      amount,
      method: booking.agencyId
        ? "agency_credit"
        : methods[index % methods.length],
      status: "paid",
      paidAt: stamp(at, 11),
      note: "",
    });
    if (booking.cancellation?.refund) {
      index += 1;
      payments.push({
        id: `p_${index}`,
        reference: `REF-${booking.reference.slice(-4)}-${index}`,
        bookingId: booking.id,
        amount: booking.cancellation.refund,
        method: booking.agencyId
          ? "agency_credit"
          : methods[(index - 1) % methods.length],
        status: "refunded",
        paidAt: booking.cancellation.at,
        note: "Remboursement après annulation",
      });
    }
  }

  return payments;
}

const payments = makePayments();

function makeInvoices(): Invoice[] {
  const invoices: Invoice[] = [];
  let counter = 0;
  for (const booking of bookings) {
    if (
      booking.status === "pending" ||
      booking.status === "cancelled" ||
      booking.status === "no_show"
    )
      continue;
    const hotel = hotelById.get(booking.hotelId);
    if (!hotel) continue;
    counter += 1;
    const year = new Date(booking.checkIn).getFullYear();
    const nights = daysBetween(booking.checkIn, booking.checkOut);
    const lines = [
      {
        label: `${hotel.name} — ${hotel.city} · ${nights} nuit${nights > 1 ? "s" : ""} × ${booking.rooms} chambre${booking.rooms > 1 ? "s" : ""}`,
        quantity: nights * booking.rooms,
        unitPrice: booking.nightlyRate,
      },
    ];
    const totals = invoiceTotals(lines);
    const createdOffset = daysBetween(
      toISODate(NOW),
      booking.createdAt.slice(0, 10),
    );
    const checkOutOffset = daysBetween(toISODate(NOW), booking.checkOut);
    const issuedOffset =
      booking.status === "checked_out"
        ? Math.min(-2, checkOutOffset - 1)
        : Math.min(-1, createdOffset + 2);
    const issuedAt = day(issuedOffset);
    const dueAt = toISODate(addDays(new Date(issuedAt), 15));
    const draft: Invoice = {
      id: `inv_${counter}`,
      number: `VPY-${year}-${`${counter}`.padStart(4, "0")}`,
      bookingId: booking.id,
      clientId: booking.clientId,
      issuedAt,
      dueAt,
      status: "sent",
      lines,
      subtotal: totals.subtotal,
      taxes: totals.taxes,
      total: totals.total,
      paid: booking.paid,
      notes: "",
    };
    draft.status = resolveInvoiceStatus(draft, NOW);
    invoices.push(draft);
  }
  return invoices;
}

const invoices = makeInvoices();

/** One future request so the offer is visible on Azur Palace after a fresh demo. */
function seedWaitlist(): WaitlistEntry[] {
  const hotel = hotels.find((item) => item.id === "h_azur");
  if (!hotel) return [];
  const checkIn = day(40);
  const checkOut = day(43);
  const quote = quoteStay(hotel, checkIn, checkOut, 1, "rt_azur_ste");
  return [
    {
      id: "wl_azur_1",
      hotelId: "h_azur",
      clientId: "c_dupont",
      agencyId: null,
      roomTypeId: "rt_azur_ste",
      roomTypeName: "Suite Exécutive",
      checkIn,
      checkOut,
      guests: 2,
      rooms: 1,
      channel: "direct",
      notes: "Préfère un étage élevé.",
      nightlyRate: quote.nightlyRate,
      nightlyRates: quote.breakdown.map((night) => night.rate),
      subtotal: quote.subtotal,
      taxes: quote.taxes,
      total: quote.total,
      status: "waiting",
      createdAt: stamp(-1),
      bookingId: null,
    },
  ];
}

export function createSeedDatabase(): Database {
  return {
    version: 1,
    clients: clients.map((client) => ({ ...client })),
    agencies: agencies.map((agency) => ({ ...agency })),
    hotels: hotels.map((hotel) => ({ ...hotel })),
    bookings: bookings.map((booking) => ({ ...booking })),
    payments: payments.map((payment) => ({ ...payment })),
    invoices: invoices.map((invoice) => ({
      ...invoice,
      lines: invoice.lines.map((line) => ({ ...line })),
    })),
    waitlist: seedWaitlist(),
    outbox: [],
  };
}
