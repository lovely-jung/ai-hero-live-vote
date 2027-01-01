/* 얼굴 썰매: 캐릭터, 썰매, 코스 모양. 모두 기본 도형으로 직접 만든 것 */
const T3 = THREE;
const COLORS = ['#2b2b33', '#f6f1e6', '#e8364f', '#ff8a1f', '#ffc928', '#2fa866', '#58c9b9', '#3f9bf0', '#2c4fa8', '#8a63e0', '#ff8fb8', '#8b5a34', '#c9a27a', '#8d93a3'];
const HATS = ['없음', '털모자', '왕관', '토끼 귀', '꿀벌 더듬이', '헬멧'];
const TOPS = ['민무늬', '줄무늬', '패딩', '멜빵'];
const SLEDS = ['나무 썰매', '오리 튜브', '바나나', '식빵', '택배 상자', '수박'];
const FACES = 6, FACE_W = 256, FACE_H = 320;

const mats = {};
const mat = (c, o) => { const k = c + JSON.stringify(o || ''); return mats[k] ||= new T3.MeshLambertMaterial({ color: c, ...o }); };
const G = {
  ball: new T3.SphereGeometry(1, 24, 18), box: new T3.BoxGeometry(1, 1, 1), cyl: new T3.CylinderGeometry(1, 1, 1, 20), cone: new T3.ConeGeometry(1, 1, 18),
  cap: new T3.CapsuleGeometry(1, 1, 6, 14), ring: new T3.TorusGeometry(1, .34, 12, 28), thin: new T3.TorusGeometry(1, .12, 8, 28), low: new T3.SphereGeometry(1, 10, 8), hex: new T3.CylinderGeometry(1, 1, 1, 6),
  face: new T3.SphereGeometry(1.065, 28, 24, Math.PI / 2 - 1.08, 2.16, .6, 1.85)
};
const M = (g, c, p = [0, 0, 0], s = 1, r = [0, 0, 0]) => { const m = new T3.Mesh(G[g], typeof c === 'string' ? mat(c) : c); m.position.set(...p); Array.isArray(s) ? m.scale.set(...s) : m.scale.setScalar(s); m.rotation.set(...r); return m; };
const shade = (c, k) => '#' + new T3.Color(c).lerp(new T3.Color(k < 0 ? '#000' : '#fff'), Math.abs(k)).getHexString();

/* ---------- 얼굴 그림: 사진이 없을 때 고르는 6가지 ---------- */
const newFace = () => { const c = document.createElement('canvas'); c.width = FACE_W; c.height = FACE_H; return c; };
const SKIN = ['#ffd9b8', '#f6c49a', '#ffe3cc', '#e8ae80', '#ffd2b0', '#d99a6c'];
function drawFace(i) {
  const c = newFace(), g = c.getContext('2d'); c.skin = SKIN[i];
  g.fillStyle = SKIN[i]; g.beginPath(); g.ellipse(128, 160, 126, 158, 0, 0, 7); g.fill();
  const e = (x, y, rx, ry, f, r = 0) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, rx, ry, r, 0, 7); g.fill(); };
  const l = (w, f, s) => { g.strokeStyle = s; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); f(); g.stroke(); };
  const K = '#2b1a14'; e(52, 200, 24, 15, '#ff7f8a88'); e(204, 200, 24, 15, '#ff7f8a88');
  const eyes = (r = 15) => { for (const x of [80, 176]) { e(x, 150, r, r * 1.25, K); e(x + 5, 143, r * .34, r * .34, '#fff'); } };
  if (i === 0) { eyes(); l(9, () => { g.arc(128, 205, 36, .2, Math.PI - .2); }, K); }
  if (i === 1) { for (const x of [80, 176]) l(10, () => { g.moveTo(x - 20, 156); g.quadraticCurveTo(x, 130, x + 20, 156); }, K); g.fillStyle = '#8c1f35'; g.beginPath(); g.moveTo(84, 204); g.lineTo(172, 204); g.quadraticCurveTo(128, 292, 84, 204); g.fill(); e(128, 244, 20, 11, '#ff8a9a'); }
  if (i === 2) { for (const x of [80, 176]) { e(x, 148, 33, 37, '#fff'); e(x, 152, 12, 14, K); } e(128, 232, 19, 25, '#8c1f35'); l(8, () => { g.moveTo(50, 92); g.lineTo(102, 84); g.moveTo(206, 92); g.lineTo(154, 84); }, K); }
  if (i === 3) { l(13, () => { g.moveTo(48, 108); g.lineTo(106, 132); g.moveTo(208, 108); g.lineTo(150, 132); }, K); eyes(13); l(10, () => { g.moveTo(90, 226); g.lineTo(166, 214); }, K); }
  if (i === 4) { eyes(); l(10, () => { g.arc(80, 150, 38, 0, 7); g.moveTo(214, 150); g.arc(176, 150, 38, 0, 7); g.moveTo(118, 148); g.lineTo(138, 148); }, '#c41f38'); l(9, () => { g.moveTo(104, 224); g.quadraticCurveTo(128, 242, 152, 224); }, K); }
  if (i === 5) { l(10, () => { g.moveTo(58, 152); g.lineTo(102, 152); }, K); e(176, 150, 15, 19, K); e(181, 143, 5, 5, '#fff'); l(9, () => { g.moveTo(92, 212); g.quadraticCurveTo(128, 236, 164, 212); }, K); e(146, 236, 17, 23, '#ff6f86', -.3); }
  l(6, () => { g.moveTo(122, 184); g.quadraticCurveTo(128, 194, 136, 184); }, shade(SKIN[i], -.25));
  return c;
}
const faceCache = []; const faceCanvas = i => faceCache[i] ||= drawFace(i);

