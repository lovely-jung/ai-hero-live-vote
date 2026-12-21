/**
 * 빙글빙글 수영 — the rules. Pure functions; the room passes time in as `at` (ms).
 * "host" is the big screen. Every other playerId is one phone (= one team).
 */
export const meta = { game: "빙글빙글 수영", minPlayers: 1, maxPlayers: 40 };

export const COUNTDOWN = 4000;
/** Faster than the phone's own top speed (5.25 m/s), so honest play is never cut. */
const MAX_SPEED = 5.8;
const LIMIT = { 50: 75000, 100: 120000, 200: 210000 };
const POINTS = [10, 8, 6, 5, 4];

export function setup() {
  return { phase: "lobby", dist: 100, relay: false, startAt: 0, endAt: 0, round: 0, teams: {} };
}

const freeNumber = (teams) => {
  const used = new Set(Object.values(teams).map((t) => t.n));
  for (let n = 1; n <= meta.maxPlayers; n++) if (!used.has(n)) return n;
  return 0;
};
/** A display name: one line, at most 8 characters. Empty when nothing usable is left. */
export const cleanName = (x) =>
  typeof x === "string" ? [...x.slice(0, 80).normalize("NFC").replace(/[\p{C}\p{Z}]+/gu, " ").trim()].slice(0, 8).join("").trim() : "";

const newTeam = (n, bot, name) => ({ n, name, d: 0, v: 0, ft: 0, in: false, on: true, bot, score: 0, rank: 0, gain: 0 });

/** Seat a phone, or mark a returning one online. Returns null when the room is full. */
export function seat(state, id, name) {
  const teams = { ...state.teams };
  if (teams[id]) teams[id] = { ...teams[id], on: true, name };
  else {
    if (!freeNumber(teams)) {
      const gone = Object.keys(teams).find((k) => !teams[k].on && !teams[k].in) ?? null;
      if (gone === null) return null;
      delete teams[gone];
    }
    teams[id] = newTeam(freeNumber(teams), false, name);
  }
  return { ...state, teams };
}

export function leave(state, id) {
  const t = state.teams[id];
  return t ? { ...state, teams: { ...state.teams, [id]: { ...t, on: false, v: 0 } } } : state;
}

const isNum = (x) => typeof x === "number" && Number.isFinite(x);

export function validateAction(state, playerId, action) {
  const no = (error) => ({ ok: false, error });
  if (!action || typeof action !== "object") return no("bad action");
  if (playerId === "host") {
    const lobby = state.phase !== "race";
    switch (action.a) {
      case "tick": return { ok: true };
      case "stop": return lobby ? no("not racing") : { ok: true };
      case "set":
        if (!lobby) return no("racing");
        return [50, 100, 200].includes(action.dist) && typeof action.relay === "boolean" ? { ok: true } : no("bad setting");
      case "start":
        if (!lobby) return no("racing");
        return Object.values(state.teams).some((t) => t.on) ? { ok: true } : no("no teams");
      case "bots": case "nobots": case "lobby": case "zero": return lobby ? { ok: true } : no("racing");
      case "kick": return lobby && Number.isInteger(action.n) ? { ok: true } : no("bad team");
      default: return no("unknown action");
    }
  }
  const me = state.teams[playerId];
  if (!me) return no("join first");
  if (action.a === "p") {
    if (state.phase !== "race" || !me.in) return no("not racing");
    return isNum(action.d) && isNum(action.v) && action.d >= 0 ? { ok: true } : no("bad progress");
  }
  return no("unknown action");
}

const mapTeams = (teams, f) => Object.fromEntries(Object.entries(teams).map(([k, t]) => [k, f(t)]));

/** Racing teams, best first: finishers by time, then the rest by distance. */
const order = (teams) =>
  Object.values(teams).filter((t) => t.in)
    .sort((a, b) => (a.ft && b.ft ? a.ft - b.ft : a.ft ? -1 : b.ft ? 1 : b.d - a.d) || a.n - b.n);

const withRanks = (teams) => {
  const rank = new Map(order(teams).map((t, i) => [t.n, i + 1]));
  return mapTeams(teams, (t) => ({ ...t, rank: rank.get(t.n) ?? 0 }));
};

