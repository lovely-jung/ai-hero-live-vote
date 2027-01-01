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
  const rg = raw.getContext('2d', { willReadFrequently: true }), at = i => [pos[i * 3] / 1000 * TEX, pos[i * 3 + 1] / 1000 * TEX], im = rg.getImageData(0, 0, TEX, TEX), d = im.data;
  const patch = (x, y, r) => { const o = [0, 0, 0]; let n = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const q = ((Math.max(0, Math.min(TEX - 1, y + j | 0))) * TEX + Math.max(0, Math.min(TEX - 1, x + i | 0))) * 4; if (d[q + 3] < 200) continue; for (let k = 0; k < 3; k++) o[k] += d[q + k]; n++; } return n ? o.map(v => v / n) : null; }, lum = c => c[0] * .3 + c[1] * .59 + c[2] * .11;
  const mean = l => [0, 1, 2].map(k => l.reduce((a, c) => a + c[k], 0) / l.length), CHEEK = [50, 280, 205, 425, 101, 330, 36, 266], sk0 = mean(CHEEK.map(i => patch(...at(i), 5)).filter(Boolean));
  // 밝기: 볼이 환하게 보이도록 감마를 맞추고 색을 조금 진하게
  const L0 = Math.max(.12, lum(sk0) / 255), gn = Math.max(.9, Math.min(1.45, .72 / L0)), gm = Math.max(.72, Math.min(1.1, Math.log(.74) / Math.log(Math.min(.93, L0 * gn)))), lut = Array.from({ length: 256 }, (_, v) => { const t = Math.min(1, v / 255 * gn) ** gm; return 255 * Math.max(0, Math.min(1, t + (t - .55) * .1)); });
  for (let q = 0; q < d.length; q += 4) { const r = lut[d[q]], g = lut[d[q + 1]], b = lut[d[q + 2]], l = r * .3 + g * .59 + b * .11; d[q] = l + (r - l) * 1.16; d[q + 1] = l + (g - l) * 1.16; d[q + 2] = l + (b - l) * 1.16; }
  const skin = mean(CHEEK.map(i => patch(...at(i), 5)).filter(Boolean)), top = at(10), chin = at(152), vx = top[0] - chin[0], vy = top[1] - chin[1];
  const hs = []; for (const i of [10, 109, 338, 67, 297, 103, 332]) { const p = at(i); for (const k of [.05, .1, .15, .2]) { const c = patch(p[0] + vx * k, p[1] + vy * k, 4); if (c) hs.push(c); } } hs.sort((a, b) => lum(a) - lum(b)); let hair = hs.length > 6 ? mean(hs.slice(1, Math.ceil(hs.length * .5))) : [45, 32, 28]; if (lum(hair) > lum(skin) * .92) hair = [58, 40, 32];
  const o = FACE_OVAL.map(at), cx = o.reduce((a, p) => a + p[0], 0) / 36, cy = o.reduce((a, p) => a + p[1], 0) / 36, ear = (at(234)[1] + at(454)[1]) / 2, brow = (at(105)[1] + at(334)[1]) / 2, ls = lum(skin), eye = (at(145)[1] + at(374)[1]) / 2;
  const mask = document.createElement('canvas'); mask.width = mask.height = TEX; const g = mask.getContext('2d', { willReadFrequently: true }), poly = (k, dx) => { g.beginPath(); o.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](cx + (x - cx) * k + dx, cy + (y - cy) * k)); g.closePath(); g.fill(); };
  g.fillStyle = '#000'; g.shadowColor = '#000'; g.shadowBlur = 20; g.shadowOffsetX = 3000; poly(.94, -3000); const m = g.getImageData(0, 0, TEX, TEX).data;
  // 각도별 얼굴 테두리 반지름
  const rad = new Float32Array(73); for (let i = 0; i < 73; i++) { const a = i / 72 * TAU - Math.PI; let best = 9, rr = 1; for (let j = 0; j < 36; j++) for (let t = 0; t < 1; t += .25) { const p = o[j], q = o[(j + 1) % 36], x = p[0] + (q[0] - p[0]) * t - cx, y = p[1] + (q[1] - p[1]) * t - cy; let e = Math.abs(Math.atan2(y, x) - a); e = Math.min(e, TAU - e); if (e < best) { best = e; rr = Math.hypot(x, y); } } rad[i] = rr; }
  for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) {
    const q = (y * TEX + x) * 4, f = m[q + 3] / 255; const dx = x - cx, dy = y - cy, rr = Math.hypot(dx, dy) / rad[Math.round((Math.atan2(dy, dx) + Math.PI) / TAU * 72)], c = [d[q], d[q + 1], d[q + 2]]; if (rr < .56) continue; const dist = Math.hypot(c[0] - hair[0], c[1] - hair[1], c[2] - hair[2]), l = lum(c);
    const hairy = d[q + 3] > 200 ? 1 - sm(40, 85, dist) : 0, up = Math.max(1 - sm(brow - 12, brow + 4, y), hairy * (1 - sm(brow, ear, y))); // 눈썹 위만 머리색, 그 아래는 피부색
    // 볼과 턱의 가장자리: 사진의 그늘과 흘러내린 머리카락을 피부색으로 펴서 검은 테두리를 없앤다
    const low = sm(brow - 4, brow + 10, y), cheek = sm(eye + 6, eye + 40, y), dark = 1 - sm(.62, .97, l / ls), fix = low * Math.max(sm(.76, .9, rr), cheek * sm(.7, .95, rr), cheek * sm(.58, .76, rr) * dark); if (fix > 0) for (let k = 0; k < 3; k++) c[k] = mix(c[k], skin[k], fix);
    const keep = (d[q + 3] > 200 ? 1 - sm(55, 105, dist) : 0) * (1 - sm(1.2, 1.36, rr)), strand = .93 + .1 * Math.sin(Math.atan2(dy, dx) * 60); for (let k = 0; k < 3; k++) { const hv = mix(hair[k] * strand, c[k], keep), out = mix(skin[k], hv, up); d[q + k] = mix(out, c[k], f); } d[q + 3] = 255;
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
function funFace(ph, on) { const o = { ...ph, base: ph.base || ph.pos, fun: on, id: Math.random() }; o.pos = o.base.slice(); if (on) { let cx = 0, cy = 0; for (const i of FACE_OVAL) { cx += o.base[i * 3] / 36; cy += o.base[i * 3 + 1] / 36; } cy += 18; for (let i = 0; i < FPTS; i++) { const x = o.base[i * 3] - cx, y = o.base[i * 3 + 1] - cy, d = Math.hypot(x / 285, y / 345), k = 1 + .3 * Math.max(0, 1 - d * d); o.map ||= 1; o.pos[i * 3] = Math.round(cx + x * k); o.pos[i * 3 + 1] = Math.round(cy + y * k); o.pos[i * 3 + 2] = Math.round(o.base[i * 3 + 2] * (1 + .25 * Math.max(0, 1 - d))); } } return o; }
const photoMsg = p => p && p.pos ? { u: p.tex.toDataURL('image/jpeg', .82), p: p.base || p.pos, s: p.skin, h: p.hair, f: p.fun ? 1 : 0 } : '';
function readFace(m) { // 친구에게서 온 값은 모양을 꼼꼼히 확인한다
  return new Promise((ok, no) => { if (!m || typeof m.u !== 'string' || m.u.length > 200000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(m.u) || !Array.isArray(m.p) || m.p.length !== FPTS * 3 || !m.p.every(v => Number.isInteger(v) && Math.abs(v) < 2000) || ![m.s, m.h].every(c => /^rgb\(\d{1,3},\d{1,3},\d{1,3}\)$/.test(c))) return no(); const im = new Image; im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = TEX; c.getContext('2d').drawImage(im, 0, 0, TEX, TEX); ok(funFace({ tex: c, pos: m.p, skin: m.s, hair: m.h }, !!m.f)); }; im.onerror = no; im.src = m.u; });
}