/* ---------- 캐릭터 ---------- */
function topTex(k, c) {
  const v = document.createElement('canvas'); v.width = v.height = 64; const g = v.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 64, 64);
  if (k === 1) { g.fillStyle = shade(c, c === '#f6f1e6' ? -.55 : .75); for (let y = 6; y < 64; y += 16) g.fillRect(0, y, 64, 7); }
  if (k === 2) { g.fillStyle = shade(c, -.28); for (let y = 10; y < 64; y += 13) g.fillRect(0, y, 64, 3); }
  const t = new T3.CanvasTexture(v); t.colorSpace = T3.SRGBColorSpace; return new T3.MeshLambertMaterial({ map: t });
}
function makeHat(k, c) {
  const g = new T3.Group(), d = shade(c, -.25);
  if (k === 1) { g.add(M('ball', '#fff', [0, 1.28, -.06], .3)); }
  if (k === 2) { g.add(M('cyl', c, [0, 1.05, 0], [.66, .3, .66])); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; g.add(M('cone', c, [Math.sin(a) * .54, 1.36, Math.cos(a) * .54], [.17, .42, .17]), M('low', '#e8364f', [Math.sin(a) * .67, 1.05, Math.cos(a) * .67], .09)); } }
  if (k === 3) for (const s of [-1, 1]) { g.add(M('cap', c, [s * .36, 1.6, -.05], [.2, .42, .15], [0, 0, -s * .16]), M('cap', '#ffc2d2', [s * .36, 1.6, .06], [.11, .33, .08], [0, 0, -s * .16])); }
  if (k === 4) { g.add(M('thin', c, [0, .72, -.05], [.95, .95, 1.1], [Math.PI / 2, 0, 0])); for (const s of [-1, 1]) g.add(M('cyl', d, [s * .38, 1.32, 0], [.05, .8, .05], [0, 0, -s * .35]), M('ball', c, [s * .53, 1.75, 0], .19)); }
  if (k === 5) { g.add(M('ball', d, [0, .72, .78], [.72, .07, .5], [.3, 0, 0])); }
  return g;
}
function makeSled(k, c) {
  const g = new T3.Group(), d = shade(c, -.28), L = shade(c, .4);
  if (k === 0) { for (const x of [-.42, 0, .42]) g.add(M('box', x ? c : L, [x, .34, 0], [.36, .1, 2.5])); for (const s of [-1, 1]) g.add(M('box', d, [s * .52, .1, -.1], [.1, .12, 2.5]), M('thin', d, [s * .52, .42, 1.18], [.34, .34, .6], [0, Math.PI / 2, 0]), M('box', d, [s * .52, .22, .6], [.1, .3, .1]), M('box', d, [s * .52, .22, -.7], [.1, .3, .1])); }
  if (k === 1) { g.add(M('ring', c, [0, .36, 0], [.92, 1.1, 1], [Math.PI / 2, 0, 0]), M('cap', c, [0, .7, 1.25], [.2, .2, .2], [.2, 0, 0]), M('ball', c, [0, 1.06, 1.42], .33), M('cone', '#ff8a1f', [0, 1.0, 1.82], [.18, .32, .11], [Math.PI / 2, 0, 0])); for (const s of [-1, 1]) g.add(M('low', '#2b1a14', [s * .18, 1.15, 1.68], .06)); }
  if (k === 2) { const n = 9; for (let i = 0; i < n; i++) { const u = i / (n - 1) * 2 - 1, r = .5 * (1 - u * u * .72); g.add(M('ball', i === 0 || i === n - 1 ? '#6b4a1e' : c, [0, .3 + u * u * .75, u * 1.55], [r + .12, r * .8, .36], [-u * .8, 0, 0])); } }
  if (k === 3) { g.add(M('box', d, [0, .26, -.1], [1.5, .34, 2]), M('box', L, [0, .44, -.1], [1.3, .06, 1.8])); for (const s of [-1, 1]) g.add(M('cyl', d, [s * .38, .26, .95], [.44, .34, .44])); g.add(M('box', '#ffe14f', [.25, .5, .75], [.4, .1, .4], [0, .4, 0])); }
  if (k === 4) { g.add(M('box', d, [0, .14, 0], [1.4, .12, 2.1])); for (const s of [-1, 1]) g.add(M('box', c, [s * .7, .42, 0], [.08, .62, 2.1]), M('box', c, [0, .42, s * 1.05], [1.4, .62, .08]), M('box', L, [s * .96, .78, 0], [.55, .06, 2.1], [0, 0, s * .5])); g.add(M('box', '#fff', [0, .44, 1.1], [.5, .28, .02])); }
  if (k === 5) { const h = new T3.SphereGeometry(1, 24, 12, 0, 6.29, Math.PI / 2, Math.PI / 2), m = new T3.Mesh(h, mat(c, { side: 2 })); m.scale.set(.98, .68, 1.5); m.position.y = .7; g.add(m, M('cyl', '#fff', [0, .69, 0], [.96, .05, 1.47]), M('cyl', '#ff5a6b', [0, .72, 0], [.86, .05, 1.35])); for (const [x, z] of [[.5, .8], [-.5, .8], [0, 1.1], [.6, -.5], [-.6, -.5]]) g.add(M('low', '#2b1a14', [x, .75, z], [.05, .03, .09])); }
  return g;
}
const shadowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 4, 32, 32, 32); q.addColorStop(0, '#0005'); q.addColorStop(1, '#0000'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new T3.CanvasTexture(c); })();
const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.arc(16, 16, 15, 0, 7); g.fill(); return new T3.CanvasTexture(c); })();
const shadowMat = new T3.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }), shadowGeo = new T3.PlaneGeometry(3.4, 4.2).rotateX(-Math.PI / 2);

