/* 얼굴 썰매: 입체 얼굴과 머리 모양
   사진 얼굴은 기기 안에서 점 468개를 찾아 실제 굴곡대로 만든다. 사진은 밖으로 보내지 않는다 */
const HAIRS = ['짧은 머리', '앞머리 단발', '긴 생머리', '양갈래', '포니테일', '뽀글머리', '바가지', '똥머리', '삐죽머리', '민머리', '내 머리 그대로'];
const HAIRC = ['#1f1b20', '#3d2618', '#6e3d20', '#a8622c', '#dca54b', '#f2dda0', '#c4472e', '#8f95a5', '#ec74ad', '#5b72da', '#2fa866', '#8a63e0', '#58c9b9', '#f6f1e6'];
const TAU = Math.PI * 2, sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const TEX = 512, FPTS = 468, OWN = 10; // OWN = 사진 속 내 머리 그대로

/* ---------- 사진 → 얼굴 점 ---------- */
let fmReady = null;
function loadFaceMesh() {
  return fmReady ||= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'vendor/facemesh/face_mesh.js'; s.onerror = no;
    s.onload = async () => { try { const f = new FaceMesh({ locateFile: n => 'vendor/facemesh/' + n }); f.setOptions({ maxNumFaces: 1, refineLandmarks: false, staticImageMode: true, minDetectionConfidence: .4, useCpuInference: true }); let cb; f.onResults(r => cb && cb(r.multiFaceLandmarks && r.multiFaceLandmarks[0])); await f.initialize(); ok(im => new Promise((y, n) => { cb = y; f.send({ image: im }).catch(n); })); } catch (e) { no(e); } };
    document.head.append(s);
  }).catch(e => { fmReady = null; throw e; });
}
const within = (p, ms) => Promise.race([p, new Promise((_, n) => setTimeout(() => n(new Error('시간 초과')), ms))]);
/* src: 캔버스. 얼굴을 못 찾으면 null */
async function facePhoto(src) {
  const find = await within(loadFaceMesh(), 30000); let l = await within(find(src), 15000); if (!l) return null;
  const W = src.width, H = src.height, P = l.slice(0, FPTS).map(p => [p.x * W, p.y * H, p.z * W]), roll = Math.atan2(P[454][1] - P[234][1], P[454][0] - P[234][0]);
  const ox = FACE_OVAL.map(i => P[i]), cx = ox.reduce((a, p) => a + p[0], 0) / 36, cy = ox.reduce((a, p) => a + p[1], 0) / 36, rad = Math.max(...ox.map(p => Math.hypot(p[0] - cx, p[1] - cy))), size = rad * 2.9; if (rad < 24) return null;
  const c = Math.cos(-roll), s = Math.sin(-roll), pos = []; for (const p of P) { const x = p[0] - cx, y = p[1] - cy; pos.push(Math.round((.5 + (x * c - y * s) / size) * 1000), Math.round((.5 + (x * s + y * c) / size) * 1000), Math.round(p[2] / size * 1000)); }
  const raw = document.createElement('canvas'); raw.width = raw.height = TEX; const g = raw.getContext('2d'); g.translate(TEX / 2, TEX / 2); g.rotate(-roll); g.scale(TEX / size, TEX / size); g.drawImage(src, -cx, -cy);
  return bakeFace(raw, pos);
}
/* 사진 다듬기: 어두운 사진은 밝히고, 얼굴 밖은 내 머리카락만 남기고 배경을 지운다 */
function bakeFace(raw, pos) {
  const rg = raw.getContext('2d', { willReadFrequently: true }), at = i => [pos[i * 3] / 1000 * TEX, pos[i * 3 + 1] / 1000 * TEX], im = rg.getImageData(0, 0, TEX, TEX), d = im.data, lum = c => c[0] * .3 + c[1] * .59 + c[2] * .11;
  const patch = (x, y, r) => { const o = [0, 0, 0]; let n = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const q = ((Math.max(0, Math.min(TEX - 1, y + j | 0))) * TEX + Math.max(0, Math.min(TEX - 1, x + i | 0))) * 4; if (d[q + 3] < 200) continue; for (let k = 0; k < 3; k++) o[k] += d[q + k]; n++; } return n ? o.map(v => v / n) : null; };
  const mean = l => [0, 1, 2].map(k => l.reduce((a, c) => a + c[k], 0) / l.length), o = FACE_OVAL.map(at), cx = o.reduce((a, p) => a + p[0], 0) / 36, cy = o.reduce((a, p) => a + p[1], 0) / 36, ear = (at(234)[1] + at(454)[1]) / 2, brow = (at(105)[1] + at(334)[1]) / 2, eye = (at(145)[1] + at(374)[1]) / 2;
  const mask = document.createElement('canvas'); mask.width = mask.height = TEX; const g = mask.getContext('2d', { willReadFrequently: true }), poly = (k, dx) => { g.beginPath(); o.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](cx + (x - cx) * k + dx, cy + (y - cy) * k)); g.closePath(); g.fill(); };
  g.fillStyle = '#000'; g.shadowColor = '#000'; g.shadowBlur = 26; g.shadowOffsetX = 3000; poly(.93, -3000); const m = g.getImageData(0, 0, TEX, TEX).data;
  const rad = new Float32Array(73); for (let i = 0; i < 73; i++) { const a = i / 72 * TAU - Math.PI; let best = 9, rr = 1; for (let j = 0; j < 36; j++) for (let t = 0; t < 1; t += .25) { const p = o[j], q = o[(j + 1) % 36], x = p[0] + (q[0] - p[0]) * t - cx, y = p[1] + (q[1] - p[1]) * t - cy; let e = Math.abs(Math.atan2(y, x) - a); e = Math.min(e, TAU - e); if (e < best) { best = e; rr = Math.hypot(x, y); } } rad[i] = rr; }
  // 기준 피부색: 볼과 이마와 콧등 가운데 중간 밝기인 곳들
  const sk = [50, 280, 205, 425, 101, 330, 36, 266, 187, 411].map(i => patch(...at(i), 5)).filter(Boolean).sort((a, b) => lum(a) - lum(b)).slice(3, 8), sk0 = mean(sk), l0 = Math.max(20, lum(sk0)), tl = 255 * (.67 + .19 * Math.min(1, l0 / 255 * 1.1));
  const skin = sk0.map((v, k) => Math.min(250, tl + (v - l0) * tl / l0 * .9 + [3, 0, -2][k])), ls = lum(skin);
  // 조명 펴기: 얼굴에 넓게 퍼진 밝기와 색 차이만 구해서 나눈다. 눈코입 같은 작은 무늬는 남는다
  const N = 48, W = new Float32Array(N * N), F = new Float32Array(N * N * 3), cell = TEX / N; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + .5) * cell, y = (j + .5) * cell, c = patch(x, y, 4); let w = 0; if (c && m[((y | 0) * TEX + (x | 0)) * 4 + 3] > 110) { const r = lum(c) / l0; w = sm(.42, .7, r) * (1 - sm(1.7, 2.3, r)); } W[j * N + i] = w; for (let k = 0; k < 3; k++) F[(j * N + i) * 3 + k] = c ? c[k] * w : 0; }
  const ker = Array.from({ length: 21 }, (_, i) => Math.exp(-(((i - 10) / 3.6) ** 2) / 2)), blur = (A, ch, sx, sy) => { const B = new Float32Array(A.length); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (let t = -10; t <= 10; t++) { const a = i + t * sx, b = j + t * sy; if (a < 0 || b < 0 || a >= N || b >= N) continue; for (let k = 0; k < ch; k++) B[(j * N + i) * ch + k] += A[(b * N + a) * ch + k] * ker[t + 10]; } return B; };
  const Wb = blur(blur(W, 1, 1, 0), 1, 0, 1), Fb = blur(blur(F, 3, 1, 0), 3, 0, 1); for (let i = 0; i < N * N; i++) for (let k = 0; k < 3; k++) Fb[i * 3 + k] = (Fb[i * 3 + k] + sk0[k] * .25) / (Wb[i] + .25);
  const field = (x, y, k) => { const u = Math.max(0, Math.min(N - 1.001, x / cell - .5)), v = Math.max(0, Math.min(N - 1.001, y / cell - .5)), a = u | 0, b = v | 0, s = u - a, t = v - b, q = (b * N + a) * 3 + k; return mix(mix(Fb[q], Fb[q + 3], s), mix(Fb[q + N * 3], Fb[q + N * 3 + 3], s), t); };
  const rrAt = (x, y) => Math.hypot(x - cx, y - cy) / rad[Math.round((Math.atan2(y - cy, x - cx) + Math.PI) / TAU * 72)];
  for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) { const q = (y * TEX + x) * 4, rr = rrAt(x, y), w = rr > 1.02 ? .5 : mix(.93, 1, sm(.3, .85, rr)), l = lum([d[q], d[q + 1], d[q + 2]]) / l0, keepDark = .25 + .75 * sm(.15, .55, l), fl = field(x, y, 0) * .3 + field(x, y, 1) * .59 + field(x, y, 2) * .11, dt = Math.min(1.06, Math.max(.2, l * l0 / Math.max(8, fl))), pop = rr > 1.02 ? 1 : dt ** (.75 * (1 - sm(.75, .95, rr))); for (let k = 0; k < 3; k++) { const gn = Math.max(.7, Math.min(rr > 1.02 ? 1.5 : 2.8, (skin[k] / Math.max(8, field(x, y, k))) ** w)); let v = d[q + k] * (1 + (gn - 1) * keepDark) * pop; if (v > 226) v = 226 + (v - 226) * .32; d[q + k] = v; } }
  const top = at(10), chin = at(152), vx = top[0] - chin[0], vy = top[1] - chin[1], hs = []; for (const i of [10, 109, 338, 67, 297, 103, 332]) { const p = at(i); for (const k of [.05, .1, .15, .2]) { const c = patch(p[0] + vx * k, p[1] + vy * k, 4); if (c) hs.push(c); } } hs.sort((a, b) => lum(a) - lum(b)); let hair = hs.length > 6 ? mean(hs.slice(1, Math.ceil(hs.length * .5))) : [45, 32, 28]; if (lum(hair) > ls * .86) hair = [58, 40, 32];
  for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) {
    const q = (y * TEX + x) * 4, rr = rrAt(x, y); if (rr < .5) continue; const f = m[q + 3] / 255, c = [d[q], d[q + 1], d[q + 2]], dist = Math.hypot(c[0] - hair[0], c[1] - hair[1], c[2] - hair[2]), l = lum(c);
    const wave = 5 * Math.sin(x * .11) + 3 * Math.sin(x * .27 + 1), hairy = d[q + 3] > 200 ? 1 - sm(40, 95, dist) : 0, bl = brow + wave + 110 * sm(1, 1.3, rr), up = Math.max(1 - sm(bl - 18, bl + 4, y), hairy * (1 - sm(brow, ear, y)));
    // 볼과 턱 가장자리는 기준 피부색으로 서서히 녹인다
    const low = sm(brow - 4, brow + 12, y), cheek = sm(eye + 8, eye + 44, y), dark = 1 - sm(.6, .95, l / ls), fix = low * (1 - hairy * sm(.72, .86, rr) * (1 - sm(brow + 10, brow + 80, y))) * Math.max(sm(.8, .95, rr), cheek * sm(.62, .93, rr), cheek * sm(.55, .74, rr) * dark); if (fix > 0) for (let k = 0; k < 3; k++) c[k] = mix(c[k], skin[k], fix);
    const keep = (d[q + 3] > 200 ? 1 - sm(50, 120, dist) : 0) * (1 - sm(1.12, 1.3, rr)), an = Math.atan2(y - cy, x - cx), strand = .95 + .07 * Math.sin(an * 74 + rr * 5) + .05 * Math.sin(an * 131 + rr * 9); for (let k = 0; k < 3; k++) { const hv = mix(hair[k] * strand, c[k], keep), out = mix(skin[k], hv, up); d[q + k] = mix(out, c[k], f); } d[q + 3] = 255;
  }
  const tex = document.createElement('canvas'); tex.width = tex.height = TEX; tex.getContext('2d').putImageData(im, 0, 0); const css = c => `rgb(${c.map(v => Math.max(0, Math.min(255, v)) | 0)})`;
  return { tex, pos, skin: css(skin), hair: css(hair), id: Math.random() };
}
/* 다른 머리 모양을 쓸 때: 얼굴 밖을 모두 피부색으로 바꾼 그림 */
function bareTex(ph) {
  if (ph.bare) return ph.bare; const c = document.createElement('canvas'); c.width = c.height = TEX; const g = c.getContext('2d'), q = ph.base || ph.pos, o = FACE_OVAL.map(i => [q[i * 3] / 1000 * TEX, q[i * 3 + 1] / 1000 * TEX]), cx = o.reduce((a, p) => a + p[0], 0) / 36, cy = o.reduce((a, p) => a + p[1], 0) / 36;
  g.fillStyle = '#000'; g.shadowColor = '#000'; g.shadowBlur = 34; g.shadowOffsetX = 3000; g.beginPath(); o.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](cx + (x - cx) * .89 - 3000, cy + (y - cy) * .89)); g.fill(); g.shadowColor = 'transparent'; g.globalCompositeOperation = 'source-in'; g.drawImage(ph.tex, 0, 0); g.globalCompositeOperation = 'destination-over'; g.fillStyle = ph.skin; g.fillRect(0, 0, TEX, TEX); return ph.bare = c;
}
/* 살짝 웃기게: 얼굴 가운데를 볼록 렌즈처럼 키운다. 윤곽은 그대로 */
function funFace(ph, on) { const o = { ...ph, base: ph.base || ph.pos, fun: on, id: Math.random() }; o.pos = o.base.slice(); if (on) { let cx = 0, cy = 0; for (const i of FACE_OVAL) { cx += o.base[i * 3] / 36; cy += o.base[i * 3 + 1] / 36; } cy += 42; for (let i = 0; i < FPTS; i++) { const x = o.base[i * 3] - cx, y = o.base[i * 3 + 1] - cy, d = Math.hypot(x / 285, y / 345), k = 1 + .24 * Math.max(0, 1 - d * d); o.map ||= 1; o.pos[i * 3] = Math.round(cx + x * k); o.pos[i * 3 + 1] = Math.round(cy + y * k); o.pos[i * 3 + 2] = Math.round(o.base[i * 3 + 2] * (1 + .25 * Math.max(0, 1 - d))); } } return o; }
const photoMsg = p => p && p.pos ? { u: p.tex.toDataURL('image/jpeg', .82), p: p.base || p.pos, s: p.skin, h: p.hair, f: p.fun ? 1 : 0 } : '';
function readFace(m) { // 친구에게서 온 값은 모양을 꼼꼼히 확인한다
  return new Promise((ok, no) => { if (!m || typeof m.u !== 'string' || m.u.length > 200000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(m.u) || !Array.isArray(m.p) || m.p.length !== FPTS * 3 || !m.p.every(v => Number.isInteger(v) && Math.abs(v) < 2000) || ![m.s, m.h].every(c => /^rgb\(\d{1,3},\d{1,3},\d{1,3}\)$/.test(c))) return no(); const im = new Image; im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = TEX; c.getContext('2d').drawImage(im, 0, 0, TEX, TEX); ok(funFace({ tex: c, pos: m.p, skin: m.s, hair: m.h }, !!m.f)); }; im.onerror = no; im.src = m.u; });
}

