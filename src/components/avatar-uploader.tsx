"use client";


import { useRef, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { useLanguage } from "@/components/language";
import { t } from "@/lib/locale";
import { Icon } from "@/components/icons";
import { Avatar, useToast } from "@/components/ui";
import type { AuthUser } from "@/lib/auth";

function resize(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(url);
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Canvas indisponible."));
        return;
      }
      context.drawImage(
        image,
        (image.naturalWidth - side) / 2,
        (image.naturalHeight - side) / 2,
        side,
        side,
        0,
        0,
        256,
        256,
      );
      const webp = canvas.toDataURL("image/webp", 0.85);
      resolve(webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", 0.85));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Image illisible."));
    };
    image.src = url;
  });
}

export function AvatarUploader({
  user,
  size = "lg",
  onUpdated,
}: {
  user: AuthUser;
  size?: "md" | "lg";
  onUpdated?: () => void;
}) {
  useLanguage();
  const { refresh } = useAuth();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  // No cleanup needed; the input value is reset after each upload.

  async function handleFile(file: File) {
    if (!file.type.startsWith("image/")) {
      toast(t("Format d’image non pris en charge."), "danger");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast(t("Choisissez une image de moins de 8 Mo."), "danger");
      return;
    }
    setBusy(true);
    try {
      const image = await resize(file);
      const response = await fetch("/api/auth/avatar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Service indisponible.");
      await refresh();
      onUpdated?.();
      toast(t("Photo mise à jour."), "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : t("Modification impossible."), "danger");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function remove() {
    setBusy(true);
    try {
      const response = await fetch("/api/auth/avatar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: null }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "Service indisponible.");
      await refresh();
      onUpdated?.();
      toast(t("Photo retirée."), "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : t("Modification impossible."), "danger");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <Avatar name={user.name} photo={user.avatar} size={size} />
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <label
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-brand-700 px-3 text-[12px] font-semibold text-white transition active:scale-95 disabled:opacity-60"
            aria-disabled={busy}
          >
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void handleFile(file);
              }}
            />
            <Icon name="edit" size={13} />
            {t(busy ? t("Mise à jour…") : t("Changer la photo"))}
          </label>
          {t(typeof user.avatar === "string" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void remove()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-[12px] font-semibold text-ink ring-1 ring-line transition active:scale-95 disabled:opacity-60"
            >
              <Icon name="trash" size={13} />
              {t("Retirer")}
            </button>
          ))}
        </div>
        <p className="text-[10.5px] text-muted">{t("Format JPG, PNG ou WebP, 8 Mo maximum.")}</p>
      </div>
    </div>
  );
}
