/** Practical summaries; official source: https://umrah.nusuk.sa/Journey */
export const GUIDE_STEPS = [
  {
    id: "ihram",
    title: "L’intention & l’ihram",
    arabic: "الإحرام",
    place: "Avant le miqat",
    summary:
      "Préparez votre tenue, formulez l’intention d’accomplir l’Omra avant de franchir le miqat, puis récitez la talbiya.",
    tips: [
      "Convenez avec votre accompagnateur du moment où vous franchissez le miqat.",
      "Gardez votre itinéraire et le point de rendez-vous accessibles sur votre téléphone.",
    ],
    count: false,
  },
  {
    id: "tawaf",
    title: "Le tawaf",
    arabic: "الطواف",
    place: "Autour de la Kaaba",
    summary:
      "Effectuez sept tours dans le sens inverse des aiguilles d’une montre, la Kaaba à votre gauche. Un retour au point de départ marque un tour.",
    tips: [
      "Comptez un tour uniquement lorsque vous revenez à votre point de départ.",
      "Ne bloquez pas le passage et suivez les indications sur place.",
    ],
    count: true,
  },
  {
    id: "sai",
    title: "Le sa‘i",
    arabic: "السعي",
    place: "De Safa à Marwa",
    summary:
      "Parcourez sept trajets en commençant à Safa. Safa vers Marwa compte pour un trajet, le retour pour un deuxième. Le septième se termine à Marwa.",
    tips: [
      "Le compteur suit les trajets simples, pas les allers-retours.",
      "Repérez les panneaux Safa et Marwa avant de commencer.",
    ],
    count: true,
  },
  {
    id: "halq",
    title: "La coupe & la clôture",
    arabic: "الحلق أو التقصير",
    place: "À l’issue du sa‘i",
    summary:
      "La coupe ou le rasage des cheveux clôt l’Omra et permet de sortir de l’état d’ihram. Les modalités diffèrent pour les hommes et les femmes.",
    tips: [
      "Demandez à votre accompagnateur les modalités adaptées à votre situation.",
      "Vous pouvez ensuite marquer votre parcours comme terminé.",
    ],
    count: false,
  },
] as const;

export const GUIDE_TOPICS = {
  parcours: {
    title: "Dans quel ordre accomplir les rites ?",
    answer:
      "Suivez les quatre étapes du guide : intention et ihram, tawaf, sa‘i, puis coupe des cheveux. Ouvrez chaque étape pour consulter les repères et enregistrer votre progression.",
  },
  ihram: {
    title: "Comment me préparer à l’ihram ?",
    answer:
      "Préparez la tenue et l’intention avant le miqat. Le lieu et le moment dépendent de votre itinéraire : demandez ces précisions à votre accompagnateur avant le départ. Le guide officiel Nusuk détaille les rites.",
  },
  tawaf: {
    title: "Comment compter le tawaf ?",
    answer:
      "Utilisez le compteur de l’étape Tawaf : ajoutez un tour après chaque retour au point de départ. Il s’arrête à sept et permet de corriger une saisie avec le bouton moins.",
  },
  sai: {
    title: "Un aller-retour compte-t-il pour un trajet ?",
    answer:
      "Non. Pour le sa‘i, Safa vers Marwa est un trajet ; Marwa vers Safa est le suivant. Le guide compte sept trajets simples et indique le point d’arrivée.",
  },
  documents: {
    title: "Que vérifier avant de partir ?",
    answer:
      "Ouvrez Préparation pour suivre passeport, visa, permis, assurance et vouchers. Vérifiez les conditions actuelles et les rendez-vous directement auprès des autorités et de votre agence ; le carnet n’émet aucun document officiel.",
  },
  meteo: {
    title: "Comment organiser ma journée ?",
    answer:
      "Consultez les prévisions datées et les prières dans Préparation. Enregistrez vos transferts et points de rendez-vous dans le carnet. En l’absence de prévisions récentes, vérifiez les conditions sur place.",
  },
  medine: {
    title: "Que prévoir à Médine ?",
    answer:
      "Le carnet Découvrir propose des repères pour la Mosquée du Prophète et Quba. La visite de Médine est distincte du parcours de l’Omra. Vérifiez les créneaux de la Rawdah directement dans Nusuk.",
  },
  invocation: {
    title: "Où retrouver une lecture ?",
    answer:
      "La carte Lecture propose le verset 2:201 en arabe et en français, chargé depuis Al Quran Cloud et conservé sur cet appareil. Vous pouvez également faire vos invocations personnelles.",
  },
} as const;
export type GuideTopic = keyof typeof GUIDE_TOPICS;
export function matchGuideTopic(question: string): GuideTopic | null {
  const q = question
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (/tawaf|tour|circuit/.test(q)) return "tawaf";
  if (/sa.?i|safa|marwa|aller/.test(q)) return "sai";
  if (/ihram|miqat|intention|tenue|clothing/.test(q)) return "ihram";
  if (/document|visa|passeport|passport|permit|permis|nusuk/.test(q))
    return "documents";
  if (/chaleur|meteo|journee|temps|weather|heat|temperature/.test(q))
    return "meteo";
  if (/medine|medina|madinah|quba|rawdah/.test(q)) return "medine";
  if (/invocation|doua|dua|coran|quran|reading|lecture/.test(q))
    return "invocation";
  if (/ordre|order|step|start|rite|etape|commenc|omra|umrah/.test(q))
    return "parcours";
  return null;
}

export interface UmrahResources {
  fetchedAt: string;
  weather: {
    city: string;
    time: string;
    temperature: number;
    apparent: number;
    days: { date: string; max: number; min: number }[];
  }[];
  verse: {
    arabic: string;
    french: string;
    english?: string;
    reference: string;
  } | null;
  unavailable: string[];
}