/* look = {f 얼굴, h 모자, hc, o 옷, oc, s 썰매, sc}, photo = 캔버스(있을 때) */
/* pose: sled 썰매 타기, stand 서 있기, cheer 만세, cry 주저앉아 울기 */
function makeRacer(look, photo, pose = 'sled') {
  const g = new T3.Group(), rig = new T3.Group(), head = new T3.Group(), own = [], { hs, skin } = makeHead(look, photo, own);
  const top = look.o === 3 ? topTex(1, '#f6f1e6') : topTex(look.o, COLORS[look.oc]), pants = look.o === 3 ? COLORS[look.oc] : '#33415f';
  const ride = pose === 'sled', up = pose === 'stand' || pose === 'cheer', seat = ride ? [.42, .5, .44, .5, .24, .76][look.s] : up ? .82 : .2;
  const body = new T3.Group(); body.position.set(0, seat, -.35);
  body.add(M('cap', top, [0, .55, 0], look.o === 2 ? [.47, .42, .42] : [.4, .42, .35]));
  if (look.o === 3) { body.add(M('box', pants, [0, .42, .3], [.52, .46, .16])); for (const s of [-1, 1]) body.add(M('box', pants, [s * .2, .78, .3], [.09, .5, .12])); }
  const cuff = shade(COLORS[look.oc], -.2), arm = (s, x, y, z, rx, rz, hx, hy, hz) => body.add(M('cap', top, [s * x, y, z], [.135, .32, .135], [rx, 0, s * rz]), M('ball', skin, [s * hx, hy, hz], .16), M('ball', skin, [s * (hx - .08), hy + .07, hz + .11], [.055, .1, .06]));
  const shoe = (s, x, y, z) => body.add(M('ball', '#e8364f', [s * x, y, z], [.19, .17, .29]), M('ball', '#fff', [s * x, y - .07, z + .02], [.2, .1, .31]), M('ball', '#fff', [s * x, y + .04, z + .2], [.13, .1, .1]));
  for (const s of [-1, 1]) {
    if (ride) { arm(s, .47, .58, .28, 1.15, .2, .4, .42, .66); body.add(M('ring', cuff, [s * .42, .46, .56], [.11, .11, .12], [.3, 0, 0]), M('cap', pants, [s * .22, .14, .3], [.19, .34, .18], [Math.PI / 2, 0, 0]), M('cap', pants, [s * .24, .15, .85], [.16, .26, .16], [Math.PI / 2, 0, 0]), M('ball', '#e8364f', [s * .24, .22, 1.26], [.19, .28, .2]), M('ball', '#fff', [s * .24, .36, 1.31], [.15, .13, .14]), M('ball', '#fff', [s * .24, .2, 1.4], [.17, .28, .1])); }
    if (up) { if (pose === 'cheer') arm(s, .66, 1.0, 0, 0, -.75, .98, 1.38, .02); else arm(s, .53, .5, .04, -.1, .28, .66, .16, .1); body.add(M('cap', pants, [s * .2, -.2, 0], [.19, .36, .19])); shoe(s, .21, -.66, .08); }
    if (pose === 'cry') { arm(s, .46, .5, .2, .7, .1, .36, .2, .5); body.add(M('cap', pants, [s * .26, .06, .42], [.19, .44, .18], [Math.PI / 2, 0, -s * .25])); body.add(M('ball', '#e8364f', [s * .4, .16, 1.0], [.19, .28, .2]), M('ball', '#fff', [s * .4, .15, 1.14], [.17, .27, .1])); }
  }
  body.add(M('cyl', skin, [0, 1.02, .02], [.17, .3, .17]), M('ring', shade(COLORS[look.oc], look.o === 2 ? .25 : -.2), [0, .97, .02], [.24, .24, .26], [Math.PI / 2, 0, 0])); if (look.o === 2) body.add(M('ball', shade(COLORS[look.oc], -.12), [0, .92, -.3], [.34, .26, .2])); if (look.o !== 3) for (const y of [.35, .55, .75]) body.add(M('ball', '#fff', [0, y, look.o === 2 ? .43 : .36], .035));
  head.add(hs); hs.position.y = .72; head.position.set(0, 1.02, .02); body.add(head);
  rig.add(body); if (ride) rig.add(makeSled(look.s, COLORS[look.sc]));
  const tears = []; if (pose === 'cry') { head.rotation.x = .22; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const t = M('ball', '#5ab8ff', [0, 0, 0], .07); t.userData = { s, p: i / 3 }; head.add(t); tears.push(t); } }
  rig.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = !o.userData.flat; } });
  const sh = new T3.Mesh(shadowGeo, shadowMat); sh.position.y = .04;
  const shield = new T3.Mesh(G.ball, new T3.MeshBasicMaterial({ color: '#7fe0ff', transparent: true, opacity: .32, depthWrite: false })); shield.scale.set(1.5, 1.7, 2); shield.position.y = 1.2; shield.visible = false;
  const fire = new T3.Group(); for (const s of [-.35, .35]) fire.add(M('cone', mat('#ff8a1f', { emissive: '#ff5a1f' }), [s, .4, -1.9], [.24, 1.3, .24], [-Math.PI / 2, 0, 0]), M('cone', mat('#ffe14f', { emissive: '#ffcf2e' }), [s, .4, -1.7], [.13, .8, .13], [-Math.PI / 2, 0, 0])); fire.visible = false;
  rig.add(shield, fire); g.add(sh, rig);
  return { g, rig, head, body, sh, shield, fire, tears, sq: 0, sqv: 0, own: [...own, top, top.map] };
}
function label(text, me) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 256; c.height = 64; g.font = '36px Jua,sans-serif'; const w = Math.min(250, g.measureText(text).width + 34);
  g.fillStyle = me ? '#ffc928' : '#2b1a0e'; g.beginPath(); g.roundRect ? g.roundRect((256 - w) / 2, 6, w, 52, 18) : g.rect((256 - w) / 2, 6, w, 52); g.fill(); g.fillStyle = me ? '#2b1a0e' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 34);
  const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; const s = new T3.Sprite(new T3.SpriteMaterial({ map: t, depthWrite: false })); s.scale.set(3, .75, 1); return s;
}