const finish = (state) => ({
  ...state,
  phase: "done",
  teams: mapTeams(withRanks(state.teams), (t) => {
    const gain = !t.in ? 0 : t.ft ? (POINTS[t.rank - 1] ?? 3) : 1;
    return { ...t, v: 0, gain, score: t.score + gain };
  }),
});

const moveBots = (state, at) => {
  const s = (at - state.startAt) / 1000;
  if (s <= 0) return state.teams;
  return mapTeams(state.teams, (t) => {
    if (!t.bot || !t.in || t.ft) return t;
    const pace = 1.9 + (((t.n * 37 + state.round * 53) % 100) / 100) * 1.3;
    const d = pace * s;
    return d >= state.dist
      ? { ...t, d: state.dist, v: 0, ft: Math.round((state.dist / pace) * 1000) }
      : { ...t, d, v: pace };
  });
};

export function applyAction(state, playerId, action) {
  if (playerId === "host") {
    switch (action.a) {
      case "set": return { ...state, dist: action.dist, relay: action.relay };
      case "start":
        return {
          ...state, phase: "race", round: state.round + 1,
          startAt: action.at + COUNTDOWN, endAt: action.at + COUNTDOWN + LIMIT[state.dist],
          teams: mapTeams(state.teams, (t) => ({ ...t, d: 0, v: 0, ft: 0, rank: 0, gain: 0, in: t.on })),
        };
      case "lobby": return { ...state, phase: "lobby", teams: mapTeams(state.teams, (t) => ({ ...t, d: 0, v: 0, ft: 0, in: false, rank: 0, gain: 0 })) };
      case "zero": return { ...state, teams: mapTeams(state.teams, (t) => ({ ...t, score: 0 })) };
      case "kick": return { ...state, teams: Object.fromEntries(Object.entries(state.teams).filter(([, t]) => t.n !== action.n)) };
      case "nobots": return { ...state, teams: Object.fromEntries(Object.entries(state.teams).filter(([, t]) => !t.bot)) };
      case "bots": {
        const teams = { ...state.teams };
        for (let i = 0; i < 3; i++) {
          const n = freeNumber(teams);
          if (n) teams["bot" + n] = newTeam(n, true, "연습" + n);
        }
        return { ...state, teams };
      }
      case "stop": return finish({ ...state, teams: moveBots(state, action.at) });
      default: { // tick
        if (state.phase !== "race") return state;
        const next = { ...state, teams: withRanks(moveBots(state, action.at)) };
        return isGameOver(next).over || action.at >= state.endAt ? finish(next) : next;
      }
    }
  }
  const me = state.teams[playerId];
  if (me.ft) return state;
  const elapsed = Math.max(0, action.at - state.startAt);
  const cap = elapsed ? (elapsed / 1000) * MAX_SPEED + 3 : 0;
  const d = Math.max(me.d, Math.min(action.d, cap, state.dist));
  const done = d >= state.dist;
  const next = {
    ...state,
    teams: { ...state.teams, [playerId]: { ...me, d, v: done ? 0 : Math.max(0, Math.min(action.v, MAX_SPEED)), ft: done ? elapsed : 0 } },
  };
  return isGameOver(next).over ? finish(next) : next;
}

/** Over when every racing team still connected has touched the wall. */
export function isGameOver(state) {
  if (state.phase !== "race") return { over: false };
  const racing = Object.values(state.teams).filter((t) => t.in && t.on);
  return racing.every((t) => t.ft) ? { over: true } : { over: false };
}

/** Phone ids are never sent out: an id is what reclaims a seat. */
export function viewFor(state, playerId) {
  const { phase, dist, relay, startAt, endAt, round } = state;
  const base = { phase, dist, relay, startAt, endAt, round };
  const all = Object.values(state.teams);
  if (playerId === "host") {
    return { ...base, teams: all.map((t) => ({ ...t, d: Math.round(t.d * 100) / 100, v: Math.round(t.v * 100) / 100 })) };
  }
  const me = state.teams[playerId];
  const sorted = order(state.teams);
  const place = me ? sorted.findIndex((t) => t.n === me.n) + 1 : 0;
  return {
    ...base, me: me ? { ...me, rank: place } : null, total: sorted.length,
    lead: sorted[0]?.d ?? 0,
  };
}
