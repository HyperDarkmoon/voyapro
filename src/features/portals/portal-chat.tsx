"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { AuthUser } from "@/lib/auth";
import type { ChatMessage, RoomSummary } from "@/lib/portals";
import { Button, Card, Field, Select, Textarea } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { portalCacheKey, portalRequest, PortalRequestError, readPortalCache, writePortalCache } from "./portal-client";

type Draft = { id: string; body: string };
type History = { messages: ChatMessage[]; more: boolean };

export function PortalChat({ user }: { user: AuthUser }) {
  const key = portalCacheKey(user) + ":rooms";
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (document.hidden) return;
      try {
        const data = await portalRequest<{ rooms: RoomSummary[] }>("/api/umrah/rooms");
        if (!active) return;
        writePortalCache(key, data.rooms);
        setRooms(data.rooms);
        setError("");
      } catch (error) {
        if (!active) return;
        if (error instanceof PortalRequestError && [401, 403].includes(error.status)) {
          writePortalCache(key, null);
          setRooms([]);
        } else if (!navigator.onLine) setRooms(readPortalCache<RoomSummary[]>(key) ?? []);
        setError(error instanceof Error ? error.message : "Salons indisponibles.");
      }
    };
    void load();
    const interval = window.setInterval(load, 5000);
    window.addEventListener("online", load);
    return () => { active = false; clearInterval(interval); window.removeEventListener("online", load); };
  }, [key]);

  const room = rooms.find(item => item.id === selected) ?? rooms[0];
  return <Card className="space-y-3 p-5">
    <h2 className="font-semibold">Messages du départ</h2>
    {error && <p role="status" className="text-sm text-muted">{error}</p>}
    {room ? <>
      <Field label="Salon"><Select value={room.id} onChange={event => setSelected(event.target.value)}>
        {rooms.map(item => <option key={item.id} value={item.id}>{item.label}{item.unread ? " · nouveau" : ""}</option>)}
      </Select></Field>
      <ChatRoom key={room.id} user={user} room={room} />
    </> : <p className="text-sm text-muted">Aucun salon attribué.</p>}
  </Card>;
}

function ChatRoom({ user, room }: { user: AuthUser; room: RoomSummary }) {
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
  const canModerate = user.role === "guide" || user.role === "admin";

  useEffect(() => {
    let active = true, running = false;
    const load = async () => {
      if (running || document.hidden) return;
      running = true;
      try {
        const queue = readPortalCache<Draft[]>(queueKey) ?? [];
        if (!navigator.onLine) {
          setRecent(readPortalCache<History>(key) ?? { messages: [], more: false });
          setPending(queue);
          setDraft(current => current || readPortalCache<string>(key + ":draft") || "");
          return;
        }
        const data = await portalRequest<History>(endpoint + "/messages");
        if (!active) return;
        writePortalCache(key, data);
        setRecent(data);
        setDraft(current => current || readPortalCache<string>(key + ":draft") || "");
        for (const item of queue) {
          if (!active) return;
          await portalRequest(endpoint + "/messages", "POST", item);
          writePortalCache(queueKey, (readPortalCache<Draft[]>(queueKey) ?? []).filter(row => row.id !== item.id));
        }
        const updated = queue.length ? await portalRequest<History>(endpoint + "/messages") : data;
        if (!active) return;
        setRecent(updated);
        writePortalCache(key, updated);
        setError("");
        await portalRequest(endpoint + "/read", "POST");
      } catch (error) {
        if (!active) return;
        if (error instanceof PortalRequestError && [401, 403].includes(error.status)) {
          writePortalCache(key, null);
          setRecent({ messages: [], more: false });
          setOlder([]);
        }
        setError(error instanceof Error ? error.message : "Envoi en attente.");
      } finally {
        if (active) setPending(readPortalCache<Draft[]>(queueKey) ?? []);
        running = false;
      }
    };
    void load();
    const interval = window.setInterval(load, 5000);
    window.addEventListener("online", load);
    return () => { active = false; clearInterval(interval); window.removeEventListener("online", load); };
  }, [endpoint, key, queueKey, revision]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    const queue = readPortalCache<Draft[]>(queueKey) ?? [];
    if (queue.length >= 30) { setError("La file d’attente est pleine."); return; }
    const item = { id: crypto.randomUUID(), body: draft.trim() };
    const next = [...queue, item];
    writePortalCache(queueKey, next);
    if (!readPortalCache<Draft[]>(queueKey)?.some(row => row.id === item.id)) {
      setError("Le stockage de cet appareil est indisponible. Le brouillon reste dans le champ.");
      return;
    }
    writePortalCache(key + ":draft", null);
    setDraft("");
    setPending(next);
    setRevision(value => value + 1);
  }

  const messages = [...new Map([...older, ...recent.messages].map(item => [item.id, item])).values()];
  async function loadOlder() {
    if (!messages.length) return;
    try {
      const data = await portalRequest<History>(endpoint + "/messages?before=" + encodeURIComponent(messages[0].id));
      setOlder(current => [...data.messages, ...current]);
      setMoreOlder(data.more);
    } catch (error) { setError(error instanceof Error ? error.message : "Historique indisponible."); }
  }

  return <div className="space-y-3">
    {error && <p role="alert" className="text-sm text-muted">{error}</p>}
    {recent.more && moreOlder && <Button variant="ghost" size="sm" onClick={() => void loadOlder()}>Messages précédents</Button>}
    <ul className="max-h-96 space-y-2 overflow-y-auto" aria-label="Historique des messages">
      {messages.map(item => <li key={item.id} className="rounded-xl bg-canvas p-3 text-sm">
        <div className="flex flex-wrap items-center gap-2"><strong>{item.authorName}</strong><span className="text-xs text-muted">{formatDateTime(item.createdAt)}</span></div>
        <p className="mt-1 whitespace-pre-wrap break-words">{item.deleted ? "Message retiré" : item.body}</p>
        {canModerate && !item.deleted && <Button variant="ghost" size="sm" onClick={async () => {
          if (!confirm("Retirer ce message ?")) return;
          try { await portalRequest(endpoint + "/messages", "DELETE", { messageId: item.id }); setOlder(rows => rows.map(row => row.id === item.id ? { ...row, body: "", deleted: true } : row)); setRevision(value => value + 1); }
          catch (error) { setError(error instanceof Error ? error.message : "Modification impossible."); }
        }}>Retirer</Button>}
      </li>)}
      {pending.map(item => <li key={item.id} className="rounded-xl border border-line p-3 text-sm">
        <p className="break-words">{item.body}</p><p className="text-xs text-muted">En attente d’envoi</p>
        <Button variant="ghost" size="sm" onClick={() => {
          const next = (readPortalCache<Draft[]>(queueKey) ?? []).filter(row => row.id !== item.id);
          writePortalCache(queueKey, next);
          setPending(next);
        }}>Retirer de la file</Button>
      </li>)}
    </ul>
    <form className="space-y-2" onSubmit={submit}>
      <Field label="Message" hint="Gardez les numéros de passeport et les données de paiement hors du chat.">
        <Textarea value={draft} required maxLength={1000} onChange={event => { setDraft(event.target.value); writePortalCache(key + ":draft", event.target.value); }} />
      </Field>
      <Button type="submit" disabled={!draft.trim()}>Envoyer</Button>
    </form>
  </div>;
}