/* ---------- 얼굴 입체 ---------- */
const SKC = [0, .05, -.1]; // 머리통 가운데
/* 사진은 조명을 덜 받게 해서 밝고 또렷하게 */
const soft = (o, k) => { const m = new T3.MeshLambertMaterial(o); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${k.toFixed(2)};\n diffuseColor.rgb *= ${(1.02 - k).toFixed(2)};`); }; m.customProgramCacheKey = () => 'soft' + k; return m; };
function photoHead(ph, own, keepHair) {
  const p = ph.pos, q = ph.base || p, w = Math.hypot(q[454 * 3] - q[234 * 3], q[454 * 3 + 1] - q[234 * 3 + 1]) / 1000, k = 1.8 / Math.max(.2, w), fy = .66 / .8 * 1.04, midY = (q[31] + q[152 * 3 + 1]) / 2000, midX = (q[234 * 3] + q[454 * 3]) / 2000; let zo = 0, ou = 0, ov = 0; for (const i of FACE_OVAL) { zo += p[i * 3 + 2] / 36000; ou += q[i * 3] / 36000; ov += q[i * 3 + 1] / 36000; }
  const V = [], UV = [], put = (x, y, z, u, v) => { V.push(x, y, z); UV.push(u, 1 - v); return V.length / 3 - 1; };
  for (let i = 0; i < FPTS; i++) put((p[i * 3] / 1000 - midX) * k, -(p[i * 3 + 1] / 1000 - midY) * k * fy - .08, -(p[i * 3 + 2] / 1000 - zo) * k * .7 + .36, q[i * 3] / 1000, q[i * 3 + 1] / 1000);
  for (const h of FACE_HOLES) { const a = [0, 0, 0, 0, 0]; for (const i of h) { for (let j = 0; j < 3; j++) a[j] += V[i * 3 + j] / h.length; a[3] += UV[i * 2] / h.length; a[4] += UV[i * 2 + 1] / h.length; } put(a[0], a[1], a[2] + (h.length === 16 ? .05 : -.02), a[3], 1 - a[4]); }
  // 테두리에서 뒤통수까지 이어 붙인다. 앞쪽 몇 줄은 사진 속 머리카락, 그 뒤는 머리색
  const I = FACE_TRI.slice(), V2 = [], C2 = [], I2 = [], sk = new T3.Color(ph.skin), hr = new T3.Color(ph.hair || '#2b1d18'), B = FACE_OVAL.map(i => [V[i * 3], V[i * 3 + 1], V[i * 3 + 2], UV[i * 2], 1 - UV[i * 2 + 1]]), N = 36, browY = (V[105 * 3 + 1] + V[334 * 3 + 1]) / 2, upAt = y => sm(browY - .3, browY + .05, y), S = 5, tot = 12;
  const ring = (j, n) => { const [bx, by, bz] = B[j], a = Math.atan2(by - SKC[1], bx), up = upAt(by) * (keepHair ? 1 : 0), t = n / tot, th = t * Math.PI, ex = Math.cos(a) * (1 + .05 * up), ey = SKC[1] + Math.sin(a) * (Math.sin(a) > 0 ? 1.0 + .12 * up : .84); if (t <= .5) { const s = Math.sin(th), c = 1 - Math.cos(th); return [mix(bx, ex, s) * (1 + .05 * up * Math.sin(th * 2)), mix(by, ey, s) + .05 * up * Math.sin(th * 2), mix(bz, SKC[2], c)]; } const c = n === tot ? .001 : Math.sin(th); return [ex * c, SKC[1] + (ey - SKC[1]) * c, SKC[2] + Math.cos(th) * (1 + .06 * up)]; };
  let prev = FACE_OVAL; for (let n = 1; n <= S; n++) { const cur = B.map((b, j) => { const P3 = ring(j, n), e = keepHair ? 1 + .37 * n / S : 1 + .04 * n / S; return put(...P3, Math.max(.002, Math.min(.998, ou + (b[3] - ou) * e)), Math.max(.002, Math.min(.998, ov + (b[4] - ov) * e))); }); for (let j = 0; j < N; j++) { const m = (j + 1) % N; I.push(prev[j], cur[j], cur[m], prev[j], cur[m], prev[m]); } prev = cur; }
  const cc = new T3.Color(); for (let n = S; n <= tot; n++) for (let j = 0; j < N; j++) { const P3 = ring(j, n); V2.push(...P3); const back = n / tot, y = P3[1], h = keepHair ? sm(mix(browY - .3, -.9, sm(.4, .56, back)), mix(browY + .05, -.6, sm(.4, .56, back)), y) : 0; cc.copy(hr).multiplyScalar(j % 2 ? .93 : 1.05); cc.lerpColors(sk, cc, h); C2.push(cc.r, cc.g, cc.b); if (n < tot) { const r = (n - S) * N, m = (j + 1) % N; I2.push(r + j, r + N + j, r + N + m, r + j, r + N + m, r + m); } }
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(V, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
  const g2 = new T3.BufferGeometry(); g2.setAttribute('position', new T3.Float32BufferAttribute(V2, 3)); g2.setAttribute('color', new T3.Float32BufferAttribute(C2, 3)); g2.setIndex(I2); g2.computeVertexNormals();
  const tx = new T3.CanvasTexture(keepHair ? ph.tex : bareTex(ph)); tx.colorSpace = T3.SRGBColorSpace; tx.anisotropy = 4; const m1 = soft({ map: tx, side: 2 }, .72), m2 = soft({ vertexColors: true, side: 2 }, .72); own.push(g, g2, tx, m1, m2); const m = new T3.Group(); m.add(new T3.Mesh(g, m1), new T3.Mesh(g2, m2)); m.children.forEach(c => { c.userData.flat = true; });
  return { m, pts: [...FACE_OVAL, 151, 9, 108, 337, 69, 299, 104, 333].map(i => [V[i * 3] - SKC[0], V[i * 3 + 1] - SKC[1], V[i * 3 + 2] - SKC[2]]).filter(q => q[1] > -.3) };
}

/* ---------- 머리 모양: 방향마다 머리카락이 시작되는 높이를 정해 두껍게 덮는다 ---------- */
//            앞   옆   뒤(도)  두께
const LINE = [[44, 22, -38, .03], [28, -22, -62, .1], [45, -8, -60, .05], [29, 0, -45, .05], [47, 24, -42, .02], [36, 4, -45, .1], [28, 16, -8, .13], [48, 26, -42, .02], [40, 20, -38, .05], null, [38, 27, 2, .2], [38, 20, -28, .2]]; // 끝의 둘은 털모자와 헬멧
function makeHair(k, color, pts, hat, own) {
  const g = new T3.Group(); if (k === 9 || k === OWN + 100) return g; const capped = hat === 1 || hat === 5; if (capped && (k === 5 || k === 7 || k === 8)) k = k === 5 ? 1 : 0;
  const [hf, hs, hb, vo] = LINE[k], vol = capped ? 0 : vo, geo = new T3.SphereGeometry(1, 72, 48), a = geo.attributes.position, col = new Float32Array(a.count * 3), base = new T3.Color(color), q = new T3.Color(), D = Math.PI / 180, edge = pts.slice(0, -8).map(p => { const l = Math.hypot(...p); return [Math.abs(Math.atan2(p[0], p[2])), Math.asin(p[1] / l) * 180 / Math.PI]; }).sort((a, b) => a[0] - b[0]), cover = az => { if (!edge.length) return 90; let w = 0, v = 0; for (const e of edge) { const g = Math.exp(-(((e[0] - az) / .11) ** 2)) + 1e-9; w += g; v += g * e[1]; } return az > edge[edge.length - 1][0] + .05 ? 90 : v / w; }, far = pts.map(p => { const l = Math.hypot(...p); return [p[0] / l, p[1] / l, p[2] / l, l]; });
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), y = a.getY(i), z = a.getZ(i), az = Math.abs(Math.atan2(x, z)), el = Math.asin(Math.max(-1, Math.min(1, y))) / D; let h = az < 1.05 ? mix(hf, hs, Math.pow(az / 1.05, pts.length ? 4 : 2.4)) : mix(hs, hb, sm(1.05, 1.75, az)); if (k === 2 || k === 4) h -= 9 * Math.pow(Math.min(1, az / .5), 1) * (az < .5 ? 1 : 1); if (k > 9) h = az < 1.05 ? mix(hf, hs, sm(0, 1.05, az)) : h; if (k === 1 || k === 3 || k === 6) h += 2.2 * Math.sin(Math.atan2(x, z) * 15);
    if (edge.length && k < 9) h = Math.min(h, cover(az) - 5); let R = 1.07 + vol; for (const f of far) { const d = x * f[0] + y * f[1] + z * f[2]; if (d > .8) R = Math.max(R, mix(1.07 + vol, f[3] + .06 + vol * .5, sm(.8, .97, d))); }
    if (k === 1) R += .1 * sm(30, -40, el); const st = Math.sin(Math.atan2(x, z) * 23 + Math.sin(el * .07) * 1.6); let bump = .016 * st; if (k === 10) bump = .014 * Math.sin(Math.atan2(x, z) * 34); if (k === 11) bump = 0; if (k === 5) bump = .075 * Math.sin(x * 11 + 1) * Math.sin(y * 11) * Math.sin(z * 11 + 2); const s = sm(-2.5, 3.5, el - h), r = mix(mix(.88, .5, sm(.1, .55, z)), R + bump * (capped ? .3 : 1), s);
    a.setXYZ(i, x * r, y * r, z * r); q.copy(base).offsetHSL(0, 0, st * .022 + (el > 35 && el < 62 && z > -.2 ? .045 : 0)); if (k === 10 && el - h < 13) q.set('#ffffff'); if (k === 11 && Math.abs(x) < .15) q.set('#ffffff'); col.set([q.r, q.g, q.b], i * 3);
  }
  geo.setAttribute('color', new T3.BufferAttribute(col, 3)); geo.computeVertexNormals(); const m = new T3.Mesh(geo, new T3.MeshPhongMaterial({ vertexColors: true, shininess: 38, specular: '#3a3a3a' })); own.push(geo, m.material); g.add(m);
  const mt = new T3.MeshPhongMaterial({ color, shininess: 38, specular: '#3a3a3a' }), dk = '#' + base.clone().offsetHSL(0, 0, -.04).getHexString(); own.push(mt); const B = (p, s, r) => g.add(M('ball', mt, p, s, r));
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
  const hs = new T3.Group(), real = photo && photo.pos; if (real) hs.scale.set(.75, .91, .75); else hs.scale.set(.66, .8, .66); const mine = look.r === OWN, kind = mine ? real ? OWN + 100 : 0 : look.r, fc = photo && !real ? photo : !photo ? faceCanvas(look.f) : null, skin = photo ? photo.skin : fc.skin; let pts = [];
  if (!real) hs.add(M('ball', skin, SKC));
  if (real) { const r = photoHead(photo, own, mine); hs.add(r.m); pts = r.pts; }
  else { const t = new T3.CanvasTexture(fc); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 4; const mt = new T3.MeshLambertMaterial({ map: t, transparent: true }); own.push(t, mt); const f = new T3.Mesh(G.face, mt); f.position.set(...SKC); hs.add(f); if (!photo) hs.add(M('ball', shade(skin, -.08), [0, -.1, .97], [.13, .1, .13])); for (const s of photo ? [] : [-1, 1]) hs.add(M('ball', '#ff9aa4', [s * .62, -.3, .72], [.17, .1, .1], [0, s * .7, 0])); }
  if (!(real && mine)) for (const s of [-1, 1]) hs.add(M('ball', skin, [s * 1.0, -.06, -.12], [.13, .25, .17], [0, 0, s * .12]), M('ball', shade(skin, -.16), [s * 1.09, -.06, -.06], [.05, .14, .09]));
  hs.add(makeHair(kind, HAIRC[look.rc], pts, look.h, own));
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
