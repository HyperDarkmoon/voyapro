import { hotelFromPrice } from "./hotel-inventory";
import type { Hotel } from "./types";

export interface TravelRequest {
  destination: string;
  budget: number | null;
  preferences: string;
}

export interface ScoredHotel {
  hotel: Hotel;
  score: number;
  overBudget: boolean;
}

export function hotelText(hotel: Hotel): string {
  return [
    `${hotel.name}, ${hotel.city}, ${hotel.country}.`,
    `${hotel.stars} étoiles.`,
    hotel.description,
    `Équipements : ${hotel.amenities.join(", ")}.`,
  ].join(" ");
}

export function requestText(request: TravelRequest): string {
  const parts = [
    request.destination.trim() &&
      `Destination : ${request.destination.trim()}.`,
    request.preferences.trim(),
  ].filter(Boolean);
  return parts.join(" ");
}

export function cosine(left: number[], right: number[]): number {
  const length = Math.min(left.length, right.length);
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (let index = 0; index < length; index += 1) {
    dot += left[index] * right[index];
    leftNorm += left[index] * left[index];
    rightNorm += right[index] * right[index];
  }
  const denom = Math.sqrt(leftNorm) * Math.sqrt(rightNorm);
  return denom === 0 ? 0 : dot / denom;
}

export function recommendHotels(
  hotels: Hotel[],
  vectors: number[][],
  query: number[],
  budget: number | null,
): { matches: ScoredHotel[]; aboveBudget: ScoredHotel[] } {
  const scored = hotels.map((hotel, index) => ({
    hotel,
    score: cosine(vectors[index] ?? [], query),
    overBudget: budget != null && hotelFromPrice(hotel) > budget,
  }));
  const byScore = (left: ScoredHotel, right: ScoredHotel) =>
    right.score - left.score;
  const matches = scored
    .filter((item) => !item.overBudget)
    .sort(byScore)
    .slice(0, 3);
  const aboveBudget =
    budget != null && matches.length === 0
      ? scored
          .filter((item) => item.overBudget)
          .sort(byScore)
          .slice(0, 3)
      : [];
  return { matches, aboveBudget };
}

/** Small, deterministic fallback when the optional embedding model is absent. */
export function recommendHotelsLocally(
  hotels: Hotel[],
  request: TravelRequest,
) {
  const normalize = (text: string) =>
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const terms = normalize(`${request.destination} ${request.preferences}`)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2);
  const destination = normalize(request.destination.trim());
  const ranked = hotels
    .map((hotel) => {
      const text = normalize(hotelText(hotel));
      const overlap =
        terms.filter((term) => text.includes(term)).length /
        Math.max(1, terms.length);
      const cityMatch =
        destination &&
        (normalize(hotel.city).includes(destination) ||
          normalize(hotel.country) === destination)
          ? 1
          : 0;
      return {
        hotel,
        score: (overlap + cityMatch) / 2,
        overBudget: request.budget != null && hotelFromPrice(hotel) > request.budget,
      };
    })
    .sort((a, b) => b.score - a.score || hotelFromPrice(a.hotel) - hotelFromPrice(b.hotel));
  const matches = ranked.filter((row) => !row.overBudget).slice(0, 3);
  return {
    matches,
    aboveBudget: matches.length
      ? []
      : ranked.filter((row) => row.overBudget).slice(0, 3),
  };
}
