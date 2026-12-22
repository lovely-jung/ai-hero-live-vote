import { $, color, store, hostConnect, stayAwake, sec } from "./net.js";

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
  const cv = $("pool"), g = cv.getContext("2d");
  let W = 0, H = 0, water = null;
  const fit = () => {
    const k = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight; cv.width = W * k; cv.height = H * k; g.setTransform(k, 0, 0, k, 0, 0); water = null;
  };
  addEventListener("resize", fit); fit();

  const still = (teams, pools, per, laneH, poolW, left, top) => { // tiles, water and ropes never move, so draw them once
    const c = document.createElement("canvas"); c.width = cv.width; c.height = cv.height;
    const p = c.getContext("2d"); p.setTransform(g.getTransform());
    p.fillStyle = "#e9f9fb"; p.fillRect(0, 0, W, H);
    p.strokeStyle = "#bfe4ea"; p.lineWidth = 1;
    for (let x = 0; x < W; x += 28) { p.beginPath(); p.moveTo(x, 0); p.lineTo(x, H); p.stroke(); }
    for (let y = 0; y < H; y += 28) { p.beginPath(); p.moveTo(0, y); p.lineTo(W, y); p.stroke(); }
    for (let i = 0; i < pools; i++) {
      const x = left + i * (poolW + left), n = Math.min(per, teams.length - i * per), h = laneH * n;
      p.fillStyle = "#12adc8"; p.fillRect(x, top, poolW, h);
      for (let l = 0; l <= n; l++) {
        const y = top + l * laneH, r = Math.min(4.5, laneH * 0.09);
        for (let q = 0, a = x + r; a < x + poolW; a += r * 2.3, q++) { p.fillStyle = Math.floor(q / 6) % 2 ? "#fff" : "#ff4f3a"; p.beginPath(); p.arc(a, y, r, 0, 7); p.fill(); }
        if (l < n) { p.fillStyle = "#0a7f9a55"; p.fillRect(x + poolW * 0.06, y + laneH / 2 - laneH * 0.05, poolW * 0.88, laneH * 0.1); }
      }
    }
    return c;
  };

  const swimmer = (x, y, s, dir, t, team, moving) => {
    const c = color(team.n), ph = t / 1000 * (2 + moving * 2.2) + team.n;
    g.save(); g.translate(x, y); g.scale(dir, 1); g.lineCap = "round";
    if (moving > 0.2) { // splash behind the feet
      g.fillStyle = "#ffffffc0";
      for (let i = 0; i < 5; i++) { const q = (ph * 1.7 + i * 0.37) % 1; g.globalAlpha = 1 - q; g.beginPath(); g.arc(-s * (1.35 + q * 1.1), Math.sin(i * 2.4) * s * 0.35, s * (0.1 + q * 0.14), 0, 7); g.fill(); }
      g.globalAlpha = 1;
    }
    g.strokeStyle = "#f0b98f"; g.lineWidth = s * 0.2;
    const kick = Math.sin(ph * 5) * s * 0.1;
    g.beginPath(); g.moveTo(-s * 0.8, -s * 0.13); g.lineTo(-s * 1.35, -s * 0.16 + kick); g.moveTo(-s * 0.8, s * 0.13); g.lineTo(-s * 1.35, s * 0.16 - kick); g.stroke();
    for (const side of [-1, 1]) { // arms take turns reaching forward
      const a = ph * 2.2 + (side > 0 ? Math.PI : 0), reach = Math.cos(a);
      g.beginPath(); g.moveTo(-s * 0.1, side * s * 0.3); g.lineTo(s * 0.1 + reach * s * 0.4, side * s * 0.52); g.lineTo(s * 0.1 + reach * s * 0.95, side * s * 0.38); g.stroke();
    }
    g.fillStyle = c; g.beginPath(); g.ellipse(-s * 0.42, 0, s * 0.62, s * 0.32, 0, 0, 7); g.fill();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(s * 0.3, 0, s * 0.52, 0, 7); g.fill();
    g.fillStyle = c; g.beginPath(); g.arc(s * 0.3, 0, s * 0.45, 0, 7); g.fill();
    g.restore();
    g.fillStyle = "#fff"; g.font = `${s * (team.n > 9 ? 0.56 : 0.68)}px Jua,sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(team.n, x + dir * s * 0.3, y + s * 0.04);
  };

  let key = "", last = 0, shown = "", drumAt = 0, odd = false;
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
    const area = W - $("board").offsetWidth, pools = teams.length > 20 ? 2 : 1, per = Math.ceil(teams.length / pools);
    const left = 26, top = 24, poolW = (area - left * (pools + 1)) / pools, laneH = Math.min((H - top * 2) / per, 120);
    const k = [W, H, area, teams.length].join();
    if (k !== key || !water) { key = k; water = still(teams, pools, per, laneH, poolW, left, top); }
    g.drawImage(water, 0, 0, W, H);

    const size = Math.min(laneH * 0.8, 62);
    teams.forEach((team, i) => {
      const p = Math.floor(i / per), x0 = left + p * (poolW + left), y = top + (i % per + 0.5) * laneH, m = swim.get(team.n);
      if (!m) return;
      // Aim a little ahead of the last report, then glide there.
      const aim = Math.min(view.dist, m.d + m.v * Math.min((t - m.at) / 1000 + 0.1, 0.6));
      m.x += (aim - m.x) * Math.min(1, dt * 6);
      const lap = Math.min(Math.floor(m.x / 50), view.dist / 50 - 1), part = Math.min((m.x - lap * 50) / 50, 1), dir = lap % 2 ? -1 : 1;
      const from = x0 + size * 0.95, run = poolW - size * 1.9, sx = from + run * (dir > 0 ? part : 1 - part);
      g.globalAlpha = team.on ? 1 : 0.4;
      g.save(); g.beginPath(); g.rect(x0, 0, poolW, H); g.clip();
      swimmer(sx, y, size, dir, t, team, m.ft ? 0 : m.v);
      g.restore();
      g.globalAlpha = 1;
      if (team.ft) {
        const bx = x0 + poolW / 2, txt = `${team.rank}등  ${team.name}  ${sec(team.ft)}`;
        g.font = `${Math.min(laneH * 0.56, 38)}px Jua,sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillStyle = "#fff"; g.fillText(txt, bx, y + 1);
      } else { // the name trails the feet, or leads when there is no room behind
        g.font = `${Math.min(laneH * 0.6, 30)}px Jua,sans-serif`; g.textBaseline = "middle"; g.lineJoin = "round";
        const w = g.measureText(team.name).width, room = dir > 0 ? sx - x0 : x0 + poolW - sx, back = room > size * 1.7 + w;
        const tx = back ? sx - dir * size * 1.6 : sx + dir * size * 1.35;
        g.textAlign = (dir > 0) === back ? "right" : "left";
        g.lineWidth = 5; g.strokeStyle = "#053f56"; g.strokeText(team.name, tx, y + 1); g.fillStyle = "#fff"; g.fillText(team.name, tx, y + 1);
      }
    });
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
