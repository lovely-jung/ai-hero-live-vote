/* 얼굴 썰매: 입체 얼굴과 머리 모양
   사진 얼굴은 기기 안에서 점 468개를 찾아 실제 굴곡대로 만든다. 사진은 밖으로 보내지 않는다 */
const HAIRS = ['짧은 머리', '앞머리 단발', '긴 생머리', '양갈래', '포니테일', '뽀글머리', '바가지', '똥머리', '삐죽머리', '민머리'];
const HAIRC = ['#1f1b20', '#3d2618', '#6e3d20', '#a8622c', '#dca54b', '#f2dda0', '#c4472e', '#8f95a5', '#ec74ad', '#5b72da', '#2fa866', '#8a63e0', '#58c9b9', '#f6f1e6'];
const TAU = Math.PI * 2, sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const TEX = 384, FPTS = 468;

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
  const ox = FACE_OVAL.map(i => P[i]), cx = ox.reduce((a, p) => a + p[0], 0) / 36, cy = ox.reduce((a, p) => a + p[1], 0) / 36, rad = Math.max(...ox.map(p => Math.hypot(p[0] - cx, p[1] - cy))), size = rad * 2.5; if (rad < 24) return null;
  const c = Math.cos(-roll), s = Math.sin(-roll), pos = []; for (const p of P) { const x = p[0] - cx, y = p[1] - cy; pos.push(Math.round((.5 + (x * c - y * s) / size) * 1000), Math.round((.5 + (x * s + y * c) / size) * 1000), Math.round(p[2] / size * 1000)); }
  const raw = document.createElement('canvas'); raw.width = raw.height = TEX; const g = raw.getContext('2d'); g.translate(TEX / 2, TEX / 2); g.rotate(-roll); g.scale(TEX / size, TEX / size); g.drawImage(src, -cx, -cy);
  return bakeFace(raw, pos);
}
/* 얼굴 가장자리를 피부색으로 부드럽게 녹인다 */
function bakeFace(raw, pos) {
  const rg = raw.getContext('2d', { willReadFrequently: true }), at = i => [pos[i * 3] / 1000 * TEX, pos[i * 3 + 1] / 1000 * TEX]; let R = [0, 0, 0], n = 0;
  for (const i of [50, 280, 205, 425, 101, 330, 36, 266]) { const [x, y] = at(i), d = rg.getImageData(Math.max(0, Math.min(TEX - 8, x - 4)) | 0, Math.max(0, Math.min(TEX - 8, y - 4)) | 0, 8, 8).data; for (let k = 0; k < d.length; k += 4) { R[0] += d[k]; R[1] += d[k + 1]; R[2] += d[k + 2]; n++; } }
  const skin = `rgb(${R.map(v => v / n | 0)})`, mask = document.createElement('canvas'); mask.width = mask.height = TEX; const g = mask.getContext('2d'), o = FACE_OVAL.map(at), cx = o.reduce((a, p) => a + p[0], 0) / 36, cy = o.reduce((a, p) => a + p[1], 0) / 36;
  const poly = (k, dx) => { g.beginPath(); o.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](cx + (x - cx) * k + dx, cy + (y - cy) * k)); g.closePath(); g.fill(); };
  g.fillStyle = '#000'; g.shadowColor = '#000'; g.shadowBlur = 30; g.shadowOffsetX = 2000; poly(.9, -2000); g.shadowColor = 'transparent'; g.globalCompositeOperation = 'source-in'; g.drawImage(raw, 0, 0);
  const tex = document.createElement('canvas'); tex.width = tex.height = TEX; const t = tex.getContext('2d'); t.fillStyle = skin; t.fillRect(0, 0, TEX, TEX); t.drawImage(mask, 0, 0);
  return { tex, pos, skin, id: Math.random() };
}
const photoMsg = p => p && p.pos ? { u: p.tex.toDataURL('image/jpeg', .8), p: p.pos, s: p.skin } : '';
function readFace(m) { // 친구에게서 온 값은 모양을 꼼꼼히 확인한다
  return new Promise((ok, no) => { if (!m || typeof m.u !== 'string' || m.u.length > 90000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(m.u) || !Array.isArray(m.p) || m.p.length !== FPTS * 3 || !m.p.every(v => Number.isInteger(v) && Math.abs(v) < 2000) || !/^rgb\(\d{1,3},\d{1,3},\d{1,3}\)$/.test(m.s)) return no(); const im = new Image; im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = TEX; c.getContext('2d').drawImage(im, 0, 0, TEX, TEX); ok({ tex: c, pos: m.p, skin: m.s, id: Math.random() }); }; im.onerror = no; im.src = m.u; });
}