/* ---------- 코스 ---------- */
const MAPS = [
  { name: '눈꽃 마을', sky: '#a9dcff', fog: '#cdeaff', land: '#f4faff', land2: '#d3e7fb', road: '#9cc8f2', road2: '#87b8ea', edge: '#ffffff', ball: '#ffffff', bar: 'linear-gradient(#58a7ea,#3a7cc4)', a: [.85, 128, 0, .45, 61, 1] },
  { name: '꿀벌 언덕', sky: '#ffe29a', fog: '#fff0c4', land: '#8fcf5c', land2: '#6fb848', road: '#ffc64a', road2: '#f7b32b', edge: '#fff3cf', ball: '#ff9f1f', bar: 'linear-gradient(#f2a912,#4f9a34)', a: [.95, 150, 2, .42, 70, 0] },
  { name: '과자 나라', sky: '#ffc4dc', fog: '#ffdbe9', land: '#ff9fc4', land2: '#f582af', road: '#8a5536', road2: '#7a482c', edge: '#fff6ea', ball: '#58c9b9', bar: 'linear-gradient(#f06a9e,#7a482c)', a: [.75, 105, 4, .6, 77, 2] },
  { name: '별빛 우주', sky: '#1c1547', fog: '#33277a', land: '#4b3aa0', land2: '#3d2f8a', road: '#7f6be8', road2: '#6c58d6', edge: '#8ff3ff', ball: '#ffd84a', bar: 'linear-gradient(#6c58d6,#1c1547)', a: [.9, 118, 1, .5, 66, 3] }];
