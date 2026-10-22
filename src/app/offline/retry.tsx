"use client";

import { Icon } from "@/components/icons";

export function RetryButton() {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white transition active:scale-[0.98]"
    >
      <Icon name="refresh" size={17} />
      Réessayer
    </button>
  );
}
