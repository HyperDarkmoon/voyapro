"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";


import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Icon } from "@/components/icons";
import { Button, Field, Input, Select, Textarea, asRoute, useToast } from "@/components/ui";
import { RoomTypesEditor } from "@/features/hotels/hotel-room-types-editor";
import { ApiError, geocodeHotelAddress } from "@/lib/api";
import { isValidCoordinate } from "@/lib/hotel-geo";
import { saveHotel, useDatabase } from "@/lib/store";
import type { Hotel, HotelCostProfile, HotelLocation, HotelRoomType, HotelStatus, HotelTone } from "@/lib/types";

const TONES: { value: HotelTone; label: string }[] = [
  { value: "sea", label: "Bord de mer" },
  { value: "sand", label: "Sable / médina" },
  { value: "sunset", label: "Coucher de soleil" },
  { value: "olive", label: "Nature / oasis" },
  { value: "night", label: "Urbain / nuit" },
  { value: "rose", label: "Rose / marina" },
];

type GeoMeta = Pick<HotelLocation, "displayName" | "countryCode" | "geocodedAt">;
type GeoState = { tone: "info" | "warning" | "danger"; message: string } | null;

const costField = (value: number | undefined) => (value === undefined ? "" : String(value));

function FormSection({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  useLanguage();
  return (
    <section className="space-y-3 border-t border-line pt-4">
      <div>
        <h3 className="text-[13px] font-semibold text-ink">{t(title)}</h3>
        {t(hint && <p className="mt-0.5 text-[11px] leading-snug text-muted">{t(hint)}</p>)}
      </div>
      {children}
    </section>
  );
}

export function HotelForm({ hotel, onDone }: { hotel?: Hotel; onDone?: (hotel: Hotel) => void }) {
  useLanguage();
  const router = useRouter();
  const toast = useToast();
  const db = useDatabase();
  const [name, setName] = useState(hotel?.name ?? "");
  const [city, setCity] = useState(hotel?.city ?? "");
  const [country, setCountry] = useState(hotel?.country ?? "Tunisie");
  const [address, setAddress] = useState(hotel?.address ?? "");
  const [stars, setStars] = useState(hotel?.stars ?? 4);
  const [description, setDescription] = useState(hotel?.description ?? "");
  const [amenities, setAmenities] = useState((hotel?.amenities ?? []).join(", "));
  const [basePrice, setBasePrice] = useState(hotel?.basePrice ?? 200);
  const [roomsTotal, setRoomsTotal] = useState(hotel?.roomsTotal ?? 30);
  const [rating, setRating] = useState(hotel?.rating ?? 4.3);
  const [status, setStatus] = useState<HotelStatus>(hotel?.status ?? "active");
  const [tone, setTone] = useState<HotelTone>(hotel?.tone ?? "sea");
  const [roomTypes, setRoomTypes] = useState<HotelRoomType[]>(hotel?.roomTypes ?? []);
  const [latitude, setLatitude] = useState(hotel?.location ? String(hotel.location.latitude) : "");
  const [longitude, setLongitude] = useState(hotel?.location ? String(hotel.location.longitude) : "");
  const [geoMeta, setGeoMeta] = useState<GeoMeta>({
    displayName: hotel?.location?.displayName,
    countryCode: hotel?.location?.countryCode,
    geocodedAt: hotel?.location?.geocodedAt,
  });
  const [geoState, setGeoState] = useState<GeoState>(null);
  const [locating, setLocating] = useState(false);
  const [variableCost, setVariableCost] = useState(costField(hotel?.costProfile?.variableCostPerOccupiedRoom));
  const [housekeepingCost, setHousekeepingCost] = useState(costField(hotel?.costProfile?.housekeepingCostPerStay));
  const [fixedCost, setFixedCost] = useState(costField(hotel?.costProfile?.fixedMonthlyCost));
  const [error, setError] = useState<string | null>(null);

  const lockedIds = new Set(
    hotel
      ? db.bookings.flatMap((booking) => (booking.hotelId === hotel.id && booking.roomTypeId ? [booking.roomTypeId] : []))
      : [],
  );

  const locate = async () => {
    if (!city.trim()) {
      setGeoState({ tone: "warning", message: "Renseignez au moins la ville avant de localiser l’hôtel." });
      return;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setGeoState({ tone: "warning", message: "Hors ligne : saisissez la latitude et la longitude manuellement." });
      return;
    }
    setLocating(true);
    setGeoState(null);
    try {
      const result = await geocodeHotelAddress({ address, city, country });
      setLatitude(String(result.latitude));
      setLongitude(String(result.longitude));
      setGeoMeta({
        displayName: result.displayName,
        countryCode: result.countryCode ?? undefined,
        geocodedAt: new Date().toISOString(),
      });
      setGeoState(
        result.approximate
          ? { tone: "warning", message: `Adresse exacte introuvable : position approximative de la ville (${result.displayName}).` }
          : { tone: "info", message: result.displayName },
      );
    } catch (cause) {
      setGeoState({
        tone: "danger",
        message:
          cause instanceof ApiError
            ? cause.message
            : "Géocodage indisponible. Saisissez les coordonnées manuellement.",
      });
    } finally {
      setLocating(false);
    }
  };

  const buildLocation = (): { ok: true; value: HotelLocation | undefined } | { ok: false; error: string } => {
    if (!latitude.trim() && !longitude.trim()) return { ok: true, value: undefined };
    const lat = Number(latitude);
    const lon = Number(longitude);
    if (!latitude.trim() || !longitude.trim() || !isValidCoordinate(lat, lon)) {
      return { ok: false, error: "Coordonnées invalides : latitude entre −90 et 90, longitude entre −180 et 180." };
    }
    return { ok: true, value: { latitude: lat, longitude: lon, ...geoMeta } };
  };

  const buildCostProfile = (): HotelCostProfile | undefined => {
    if (![variableCost, housekeepingCost, fixedCost].some((value) => value.trim())) return undefined;
    return {
      variableCostPerOccupiedRoom: Number(variableCost || 0),
      housekeepingCostPerStay: Number(housekeepingCost || 0),
      fixedMonthlyCost: Number(fixedCost || 0),
    };
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const location = buildLocation();
    if (!location.ok) {
      setError(location.error);
      toast(location.error, "danger");
      return;
    }
    const result = saveHotel(
      {
        name,
        city,
        country,
        address,
        stars,
        description,
        amenities: amenities
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
        basePrice,
        roomsTotal,
        rating,
        status,
        tone,
        roomTypes: roomTypes.length ? roomTypes : undefined,
        location: location.value,
        costProfile: buildCostProfile(),
      },
      hotel?.id,
    );
    if (!result.ok) {
      setError(result.error);
      toast(result.error, "danger");
      return;
    }
    toast(hotel ? "Hôtel mis à jour." : "Hôtel créé.");
    if (onDone) onDone(result.data);
    else router.push(asRoute(`/hotels/${result.data.id}`));
  };

  const editCoordinate = (setter: (value: string) => void) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setter(event.target.value);
    setGeoMeta({});
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {t(error && (
        <div className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-[11.5px] font-medium text-red-700">
          <Icon name="alert" size={14} className="mt-0.5 shrink-0" />
          {t(error)}
        </div>
      ))}
      <Field label={t("Nom de l’hôtel")} required>
        <Input value={name} onChange={(event) => setName(event.target.value)} placeholder={t("Ex. Azur Palace")} required />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Ville")} required>
          <Input value={city} onChange={(event) => setCity(event.target.value)} placeholder={t("Tunis")} required />
        </Field>
        <Field label={t("Pays")}>
          <Input value={country} onChange={(event) => setCountry(event.target.value)} />
        </Field>
      </div>
      <Field label={t("Adresse")}>
        <Input value={address} onChange={(event) => setAddress(event.target.value)} placeholder={t("Rue, quartier…")} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Catégorie")} hint={t("Étoiles")}>
          <Select value={stars} onChange={(event) => setStars(Number(event.target.value))}>
            {Array.from(new Set([3, 4, 5, stars])).sort((a, b) => a - b).map((value) => (
              <option key={value} value={value}>
                {value}{t("étoiles")}</option>
            ))}
          </Select>
        </Field>
        <Field label={t("Note client")} hint={t("sur 5")}>
          <Input
            type="number"
            min={0}
            max={5}
            step={0.1}
            value={rating}
            onChange={(event) => setRating(Number(event.target.value))}
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={roomTypes.length ? "Tarif de référence" : "Tarif / nuit"} hint={t("TND, hors taxes")} required>
          <Input
            type="number"
            min={0}
            value={basePrice}
            onChange={(event) => setBasePrice(Number(event.target.value))}
            required
          />
        </Field>
        {t(roomTypes.length ? (
          <Field label={t("Chambres")} hint={t("Somme des types")}>
            <Input value={roomTypes.reduce((sum, type) => sum + (Number.isFinite(type.inventory) ? type.inventory : 0), 0)} readOnly disabled />
          </Field>
        ) : (
          <Field label={t("Chambres")} required>
            <Input
              type="number"
              min={1}
              value={roomsTotal}
              onChange={(event) => setRoomsTotal(Number(event.target.value))}
              required
            />
          </Field>
        ))}
      </div>

      <FormSection
        title={t("Types de chambres")}
        hint={t("Inventaire, capacité et prix par catégorie. Une réservation porte sur une seule catégorie.")}
      >
        <RoomTypesEditor
          value={roomTypes}
          onChange={setRoomTypes}
          lockedIds={lockedIds}
          legacyRooms={roomsTotal}
          basePrice={basePrice}
        />
      </FormSection>

      <FormSection title={t("Localisation")} hint={t("Facultatif. Sert à la carte et à la météo ; l’hôtel reste utilisable sans coordonnées.")}>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Latitude")}>
            <Input inputMode="decimal" value={latitude} onChange={editCoordinate(setLatitude)} placeholder="36.8008" />
          </Field>
          <Field label={t("Longitude")}>
            <Input inputMode="decimal" value={longitude} onChange={editCoordinate(setLongitude)} placeholder="10.1800" />
          </Field>
        </div>
        <Button type="button" size="sm" variant="outline" icon="map-pin" onClick={locate} disabled={locating}>
          {t(locating ? "Recherche de l’adresse…" : "Localiser automatiquement")}
        </Button>
        {t(geoState && (
          <p
            className={
              geoState.tone === "danger"
                ? "text-[11px] text-red-600"
                : geoState.tone === "warning"
                  ? "text-[11px] text-amber-700"
                  : "text-[11px] text-muted"
            }
          >
            {t(geoState.message)}
          </p>
        ))}
        <p className="text-[10px] text-muted">{t("Adresses : © OpenStreetMap contributors, service Nominatim.")}</p>
      </FormSection>

      <FormSection
        title={t("Rentabilité (estimation)")}
        hint={t("Coûts opérationnels moyens en TND, utilisés pour estimer la marge. Laissez vide si inconnus.")}
      >
        <div className="grid grid-cols-3 gap-2">
          <Field label={t("Coût / chambre occupée")}>
            <Input type="number" min={0} value={variableCost} onChange={(event) => setVariableCost(event.target.value)} placeholder="0" />
          </Field>
          <Field label={t("Ménage / séjour")}>
            <Input type="number" min={0} value={housekeepingCost} onChange={(event) => setHousekeepingCost(event.target.value)} placeholder="0" />
          </Field>
          <Field label={t("Fixes / mois")}>
            <Input type="number" min={0} value={fixedCost} onChange={(event) => setFixedCost(event.target.value)} placeholder="0" />
          </Field>
        </div>
      </FormSection>

      <Field label={t("Description")} hint={t("Affichée sur la fiche")}>
        <Textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={3}
          placeholder={t("Ambiance, points forts, situation…")}
        />
      </Field>

      <Field label={t("Équipements")} hint={t("Séparés par des virgules")}>
        <Input
          value={amenities}
          onChange={(event) => setAmenities(event.target.value)}
          placeholder={t("Wi-Fi, Spa, Piscine, Parking")}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Statut")}>
          <Select value={status} onChange={(event) => setStatus(event.target.value as HotelStatus)}>
            <option value="active">{t("Ouvert")}</option>
            <option value="draft">{t("Brouillon")}</option>
            <option value="archived">{t("Archivé")}</option>
          </Select>
        </Field>
        <Field label={t("Ambiance visuelle")}>
          <Select value={tone} onChange={(event) => setTone(event.target.value as HotelTone)}>
            {TONES.map((item) => (
              <option key={item.value} value={item.value}>
                {t(item.label)}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Button type="submit" size="lg" className="w-full">
        {t(hotel ? "Enregistrer" : "Créer l’hôtel")}
        <Icon name="arrow-right" size={16} />
      </Button>
    </form>
  );
}
