import * as logic from "./logic.js";

/*
 * No server of our own: the big screen runs the race (logic.js) and every phone
 * talks to it through public MQTT relays. All three are used at once, so one
 * working relay is enough on a filtered school network. Messages are encrypted
 * with a key made from the room number, so names are not plain text on a relay.
 */
const RELAYS = [
  { url: "wss://broker.emqx.io:8084/mqtt" },
  { url: "wss://broker.hivemq.com:8884/mqtt" },
  { url: "wss://public.cloud.shiftr.io", username: "public", password: "public" },
];

export const $ = (id) => document.getElementById(id);
export const color = (n) => `hsl(${(n * 137.5 + 340) % 360} 72% ${[40, 47, 34][n % 3]}%)`;
export const store = {
  get(k) { try { return localStorage.getItem("tablet-" + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem("tablet-" + k, v); } catch { /* private mode */ } },
};
export const sec = (ms) => (ms / 1000).toFixed(1) + "초";
const rid = () => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("");
export function secret(k) {
  let v = store.get(k);
  if (!v) { v = rid(); store.set(k, v); }
  return v;
}

const enc = new TextEncoder(), dec = new TextDecoder();
const digest = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));

/** Joins a room on every relay. `hear(message, relayIndex)` gets decoded messages. */
async function channel(room, side, hear) {
  const key = await crypto.subtle.importKey("raw", await digest("bingle-swim-tablet/key/" + room), "AES-GCM", false, ["encrypt", "decrypt"]);
  const base = "bingle-swim-tablet-v1/" + [...(await digest("bingle-swim-tablet/topic/" + room))].slice(0, 10).map((b) => b.toString(16).padStart(2, "0")).join("");
  const [mine, theirs] = side === "host" ? ["/up", "/down"] : ["/down", "/up"];
  const links = RELAYS.map((r, i) => {
    const c = mqtt.connect(r.url, { username: r.username, password: r.password, clientId: "sw_" + rid(), reconnectPeriod: 2500, connectTimeout: 9000, keepalive: 30, clean: true });
    c.on("connect", () => c.subscribe(base + mine, { qos: 0 }));
    c.on("message", async (_, data) => {
      try {
        const m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: data.slice(0, 12) }, key, data.slice(12))));
        if (m && typeof m === "object") hear(m, i);
      } catch { /* not ours */ }
    });
    c.on("error", () => {});
    return c;
  });
  let lost = 0;
  const watch = setInterval(() => {
    lost = links.some((c) => c.connected) ? 0 : lost + 1;
    $("net").hidden = lost < 4;
    $("net").textContent = "인터넷에 연결하는 중이에요";
  }, 1000);
  return {
    async send(m, only = -1) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(m))));
      const out = new Uint8Array(12 + body.length); out.set(iv); out.set(body, 12);
      const to = links[only]?.connected ? [links[only]] : links.filter((c) => c.connected);
      for (const c of to) c.publish(base + theirs, out, { qos: 0 });
    },
    close() { clearInterval(watch); links.forEach((c) => c.end(true)); },
  };
}

