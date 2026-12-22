import { color, sec } from "./net.js?v=3";

/** The pool with its swimmers, shared by the big screen and the student screens. */
export function makePool(cv) {
  const g = cv.getContext("2d");
  let W = 0, H = 0, water = null, key = "";
  const fit = () => {
    const w = cv.clientWidth, h = cv.clientHeight, k = Math.min(devicePixelRatio || 1, 2);
    if (w === W && h === H && cv.width === Math.round(w * k)) return;
    W = w; H = h; cv.width = Math.round(w * k); cv.height = Math.round(h * k); g.setTransform(k, 0, 0, k, 0, 0); water = null;
  };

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

  /**
   * `marks`: number -> { x, d, v, at, ft }, what is known and shown for each swimmer.
   * With too many lanes for the space, the ones around `me` are shown.
   */
  const draw = ({ teams, dist, marks, t, dt, right = 0, top = 10, me = 0, minLane = 0 }) => {
    fit();
    if (W < 50 || H < 50 || !teams.length) return;
    const area = W - right, left = area < 700 ? 8 : 26;
    let pools = teams.length > (me ? 12 : 20) && area > 700 ? 2 : 1;
    const room = minLane ? Math.max(1, Math.floor((H - top * 2) / minLane)) * pools : teams.length;
    if (teams.length > room) {
      const at = Math.max(0, teams.findIndex((x) => x.n === me)), from = Math.max(0, Math.min(at - Math.floor(room / 2), teams.length - room));
      teams = teams.slice(from, from + room);
    }
    const per = Math.ceil(teams.length / pools), poolW = (area - left * (pools + 1)) / pools, laneH = Math.min((H - top * 2) / per, me ? 90 : 120);
    const k = [W, H, area, teams.length].join();
    if (k !== key || !water) { key = k; water = still(teams, pools, per, laneH, poolW, left, top); }
    g.drawImage(water, 0, 0, W, H);

    const size = Math.min(laneH * 0.8, 62);
    teams.forEach((team, i) => {
      const p = Math.floor(i / per), x0 = left + p * (poolW + left), y = top + (i % per + 0.5) * laneH, m = marks.get(team.n);
      if (!m) return;
      if (team.n === me) { g.fillStyle = "#ffd84a66"; g.fillRect(x0, y - laneH / 2 + laneH * 0.1, poolW, laneH * 0.8); }
      // Aim a little ahead of the last report, then glide there.
      const aim = Math.min(dist, m.d + m.v * Math.min((t - m.at) / 1000 + 0.1, 0.6));
      m.x += (aim - m.x) * Math.min(1, dt * 6);
      const lap = Math.min(Math.floor(m.x / 50), dist / 50 - 1), part = Math.min((m.x - lap * 50) / 50, 1), dir = lap % 2 ? -1 : 1;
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
        g.lineWidth = 5; g.strokeStyle = "#053f56"; g.strokeText(team.name, tx, y + 1); g.fillStyle = team.n === me ? "#ffd84a" : "#fff"; g.fillText(team.name, tx, y + 1);
      }
    });
  };
  return { draw };
}