/* ---------- 얼굴 입체 ---------- */
const SKC = [0, .05, -.1]; // 머리통 가운데
/* 사진은 조명을 덜 받게 해서 밝고 또렷하게 */
const soft = (o, k) => { const m = new T3.MeshLambertMaterial(o); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${k.toFixed(2)};\n diffuseColor.rgb *= ${(1.02 - k).toFixed(2)};`); }; m.customProgramCacheKey = () => 'soft' + k; return m; };
/* 얼굴을 공처럼 둥근 곡면에 입힌다. 눈코입 굴곡은 그 위에 얹고, 옆과 뒤까지 한 곡면으로 이어서 경계가 없다 */
function photoHead(ph, own, keepHair) {
  const p = ph.pos, q = ph.base || p, w = Math.hypot(q[454 * 3] - q[234 * 3], q[454 * 3 + 1] - q[234 * 3 + 1]) / 1000, k = 1.8 / Math.max(.2, w), fy = .66 / .8 * 1.04, midY = (q[31] + q[152 * 3 + 1]) / 2000, midX = (q[234 * 3] + q[454 * 3]) / 2000; let ou = 0, ov = 0; for (const i of FACE_OVAL) { ou += q[i * 3] / 36000; ov += q[i * 3 + 1] / 36000; }
  const P = []; for (let i = 0; i < FPTS; i++) P.push([(p[i * 3] / 1000 - midX) * k, -(p[i * 3 + 1] / 1000 - midY) * k * fy - .08, -p[i * 3 + 2] / 1000 * k * .7]);
  const cx = (ou - midX) * k, cy = -(ov - midY) * k * fy - .08, K = 1.1, CZ = -.1, RZ = 1.04, N = 36, rim = FACE_OVAL.map(i => { const x = P[i][0] - cx, y = P[i][1] - cy; return [Math.atan2(y, x), Math.hypot(x, y)]; }), rho = a => { let s = 0, v = 0; for (const [b, r] of rim) { let e = Math.abs(a - b); e = Math.min(e, TAU - e); const g = Math.exp(-((e / .13) ** 2)) + 1e-9; s += g; v += g * r; } return v / s; };
  // 얼굴 깊이에서 전체적인 둥근 모양을 빼면 눈코입의 굴곡만 남는다 (최소제곱)
  const M5 = Array.from({ length: 5 }, () => new Float64Array(6)); for (const [x, y, z] of P) { const b = [1, x, y, x * x, y * y]; for (let i = 0; i < 5; i++) { for (let j = 0; j < 5; j++) M5[i][j] += b[i] * b[j]; M5[i][5] += b[i] * z; } } for (let i = 0; i < 5; i++) { let m = i; for (let r = i + 1; r < 5; r++) if (Math.abs(M5[r][i]) > Math.abs(M5[m][i])) m = r; [M5[i], M5[m]] = [M5[m], M5[i]]; for (let r = 0; r < 5; r++) if (r !== i) { const f = M5[r][i] / (M5[i][i] || 1e-9); for (let c = i; c < 6; c++) M5[r][c] -= f * M5[i][c]; } } const fit = M5.map((r, i) => r[5] / (r[i] || 1e-9));
  const V = [], UV = [], put = (x, y, z, u, v) => { V.push(x, y, z); UV.push(u, 1 - v); return V.length / 3 - 1; };
  for (let i = 0; i < FPTS; i++) { const [x, y, z] = P[i], dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy), R = rho(Math.atan2(dy, dx)), t = Math.min(1, r / R), relief = (z - (fit[0] + fit[1] * x + fit[2] * y + fit[3] * x * x + fit[4] * y * y)) * (1 - sm(.68, .98, t)); put(x, y, CZ + RZ * Math.sqrt(1 - (t / K) ** 2) + relief, q[i * 3] / 1000, q[i * 3 + 1] / 1000); }
  for (const h of FACE_HOLES) { const a = [0, 0, 0, 0, 0]; for (const i of h) { for (let j = 0; j < 3; j++) a[j] += V[i * 3 + j] / h.length; a[3] += UV[i * 2] / h.length; a[4] += UV[i * 2 + 1] / h.length; } put(a[0], a[1], a[2] + (h.length === 16 ? .05 : -.02), a[3], 1 - a[4]); }
  const I = FACE_TRI.slice(), V2 = [], C2 = [], I2 = [], sk = new T3.Color(ph.skin), hr = new T3.Color(ph.hair || '#2b1d18'), browY = (V[105 * 3 + 1] + V[334 * 3 + 1]) / 2, S = 5, tot = 14, B = FACE_OVAL.map((i, j) => { const a = rim[j][0], r = rim[j][1]; return { a, R: r * K, th: Math.asin(1 / K), u: q[i * 3] / 1000, v: q[i * 3 + 1] / 1000, up: keepHair ? sm(browY - .25, browY + .1, V[i * 3 + 1]) : 0 }; });
  const ring = (j, n) => { const b = B[j], t = n / tot, th = b.th + (Math.PI - b.th) * t, grow = 1 + .09 * b.up * Math.sin(Math.min(1, t * 2.4) * Math.PI / 2), low = Math.sin(b.a) < 0 ? 1 - .22 * -Math.sin(b.a) * sm(1.3, 2.3, th) : 1, r = b.R * Math.max(.001, Math.sin(th)) * grow * low; return [cx + Math.cos(b.a) * r, cy + Math.sin(b.a) * r, CZ + RZ * Math.cos(th) * (1 + .05 * b.up)]; };
  let prev = FACE_OVAL; for (let n = 1; n <= S; n++) { const cur = B.map((b, j) => { const e = 1 + (keepHair ? .36 : .05) * n / S; return put(...ring(j, n), Math.max(.002, Math.min(.998, ou + (b.u - ou) * e)), Math.max(.002, Math.min(.998, ov + (b.v - ov) * e))); }); for (let j = 0; j < N; j++) { const m = (j + 1) % N; I.push(prev[j], cur[m], cur[j], prev[j], prev[m], cur[m]); } prev = cur; }
  const cc = new T3.Color(); for (let n = S; n <= tot; n++) for (let j = 0; j < N; j++) { const P3 = ring(j, n), bk = sm(.36, .55, n / tot), h = keepHair ? sm(mix(browY - .65, -.9, bk), mix(browY - .3, -.6, bk), P3[1]) : 0; V2.push(...P3); cc.copy(hr); cc.lerpColors(sk, cc, h); C2.push(cc.r, cc.g, cc.b); if (n < tot) { const r = (n - S) * N, m = (j + 1) % N; I2.push(r + j, r + N + m, r + N + j, r + j, r + m, r + N + m); } }
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(V, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
  const g2 = new T3.BufferGeometry(); g2.setAttribute('position', new T3.Float32BufferAttribute(V2, 3)); g2.setAttribute('color', new T3.Float32BufferAttribute(C2, 3)); g2.setIndex(I2); g2.computeVertexNormals();
  { const a = g.attributes.normal, b = g2.attributes.normal, x = new T3.Vector3(), y = new T3.Vector3(); for (let j = 0; j < N; j++) { x.fromBufferAttribute(a, prev[j]).add(y.fromBufferAttribute(b, j)).normalize(); a.setXYZ(prev[j], x.x, x.y, x.z); b.setXYZ(j, x.x, x.y, x.z); } } // 이음매의 명암을 똑같이
  const tx = new T3.CanvasTexture(keepHair ? ph.tex : bareTex(ph)); tx.colorSpace = T3.SRGBColorSpace; tx.anisotropy = 4; const m1 = soft({ map: tx }, .6), m2 = soft({ vertexColors: true }, .6); own.push(g, g2, tx, m1, m2); const m = new T3.Group(); m.add(new T3.Mesh(g, m1), new T3.Mesh(g2, m2)); m.children.forEach(c => { c.userData.flat = true; });
  const ears = [0, Math.PI].map(a => [cx + Math.cos(a) * rho(a === 0 ? 0 : Math.PI) * 1.08, cy]);
  return { m, ears, pts: [...FACE_OVAL, 151, 9, 108, 337, 69, 299, 104, 333].map(i => [V[i * 3] - SKC[0], V[i * 3 + 1] - SKC[1], V[i * 3 + 2] - SKC[2]]).filter(q => q[1] > -.3) };
}

/* ---------- 머리 모양: 방향마다 머리카락이 시작되는 높이를 정해 두껍게 덮는다 ---------- */
//            앞   옆   뒤(도)  두께
const LINE = [[44, 22, -38, .03], [28, -22, -62, .1], [45, -8, -60, .05], [29, 0, -45, .05], [47, 24, -42, .02], [36, 4, -45, .1], [28, 16, -8, .13], [48, 26, -42, .02], [40, 20, -38, .05], null, [38, 27, 2, .2], [38, 20, -28, .2], [70, 40, -42, .1]]; // 끝의 셋은 털모자, 헬멧, 내 머리의 뒷부분
/* 가는 머리카락 결: 밝고 어두운 줄을 수백 개 그려 둔 그림 */
let strandT; function strands() { if (strandT) return strandT; const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d'), r = rng(77); g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, 1024, 256); for (let i = 0; i < 1500; i++) { const x = r() * 1024, w = .6 + r() * 2.4, a = (r() - .5) * 26, y = r() * 90 - 40, l = 120 + r() * 220; g.strokeStyle = r() < .55 ? `rgba(40,30,30,${.05 + r() * .2})` : `rgba(255,255,255,${.1 + r() * .3})`; g.lineWidth = w; for (const o of [-1024, 0, 1024]) { g.beginPath(); g.moveTo(x + o, y); g.quadraticCurveTo(x + o + a, y + l / 2, x + o + a * .3, y + l); g.stroke(); } } strandT = new T3.CanvasTexture(c); strandT.wrapS = T3.RepeatWrapping; strandT.colorSpace = T3.SRGBColorSpace; strandT.anisotropy = 4; return strandT; }
function makeHair(k, color, pts, hat, own) {
  const g = new T3.Group(); if (k === 9) return g; const capped = hat === 1 || hat === 5; if (capped && (k === 5 || k === 7 || k === 8)) k = k === 5 ? 1 : 0;
  const [hf, hs, hb, vo] = LINE[k], vol = capped ? 0 : vo, geo = new T3.SphereGeometry(1, 104, 64), a = geo.attributes.position, col = new Float32Array(a.count * 3), base = new T3.Color(color), q = new T3.Color(), D = Math.PI / 180, edge = pts.slice(0, -8).map(p => { const l = Math.hypot(...p); return [Math.abs(Math.atan2(p[0], p[2])), Math.asin(p[1] / l) * 180 / Math.PI]; }).sort((a, b) => a[0] - b[0]), cover = az => { if (!edge.length) return 90; let w = 0, v = 0; for (const e of edge) { const g = Math.exp(-(((e[0] - az) / .11) ** 2)) + 1e-9; w += g; v += g * e[1]; } return az > edge[edge.length - 1][0] + .05 ? 90 : v / w; }, far = pts.map(p => { const l = Math.hypot(...p); return [p[0] / l, p[1] / l, p[2] / l, l]; });
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), y = a.getY(i), z = a.getZ(i), az = Math.abs(Math.atan2(x, z)), el = Math.asin(Math.max(-1, Math.min(1, y))) / D; let h = az < 1.05 ? mix(hf, hs, Math.pow(az / 1.05, pts.length ? 4 : 2.4)) : mix(hs, hb, sm(1.05, 1.75, az)); if (k === 2 || k === 4) h -= 9 * Math.pow(Math.min(1, az / .5), 1) * (az < .5 ? 1 : 1); if (k > 9) h = az < 1.05 ? mix(hf, hs, sm(0, 1.05, az)) : h; const A = Math.atan2(x, z); if (k < 9) h += (k === 1 || k === 3 || k === 6 ? 1 : .55) * (1.5 * Math.sin(A * 11 + 1) + 1.1 * Math.sin(A * 23 + 2) + .8 * Math.sin(A * 47));
    if (edge.length && k < 9) h = Math.min(h, cover(az) - 5); const bs = pts.length ? 1.14 : 1.07; let R = bs + vol; for (const f of far) { const d = x * f[0] + y * f[1] + z * f[2]; if (d > .8) R = Math.max(R, mix(bs + vol, f[3] + .06 + vol * .5, sm(.8, .97, d))); }
    if (k === 1) R += .1 * sm(30, -40, el); const st = Math.sin(A * 9 + Math.sin(el * .05) * 1.4) * .6 + Math.sin(A * 21 + el * .03) * .4; let bump = .014 * st * (1 - sm(50, 85, el)); if (k === 10) bump = .014 * Math.sin(Math.atan2(x, z) * 34); if (k === 11) bump = 0; if (k === 5) bump = .075 * Math.sin(x * 11 + 1) * Math.sin(y * 11) * Math.sin(z * 11 + 2); const s = k === 12 ? sm(-6, 7, el - h) : sm(-2, 3, el - h), r = mix(k === 12 ? mix(.9, .45, sm(.05, .4, z)) : mix(.88, .5, sm(.1, .55, z)), R + bump * (capped ? .3 : 1), s);
    a.setXYZ(i, x * r, y * r, z * r); q.copy(base).offsetHSL(0, 0, st * .014 + .05 * Math.exp(-(((el - 50 - A * 4) / 13) ** 2))); if (k === 10 && el - h < 13) q.set('#ffffff'); if (k === 11 && Math.abs(x) < .15) q.set('#ffffff'); col.set([q.r, q.g, q.b], i * 3);
  }
  geo.setAttribute('color', new T3.BufferAttribute(col, 3)); geo.computeVertexNormals(); const m = new T3.Mesh(geo, new T3.MeshPhongMaterial({ vertexColors: true, map: k === 10 || k === 11 ? null : strands(), shininess: k === 11 ? 60 : 20, specular: '#2c2826' })); own.push(geo, m.material); g.add(m);
  const mt = new T3.MeshPhongMaterial({ color, map: strands(), shininess: 20, specular: '#2c2826' }), dk = '#' + base.clone().offsetHSL(0, 0, -.04).getHexString(); own.push(mt); const B = (p, s, r) => g.add(M('ball', mt, p, s, r));
  if (k === 2) { B([0, -.72, -.62], [.98, 1.25, .48]); for (const s of [-1, 1]) B([s * .93, -.62, -.12], [.24, .95, .36], [0, 0, s * .05]); }
  if (k === 3) for (const s of [-1, 1]) { g.add(M('ring', '#e8364f', [s * 1.12, -.12, -.25], [.15, .15, .2], [0, Math.PI / 2, 0])); [[1.32, -.3, .27], [1.44, -.62, .29], [1.44, -.96, .25], [1.38, -1.25, .18], [1.3, -1.46, .1]].forEach(([x, y, r]) => B([s * x, y, -.25], r)); }
  if (k === 4) { g.add(M('ring', '#ffc928', [0, .62, -1.02], [.2, .2, .22], [.7, 0, 0])); [[.72, -1.24, .3], [.5, -1.52, .33], [.14, -1.66, .31], [-.24, -1.66, .25], [-.56, -1.58, .16]].forEach(([y, z, r]) => B([0, y, z], [r * .95, r * 1.15, r])); }
  if (k === 5) for (let i = 0; i < 46; i++) { const u = (i + .5) / 46, y = 1 - u * 1.25, w = Math.sqrt(Math.max(0, 1 - y * y)), t = i * 2.4, x = Math.cos(t) * w, z = Math.sin(t) * w; if (z > .35 && y < .62 || z > 0 && y < .2) continue; B([x * 1.16, y * 1.16, z * 1.16], .27 + (i % 3) * .035); }
  if (k === 7) { B([0, 1.3, -.28], [.42, .38, .42]); g.add(M('ring', dk, [0, 1.06, -.25], [.3, .3, .25], [Math.PI / 2 - .2, 0, 0])); }
  if (k === 8) for (const [x, y, z, rx, rz] of [[0, 1.2, .3, .35, 0], [.42, 1.1, .2, .2, -.5], [-.42, 1.1, .2, .2, .5], [0, 1.2, -.3, -.3, 0], [.45, 1.02, -.35, -.3, -.6], [-.45, 1.02, -.35, -.3, .6], [.8, .72, -.05, 0, -1], [-.8, .72, -.05, 0, 1], [0, .8, -.85, -.95, 0]]) g.add(M('cone', mt, [x, y, z], [.27, .62, .27], [rx, 0, rz]));
  g.position.set(...SKC); return g;
}

/* ---------- 머리 전체 ---------- */
function makeHead(look, photo, own) {
  const hs = new T3.Group(), real = photo && photo.pos; if (real) hs.scale.set(.75, .91, .75); else hs.scale.set(.66, .8, .66); const mine = look.r === OWN, kind = mine ? real ? 12 : 0 : look.r, fc = photo && !real ? photo : !photo ? faceCanvas(look.f) : null, skin = photo ? photo.skin : fc.skin; let pts = [], ears = [[1, -.06], [-1, -.06]];
  if (!real) hs.add(M('ball', skin, SKC));
  if (real) { const r = photoHead(photo, own, mine); hs.add(r.m); pts = r.pts; ears = r.ears; }
  else { const t = new T3.CanvasTexture(fc); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 4; const mt = new T3.MeshLambertMaterial({ map: t, transparent: true }); own.push(t, mt); const f = new T3.Mesh(G.face, mt); f.position.set(...SKC); hs.add(f); if (!photo) hs.add(M('ball', shade(skin, -.08), [0, -.1, .97], [.13, .1, .13])); for (const s of photo ? [] : [-1, 1]) hs.add(M('ball', '#ff9aa4', [s * .62, -.3, .72], [.17, .1, .1], [0, s * .7, 0])); }
  for (const [x, y] of ears) { const s = Math.sign(x); hs.add(M('ball', real ? soft({ color: skin }, .6) : skin, [x, y, -.12], [.13, .25, .17], [0, 0, s * .12]), M('ball', shade(new T3.Color(skin), -.14), [x + s * .09, y, -.06], [.05, .14, .09])); }
  hs.add(makeHair(kind, kind === 12 ? photo.hair : HAIRC[look.rc], pts, look.h, own));
  if (look.h === 1 || look.h === 5) hs.add(makeHair(look.h === 1 ? 10 : 11, COLORS[look.hc], pts, 0, own));
  const hat = makeHat(look.h, COLORS[look.hc]), b = look.r === 9 ? 1.02 : 1.12; hat.scale.set(b * 1.02, b, b * (real ? 1.13 : 1.02)); hat.position.set(0, look.h === 4 ? .1 : .03, real ? 0 : -.1); hs.add(hat); return { hs, skin };
}

/* ---------- 작은 얼굴 그림: 실제 3D 머리를 한 번 찍어 둔다 ---------- */
const shots = new Map(); let shotScene, shotCam, shotRT; const GAM = Uint8ClampedArray.from({ length: 256 }, (_, i) => { const v = i / 255; return (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055) * 255; });
function headShot(ren, look, photo) {
  const key = [look.f, look.h, look.hc, look.r, look.rc, photo ? photo.id || 1 : 0].join(); if (shots.has(key) && (!photo || photo.pos)) return shots.get(key); const W = 128, H = 160;
  if (!ren.setRenderTarget) return photo ? photo.tex || photo : faceCanvas(look.f);
  if (!shotScene) { shotScene = new T3.Scene(); shotScene.add(new T3.HemisphereLight('#fff', '#d8c8bc', 2.4)); const d = new T3.DirectionalLight('#fff3d6', 1.7); d.position.set(-.5, .8, 1); shotScene.add(d); shotCam = new T3.PerspectiveCamera(24, W / H, .1, 30); shotCam.position.set(0, .25, 6.3); shotCam.lookAt(0, .12, 0); shotRT = new T3.WebGLRenderTarget(W, H, { samples: 4 }); }
  const own = [], { hs } = makeHead(look, photo, own); shotScene.add(hs); const old = ren.getRenderTarget(), au = ren.shadowMap.autoUpdate; ren.shadowMap.autoUpdate = false; ren.setScissorTest(false); ren.setRenderTarget(shotRT); ren.setClearColor('#000000', 0); ren.clear(); ren.render(shotScene, shotCam); const px = new Uint8Array(W * H * 4); ren.readRenderTargetPixels(shotRT, 0, 0, W, H, px); ren.setRenderTarget(old); ren.shadowMap.autoUpdate = au; shotScene.remove(hs); own.forEach(o => o.dispose());
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), d = g.createImageData(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = ((H - 1 - y) * W + x) * 4, b = (y * W + x) * 4, al = px[a + 3]; for (let k = 0; k < 3; k++) d.data[b + k] = GAM[al ? Math.min(255, px[a + k] * 255 / al) | 0 : 0]; d.data[b + 3] = al; } g.putImageData(d, 0, 0);
  if (shots.size > 80) shots.clear(); shots.set(key, c); return c;
}
