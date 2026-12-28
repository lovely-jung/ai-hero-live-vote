import { $, color, secret, store, phoneConnect, stayAwake, sec } from "./net.js?v=4";
import { makePool } from "./pool.js?v=4";

export function start(room) {
  $("play").hidden = false;
  stayAwake();
  let view = null, d = 0, v = 0, round = -1, dead = false, laps = 0, closed = "";
  const marks = new Map(); // number -> what my pool is showing
  const see = (s) => {
    const at = performance.now(), fresh = s.round !== view?.round || s.phase !== "race";
    for (const t of s.teams) {
      const m = marks.get(t.n);
      if (!m || fresh) marks.set(t.n, { x: t.d, d: t.d, v: 0, at, ft: t.ft });
      else {
        const gap = (at - m.at) / 1000;
        if (t.d > m.d && gap > 0.1) m.v += (Math.min((t.d - m.d) / gap, 5.8) - m.v) * 0.6; else if (gap > 0.5) m.v *= 0.4;
        Object.assign(m, { d: t.d, at, ft: t.ft });
      }
    }
  };
  const pool = makePool($("sea"));
  const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* unsupported */ } };

  const hello = { id: secret("swim:id"), name: "" };
  let net = { progress() {}, now: () => Date.now(), close() {} };
  const enter = () => { net.close(); net = phoneConnect(room, hello, (s) => {
    see(s); view = s; closed = "";
    if (!s.me) return;
    if (s.phase !== "race") { d = 0; round = -1; }
    else if (round !== s.round) { round = s.round; d = s.me.d; laps = Math.floor(d / 50); }
    text();
  }, (err) => {
    if (err === "no host") { closed = "큰 화면을 찾고 있어요"; view = null; }
    if (err === "full") closed = "자리가 가득 찼어요 (40명)";
    if (err === "removed") { closed = "방에서 나왔어요"; view = null; net.close(); store.set("swim:in", ""); }
    text();
  }); };

  // ── circle reading: how fast and how big the finger goes round the middle ──
  const cv = $("pad"), g = cv.getContext("2d");
  let W = 0, H = 0, R = 0, finger = null, ang = null, spin = 0, size = 0, last = 0, trail = [];
  new ResizeObserver(() => {
    const b = $("padBox").getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2);
    W = b.width; H = b.height; R = Math.min(Math.min(W, H) * 0.36, 190); // a big tablet should not need a bigger arm
    cv.width = W * k; cv.height = H * k; g.setTransform(k, 0, 0, k, 0, 0);
  }).observe($("padBox"));

  let turned = 0; // signed radians since the last frame
  const point = (e) => {
    const b = cv.getBoundingClientRect(), x = e.clientX - b.left - W / 2, y = e.clientY - b.top - H / 2;
    const r = Math.hypot(x, y), a = Math.atan2(y, x);
    trail.push([x, y, performance.now()]);
    if (ang !== null && r > R * 0.15) {
      let da = a - ang;
      if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
      if (Math.abs(da) < 1.8) { turned += da; size += (Math.min(r / R, 1) - size) * 0.12; }
    }
    ang = a;
  };
  cv.addEventListener("pointerdown", (e) => { if (finger !== null) return; finger = e.pointerId; try { cv.setPointerCapture(finger); } catch { /* gone */ } ang = null; trail = []; point(e); });
  cv.addEventListener("pointermove", (e) => e.pointerId === finger && point(e));
  for (const t of ["pointerup", "pointercancel"]) cv.addEventListener(t, (e) => { if (e.pointerId === finger) { finger = null; ang = null; } });
  $("play").addEventListener("touchmove", (e) => $("pick").contains(e.target) || e.preventDefault(), { passive: false });
  $("play").addEventListener("contextmenu", (e) => e.preventDefault());

  // ── keyboard: left and right in turn, as fast as you can; holding a key does nothing ──
  // Phones and tablets always draw circles, even with a pen or a keyboard cover attached.
  // Android tablets may call themselves plain Linux and iPads a Mac, so touch decides.
  const handheld = navigator.maxTouchPoints > 0 && !/Windows|CrOS/.test(navigator.userAgent);
  let keys = false, turn = "", hits = [], flash = { ArrowLeft: 0, ArrowRight: 0 };
  const setKeys = (on) => { keys = on && !handheld; $("play").classList.toggle("keys", keys); };
  setKeys(matchMedia("(pointer:fine)").matches);
  addEventListener("keydown", (e) => {
    if (handheld || !(e.key in flash) || !$("pick").hidden) return;
    e.preventDefault(); if (!keys) setKeys(true);
    if (e.repeat || e.key === turn) return;
    turn = e.key; const t = performance.now(); flash[turn] = t; hits.push(t);
  });
  cv.addEventListener("pointerdown", (e) => { if (keys && e.pointerType !== "mouse") setKeys(false); });

  let sent = 0;
  const frame = (t) => {
    requestAnimationFrame(frame);
    const dt = Math.min((t - last) / 1000, 0.25); last = t;
    if (!dt || dead) return;
    // Back-and-forth scribbles cancel out here, because the turn is signed.
    spin += (turned / (2 * Math.PI) / dt - spin) * Math.min(1, dt * 7); turned = 0;
    if (finger === null) size *= 1 - Math.min(1, dt * 3);
    hits = hits.filter((h) => t - h < 800);
    const goal = keys ? Math.min(hits.length / 0.8 * 0.48, 5.25) : 1.5 * Math.min(Math.abs(spin), 3.5) * (0.35 + 0.65 * size);
    v += (goal - v) * Math.min(1, dt * 4);

    const racing = view?.phase === "race" && view.me?.in && !view.me.ft, now = net.now();
    if (racing && now >= view.startAt) {
      d = Math.min(view.dist, d + v * dt);
      const l = Math.floor(d / 50);
      if (l > laps && d < view.dist) buzz(view.relay ? [120, 60, 120] : 90);
      laps = l;
      if (now - sent > 300 || (d >= view.dist && now - sent > 120)) { sent = now; net.progress(d, v); }
      text();
    }
    count(now);
    draw(t);
    const on = view?.phase === "race";
    if ($("sea").hidden === on) { $("sea").hidden = !on; $("play").classList.toggle("race", on); }
    if (on) {
      const own = view.me?.in && marks.get(view.me.n);
      if (own && !own.ft) Object.assign(own, { d, v, at: t }); // my own swimmer answers at once
      pool.draw({ teams: view.teams.filter((x) => x.in).sort((a, b) => a.n - b.n), dist: view.dist, marks, t, dt, me: view.me?.n, minLane: $("sea").clientWidth > 700 ? 17 : 26 });
    }
  };
  requestAnimationFrame(frame);

  let shown = "";
  const count = (now) => {
    const left = view?.phase === "race" && view.me?.in ? view.startAt - now : 0;
    const s = left > 3000 ? "준비" : left > 0 ? String(Math.ceil(left / 1000)) : left > -700 && left < 0 ? "출발!" : "";
    if (s === shown) return;
    shown = s; $("pcd").hidden = !s; $("pcd").textContent = s;
    $("pcd").style.fontSize = s.length > 1 ? "min(26vw,50vh)" : "";
    if (s) buzz(s === "출발!" ? 200 : 40);
  };

  const draw = (t) => {
    if (R < 10) return;
    if (keys) return drawKeys(t);
    g.clearRect(0, 0, W, H); g.save(); g.translate(W / 2, H / 2); g.lineCap = "round";
    g.strokeStyle = "#ffffff1c"; g.lineWidth = 3;
    for (let i = 1; i < 5; i++) { g.beginPath(); g.arc(0, 0, R * (0.3 + i * 0.42) + Math.sin(t / 700 + i) * 4, 0, 7); g.stroke(); }
    g.setLineDash([14, 13]); g.lineWidth = 6; g.strokeStyle = size > 0.8 && v > 0.8 ? "#ffd84a" : "#bff3fb";
    g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke(); g.setLineDash([]);
    trail = trail.filter((p) => t - p[2] < 420);
    for (let i = 1; i < trail.length; i++) {
      const [x, y, at] = trail[i];
      g.strokeStyle = `rgba(255,255,255,${1 - (t - at) / 420})`; g.lineWidth = 6 + 16 * (i / trail.length);
      g.beginPath(); g.moveTo(trail[i - 1][0], trail[i - 1][1]); g.lineTo(x, y); g.stroke();
    }
    if (finger === null) { // a dot that shows the motion
      const a = t / 330; g.fillStyle = "#ffd84a"; g.beginPath(); g.arc(Math.cos(a) * R, Math.sin(a) * R, 16, 0, 7); g.fill();
    }
    // speed ring in the middle
    g.lineWidth = 12; g.strokeStyle = "#ffffff26"; g.beginPath(); g.arc(0, 0, R * 0.42, 0, 7); g.stroke();
    if (v > 0.05) { g.strokeStyle = "#ffd84a"; g.beginPath(); g.arc(0, 0, R * 0.42, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(v / 5.25, 1)); g.stroke(); }
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = `${Math.max(16, R * 0.2)}px Jua,sans-serif`; g.fillText("속도 " + v.toFixed(1), 0, 0);
    g.restore();
  };

  const drawKeys = (t) => {
    const low = H < 230, s = low ? H * 0.78 : Math.min(W * 0.32, H * 0.5, 230), gap = low ? Math.min(W * 0.4, 460) : s * 0.25, y = low ? H * 0.08 : H * 0.52 - s / 2, next = turn === "ArrowLeft" ? "ArrowRight" : "ArrowLeft";
    g.clearRect(0, 0, W, H); g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    [["ArrowLeft", -1], ["ArrowRight", 1]].forEach(([k, side]) => {
      const x = W / 2 + side * (s + gap) / 2, down = t - flash[k] < 90 ? s * 0.06 : 0;
      g.fillStyle = "#04303f"; g.beginPath(); g.roundRect(x - s / 2, y + s * 0.08, s, s, s * 0.16); g.fill();
      g.fillStyle = k === next ? "#ffd84a" : "#e9f9fb"; g.beginPath(); g.roundRect(x - s / 2, y + down, s, s, s * 0.16); g.fill();
      g.fillStyle = "#053f56"; g.beginPath();
      g.moveTo(x + side * s * 0.26, y + down + s / 2); g.lineTo(x - side * s * 0.16, y + down + s * 0.24); g.lineTo(x - side * s * 0.16, y + down + s * 0.76); g.fill();
    });
    const w = low ? gap * 0.8 : Math.min(W * 0.8, 620), x = (W - w) / 2, by = low ? H * 0.36 : H * 0.12;
    g.fillStyle = "#ffffff26"; g.beginPath(); g.roundRect(x, by - 12, w, 24, 12); g.fill();
    g.fillStyle = v > 4 ? "#ff4f3a" : "#ffd84a"; g.beginPath(); g.roundRect(x, by - 12, Math.max(24, w * Math.min(v / 5.25, 1)), 24, 12); g.fill();
    g.fillStyle = "#fff"; g.font = "24px Jua,sans-serif"; g.fillText("속도 " + v.toFixed(1), W / 2, low ? H * 0.68 : H * 0.92);
  };

  const text = () => {
    const s = view, m = s?.me;
    if (closed || !m) { $("me").textContent = ""; $("chg").hidden = true; $("big").textContent = closed || "들어가는 중"; $("small").textContent = `방 번호 ${room}`; $("track").hidden = true; return; }
    $("play").style.setProperty("--c", color(m.n));
    $("me").textContent = m.name; $("pts").textContent = m.score + "점";
    $("chg").hidden = s.phase === "race";
    const racing = s.phase === "race" && m.in;
    $("track").hidden = !racing;
    let big, small, tip;
    if (racing && !m.ft) {
      const left = Math.max(0, s.dist - d);
      big = Math.ceil(left) + "m 남았어요"; small = m.rank ? `지금 ${m.rank}등 / ${s.total}명` : "";
      const near = laps > 0 && d % 50 < 8 && d < s.dist;
      tip = s.relay && near ? "교대! 다음 친구에게 넘겨요" : near ? "턴! 계속 돌려요" : keys ? (s.dist - d < 25 ? "막판 스퍼트! 더 빨리!" : v > 4 ? "엄청 빨라요!" : v < 1.5 ? "← → 를 번갈아 눌러요" : "더 빨리! 번갈아 번갈아!") : finger === null ? "손가락으로 동그라미를 그려요" : size < 0.7 ? "점선만큼 더 크게!" : Math.abs(spin) < 1 ? "더 빠르게 빙글빙글!" : "좋아요, 그대로 쭉!";
      $("mine").style.left = (d / s.dist) * 100 + "%"; $("lead").style.left = (Math.max(s.lead, d) / s.dist) * 100 + "%";
    } else if (racing) { big = `${m.rank}등으로 도착!`; small = sec(m.ft); tip = "큰 화면에서 친구들을 응원해요"; $("mine").style.left = "100%"; }
    else if (s.phase === "race") { big = "지금은 경기 중"; small = "다음 경기부터 함께해요"; tip = "그동안 연습해 보세요"; }
    else if (s.phase === "done" && m.rank) { big = `${m.rank}등!`; small = (m.ft ? sec(m.ft) : "완주 못 했어요") + ` · ${m.gain}점 얻었어요`; tip = "다음 경기를 기다려요"; }
    else { big = "준비 완료!"; small = `${s.dist}m 경주${s.relay ? " · 50m마다 교대" : ""}`; tip = keys ? "← → 를 번갈아 빠르게 눌러 연습해 보세요" : "시작 전까지 동그라미를 연습해 보세요"; }
    $("big").textContent = big; $("small").textContent = small; $("tip").textContent = tip;
  };

  $("name").value = store.get("swim:name") ?? "";
  $("pick").onsubmit = (e) => {
    e.preventDefault();
    const name = $("name").value.trim();
    if (!name) { $("nameErr").textContent = "이름을 한 글자 이상 써 주세요"; return; }
    $("nameErr").textContent = ""; $("name").blur();
    hello.name = name; store.set("swim:name", name); store.set("swim:in", room);
    $("pick").hidden = true; enter();
  };
  $("chg").onclick = () => { $("pick").hidden = false; $("name").focus(); };
  text();
  // After a reload in the same room, go straight back in.
  if (store.get("swim:in") === room && $("name").value) { hello.name = $("name").value; enter(); }
  else $("pick").hidden = false;
}
