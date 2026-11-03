"use client";
import { t } from "@/lib/locale";
import { useLanguage } from "@/components/language";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icons";
import {
  Button,
  Field,
  Input,
  Select,
  Textarea,
  asRoute,
  useToast,
} from "@/components/ui";
import { saveHotel } from "@/lib/store";
import type { Hotel, HotelStatus, HotelTone } from "@/lib/types";

const TONES: { value: HotelTone; label: string }[] = [
  { value: "sea", label: "Bord de mer" },
  { value: "sand", label: "Sable / médina" },
  { value: "sunset", label: "Coucher de soleil" },
  { value: "olive", label: "Nature / oasis" },
  { value: "night", label: "Urbain / nuit" },
  { value: "rose", label: "Rose / marina" },
];

export function HotelForm({
  hotel,
  onDone,
}: {
  hotel?: Hotel;
  onDone?: (hotel: Hotel) => void;
}) {
  useLanguage();
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(hotel?.name ?? "");
  const [city, setCity] = useState(hotel?.city ?? "");
  const [country, setCountry] = useState(hotel?.country ?? "Tunisie");
  const [address, setAddress] = useState(hotel?.address ?? "");
  const [stars, setStars] = useState(hotel?.stars ?? 4);
  const [description, setDescription] = useState(hotel?.description ?? "");
  const [amenities, setAmenities] = useState(
    (hotel?.amenities ?? []).join(", "),
  );
  const [basePrice, setBasePrice] = useState(hotel?.basePrice ?? 200);
  const [roomsTotal, setRoomsTotal] = useState(hotel?.roomsTotal ?? 30);
  const [rating, setRating] = useState(hotel?.rating ?? 4.3);
  const [status, setStatus] = useState<HotelStatus>(hotel?.status ?? "active");
  const [tone, setTone] = useState<HotelTone>(hotel?.tone ?? "sea");
  const [error, setError] = useState<string | null>(null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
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

  return (
    <form onSubmit={submit} className="space-y-4">
      {t(
        error && (
          <div className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-[11.5px] font-medium text-red-700">
            <Icon name="alert" size={14} className="mt-0.5 shrink-0" />
            {t(error)}
          </div>
        ),
      )}
      <Field label={t("Nom de l’hôtel")} required>
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t("Ex. Azur Palace")}
          required
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Ville")} required>
          <Input
            value={city}
            onChange={(event) => setCity(event.target.value)}
            placeholder={t("Tunis")}
            required
          />
        </Field>
        <Field label={t("Pays")}>
          <Input
            value={country}
            onChange={(event) => setCountry(event.target.value)}
          />
        </Field>
      </div>
      <Field label={t("Adresse")}>
        <Input
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder={t("Rue, quartier…")}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Catégorie")} hint={t("Étoiles")}>
          <Select
            value={stars}
            onChange={(event) => setStars(Number(event.target.value))}
          >
            {[3, 4, 5].map((value) => (
              <option key={value} value={value}>
                {value}
                {t("étoiles")}
              </option>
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
        <Field label={t("Tarif / nuit")} hint={t("TND, hors taxes")} required>
          <Input
            type="number"
            min={0}
            value={basePrice}
            onChange={(event) => setBasePrice(Number(event.target.value))}
            required
          />
        </Field>
        <Field label={t("Chambres")} required>
          <Input
            type="number"
            min={1}
            value={roomsTotal}
            onChange={(event) => setRoomsTotal(Number(event.target.value))}
            required
          />
        </Field>
      </div>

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
          <Select
            value={status}
            onChange={(event) => setStatus(event.target.value as HotelStatus)}
          >
            <option value="active">{t("Ouvert")}</option>
            <option value="draft">{t("Brouillon")}</option>
            <option value="archived">{t("Archivé")}</option>
          </Select>
        </Field>
        <Field label={t("Ambiance visuelle")}>
          <Select
            value={tone}
            onChange={(event) => setTone(event.target.value as HotelTone)}
          >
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