/* ---------- 얼굴 입체 ---------- */
const SKC = [0, .05, -.1]; // 머리통 가운데
function photoHead(ph, own) {
  const p = ph.pos, k = 1.86 / Math.max(.2, Math.hypot(p[454 * 3] - p[234 * 3], p[454 * 3 + 1] - p[234 * 3 + 1]) / 1000), fy = .66 / .8, midY = (p[31] + p[152 * 3 + 1]) / 2000, midX = (p[234 * 3] + p[454 * 3]) / 2000; let zo = 0; for (const i of FACE_OVAL) zo += p[i * 3 + 2] / 36000;
  const V = [], UV = [], put = (x, y, z, u, v) => { V.push(x, y, z); UV.push(u, 1 - v); return V.length / 3 - 1; };
  for (let i = 0; i < FPTS; i++) { const u = p[i * 3] / 1000, v = p[i * 3 + 1] / 1000; put((u - midX) * k, -(v - midY) * k * fy - .1, -(p[i * 3 + 2] / 1000 - zo) * k * .78 + .36, u, v); }
  for (const h of FACE_HOLES) { const a = [0, 0, 0, 0, 0]; for (const i of h) { for (let j = 0; j < 3; j++) a[j] += V[i * 3 + j] / h.length; a[3] += UV[i * 2] / h.length; a[4] += UV[i * 2 + 1] / h.length; } const eye = h.length === 16; put(a[0], a[1], a[2] + (eye ? .05 : -.02), a[3], 1 - a[4]); }
  const I = FACE_TRI.slice(); let prev = FACE_OVAL; const rings = 4;
  for (let r = 1; r <= rings; r++) { const t = r / rings, cur = FACE_OVAL.map(i => { const bx = V[i * 3], by = V[i * 3 + 1], bz = V[i * 3 + 2], a = Math.atan2(by - SKC[1], bx), ex = Math.cos(a) * 1, ey = SKC[1] + Math.sin(a) * 1, q = Math.sin(t * Math.PI / 2), w = 1 - Math.cos(t * Math.PI / 2); return put(mix(bx, ex, q), mix(by, ey, q), mix(bz, SKC[2], w), .004, .004); }); for (let j = 0; j < 36; j++) { const n = (j + 1) % 36; I.push(prev[j], cur[j], cur[n], prev[j], cur[n], prev[n]); } prev = cur; }
  for (let r = 1; r <= 5; r++) { const t = r / 5 * Math.PI / 2, cur = prev.map(i => put(V[i * 3] * (r === 5 ? .001 : Math.cos(t) / Math.cos(t - Math.PI / 10)), SKC[1] + (V[i * 3 + 1] - SKC[1]) * (r === 5 ? .001 : Math.cos(t) / Math.cos(t - Math.PI / 10)), SKC[2] - Math.sin(t), .004, .004)); for (let j = 0; j < 36; j++) { const n = (j + 1) % 36; I.push(prev[j], cur[j], cur[n], prev[j], cur[n], prev[n]); } prev = cur; }
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(V, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
  const tx = new T3.CanvasTexture(ph.tex); tx.colorSpace = T3.SRGBColorSpace; tx.anisotropy = 4; own.push(g, tx);
  const m = new T3.Mesh(g, new T3.MeshLambertMaterial({ map: tx, side: 2, emissive: '#383838', emissiveMap: tx })); m.castShadow = true; own.push(m.material);
  return { m, pts: [...FACE_OVAL, 151, 9, 108, 337, 69, 299, 104, 333].map(i => [V[i * 3] - SKC[0], V[i * 3 + 1] - SKC[1], V[i * 3 + 2] - SKC[2]]).filter(q => q[1] > -.3) };
}

/* ---------- 머리 모양: 방향마다 머리카락이 시작되는 높이를 정해 두껍게 덮는다 ---------- */
//            앞   옆   뒤(도)  두께
const LINE = [[44, 22, -38, .03], [28, -22, -62, .1], [45, -8, -60, .05], [29, 0, -45, .05], [47, 24, -42, .02], [36, 4, -45, .1], [28, 16, -8, .13], [48, 26, -42, .02], [40, 20, -38, .05], null, [33, 14, -14, .17], [35, 4, -34, .18]]; // 끝의 둘은 털모자와 헬멧
function makeHair(k, color, pts, hat, own) {
  const g = new T3.Group(); if (k === 9) return g; const capped = hat === 1 || hat === 5; if (capped && (k === 5 || k === 7 || k === 8)) k = k === 5 ? 1 : 0;
  const [hf, hs, hb, vol] = LINE[k], geo = new T3.SphereGeometry(1, 72, 48), a = geo.attributes.position, col = new Float32Array(a.count * 3), base = new T3.Color(color), q = new T3.Color(), D = Math.PI / 180, far = pts.map(p => { const l = Math.hypot(...p); return [p[0] / l, p[1] / l, p[2] / l, l]; });
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), y = a.getY(i), z = a.getZ(i), az = Math.abs(Math.atan2(x, z)), el = Math.asin(Math.max(-1, Math.min(1, y))) / D; let h = az < 1.05 ? mix(hf, hs, Math.pow(az / 1.05, pts.length ? 4 : 2.4)) : mix(hs, hb, sm(1.05, 1.75, az)); if (k === 2 || k === 4) h -= 9 * Math.pow(Math.min(1, az / .5), 1) * (az < .5 ? 1 : 1); if (k > 9) h = az < 1.05 ? mix(hf, hs, sm(0, 1.05, az)) : h; if (k === 1 || k === 3 || k === 6) h += 2.2 * Math.sin(Math.atan2(x, z) * 15);
    let R = 1.07 + vol; for (const f of far) { const d = x * f[0] + y * f[1] + z * f[2]; if (d > .8) R = Math.max(R, mix(1.07 + vol, f[3] + .06 + vol * .5, sm(.8, .97, d))); }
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
  const hs = new T3.Group(); hs.scale.set(.66, .8, .66); const real = photo && photo.pos, fc = photo && !real ? photo : !photo ? faceCanvas(look.f) : null, skin = photo ? photo.skin : fc.skin; let pts = [];
  if (!real) hs.add(M('ball', skin, SKC));
  if (real) { const r = photoHead(photo, own); hs.add(r.m); pts = r.pts; }
  else { const t = new T3.CanvasTexture(fc); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 4; const mt = new T3.MeshLambertMaterial({ map: t, transparent: true }); own.push(t, mt); const f = new T3.Mesh(G.face, mt); f.position.set(...SKC); hs.add(f); if (!photo) hs.add(M('ball', shade(skin, -.08), [0, -.1, .97], [.13, .1, .13])); for (const s of photo ? [] : [-1, 1]) hs.add(M('ball', '#ff9aa4', [s * .62, -.3, .72], [.17, .1, .1], [0, s * .7, 0])); }
  for (const s of [-1, 1]) hs.add(M('ball', skin, [s * 1.0, -.06, -.12], [.13, .25, .17], [0, 0, s * .12]), M('ball', shade(skin, -.16), [s * 1.09, -.06, -.06], [.05, .14, .09]));
  hs.add(makeHair(look.r, HAIRC[look.rc], pts, look.h, own));
  if (look.h === 1 || look.h === 5) hs.add(makeHair(look.h === 1 ? 10 : 11, COLORS[look.hc], pts, 0, own));
  const hat = makeHat(look.h, COLORS[look.hc]), b = look.r === 9 ? 1.02 : 1.1; hat.scale.set(b * 1.02, b, b * (real ? 1.13 : 1.02)); hat.position.set(0, look.h === 4 ? .1 : .03, real ? 0 : -.1); hs.add(hat); return { hs, skin };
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