/** The big screen: owns the race. */
export function hostConnect(room, onState) {
  let game = logic.setup(), ch = null, sent = 0, saved = 0, dirty = true;
  try { const s = JSON.parse(store.get("swim:game")); if (s?.room === room && s.game?.teams) game = s.game; } catch { /* first time */ }
  const seen = new Map(Object.keys(game.teams).map((id) => [id, Date.now()])), session = new Map(), kicked = new Map(), full = new Set();
  const show = () => onState(logic.viewFor(game, "host"));
  const save = () => { saved = Date.now(); store.set("swim:game", JSON.stringify({ room, game })); };
  const changed = () => { dirty = true; save(); show(); };

  const hear = (m) => {
    if (typeof m.id !== "string" || !/^[a-f0-9]{12}$/.test(m.id)) return;
    const now = Date.now();
    if (m.t === "j") {
      if (kicked.get(m.id) === m.s) return;
      const name = logic.cleanName(m.name), old = game.teams[m.id];
      if (!name) return;
      seen.set(m.id, now); session.set(m.id, m.s);
      if (old?.on && old.name === name) return;
      const next = logic.seat(game, m.id, name);
      if (!next) { full.add(m.id); dirty = true; return; }
      full.delete(m.id); game = next; changed();
    } else if (m.t === "p") {
      const a = { a: "p", d: m.d, v: m.v, at: now };
      if (!logic.validateAction(game, m.id, a).ok) return;
      seen.set(m.id, now);
      const before = game; game = logic.applyAction(game, m.id, a);
      if (game.phase !== before.phase) changed();
      else if (!before.teams[m.id].ft && game.teams[m.id].ft) dirty = true;
    }
  };
  const publish = () => {
    sent = Date.now(); dirty = false;
    const { teams, ...rest } = game;
    ch.send({ ...rest, now: sent, out: [...kicked].map(([id, s]) => id + s), full: [...full],
      teams: Object.entries(teams).map(([id, t]) => [id, t.n, t.name, Math.round(t.d * 10) / 10, t.ft, t.in ? 1 : 0, t.score, t.rank, t.gain]) });
  };
  setInterval(() => {
    const now = Date.now();
    for (const [id, t] of Object.entries(game.teams)) {
      if (!t.bot && t.on && now - (seen.get(id) ?? 0) > 13000) { game = logic.leave(game, id); changed(); }
    }
    if (now - saved > 3000 && game.phase === "race") save();
    if (ch && now - sent > (dirty ? 200 : game.phase === "race" ? 650 : 2500)) publish();
  }, 100);
  channel(room, "host", hear).then((c) => { ch = c; });
  setTimeout(show);
  return {
    now: () => Date.now(),
    act(action) {
      const a = { ...action, at: Date.now() };
      if (!logic.validateAction(game, "host", a).ok) return;
      if (a.a === "kick") {
        const id = Object.keys(game.teams).find((k) => game.teams[k].n === a.n);
        if (id && !game.teams[id].bot) kicked.set(id, session.get(id));
      }
      const phase = game.phase;
      game = logic.applyAction(game, "host", a);
      if (a.a === "tick" && phase === game.phase) show(); else changed();
    },
  };
}

/** A phone: says who it is, reports progress, and follows the big screen. */
export function phoneConnect(room, hello, onState, onError) {
  let ch = null, offset = null, last = 0, best = -1, heard = Date.now(), closed = false;
  const s = rid(), { id } = hello;
  const join = () => ch?.send({ t: "j", id, s, name: hello.name });
  const hear = (m, relay) => {
    if (closed || !Array.isArray(m.teams) || !(m.now > last)) return; // the slower relays repeat it
    last = m.now; best = relay; heard = Date.now();
    const o = m.now - Date.now();
    offset = offset === null ? o : Math.max(offset, o);
    if (m.out.includes(id + s)) return onError("removed");
    const teams = Object.fromEntries(m.teams.map(([k, n, name, d, ft, on, score, rank, gain]) =>
      [k, { n, name, d, v: 0, ft, in: !!on, on: true, bot: false, score, rank, gain }]));
    if (!teams[id]) { join(); if (m.full.includes(id)) onError("full"); return; }
    onState({ ...logic.viewFor({ ...m, teams }, id), teams: Object.values(teams).map(({ n, name, d, ft, in: racing, rank }) => ({ n, name, d, ft, in: racing, rank, on: true })) });
  };
  channel(room, "phone", hear).then((c) => { ch = c; if (closed) c.close(); });
  const quick = setInterval(() => { if (last || closed) clearInterval(quick); else join(); }, 700);
  const beat = setInterval(() => { join(); if (Date.now() - heard > 7000) onError("no host"); }, 4000);
  document.addEventListener("visibilitychange", () => document.hidden || closed || join());
  return {
    now: () => Date.now() + (offset ?? 0),
    progress: (d, v) => ch?.send({ t: "p", id, d: Math.round(d * 100) / 100, v: Math.round(v * 100) / 100 }, best),
    close() { closed = true; clearInterval(beat); clearInterval(quick); ch?.close(); },
  };
}

export async function stayAwake() {
  const on = async () => { try { await navigator.wakeLock?.request("screen"); } catch { /* not allowed */ } };
  on();
  document.addEventListener("visibilitychange", () => document.hidden || on());
}
