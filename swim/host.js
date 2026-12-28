import { $, color, store, hostConnect, stayAwake, sec } from "./net.js?v=3";
import { makePool } from "./pool.js?v=3";

export function start() {
  $("host").hidden = false;
  stayAwake();
  let view = null, net, room = store.get("swim:room");
  const swim = new Map(); // team number -> what the canvas is showing
  const newRoom = () => { room = String(10000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 90000)); store.set("swim:room", room); };
  if (!/^\d{5}$/.test(room ?? "")) newRoom();

  const join = () => {
    const link = `${location.origin}${location.pathname}?r=${room}`, q = qrcode(0, "M");
    q.addData(link); q.make();
    $("qr").innerHTML = q.createSvgTag({ scalable: true, margin: 0 });
    $("room").textContent = room; $("addr").textContent = location.host + location.pathname;
    net = hostConnect(room, onState);
  };

  const onState = (s) => {
    const old = view; view = s;
    const at = performance.now();
    for (const t of s.teams) {
      const m = swim.get(t.n);
      if (!m || s.round !== old?.round || s.phase === "lobby") swim.set(t.n, { x: t.d, d: t.d, v: t.v, at, ft: t.ft });
      else { if (t.ft && !m.ft) sound.touch(); Object.assign(m, { d: t.d, v: t.v, at, ft: t.ft }); }
    }
    $("lobby").hidden = s.phase !== "lobby"; $("board").hidden = s.phase !== "race"; $("result").hidden = s.phase !== "done";
    if (s.phase === "lobby") lobby(); else if (s.phase === "race") live();
    if (s.phase === "done" && old?.phase !== "done") { results(); if (old) sound.end(); } else if (s.phase === "done") results();
  };

  const tag = (name, cls, text, n) => {
    const e = document.createElement(name); if (cls) e.className = cls; if (text !== undefined) e.textContent = text;
    if (n) e.style.setProperty("--c", color(n)); return e;
  };

  let capsKey = "";
  const lobby = () => {
    const list = [...view.teams].sort((a, b) => a.n - b.n), on = list.filter((t) => t.on).length;
    $("count").textContent = on ? `${on}명이 물에 들어왔어요` : "방 번호로 들어오면 여기에 나타나요";
    const key = list.map((t) => t.n + t.name + t.on).join();
    if (key !== capsKey) {
      capsKey = key; $("teams").classList.toggle("many", list.length > 14);
      $("teams").replaceChildren(...list.map((t) => {
        const b = tag("button", "cap" + (t.on ? "" : " off"), t.n, t.n);
        b.style.setProperty("--w", -(t.n % 7) * 0.35 + "s");
        b.setAttribute("aria-label", `${t.name} 내보내기`); b.title = `${t.name} 내보내기`;
        b.onclick = () => net.act({ a: "kick", n: t.n });
        const k = tag("div", "kid"); k.append(b, tag("span", "", t.name)); return k;
      }));
    }
    for (const b of $("dist").children) b.setAttribute("aria-pressed", +b.dataset.d === view.dist);
    $("relay").setAttribute("aria-pressed", view.relay);
    $("start").disabled = !on; $("nobots").hidden = !list.some((t) => t.bot); $("bots").disabled = list.length >= 40;
  };

  const ranked = () => view.teams.filter((t) => t.in).sort((a, b) => (a.rank || 99) - (b.rank || 99) || a.n - b.n);
  let liveAt = 0;
  const live = () => {
    if (performance.now() - liveAt < 350) return;
    liveAt = performance.now();
    const rows = Math.max(3, Math.floor(($("live").clientHeight || 400) / (parseFloat(getComputedStyle($("live")).fontSize) * 1.95)));
    $("live").replaceChildren(...ranked().slice(0, rows).map((t, i) => {
      const li = tag("li");
      li.append(tag("span", "", i + 1), tag("span", "dot", t.name, t.n), tag("span", "", t.ft ? sec(t.ft) : Math.floor(t.d) + "m"));
      return li;
    }));
  };

  const results = () => {
    const list = ranked();
    $("rTitle").textContent = list[0] ? `${list[0].name} 우승!` : "경기 끝";
    $("podium").replaceChildren(...[list[1], list[0], list[2]].map((t, i) => {
      if (!t) return tag("span");
      const r = [2, 1, 3][i], e = tag("div", "r" + r, `${r}등`, t.n);
      e.append(tag("b", "", t.name), t.ft ? sec(t.ft) : Math.floor(t.d) + "m"); return e;
    }));
    $("table").replaceChildren(...list.map((t) => {
      const p = tag("p");
      p.append(tag("span", "", t.rank + "등"), tag("span", "dot", t.name, t.n), tag("span", "", t.ft ? sec(t.ft) : Math.floor(t.d) + "m"), tag("span", "", `+${t.gain} · 총 ${t.score}점`));
      return p;
    }));
  };

  // ── sound ──
  let ac = null, muted = false;
  const beep = (f, len = 0.15, type = "triangle", when = 0, vol = 0.25) => {
    if (!ac || muted) return;
    const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime + when;
    o.type = type; o.frequency.value = f; a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(a).connect(ac.destination); o.start(t); o.stop(t + len);
  };
  const sound = {
    tick: () => beep(440, 0.2), drum: (odd) => beep(odd ? 95 : 70, 0.16, "sine", 0, 0.7), go: () => beep(980, 0.7, "square", 0, 0.14),
    touch: () => { beep(660, 0.15); beep(990, 0.25, "triangle", 0.1); },
    end: () => [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.4, "triangle", i * 0.14)),
  };
  const wake = () => { try { ac ??= new AudioContext(); ac.resume(); } catch { /* no audio */ } };
  addEventListener("pointerdown", wake); addEventListener("keydown", wake);

  // ── pool ──
  const pool = makePool($("pool"));
  let last = 0, shown = "", drumAt = 0, odd = false;
  const frame = (t) => {
    requestAnimationFrame(frame);
    const dt = Math.min((t - last) / 1000, 0.1); last = t;
    if (view?.phase !== "race") { if (shown) { shown = ""; $("cd").hidden = true; } return; }
    const now = net.now(), left0 = view.startAt - now;
    $("clock").textContent = left0 > 0 ? "0.0" : (-left0 / 1000).toFixed(1);
    const s = left0 > 3000 ? "준비" : left0 > 0 ? String(Math.ceil(left0 / 1000)) : left0 > -800 ? "출발!" : "";
    if (s !== shown) { shown = s; $("cd").hidden = !s; $("cd").textContent = s; $("cd").style.fontSize = s.length > 1 ? "24vh" : ""; if (s === "출발!") sound.go(); else if (s) sound.tick(); }

    const teams = view.teams.filter((x) => x.in).sort((a, b) => a.n - b.n);
    if (!teams.length) return;
    // The drum speeds up as the leader nears the wall.
    if (left0 < 0 && t > drumAt) { odd = !odd; sound.drum(odd); drumAt = t + 480 - 270 * Math.max(...teams.map((x) => x.d)) / view.dist; }
    pool.draw({ teams, dist: view.dist, marks: swim, t, dt, right: $("board").offsetWidth, top: 24 });
  };
  requestAnimationFrame(frame);
  // A plain timer, so the race goes on while this tab is in the background.
  setInterval(() => { if (view?.phase === "race") net.act({ a: "tick" }); }, 125);

  // ── buttons ──
  for (const b of $("dist").children) b.onclick = () => net.act({ a: "set", dist: +b.dataset.d, relay: view.relay });
  $("relay").onclick = () => net.act({ a: "set", dist: view.dist, relay: !view.relay });
  for (const [id, a] of [["bots", "bots"], ["nobots", "nobots"], ["start", "start"], ["again", "start"], ["back", "lobby"], ["stop", "stop"]]) $(id).onclick = () => { wake(); net.act({ a }); };
  let sure = 0;
  $("zero").onclick = () => {
    const b = $("zero");
    if (Date.now() - sure < 3000) { sure = 0; b.textContent = "누적 점수 지우기"; return net.act({ a: "zero" }); }
    sure = Date.now(); b.textContent = "정말 지울까요? 한 번 더"; setTimeout(() => { b.textContent = "누적 점수 지우기"; }, 3000);
  };
  $("mute").onclick = () => { muted = !muted; $("mute").textContent = muted ? "소리 켜기" : "소리 끄기"; $("mute").setAttribute("aria-pressed", muted); };
  $("full").onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch?.(() => {});
  // A second big screen in this browser gets a room of its own.
  const hold = () => new Promise((done) => {
    if (!navigator.locks) return done(true);
    const c = new AbortController(), t = setTimeout(() => c.abort(), 1500);
    navigator.locks.request("swim:" + room, { signal: c.signal }, () => { clearTimeout(t); done(true); return new Promise(() => {}); }).catch(() => done(false));
  });
  (async () => { while (!(await hold())) newRoom(); join(); })();
}
