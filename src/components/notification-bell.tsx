"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { useLanguage } from "@/components/language";
import { t } from "@/lib/locale";
import { Icon } from "@/components/icons";

interface Notification { id: string; type: string; title: string; body: string; link: string; read: boolean; createdAt: string; }

export function NotificationBell() {
  useLanguage();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);

  async function load() {
    if (!user) return;
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      const data = await res.json();
      setItems(data.notifications ?? []);
      setUnread(data.unread ?? 0);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    const interval = setInterval(() => void load(), 15000);
    return () => { clearTimeout(timer); clearInterval(interval); };
  }, [user?.id]);

  async function markRead(id: string) {
    const current = items.find((item) => item.id === id);
    if (!current || current.read) return;
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!response.ok) return;
      setItems((prev) => prev.map((item) => (item.id === id ? { ...item, read: true } : item)));
      setUnread((value) => Math.max(0, value - 1));
    } catch {
      /* the notification stays unread until the next successful click */
    }
  }

  if (!user) return null;

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((value) => !value)} className="relative grid size-9 place-items-center rounded-full bg-white text-ink-soft ring-1 ring-line transition active:scale-95" aria-label={t("Notifications")}>
        <Icon name="bell" size={17} />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid size-4 place-items-center rounded-full bg-rose-500 text-[9px] font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-white p-2 shadow-lg ring-1 ring-line">
          <p className="px-2 py-1 text-[12px] font-semibold text-ink">{t("Notifications")}</p>
          <div className="max-h-80 overflow-y-auto">
            {items.length ? items.map((item) => (
              <button key={item.id} type="button" onClick={() => { void (async () => { await markRead(item.id); setOpen(false); if (item.link) window.location.assign(item.link); })(); }} className={"block w-full rounded-xl px-2 py-2 text-left transition hover:bg-canvas " + (item.read ? "opacity-70" : "")}>
                <p className="text-[12px] font-semibold text-ink">{item.title}</p>
                {item.body && <p className="text-[11px] text-muted">{item.body}</p>}
                <p className="mt-0.5 text-[10px] text-muted">{new Date(item.createdAt).toLocaleString()}</p>
              </button>
            )) : <p className="px-2 py-3 text-[12px] text-muted">{t("Aucune notification.")}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
