"use client";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import type { AuthUser } from "@/lib/auth";
import type { ChatMessage, RoomSummary } from "@/lib/portals";
import { useLanguage } from "@/components/language";
import { getLocale, t } from "@/lib/locale";
import { Avatar, Badge, Card, EmptyState, cn } from "@/components/ui";
import { Icon } from "@/components/icons";
import {
  portalCacheKey,
  portalRequest,
  PortalRequestError,
  readPortalCache,
  writePortalCache,
} from "./portal-client";

type Draft = { id: string; body: string };
type History = { messages: ChatMessage[]; more: boolean };

const QUICK_EMOJI = ["😊", "👍", "🤲", "🕋", "❤️", "🙏"];

function timeLabel(value: string) {
  return new Intl.DateTimeFormat(getLocale(), {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function shortDate(value: string) {
  const date = new Date(value);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return timeLabel(value);
  return new Intl.DateTimeFormat(getLocale(), {
    day: "2-digit",
    month: "2-digit",
  }).format(date);
}

function dayLabel(value: string) {
  const date = new Date(value + "T00:00:00");
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diff = Math.round((start.getTime() - target.getTime()) / 86_400_000);
  if (diff === 0) return t("Aujourd’hui");
  if (diff === 1) return t("Hier");
  return new Intl.DateTimeFormat(getLocale(), {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}

function RoomIcon({ kind }: { kind: RoomSummary["kind"] }) {
  return (
    <span
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full",
        kind === "group"
          ? "bg-brand-100 text-brand-700"
          : "bg-amber-100 text-amber-700",
      )}
    >
      <Icon name={kind === "group" ? "users" : "user"} size={16} />
    </span>
  );
}

export function PortalChat({ user }: { user: AuthUser }) {
  useLanguage();
  const key = portalCacheKey(user) + ":rooms";
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (document.hidden) return;
      try {
        const data = await portalRequest<{ rooms: RoomSummary[] }>(
          "/api/umrah/rooms",
        );
        if (!active) return;
        writePortalCache(key, data.rooms);
        setRooms(data.rooms);
        setSelected((current) =>
          current && data.rooms.some((room) => room.id === current)
            ? current
            : (data.rooms[0]?.id ?? ""),
        );
        setError("");
      } catch (error) {
        if (!active) return;
        if (
          error instanceof PortalRequestError &&
          [401, 403].includes(error.status)
        ) {
          writePortalCache(key, null);
          setRooms([]);
        } else if (!navigator.onLine)
          setRooms(readPortalCache<RoomSummary[]>(key) ?? []);
        setError(
          error instanceof Error ? error.message : t("Salons indisponibles."),
        );
      }
    };
    void load();
    const interval = window.setInterval(load, 5000);
    window.addEventListener("online", load);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener("online", load);
    };
  }, [key]);

  const room = rooms.find((item) => item.id === selected) ?? rooms[0];

  return (
    <Card className="overflow-hidden">
      <div className="flex h-[calc(100dvh-15rem)] min-h-[360px] lg:h-[calc(100dvh-7.5rem)]">
        <aside className="hidden w-[272px] shrink-0 flex-col border-r border-line bg-white md:flex">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5">
            <div>
              <p className="text-[14px] font-semibold text-ink">
                {t("Messages")}
              </p>
              <p className="text-[10.5px] text-muted">
                {t("Discussions")} · {t(rooms.length)}
              </p>
            </div>
            <span className="grid size-8 place-items-center rounded-xl bg-brand-50 text-brand-700">
              <Icon name="send" size={15} />
            </span>
          </div>
          <div className="flex-1 space-y-1 overflow-y-auto p-2">
            {rooms.map((item) => {
              const active = room?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelected(item.id)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-xl p-2 text-left transition",
                    active
                      ? "bg-brand-50 ring-1 ring-brand-100"
                      : "hover:bg-ink/[0.035]",
                  )}
                >
                  <RoomIcon kind={item.kind} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "truncate text-[12px] font-semibold",
                          active ? "text-brand-800" : "text-ink",
                        )}
                      >
                        {t(item.label)}
                      </span>
                      {t(item.lastAt && (
                        <span className="shrink-0 text-[9px] text-muted">
                          {shortDate(item.lastAt)}
                        </span>
                      ))}
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span className="truncate text-[10.5px] text-muted">
                        {t(item.lastMessage ?? t("Nouveau salon"))}
                      </span>
                      {t((item.unreadCount ?? 0) > 0 && (
                        <span className="grid min-w-4 shrink-0 place-items-center rounded-full bg-brand-700 px-1 py-0.5 text-[9px] font-bold text-white">
                          {t(item.unreadCount)}
                        </span>
                      ))}
                    </span>
                  </span>
                </button>
              );
            })}
            {t(!rooms.length && (
              <div className="px-3 py-8 text-center">
                <Icon
                  name="send"
                  size={22}
                  className="mx-auto text-muted/50"
                />
                <p className="mt-2 text-[11px] text-muted">
                  {t("Aucune discussion")}
                </p>
              </div>
            ))}
          </div>
          {t(error && (
            <p role="status" className="border-t border-line px-3 py-2 text-[10.5px] text-amber-700">
              {t(error)}
            </p>
          ))}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {t(room ? (
            <ChatRoom
              key={room.id}
              user={user}
              room={room}
              rooms={rooms}
              onSelect={setSelected}
            />
          ) : (
            <div className="grid h-full place-items-center p-6">
              <EmptyState
                icon="send"
                title={t("Aucune discussion")}
                description={t("La discussion apparaîtra ici dès que votre dossier sera lié à un départ.")}
              />
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

function ChatRoom({
  user,
  room,
  rooms,
  onSelect,
}: {
  user: AuthUser;
  room: RoomSummary;
  rooms: RoomSummary[];
  onSelect: (id: string) => void;
}) {
  useLanguage();
  const key = portalCacheKey(user) + ":chat:" + room.id;
  const queueKey = "voyapro.umrah.outbox:" + key;
  const endpoint = "/api/umrah/rooms/" + encodeURIComponent(room.id);
  const [recent, setRecent] = useState<History>({ messages: [], more: false });
  const [older, setOlder] = useState<ChatMessage[]>([]);
  const [moreOlder, setMoreOlder] = useState(true);
  const [pending, setPending] = useState<Draft[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);
  const canModerate = user.role === "guide" || user.role === "admin";

  useEffect(() => {
    let active = true,
      running = false;
    const load = async () => {
      if (running || document.hidden) return;
      running = true;
      try {
        const queue = readPortalCache<Draft[]>(queueKey) ?? [];
        if (!navigator.onLine) {
          setRecent(
            readPortalCache<History>(key) ?? { messages: [], more: false },
          );
          setPending(queue);
          setDraft(
            (current) => current || readPortalCache<string>(key + ":draft") || "",
          );
          return;
        }
        const data = await portalRequest<History>(endpoint + "/messages");
        if (!active) return;
        writePortalCache(key, data);
        setRecent(data);
        setDraft(
          (current) => current || readPortalCache<string>(key + ":draft") || "",
        );
        for (const item of queue) {
          if (!active) return;
          await portalRequest(endpoint + "/messages", "POST", item);
          writePortalCache(
            queueKey,
            (readPortalCache<Draft[]>(queueKey) ?? []).filter(
              (row) => row.id !== item.id,
            ),
          );
        }
        const updated = queue.length
          ? await portalRequest<History>(endpoint + "/messages")
          : data;
        if (!active) return;
        setRecent(updated);
        writePortalCache(key, updated);
        setError("");
        await portalRequest(endpoint + "/read", "POST");
      } catch (error) {
        if (!active) return;
        if (
          error instanceof PortalRequestError &&
          [401, 403].includes(error.status)
        ) {
          writePortalCache(key, null);
          setRecent({ messages: [], more: false });
          setOlder([]);
        }
        setError(error instanceof Error ? error.message : t("Envoi en attente."));
      } finally {
        if (active) setPending(readPortalCache<Draft[]>(queueKey) ?? []);
        running = false;
      }
    };
    void load();
    const interval = window.setInterval(load, 5000);
    window.addEventListener("online", load);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener("online", load);
    };
  }, [endpoint, key, queueKey, revision]);

  const messages = [
    ...new Map(
      [...older, ...recent.messages].map((item) => [item.id, item]),
    ).values(),
  ];
  const lastId = messages.at(-1)?.id;
  const pendingCount = pending.length;

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    if (pinnedRef.current)
      element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
  }, [lastId, pendingCount]);

  function saveDraft(value: string) {
    setDraft(value);
    writePortalCache(key + ":draft", value || null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    const queue = readPortalCache<Draft[]>(queueKey) ?? [];
    if (queue.length >= 30) {
      setError(t("La file d’attente est pleine."));
      return;
    }
    const item = { id: crypto.randomUUID(), body: draft.trim() };
    const next = [...queue, item];
    writePortalCache(queueKey, next);
    if (!readPortalCache<Draft[]>(queueKey)?.some((row) => row.id === item.id)) {
      setError(
        t("Le stockage de cet appareil est indisponible. Le brouillon reste dans le champ."),
      );
      return;
    }
    saveDraft("");
    setPending(next);
    pinnedRef.current = true;
    setRevision((value) => value + 1);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  async function loadOlder() {
    if (!messages.length) return;
    try {
      const data = await portalRequest<History>(
        endpoint + "/messages?before=" + encodeURIComponent(messages[0].id),
      );
      setOlder((current) => [...data.messages, ...current]);
      setMoreOlder(data.more);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : t("Historique indisponible."),
      );
    }
  }

  async function removeMessage(message: ChatMessage) {
    if (!confirm(t("Retirer ce message ?"))) return;
    try {
      await portalRequest(endpoint + "/messages", "DELETE", {
        messageId: message.id,
      });
      setOlder((rows) =>
        rows.map((row) =>
          row.id === message.id ? { ...row, body: "", deleted: true } : row,
        ),
      );
      setRecent((current) => ({
        ...current,
        messages: current.messages.map((row) =>
          row.id === message.id ? { ...row, body: "", deleted: true } : row,
        ),
      }));
      setRevision((value) => value + 1);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : t("Modification impossible."),
      );
    }
  }

  const groups: { day: string; items: ChatMessage[] }[] = [];
  for (const message of messages) {
    const day = message.createdAt.slice(0, 10);
    const last = groups.at(-1);
    if (last?.day === day) last.items.push(message);
    else groups.push({ day, items: [message] });
  }

  return (
    <>
      <div className="border-b border-line bg-white/90 backdrop-blur">
        <div className="flex items-center justify-between gap-3 px-3 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <RoomIcon kind={room.kind} />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold text-ink">
                {t(room.label)}
              </p>
              <p className="flex items-center gap-1.5 text-[10px] text-muted">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                {t(
                  room.kind === "group"
                    ? "Discussion de groupe"
                    : "Discussion privée",
                )}
              </p>
            </div>
          </div>
          <span className="hidden shrink-0 sm:block">
            <Badge tone="success" dot>
              {t("En direct")}
            </Badge>
          </span>
        </div>
        {t(rooms.length > 1 && (
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-3 pb-2 md:hidden">
            {rooms.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition",
                  item.id === room.id
                    ? "bg-brand-700 text-white"
                    : "bg-canvas text-ink-soft ring-1 ring-line",
                )}
              >
                {t(item.label)}
                {t((item.unreadCount ?? 0) > 0 && (
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      item.id === room.id ? "bg-sun" : "bg-brand-600",
                    )}
                  />
                ))}
              </button>
            ))}
          </div>
        ))}
      </div>

      <div
        ref={scrollRef}
        onScroll={(event) => {
          const element = event.currentTarget;
          pinnedRef.current =
            element.scrollHeight - element.scrollTop - element.clientHeight < 90;
        }}
        className="chat-canvas flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5"
        aria-label={t("Historique des messages")}
      >
        {t(error && (
          <p
            role="status"
            className="mx-auto mb-3 max-w-md rounded-xl bg-amber-50 px-3 py-2 text-center text-[10.5px] text-amber-700 ring-1 ring-amber-200"
          >
            {t(error)}
          </p>
        ))}

        {t(recent.more && moreOlder && (
          <div className="mb-3 flex justify-center">
            <button
              type="button"
              onClick={() => void loadOlder()}
              className="rounded-full bg-white px-3 py-1.5 text-[10.5px] font-semibold text-brand-700 ring-1 ring-line transition hover:bg-brand-50"
            >
              {t("Messages précédents")}
            </button>
          </div>
        ))}

        {t(!messages.length && !pending.length && (
          <div className="grid h-full place-items-center">
            <div className="text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-white text-brand-700 ring-1 ring-line">
                <Icon name="send" size={21} />
              </span>
              <p className="mt-3 text-[13px] font-semibold text-ink">
                {t("Aucun message pour le moment.")}
              </p>
              <p className="mt-1 text-[11px] text-muted">
                {t("Soyez le premier à écrire.")}
              </p>
            </div>
          </div>
        ))}

        {groups.map((group) => (
          <div key={group.day} className="mb-4">
            <div className="mb-3 flex items-center gap-3">
              <span className="h-px flex-1 bg-line/80" />
              <span className="rounded-full bg-white px-2.5 py-1 text-[9.5px] font-semibold tracking-[0.04em] text-muted ring-1 ring-line">
                {dayLabel(group.day)}
              </span>
              <span className="h-px flex-1 bg-line/80" />
            </div>
            <ul className="space-y-2.5">
              {group.items.map((item) => {
                const own = item.authorId === user.id;
                return (
                  <li
                    key={item.id}
                    className={cn(
                      "group flex items-end gap-2",
                      own ? "justify-end" : "justify-start",
                    )}
                  >
                    {t(!own && (
                      <Avatar
                        name={item.authorName}
                        size="sm"
                        tone={item.authorName.length}
                        className="mb-4"
                      />
                    ))}
                    <div
                      className={cn(
                        "max-w-[82%] sm:max-w-[70%]",
                        own ? "items-end" : "items-start",
                      )}
                    >
                      {t(!own && (
                        <p className="mb-1 pl-1 text-[10px] font-semibold text-brand-700">
                          {t(item.authorName)}
                        </p>
                      ))}
                      <div
                        className={cn(
                          "rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-relaxed shadow-sm",
                          own
                            ? "rounded-br-md bg-brand-700 text-white"
                            : "rounded-bl-md bg-white text-ink ring-1 ring-line",
                          item.deleted && "italic opacity-70",
                        )}
                      >
                        <p className="whitespace-pre-wrap break-words">
                          {t(item.deleted
                            ? t("Message retiré")
                            : item.body)}
                        </p>
                      </div>
                      <div
                        className={cn(
                          "mt-1 flex items-center gap-2 px-1 text-[9px] text-muted",
                          own ? "justify-end" : "justify-start",
                        )}
                      >
                        <span>{timeLabel(item.createdAt)}</span>
                        {t(own && <span>{t("Envoyé")}</span>)}
                        {t(canModerate && !item.deleted && (
                          <button
                            type="button"
                            onClick={() => void removeMessage(item)}
                            aria-label={t("Retirer")}
                            title={t("Retirer")}
                            className="opacity-0 transition hover:text-coral group-hover:opacity-100 focus:opacity-100"
                          >
                            <Icon name="trash" size={11} />
                          </button>
                        ))}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

        {pending.map((item) => (
          <div key={item.id} className="mb-2 flex justify-end">
            <div className="max-w-[82%] sm:max-w-[70%]">
              <div className="rounded-2xl rounded-br-md border border-dashed border-brand-300 bg-brand-50/70 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-brand-900">
                <p className="whitespace-pre-wrap break-words">{t(item.body)}</p>
              </div>
              <div className="mt-1 flex items-center justify-end gap-1.5 px-1 text-[9px] text-muted">
                <Icon name="clock" size={10} />
                {t("En attente d’envoi")}
                <button
                  type="button"
                  onClick={() => {
                    const next = (
                      readPortalCache<Draft[]>(queueKey) ?? []
                    ).filter((row) => row.id !== item.id);
                    writePortalCache(queueKey, next);
                    setPending(next);
                  }}
                  className="font-semibold text-brand-700"
                >
                  {t("Retirer de la file")}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <form
        className="border-t border-line bg-white px-2.5 pt-2 pb-[calc(0.55rem+env(safe-area-inset-bottom))] sm:px-3"
        onSubmit={submit}
      >
        <div className="flex items-end gap-1.5 rounded-2xl bg-canvas p-1.5 ring-1 ring-line transition focus-within:ring-2 focus-within:ring-brand-400">
          <textarea
            value={draft}
            onChange={(event) => saveDraft(event.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            required
            maxLength={1000}
            placeholder={t("Écrivez un message…")}
            aria-label={t("Message")}
            className="max-h-28 min-h-10 flex-1 resize-none bg-transparent px-2.5 py-2 text-[13px] leading-relaxed text-ink placeholder:text-muted/60 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label={t("Envoyer")}
            title={t("Envoyer")}
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-700 text-white shadow-sm transition hover:bg-brand-800 disabled:bg-brand-700/35 disabled:shadow-none"
          >
            <Icon name="send" size={17} />
          </button>
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-0.5">
            {QUICK_EMOJI.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => saveDraft(draft + emoji)}
                className="grid size-7 place-items-center rounded-lg text-[14px] transition hover:bg-canvas active:scale-90"
                aria-label={emoji}
              >
                {t(emoji)}
              </button>
            ))}
          </div>
          <p className="text-[9.5px] text-muted">
            {t(draft.length)}/1000 · {t("Entrée pour envoyer")}
          </p>
        </div>
      </form>
    </>
  );
}