const LEN = 1560, STEP = 2, HALF = 8.2;
function rng(seed) { let n = seed % 2147483647 || 7; return () => (n = (n * 16807) % 2147483647) / 2147483647; }

function makeTrack(mi, seed) {
  const m = MAPS[mi], N = (LEN + 240) / STEP | 0, a = m.a, P = [], rand = rng(seed + 11);
  let x = 0, y = 260, z = 0;
  for (let i = 0; i <= N; i++) { const s = i * STEP, k = Math.min(1, s / 120), h = k * (a[0] * Math.sin(s / a[1] + a[2]) + a[3] * Math.sin(s / a[4] + a[5])), sl = -.1 - .07 * Math.sin(s / 46 + mi) * k; P.push({ x, y, z, h, sl }); x += Math.sin(h) * STEP; z -= Math.cos(h) * STEP; y += sl * STEP; }
  for (let i = 0; i <= N; i++) { const p = P[i], q = P[Math.min(N, i + 1)]; p.cv = (q.h - p.h) / STEP; }
  const at = (s, o = {}) => { const f = Math.max(0, Math.min(N - 1.001, s / STEP)), i = f | 0, t = f - i, p = P[i], q = P[i + 1]; for (const k of ['x', 'y', 'z', 'h', 'sl', 'cv']) o[k] = p[k] + (q[k] - p[k]) * t; return o; };
  const place = (o3, s, lx, ly = 0) => { const p = at(s); o3.position.set(p.x + Math.cos(p.h) * lx, p.y + ly, p.z + Math.sin(p.h) * lx); return p; };
  const g = new T3.Group();
  // 길
  const tc = document.createElement('canvas'); tc.width = 256; tc.height = 256; const c = tc.getContext('2d'); c.fillStyle = m.road; c.fillRect(0, 0, 256, 256); c.fillStyle = m.road2; c.fillRect(0, 0, 256, 128); c.fillStyle = m.edge; c.fillRect(0, 0, 10, 256); c.fillRect(246, 0, 10, 256); c.globalAlpha = .55; for (const u of [85, 171]) c.fillRect(u - 2, 20, 4, 90); c.globalAlpha = 1;
  const rt = new T3.CanvasTexture(tc); rt.wrapT = T3.RepeatWrapping; rt.colorSpace = T3.SRGBColorSpace; rt.anisotropy = 4;
  const ribbon = (prof, colorFn) => { const pos = [], uv = [], col = [], idx = [], n = prof.length; for (let i = 0; i <= N; i++) { const p = P[i], ch = Math.cos(p.h), sh = Math.sin(p.h); prof.forEach(([u, v, w], j) => { const yy = v + (w ? w * Math.sin(i * .11 + j * 2) * Math.cos(i * .037 + j) : 0); pos.push(p.x + ch * u, p.y + yy, p.z + sh * u); uv.push(j / (n - 1), i * STEP / 14); if (colorFn) { const q = colorFn(i, j); col.push(q.r, q.g, q.b); } if (i < N && j < n - 1) { const e = i * n + j; idx.push(e, e + 1, e + n, e + 1, e + n + 1, e + n); } }); } const b = new T3.BufferGeometry(); b.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); b.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2)); if (colorFn) b.setAttribute('color', new T3.Float32BufferAttribute(col, 3)); b.setIndex(idx); b.computeVertexNormals(); return b; };
  const road = new T3.Mesh(ribbon([[-HALF, 0], [HALF, 0]]), new T3.MeshLambertMaterial({ map: rt, side: 2 })); road.receiveShadow = true; g.add(road);
  const c1 = new T3.Color(m.land), c2 = new T3.Color(m.land2), ce = new T3.Color(m.edge), cf = (i, j) => (j === 0 || j === 1) ? ce : ((i >> 2) + j) % 2 ? c1 : c2, lm = new T3.MeshLambertMaterial({ vertexColors: true, side: 2 });
  for (const s of [-1, 1]) g.add(new T3.Mesh(ribbon([[s * HALF, 0], [s * (HALF + 1.1), 1.1], [s * (HALF + 2.6), 1.3], [s * 20, .6, 1], [s * 32, 2, 2.4], [s * 48, 5, 4]], cf), lm));
  // 길가 장식: 같은 모양은 한 번에 그린다
  const props = new T3.Group(); g.add(props);
  const inst = (parts, n, where) => { const ms = parts.map(([geo, col, p, sc, r]) => { const q = new T3.InstancedMesh(G[geo], mat(col), n); q.frustumCulled = false; const o = new T3.Object3D(); o.position.set(...p); Array.isArray(sc) ? o.scale.set(...sc) : o.scale.setScalar(sc); if (r) o.rotation.set(...r); o.updateMatrix(); q.local = o.matrix.clone(); q.traverse(k => k.layers.set(1)); props.add(q); return q; }); const o = new T3.Object3D(); for (let i = 0; i < n; i++) { const [s, lx, k, ry] = where(i), p = place(o, s, lx, 0); o.position.y += Math.abs(lx) > 20 ? .6 : .9; o.rotation.set(0, Math.PI - p.h + (ry ?? rand() * 6), 0); o.scale.setScalar(k); o.updateMatrix(); ms.forEach(q => q.setMatrixAt(i, o.matrix.clone().multiply(q.local))); } };
  const spread = (n, near, far, lo, hi) => i => { const s = (i + rand()) / n * (LEN + 200); return [s, (i % 2 ? -1 : 1) * (near + rand() * (far - near)), lo + rand() * (hi - lo)]; };
  if (mi === 0) {
    inst([['cyl', '#7a4a2a', [0, .7, 0], [.35, 1.6, .35]], ['cone', '#2c8f62', [0, 2.6, 0], [1.9, 2.8, 1.9]], ['cone', '#37a873', [0, 4.1, 0], [1.45, 2.4, 1.45]], ['cone', '#ffffff', [0, 5.1, 0], [.85, 1.5, .85]]], 120, spread(120, 13, 30, .8, 1.7));
    inst([['box', '#e8674f', [0, 1.6, 0], [4, 3.4, 4]], ['cone', '#ffffff', [0, 4.5, 0], [3.7, 2.6, 3.7], [0, Math.PI / 4, 0]], ['box', '#ffdf7a', [0, 1.5, 2.02], [1, 1.2, .1]], ['box', '#8a4a2a', [1.2, 5, 0], [.6, 1.6, .6]]], 22, spread(22, 17, 24, 1, 1.5));
    inst([['low', '#ffffff', [0, .9, 0], 1.1], ['low', '#ffffff', [0, 2.3, 0], .78], ['cone', '#ff8a1f', [0, 2.3, .95], [.14, .7, .14], [Math.PI / 2, 0, 0]], ['low', '#2b1a14', [.28, 2.5, .68], .1], ['low', '#2b1a14', [-.28, 2.5, .68], .1], ['cyl', '#e8364f', [0, 3.1, 0], [.6, .4, .6]]], 20, i => { const q = spread(20, 11.5, 12.5, .9, 1.2)(i); return [...q, Math.PI]; });
  } else if (mi === 1) {
    inst([['cyl', '#3f8f3a', [0, 1.6, 0], [.14, 3.4, .14]], ['low', '#ffb400', [0, 3.4, .1], [.6, .6, .35]], ...[0, 1, 2, 3, 4].map(i => ['low', '#ffffff', [Math.sin(i * 1.257) * .95, 3.4 + Math.cos(i * 1.257) * .95, 0], [.55, .55, .2]])], 110, spread(110, 11.5, 24, .7, 1.5));
    inst([['cyl', '#8b5a34', [0, 1.6, 0], [.4, 3.4, .4]], ['low', '#4ca63c', [0, 4.3, 0], [2.2, 2, 2.2]], ['low', '#63bd4b', [1, 5.2, .4], 1.3]], 50, spread(50, 15, 32, .9, 1.7));
    inst([['low', '#f2a912', [0, 1, 0], [1.9, .7, 1.9]], ['low', '#ffc02e', [0, 1.9, 0], [1.7, .7, 1.7]], ['low', '#f2a912', [0, 2.8, 0], [1.3, .7, 1.3]], ['low', '#ffc02e', [0, 3.5, 0], [.8, .6, .8]], ['cyl', '#4a2c10', [0, 1.4, 1.62], [.45, .3, .45], [Math.PI / 2, 0, 0]]], 20, i => [...spread(20, 13, 17, 1, 1.6)(i), Math.PI]);
  } else if (mi === 3) {
    inst([['low', '#ff8fb8', [0, 4, 0], 1.7], ['thin', '#ffe27a', [0, 4, 0], [2.7, 2.7, 1.4], [1.25, .3, 0]]], 22, spread(22, 15, 30, .8, 2));
    inst([['low', '#58c9b9', [0, 5, 0], 1.5], ['low', '#3fa99a', [.7, 5.5, .9], .6], ['low', '#3fa99a', [-.6, 4.4, 1], .5]], 22, spread(22, 16, 32, .7, 1.8));
    inst([['cone', '#8ff3ff', [0, 1.5, 0], [.6, 3.2, .6]], ['cone', '#b8a6ff', [.8, .9, .3], [.45, 2, .45], [0, 0, -.35]], ['cone', '#ff9be0', [-.7, .8, .2], [.4, 1.7, .4], [0, 0, .4]]], 90, spread(90, 11.5, 24, .7, 1.5));
    inst([['cyl', '#f6f1e6', [0, 2.4, 0], [.8, 3, .8]], ['cone', '#e8364f', [0, 4.7, 0], [.82, 1.7, .82]], ['low', '#3f9bf0', [0, 2.9, .7], .32], ['box', '#e8364f', [0, 1.1, 0], [2.6, 1, .2]], ['box', '#e8364f', [0, 1.1, 0], [.2, 1, 2.6]]], 14, spread(14, 13, 18, 1, 1.5));
  } else {
    inst([['cyl', '#ffffff', [0, 1.8, 0], [.16, 3.8, .16]], ['cyl', '#e8364f', [0, 4.6, 0], [1.3, .35, 1.3], [Math.PI / 2, 0, 0]], ['cyl', '#fff6ea', [0, 4.6, 0], [.85, .4, .85], [Math.PI / 2, 0, 0]], ['cyl', '#e8364f', [0, 4.6, 0], [.42, .45, .42], [Math.PI / 2, 0, 0]]], 80, spread(80, 12, 26, .8, 1.5));
    inst([['cone', '#d9934a', [0, 1.4, 0], [1.1, 3, 1.1], [Math.PI, 0, 0]], ['low', '#fff6ea', [0, 3.2, 0], 1.35], ['low', '#ffb3cf', [0, 4.5, 0], 1.1], ['low', '#e8364f', [0, 5.6, 0], .35]], 36, spread(36, 14, 26, 1, 1.9));
    inst([['ring', '#c98243', [0, 1.9, 0], [1.5, 1.5, 1.5]], ['ring', '#58c9b9', [0, 1.9, .2], [1.5, 1.5, 1.2]]], 30, i => [...spread(30, 12, 19, .9, 1.6)(i), Math.PI]);
  }
  // 아치문: 200m마다
  const arch = (s, txt) => { const q = new T3.Group(); for (const e of [-1, 1]) q.add(M('cyl', m.edge, [e * 9.2, 3.6, 0], [.4, 7.6, .4]), M('ball', '#e8364f', [e * 9.2, 7.6, 0], .65)); const v = document.createElement('canvas'); v.width = 1024; v.height = 128; const d = v.getContext('2d'); if (txt) { d.fillStyle = '#2b1a0e'; d.fillRect(0, 0, 1024, 128); d.fillStyle = '#ffc928'; d.font = '92px Jua,sans-serif'; d.textAlign = 'center'; d.textBaseline = 'middle'; d.fillText(txt, 512, 70); } else for (let i = 0; i < 16; i++) { d.fillStyle = COLORS[2 + i % 6]; d.fillRect(i * 64, 0, 64, 128); } const t = new T3.CanvasTexture(v); t.colorSpace = T3.SRGBColorSpace; const b = new T3.Mesh(new T3.PlaneGeometry(18, 2.25), new T3.MeshBasicMaterial({ map: t, side: 2 })); b.position.y = 6.6; b.rotation.y = Math.PI; q.add(b); const p = place(q, s, 0); q.rotation.y = Math.PI - p.h; g.add(q); };
  arch(14, '출발'); for (let s = 320; s < LEN - 100; s += 310) arch(s); arch(LEN, '도착');
  // 상자, 가속판, 점프대, 구르는 공
  const boxes = [], pads = [], ramps = [], balls = [], boxTex = (() => { const v = document.createElement('canvas'); v.width = v.height = 128; const d = v.getContext('2d'); d.fillStyle = '#ffc928'; d.fillRect(0, 0, 128, 128); d.strokeStyle = '#fff'; d.lineWidth = 12; d.strokeRect(6, 6, 116, 116); d.fillStyle = '#2b1a0e'; d.font = '92px Jua,sans-serif'; d.textAlign = 'center'; d.textBaseline = 'middle'; d.fillText('?', 64, 70); const t = new T3.CanvasTexture(v); t.colorSpace = T3.SRGBColorSpace; return new T3.MeshLambertMaterial({ map: t, emissive: '#553c00' }); })();
  for (let s = 130; s < LEN - 120; s += 205) for (const lx of [-5.4, -1.8, 1.8, 5.4]) { const q = new T3.Mesh(G.box, boxTex); q.scale.setScalar(1.35); place(q, s, lx, 1.2); g.add(q); boxes.push({ s, x: lx, m: q, off: 0 }); }
  const padTex = (() => { const v = document.createElement('canvas'); v.width = 128; v.height = 192; const d = v.getContext('2d'); d.fillStyle = '#e8364f'; d.fillRect(0, 0, 128, 192); d.strokeStyle = '#fff'; d.lineWidth = 16; for (const y of [60, 110, 160]) { d.beginPath(); d.moveTo(24, y); d.lineTo(64, y - 36); d.lineTo(104, y); d.stroke(); } const t = new T3.CanvasTexture(v); t.colorSpace = T3.SRGBColorSpace; return new T3.MeshBasicMaterial({ map: t }); })();
  const flat = new T3.PlaneGeometry(3.2, 5).rotateX(-Math.PI / 2).rotateY(Math.PI), wedge = (() => { const b = new T3.BufferGeometry(), w = 2.3, l = 2.8, h = 1.25; b.setAttribute('position', new T3.Float32BufferAttribute([-w, 0, -l, w, 0, -l, w, h, l, -w, h, l, -w, 0, l, w, 0, l], 3)); b.setIndex([0, 3, 2, 0, 2, 1, 3, 4, 5, 3, 5, 2, 0, 4, 3, 1, 2, 5]); const n = b.toNonIndexed(); n.computeVertexNormals(); return n; })();
  const tilt = (o, s, lx, ly) => { const p = place(o, s, lx, ly); o.rotation.order = 'YXZ'; o.rotation.set(-Math.atan(p.sl), Math.PI - p.h, 0); };
  for (let s = 215; s < LEN - 90; s += 170 + rand() * 60) { const lx = (rand() * 2 - 1) * 5.4, q = new T3.Mesh(flat, padTex); tilt(q, s, lx, .07); g.add(q); pads.push({ s, x: lx }); }
  for (let s = 285; s < LEN - 130; s += 225 + rand() * 80) { const lx = (rand() * 2 - 1) * 5, q = new T3.Mesh(wedge, mat('#8a63e0', { side: 2 })); for (const z of [-1.3, .1, 1.5]) q.add(M('box', '#fff', [0, (z + 2.8) / 5.6 * 1.25 + .03, z], [3.6 - z * .3, .05, .42], [-.22, 0, 0])); tilt(q, s, lx, 0); g.add(q); ramps.push({ s, x: lx }); }
  for (let s = 250; s < LEN - 70; s += 92 + rand() * 50) { const q = new T3.Group(); q.add(M('ball', m.ball), M('thin', shade(m.ball, -.3), [0, 0, 0], .95), M('thin', shade(m.ball, -.3), [0, 0, 0], .95, [0, Math.PI / 2, 0])); q.scale.setScalar(1.45); g.add(q); balls.push({ s, a: 3.2 + rand() * 2.6, w: .9 + rand() * .7, p: rand() * 6, m: q }); }
  return { g, at, place, m, boxes, pads, ramps, balls, props, ballX: (b, t) => b.a * Math.sin(t * b.w + b.p), dispose() { g.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.geometry && !Object.values(G).includes(o.geometry)) o.geometry.dispose(); }); rt.dispose(); } };
}
