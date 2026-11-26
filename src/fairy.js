/* fairy.js — die Fee als echtes, prozedural modelliertes 3D-Maskottchen.
   Kein Modell-Download: Kopf, Gesicht, Haare, Blätterkleid, Flügel und Gelenke entstehen im Code,
   damit jede Regung (Blinzeln, Blick, Lächeln, Reden, Zaubern) direkt steuerbar ist.
   API: await createFairy(canvas, { w, h, pixelRatio, lite }) → { update(dt, t, S), tip(), quality(pr), pixelRatio() }
   S = { pose, aim:[dx,dy], look:[x,y], talk, smile, surprise, wink, happy, vx, vy, mirror, mirrorS, yaw, spin, brush }
   Rahmen: Kamera und Canvas sind so gewählt, dass Flügel und Zauberstab in jeder Pose ins Bild passen. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const V3 = THREE.Vector3, C = (h) => new THREE.Color(h), M4 = THREE.Matrix4;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const gauss = (d2, s) => Math.exp(-d2 / (2 * s * s));
const pause = () => new Promise((r) => setTimeout(r, 0)); // gibt den Hauptthread frei: Laden darf nie ruckeln
const rng = ((s) => () => ((s = Math.imul(s ^ (s >>> 15), 1 | s) + 0x6D2B79F5 | 0), ((s ^ (s >>> 13)) >>> 0) / 4294967296))(1337);

const paint = (g, hex) => { const c = C(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const clean = (g) => { if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); if (!g.attributes.normal) g.computeVertexNormals(); return g; };
const at = (g, { p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0] } = {}) => g.applyMatrix4(new M4().compose(new V3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new V3(...s)));
const merge = (list) => mergeGeometries(list.map(clean));

export async function createFairy(canvas, { w = 560, h = 616, pixelRatio = 1.5, lite = false } = {}) {
  const Q = lite ? 0.62 : 1;                            // Geometrie-Detail

  /* Röhre mit variablem Radius: Arme, Beine, Haarsträhnen, Wimpern, Pinsel */
  const tube = (pts, rFn, { seg = 28, rad = 12, color = null } = {}) => {
    seg = Math.max(4, Math.round(seg * Q)); rad = Math.max(5, Math.round(rad * Q));
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p)), false, 'catmullrom', 0.5);
    const fr = curve.computeFrenetFrames(seg, false), P = new V3(), pos = [], idx = [], col = [], c = color ? C(color) : null;
    for (let i = 0; i <= seg; i++) { const t = i / seg; curve.getPointAt(t, P); const r = Math.max(0.0008, rFn(t)), N = fr.normals[i], B = fr.binormals[i];
      for (let j = 0; j < rad; j++) { const a = j / rad * Math.PI * 2, ca = Math.cos(a) * r, sa = Math.sin(a) * r; pos.push(P.x + N.x * ca + B.x * sa, P.y + N.y * ca + B.y * sa, P.z + N.z * ca + B.z * sa); if (c) { const k = 0.82 + 0.26 * t; col.push(c.r * k, c.g * k, c.b * k); } } }
    for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * rad + j, b = i * rad + (j + 1) % rad, d = a + rad, e = b + rad; idx.push(a, b, d, b, e, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (c) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const strand = (r) => (t) => r * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.75);
  const sphere = (r, a = 18, b = 14) => new THREE.SphereGeometry(r, Math.max(8, Math.round(a * Q)), Math.max(6, Math.round(b * Q)));
  /* Blatt: Kleid, Kragen, Ärmel, Haarschmuck */
  const leaf = (len, wid, cBase, cTip, curl = 0.35) => {
    const g = new THREE.PlaneGeometry(1, 1, lite ? 4 : 8, lite ? 8 : 16), p = g.attributes.position, col = [], a = C(cBase), b = C(cTip), m = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = 0.5 - p.getY(i), wd = wid * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.72)), 0.8) + 0.002; p.setXYZ(i, u * wd, -v * len, curl * len * v * v + Math.abs(u) * wd * 0.32 - Math.abs(u) * 0.01); m.copy(a).lerp(b, Math.pow(v, 1.15)); const vein = 1 - 0.14 * gauss(u * u, 0.06); col.push(m.r * vein, m.g * vein, m.b * vein); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
  };
  const canvasTex = (W, H, draw) => { const c = document.createElement('canvas'); c.width = W; c.height = H; draw(c.getContext('2d'), W, H); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  let pr = pixelRatio; renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
  renderer.toneMapping = THREE.LinearToneMapping; renderer.toneMappingExposure = 0.92; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer), 0.04).texture;
  await pause();
  const VIS = 4.5, CAMZ = 10.6, FOV = 2 * Math.atan(VIS / 2 / CAMZ) * 180 / Math.PI;
  const camera = new THREE.PerspectiveCamera(FOV, w / h, 0.1, 50); camera.position.set(0, 0.5, CAMZ); camera.lookAt(0, 0.5, 0);
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0xa8b888, 0.9));
  const key = new THREE.DirectionalLight(0xfff0dc, 1.75); key.position.set(2.2, 4, 6); scene.add(key);
  const rimG = new THREE.DirectionalLight(0xbaf58a, 1.5); rimG.position.set(-5, 2, -4); scene.add(rimG);
  const rimW = new THREE.DirectionalLight(0xfff3c8, 1); rimW.position.set(5, 3, -3); scene.add(rimW);
  const wandLight = new THREE.PointLight(0xffe28a, 0, 3.5, 1.8); scene.add(wandLight);

  /* ── Materialien ── */
  const SKIN = '#FFCDA8';
  const phys = (o) => (lite ? new THREE.MeshStandardMaterial(Object.fromEntries(Object.entries(o).filter(([k]) => !/sheen|clearcoat/.test(k)))) : new THREE.MeshPhysicalMaterial(o));
  const skinV = phys({ vertexColors: true, roughness: 0.56, sheen: 0.22, sheenRoughness: 0.6, sheenColor: C('#FF9C86'), clearcoat: 0.06, clearcoatRoughness: 0.6, envMapIntensity: 0.42 });
  const lidMat = new THREE.MeshStandardMaterial({ color: '#EDB392', roughness: 0.58, envMapIntensity: 0.4 });
  const hairMat = phys({ vertexColors: true, roughness: 0.4, sheen: 0.25, sheenRoughness: 0.4, sheenColor: C('#FFB070'), clearcoat: 0.28, clearcoatRoughness: 0.4, envMapIntensity: 0.55 });
  const uBend = { value: new V3() }, uT = { value: 0 }, uLift = { value: 0 };
  const hairSway = hairMat.clone();
  hairSway.onBeforeCompile = (s) => { s.uniforms.uBend = uBend; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uBend;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fd = length(position); transformed += uBend * fd * fd;'); };
  hairSway.customProgramCacheKey = () => 'hairSway';
  const leafMat = phys({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.46, sheen: 0.15, sheenRoughness: 0.5, sheenColor: C('#D2F59A'), clearcoat: 0.22, clearcoatRoughness: 0.4, envMapIntensity: 0.4 });
  /* Rock: alle Blätter in einem Mesh, das Wehen läuft im Shader */
  const skirtMat = leafMat.clone();
  skirtMat.onBeforeCompile = (s) => { s.uniforms.uT = uT; s.uniforms.uLift = uLift; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPh; attribute float aW; uniform float uT; uniform float uLift;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec2 fo = normalize(position.xz + vec2(.0001)); float fw = aW * aW; transformed.xz += fo * (sin(uT * 3.4 + aPh) * .035 + uLift * .24) * fw; transformed.y += uLift * .14 * fw;'); };
  skirtMat.customProgramCacheKey = () => 'skirtFlutter';
  const dressMat = phys({ color: '#3A9226', roughness: 0.5, sheen: 0.2, sheenRoughness: 0.5, sheenColor: C('#C8F58A'), clearcoat: 0.12, envMapIntensity: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2A1A12', roughness: 0.5 });
  const basicV = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, envMapIntensity: 0.5 });

  /* ── Skelett ── */
  const root = new THREE.Group(), body = new THREE.Group(), neck = new THREE.Group(), head = new THREE.Group(); scene.add(root); root.add(body);
  neck.position.y = 0.6; body.add(neck); head.position.y = 0.58; head.scale.setScalar(0.88); neck.add(head);
  const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const add = (parent, geo, mat) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; parent.add(m); return m; };

  /* ── Kopf ── */
  const headGeo = new THREE.SphereGeometry(0.62, lite ? 40 : 64, lite ? 28 : 46); headGeo.rotateY(-Math.PI / 2);
  { const p = headGeo.attributes.position, col = [], base = C(SKIN), blush = C('#F58F88'), lip = C('#E8836F'), m = new THREE.Color();
    for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const nx = x / 0.62, ny = y / 0.62, nz = z / 0.62;
      if (ny < 0) { const k = Math.pow(-ny, 1.65); x *= 1 - 0.3 * k; z *= 1 - 0.18 * k; y *= 1.1; } else y *= 0.98;
      if (nz < 0) z *= 1.08;
      const cheek = (s) => gauss((nx - s * 0.56) ** 2 + (ny + 0.34) ** 2 + (nz - 0.66) ** 2, 0.2), socket = (s) => gauss((nx - s * 0.38) ** 2 + (ny - 0.05) ** 2 + (nz - 0.82) ** 2, 0.17);
      const out = 1 + 0.035 * (cheek(1) + cheek(-1)) - 0.045 * (socket(1) + socket(-1)); p.setXYZ(i, x * out, y * out, z * out);
      m.copy(base).lerp(blush, clamp(0.62 * (gauss((nx - 0.58) ** 2 + (ny + 0.3) ** 2 + (nz - 0.66) ** 2, 0.15) + gauss((nx + 0.58) ** 2 + (ny + 0.3) ** 2 + (nz - 0.66) ** 2, 0.15)))); m.lerp(lip, 0.25 * gauss(nx * nx + (ny + 0.2) ** 2 + (nz - 0.96) ** 2, 0.09)); col.push(m.r, m.g, m.b); }
    headGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); headGeo.computeVertexNormals(); }
  const headParts = [headGeo, paint(at(sphere(0.04, 12, 10), { p: [0, -0.17, 0.585], s: [1.15, 0.85, 1.1] }), SKIN)];
  for (const s of [-1, 1]) headParts.push(paint(tube([[s * 0.585, 0.02, -0.02], [s * 0.73, 0.14, -0.07], [s * 0.93, 0.36, -0.16]], (t) => 0.078 * (1 - t) ** 0.8 + 0.002, { seg: 18, rad: 10 }), SKIN));
  add(head, merge(headParts), skinV);
  const freck = []; for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const x = s * (0.22 + rng() * 0.17), y = -0.215 + rng() * 0.07, g = new THREE.CircleGeometry(0.0065, 7), o = new THREE.Object3D(); o.position.set(x, y, Math.sqrt(Math.max(0, 0.3 - x * x - y * y * 0.5)) + 0.022); o.lookAt(x * 2, y * 2, 4); o.updateMatrix(); freck.push(g.applyMatrix4(o.matrix)); }
  add(head, merge(freck), new THREE.MeshBasicMaterial({ color: '#CC8558', transparent: true, opacity: 0.6, depthWrite: false }));
  await pause();

  /* ── Augen: Iris in Logo-Grün, Lider mit Wimpern, Lichtpunkte ── */
  const irisTex = canvasTex(512, 256, (g, W, H) => { g.fillStyle = '#FBFAF6'; g.fillRect(0, 0, W, H); const cx = W * 0.25, cy = H / 2, R = 66; const sh = g.createLinearGradient(0, cy - 90, 0, cy - 12); sh.addColorStop(0, 'rgba(120,90,80,.3)'); sh.addColorStop(1, 'rgba(120,90,80,0)'); g.fillStyle = sh; g.fillRect(0, 0, W, cy);
    const ir = g.createRadialGradient(cx, cy + 6, 6, cx, cy, R); ir.addColorStop(0, '#E9D65A'); ir.addColorStop(0.26, '#9CCB3A'); ir.addColorStop(0.58, '#46992A'); ir.addColorStop(0.86, '#1F5C17'); ir.addColorStop(1, '#0E2F0B'); g.fillStyle = ir; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    g.globalAlpha = 0.35; for (let i = 0; i < 90; i++) { const a = i / 90 * 6.283; g.strokeStyle = i % 2 ? '#DDF58A' : '#0E3A0C'; g.lineWidth = 1; g.beginPath(); g.moveTo(cx + Math.cos(a) * 22, cy + Math.sin(a) * 22); g.lineTo(cx + Math.cos(a) * (R - 6), cy + Math.sin(a) * (R - 6)); g.stroke(); } g.globalAlpha = 1; g.fillStyle = '#071207'; g.beginPath(); g.arc(cx, cy, 25, 0, 7); g.fill(); });
  const eyeMat = new THREE.MeshPhysicalMaterial({ map: irisTex, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.2 });
  const glints = []; const R = 0.164, scl = [1, 1.14, 0.8];
  const browMat = new THREE.MeshStandardMaterial({ color: '#6F3417', roughness: 0.6 });
  const eyes = [-1, 1].map((s) => {
    const g = joint(head, s * 0.262, 0.02, 0.418); g.rotation.y = s * 0.17; g.scale.setScalar(1.14);
    const ball = add(g, sphere(R, 36, 26), eyeMat); ball.scale.set(...scl);
    const up = joint(g, 0, 0, 0), lo = joint(g, 0, 0, 0);
    const upM = add(up, new THREE.SphereGeometry(R * 1.055, lite ? 24 : 36, lite ? 10 : 16, 0, Math.PI * 2, 0, Math.PI / 2), lidMat); upM.scale.set(...scl);
    const loM = add(lo, new THREE.SphereGeometry(R * 1.045, lite ? 24 : 36, lite ? 8 : 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lidMat); loM.scale.set(...scl);
    const lash = [], LR = R * 1.085; for (let i = 0; i <= 12; i++) { const a = (i / 12 - 0.5) * 2.75; lash.push([Math.sin(a) * LR, 0.002, Math.cos(a) * LR * 0.82]); }
    const lashG = [tube(lash, (t) => { const o = s > 0 ? t : 1 - t; return 0.0075 + 0.014 * o * o; }, { seg: 34, rad: 8 })];
    for (let i = 0; i < 3; i++) { const a = s * (1.08 + i * 0.16), bx = Math.sin(a) * LR, bz = Math.cos(a) * LR * 0.82; lashG.push(tube([[bx, 0, bz], [bx * 1.16, 0.03, bz * 1.12], [bx * 1.3, 0.085 - i * 0.012, bz * 1.1]], (t) => 0.0075 * (1 - t) + 0.0006, { seg: 8, rad: 5 })); }
    add(up, merge(lashG), dark);
    const brow = joint(head, s * 0.27, 0.3, 0.52);
    add(brow, tube([[-s * 0.115, -0.018, 0.012], [0, 0.022, 0.006], [s * 0.125, -0.006, -0.05]], (t) => 0.021 * Math.sin(Math.PI * Math.pow(t, 0.7)) + 0.002, { seg: 18, rad: 8 }), browMat);
    // Lichtpunkte fest am Kopf, sie drehen nicht mit dem Augapfel
    const gx = s * 0.262, gy = 0.02, gz = 0.418; glints.push(at(sphere(0.031 * 1.14, 10, 8), { p: [gx - 0.052 * 1.14, gy + 0.066 * 1.14, gz + 0.122 * 1.14] }), at(sphere(0.014 * 1.14, 8, 6), { p: [gx + 0.05 * 1.14, gy - 0.05 * 1.14, gz + 0.128 * 1.14] }));
    return { ball, up, lo, brow, s };
  });
  add(head, merge(glints), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
  await pause();

  /* ── Mund: Lächeln · offen mit Zähnen und Zunge (ein Mesh) ── */
  const mouth = joint(head, 0, -0.325, 0.002), zf = (x, y = 0) => 0.532 - 1.28 * x * x - 0.5 * y * y;
  const smile = add(mouth, tube([-0.122, -0.066, 0, 0.066, 0.122].map((x, i) => [x, [0.03, -0.012, -0.03, -0.012, 0.03][i], zf(x)]), (t) => 0.0125 * Math.pow(Math.sin(Math.PI * t), 0.32) + 0.002, { seg: 26, rad: 8 }), new THREE.MeshStandardMaterial({ color: '#8E2C2C', roughness: 0.5 }));
  const flat = (shape, zOff, hex) => { const g = new THREE.ShapeGeometry(shape, 18), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, zf(p.getX(i), p.getY(i)) + zOff); g.computeVertexNormals(); return paint(g, hex); };
  const sOut = new THREE.Shape(); sOut.moveTo(-0.112, 0.022); sOut.quadraticCurveTo(0, -0.008, 0.112, 0.022); sOut.bezierCurveTo(0.098, -0.085, 0.052, -0.135, 0, -0.135); sOut.bezierCurveTo(-0.052, -0.135, -0.098, -0.085, -0.112, 0.022);
  const sTeeth = new THREE.Shape(); sTeeth.moveTo(-0.09, 0.012); sTeeth.quadraticCurveTo(0, -0.012, 0.09, 0.012); sTeeth.quadraticCurveTo(0.075, -0.034, 0, -0.04); sTeeth.quadraticCurveTo(-0.075, -0.034, -0.09, 0.012);
  const sTongue = new THREE.Shape(); sTongue.absellipse(0, -0.098, 0.058, 0.033, 0, Math.PI * 2);
  const lipRing = paint(tube([[-0.114, 0.024], [-0.05, 0.006], [0, 0.002], [0.05, 0.006], [0.114, 0.024]].map(([x, y]) => [x, y, zf(x, y) + 0.004]), (t) => 0.008 * Math.pow(Math.sin(Math.PI * t), 0.3) + 0.001, { seg: 20, rad: 6 }), '#C8574F');
  const openG = joint(mouth, 0, 0, 0); add(openG, merge([flat(sOut, 0.0035, '#5D1419'), flat(sTeeth, 0.006, '#FFFDF7'), flat(sTongue, 0.006, '#E86B72'), lipRing]), basicV);
  await pause();

  /* ── Haare ── */
  const HAIR = ['#B7561F', '#C8642A', '#A44A1A', '#D57A36', '#8F3F15'], pick = () => HAIR[(rng() * HAIR.length) | 0];
  const capGeo = new THREE.SphereGeometry(0.668, lite ? 36 : 56, lite ? 22 : 36, 0, Math.PI * 2, 0, Math.PI * 0.6); capGeo.rotateX(-0.74);
  { const p = capGeo.attributes.position, col = [], c = C(HAIR[0]); for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); if (z < 0) p.setZ(i, z * 1.1); if (y < 0) p.setY(i, y * 1.05); const sh = 0.9 + 0.22 * Math.sin(Math.atan2(p.getX(i), z) * 34) * 0.5; col.push(c.r * sh, c.g * sh, c.b * sh); } capGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); capGeo.computeVertexNormals(); }
  const locks = [capGeo];
  for (let i = 0; i < 12; i++) { const k = i / 11, x0 = -0.42 + k * 0.78, sw = 0.3 - k * 0.1; locks.push(tube([[x0 * 0.46 + 0.1, 0.67, 0.16], [x0 * 0.82 + sw * 0.2, 0.6, 0.45], [x0 * 1.04 - sw * 0.42, 0.42, 0.565], [x0 * 1.12 - sw * 0.95, 0.24, 0.52 - Math.abs(x0) * 0.1]], strand(0.078 - Math.abs(k - 0.5) * 0.03), { seg: 22, rad: 9, color: pick() })); }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const o = i * 0.04; locks.push(tube([[s * (0.44 + o), 0.5, 0.26 - o], [s * (0.625 + o), 0.16, 0.26 - o], [s * (0.64 + o * 0.4), -0.2, 0.26 - o], [s * (0.525 + o * 0.5), -0.5 - o, 0.3 - o]], strand(0.066), { seg: 24, rad: 9, color: pick() })); }
  for (let i = 0; i < 10; i++) { const a = (i / 9 - 0.5) * 2.4; locks.push(tube([[Math.sin(a) * 0.48, 0.4, Math.cos(a) * -0.5], [Math.sin(a) * 0.68, 0.02, Math.cos(a) * -0.64], [Math.sin(a) * 0.58, -0.34, Math.cos(a) * -0.52]], strand(0.105), { seg: 18, rad: 9, color: pick() })); }
  add(head, merge(locks), hairMat);
  await pause();
  const pony = joint(head, 0, 0.62, -0.42), ponyG = [];
  for (let i = 0; i < (lite ? 11 : 17); i++) { const a = rng() * 6.28, r = rng() * 0.11, ox = Math.cos(a) * r, oz = Math.sin(a) * r, L = 0.84 + rng() * 0.34; ponyG.push(tube([[ox * 0.4, 0, oz * 0.4], [ox * 1.4, 0.26, oz - 0.14], [ox * 2.2, 0.26, oz - 0.42], [ox * 2.2, -0.08 * L, oz * 1.1 - 0.56], [ox * 1.4, -0.66 * L, oz * 0.8 - 0.46], [ox * 0.5 + 0.03 * Math.cos(a * 3), -1.02 * L, oz * 0.3 - 0.3]], strand(0.075 + rng() * 0.03), { seg: 34, rad: 8, color: pick() })); }
  add(pony, merge(ponyG), hairSway);
  const deco = [paint(at(new THREE.TorusGeometry(0.105, 0.04, 10, 24), { p: [0, 0.015, 0], r: [1.25, 0, 0] }), '#46992A')];
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28, l = leaf(0.34, 0.11, '#2F7A1E', '#8ECB3F', 0.3), o = new THREE.Object3D(); o.position.set(Math.cos(a) * 0.1, 0.02, Math.sin(a) * 0.1); o.rotation.set(0, -a + Math.PI / 2, 0); o.rotateX(-0.95 - (i % 2) * 0.3); o.updateMatrix(); deco.push(l.applyMatrix4(o.matrix)); }
  add(pony, merge(deco), leafMat);
  const bloomP = []; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; bloomP.push(paint(at(sphere(0.052, 10, 8), { p: [Math.cos(a) * 0.055, Math.sin(a) * 0.055, 0], s: [1, 1, 0.45] }), i % 2 ? '#FB6B58' : '#FF8D79')); } bloomP.push(paint(at(sphere(0.03, 10, 8), { p: [0, 0, 0.016] }), '#FBD21B'));
  const blossom = add(head, merge(bloomP), basicV); blossom.position.set(0.36, 0.56, 0.3); blossom.rotation.set(-0.6, 0.45, -0.3);
  await pause();

  /* ── Körper & Blätterkleid (Logo-Grün) ── */
  const torso = new THREE.LatheGeometry([[0.002, -0.07], [0.19, -0.07], [0.178, 0.04], [0.196, 0.2], [0.232, 0.4], [0.222, 0.54], [0.12, 0.63], [0.002, 0.65]].map(([x, y]) => new THREE.Vector2(x, y)), lite ? 22 : 36);
  add(body, torso, dressMat);
  add(body, paint(tube([[0, 0.56, 0], [0, 0.72, 0.01]], () => 0.088, { seg: 6, rad: 14 }), SKIN), skinV);
  const coll = [paint(at(new THREE.TorusGeometry(0.183, 0.024, 8, 32), { p: [0, -0.045, 0], r: [Math.PI / 2, 0, 0] }), '#FBD21B')];
  for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283, l = leaf(0.2, 0.078, '#46992A', '#A9D27A', 0.42), o = new THREE.Object3D(); o.position.set(Math.sin(a) * 0.125, 0.63, Math.cos(a) * 0.125); o.rotation.y = a; o.rotateX(-1.08); o.updateMatrix(); coll.push(l.applyMatrix4(o.matrix)); }
  add(body, merge(coll), leafMat);
  /* Rock: drei Lagen Blätter plus kleine Farbkleckse aus dem Logo auf den Spitzen */
  const skirtG = [], dabCols = ['#3B9AD5', '#FBD21B', '#FB6B58', '#9B7AA6'];
  const addSkirt = (g, phase, wMax) => { const n = g.attributes.position.count, ph = new Float32Array(n).fill(phase), wA = new Float32Array(n), p = g.attributes.position; for (let i = 0; i < n; i++) wA[i] = clamp((-0.03 - p.getY(i)) / wMax); g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1)); g.setAttribute('aW', new THREE.BufferAttribute(wA, 1)); skirtG.push(clean(g)); };
  let dabN = 0;
  [[15, 0.74, 0.5, 0.17, '#17590F', '#46992A', 0.42, 0.55], [12, 0.58, 0.42, 0.2, '#1F6A17', '#5CAA2E', 0.6, 0.42], [10, 0.38, 0.3, 0.215, '#2F8421', '#8ECB3F', 0.86, 0.3]].forEach(([n, len, wide, r, c1, c2, tilt, curl], ly) => { for (let i = 0; i < n; i++) { const a = (i + ly * 0.5) / n * 6.283, l = leaf(len, wide * 0.42, c1, c2, curl), o = new THREE.Object3D(); o.position.set(Math.sin(a) * r, -0.03, Math.cos(a) * r); o.rotation.y = a; o.rotateX(-tilt); o.updateMatrix(); addSkirt(l.applyMatrix4(o.matrix), a * 3 + ly, 0.82);
    if (ly === 0 && i % 3 === 0 && dabN < 5) { const d = paint(sphere(0.026 + (dabN % 3) * 0.008, 8, 6), dabCols[dabN % 4]); at(d, { p: [(dabN % 2 ? 1 : -1) * 0.03, -0.34 - (dabN % 3) * 0.08, 0.06], s: [1, 1, 0.35] }); addSkirt(d.applyMatrix4(o.matrix), a * 3 + ly, 0.82); dabN++; } } });
  add(body, mergeGeometries(skirtG), skirtMat);
  await pause();

  /* ── Arme ── */
  const limb = (side) => { const sh = joint(body, side * 0.235, 0.5, 0);
    add(sh, merge([paint(sphere(0.088), SKIN), paint(tube([[0, 0, 0], [side * 0.008, -0.2, 0], [0, -0.42, 0]], (t) => 0.09 - 0.0215 * t, { seg: 10, rad: 16 }), SKIN)]), skinV);
    const el = joint(sh, 0, -0.42, 0); add(el, merge([paint(sphere(0.0655, 14, 12), SKIN), paint(tube([[0, 0, 0], [0, -0.2, 0.006], [0, -0.38, 0]], (t) => 0.068 - 0.02 * t, { seg: 10, rad: 16 }), SKIN)]), skinV);
    const ha = joint(el, 0, -0.38, 0), hp = [paint(at(sphere(0.062, 14, 12), { p: [0, -0.035, 0], s: [0.95, 1.1, 0.72] }), SKIN)];
    for (let i = 0; i < 4; i++) { const x = -0.036 + i * 0.024; hp.push(paint(tube([[x, -0.07, 0], [x * 1.1, -0.115, 0.008], [x * 1.1, -0.155 + Math.abs(i - 1.5) * 0.012, 0.022]], (t) => 0.0145 - 0.004 * t, { seg: 6, rad: 7 }), SKIN)); }
    hp.push(paint(tube([[side * -0.05, -0.03, 0.01], [side * -0.085, -0.075, 0.03], [side * -0.09, -0.105, 0.045]], (t) => 0.016 - 0.004 * t, { seg: 6, rad: 7 }), SKIN)); add(ha, merge(hp), skinV);
    const sl = []; for (let i = 0; i < 5; i++) { const an = i / 5 * 6.283, l = leaf(0.24, 0.1, '#1F6A17', '#6DB22B', 0.5), o = new THREE.Object3D(); o.position.set(Math.sin(an) * 0.05, 0.05, Math.cos(an) * 0.05); o.rotation.y = an; o.rotateX(-0.7); o.updateMatrix(); sl.push(l.applyMatrix4(o.matrix)); } add(sh, merge(sl), leafMat);
    return { sh, el, ha }; };
  const armR = limb(-1), armL = limb(1);

  /* ── Zauberpinsel aus dem Logo ── */
  const wand = joint(armR.ha, 0, -0.07, 0.02); wand.rotation.x = 0.1;
  add(wand, merge([paint(tube([[0, 0.06, 0], [0, -0.22, 0], [0, -0.44, 0]], (t) => 0.036 - 0.012 * t, { seg: 10, rad: 12 }), '#C78A4B'), paint(at(new THREE.CylinderGeometry(0.03, 0.038, 0.12, 14), { p: [0, -0.48, 0] }), '#E8DFC8')]), basicV);
  const brushMat = new THREE.MeshStandardMaterial({ color: '#FB6B58', roughness: 0.3 });
  add(wand, tube([[0, -0.52, 0], [0, -0.61, 0], [0, -0.78, 0]], (t) => 0.056 * Math.pow(Math.sin(Math.PI * Math.pow(t * 0.86 + 0.14, 0.8)), 0.7) + 0.001, { seg: 14, rad: 12 }), brushMat);
  const tipO = joint(wand, 0, -0.8, 0);
  const starTex = canvasTex(128, 128, (g, W) => { const c = W / 2, gr = g.createRadialGradient(c, c, 0, c, c, c); gr.addColorStop(0, 'rgba(255,250,215,1)'); gr.addColorStop(0.16, 'rgba(255,226,120,.8)'); gr.addColorStop(0.5, 'rgba(251,210,27,.14)'); gr.addColorStop(1, 'rgba(251,210,27,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, W); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(c, 9); g.quadraticCurveTo(c, c, W - 9, c); g.quadraticCurveTo(c, c, c, W - 9); g.quadraticCurveTo(c, c, 9, c); g.quadraticCurveTo(c, c, c, 9); g.fill(); });
  const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); star.frustumCulled = false; tipO.add(star);

  /* ── Beine ── */
  const legs = [-1, 1].map((side) => { const hip = joint(body, side * 0.112, -0.08, 0); add(hip, paint(tube([[0, 0, 0], [0, -0.26, 0.006], [0, -0.5, 0]], (t) => 0.093 - 0.03 * t, { seg: 10, rad: 14 }), SKIN), skinV);
    const kn = joint(hip, 0, -0.5, 0); add(kn, merge([paint(sphere(0.06, 14, 12), SKIN), paint(tube([[0, 0, 0], [0, -0.14, -0.012], [0, -0.3, -0.004], [0, -0.48, 0]], (t) => 0.063 + 0.008 * Math.sin(t * 3.14) - 0.026 * t, { seg: 12, rad: 14 }), SKIN)]), skinV);
    const ft = joint(kn, 0, -0.48, 0); add(ft, merge([paint(tube([[0, 0.05, -0.012], [0, -0.03, 0.005], [0, -0.058, 0.1], [0, -0.04, 0.27], [0, 0.03, 0.335]], (t) => 0.056 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.55)), 0.65) + 0.004, { seg: 18, rad: 12 }), '#2F8020'), paint(at(new THREE.TorusGeometry(0.038, 0.011, 6, 16), { p: [0, 0.05, 0], r: [Math.PI / 2, 0, 0] }), '#FBD21B')]), basicV);
    return { hip, kn, ft }; });
  await pause();

  /* ── Flügel: durchscheinend, irisierend, mit Adern ── */
  const wingTex = (lower) => canvasTex(lite ? 256 : 512, lite ? 256 : 512, (g, W) => { const P = (x, y) => [x * W, (1 - y) * W], lw = W / 512;
    const path = () => { g.beginPath(); if (!lower) { g.moveTo(...P(0.02, 0.03)); g.bezierCurveTo(...P(0.03, 0.55), ...P(0.42, 1.0), ...P(0.86, 0.97)); g.bezierCurveTo(...P(1.0, 0.66), ...P(0.72, 0.2), ...P(0.02, 0.03)); } else { g.moveTo(...P(0.02, 0.9)); g.bezierCurveTo(...P(0.36, 1.0), ...P(0.86, 0.72), ...P(0.97, 0.32)); g.bezierCurveTo(...P(0.74, 0.1), ...P(0.26, 0.3), ...P(0.02, 0.9)); } g.closePath(); };
    path(); g.save(); g.clip(); const gr = g.createRadialGradient(...P(0.03, lower ? 0.9 : 0.04), 12 * lw, ...P(0.03, lower ? 0.9 : 0.04), W * 1.05); gr.addColorStop(0, 'rgba(70,153,42,.8)'); gr.addColorStop(0.4, 'rgba(160,226,110,.52)'); gr.addColorStop(0.78, 'rgba(226,250,190,.44)'); gr.addColorStop(1, 'rgba(255,250,200,.7)'); g.fillStyle = gr; g.fillRect(0, 0, W, W);
    g.strokeStyle = 'rgba(255,255,240,.85)'; g.lineCap = 'round'; const base = lower ? [0.02, 0.9] : [0.02, 0.03], tips = lower ? [[0.97, 0.32], [0.8, 0.62], [0.5, 0.86], [0.72, 0.22], [0.42, 0.33]] : [[0.86, 0.97], [0.5, 0.92], [0.22, 0.68], [0.96, 0.72], [0.76, 0.4]];
    tips.forEach(([x, y], i) => { g.lineWidth = (i === 0 ? 5 : 3) * lw; g.beginPath(); g.moveTo(...P(...base)); g.quadraticCurveTo(...P((base[0] + x) / 2 + (lower ? 0.04 : -0.05), (base[1] + y) / 2 + 0.05), ...P(x, y)); g.stroke(); const mx = base[0] + (x - base[0]) * 0.62, my = base[1] + (y - base[1]) * 0.62; g.lineWidth = 1.6 * lw; [0.1, -0.1].forEach((d) => { g.beginPath(); g.moveTo(...P(mx, my)); g.lineTo(...P(mx + (x - mx) * 0.72 + d, my + (y - my) * 0.72 - d)); g.stroke(); }); });
    g.restore(); path(); g.lineWidth = 8 * lw; g.strokeStyle = 'rgba(255,255,235,.95)'; g.stroke(); });
  const wingMat = (tex) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { map: { value: tex }, uT },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform sampler2D map; uniform float uT; varying vec2 vUv; varying vec3 vN; varying vec3 vV; vec3 pal(float t){ return .5+.5*cos(6.283*(t+vec3(.0,.33,.62))); } void main(){ vec4 c=texture2D(map,vUv); if(c.a<.01) discard; float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),1.6); vec3 ir=pal(vUv.x*1.1+vUv.y*.9+f*1.4+uT*.12); vec3 col=mix(c.rgb,c.rgb*.72+ir*.5,.34+f*.42); gl_FragColor=vec4(col,clamp(c.a*(.8+f*.55),0.,1.));\n#include <colorspace_fragment>\n }' });
  const matU = wingMat(wingTex(false)), matL = wingMat(wingTex(true));
  const wingAnchor = joint(body, 0, 0.4, -0.2), wings = [];
  const wingGeo = (L, W2, lower) => { const g = new THREE.PlaneGeometry(L, W2, lite ? 10 : 16, lite ? 10 : 16); g.translate(L / 2, lower ? -W2 * 0.86 : W2 / 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / L; p.setZ(i, -0.2 * x * x + 0.05 * Math.sin(x * 6) * x); } g.computeVertexNormals(); return g; };
  const gU = wingGeo(1.42, 1.62, false), gL = wingGeo(1.04, 1.0, true);
  for (const s of [-1, 1]) { const piv = joint(wingAnchor, s * 0.05, 0, 0); piv.scale.x = s; const u = add(piv, gU, matU); u.renderOrder = -2; const l = add(piv, gL, matL); l.renderOrder = -2; wings.push({ u, l, s }); }

  renderer.compileAsync && (await renderer.compileAsync(scene, camera).catch(() => {}));
  await pause();

  /* ── Zustand & Posen ── */
  const J = { sx: 0, sz: 0, sy: 0, hx: 0, hy: 0, hz: 0, aRx: 0, aRz: 0, eR: 0, aLx: 0, aLz: 0, eL: 0, wL: 0, lRx: 0, kR: 0, lLx: 0, kL: 0, fR: 0, fL: 0 };
  const T = { ...J }, face = { blink: 0, browY: 0, browZ: 0, mouth: 0, ex: 0, ey: 0 };
  let nextBlink = 2, blinkT = -1, flap = 0, lastVx = 0, lastVy = 0, bx = 0, by = 0, lift = 0;
  const tipV = new V3(), tipN = new V3(), bristle = C('#FB6B58'), bristleT = C('#FB6B58'), glowC = C('#FFF2B8');

  function setPose(S, t) {
    Object.assign(T, { sx: 0.07, sz: 0, sy: 0, hx: 0, hy: 0, hz: Math.sin(t * 0.9) * 0.05, aRx: -0.48, aRz: -0.32, eR: -0.9, aLx: -0.15, aLz: 0.52, eL: -0.55, wL: 0, lRx: 0.06, kR: 0.22, lLx: 0.34, kL: 0.62, fR: 0.35, fL: 0.5 });
    T.lRx += Math.sin(t * 1.6) * 0.06; T.lLx += Math.sin(t * 1.6 + 1) * 0.07; T.aLz += Math.sin(t * 1.5) * 0.05;
    if (S.pose === 'wave') { T.aLz = 2.5; T.aLx = -0.1; T.eL = -0.45 + Math.sin(t * 12) * 0.36; T.wL = Math.sin(t * 12) * 0.32; T.hz += -0.1; T.sz = 0.05; }
    if (S.pose === 'cast') { const [dx, dy] = S.aim; T.aRz = clamp(Math.atan2(dx * (S.mirror || 1), -dy), -2.7, 0.5) + Math.sin(t * 15) * 0.03; T.aRx = -0.3; T.eR = -0.2 + Math.sin(t * 9) * 0.05; T.sz = 0.05; }
    if (S.pose === 'cheer') { T.aLz = 2.6; T.eL = -0.25 + Math.sin(t * 8) * 0.2; T.aRz = -2.6; T.aRx = -0.1; T.eR = -0.25 + Math.sin(t * 8 + 1) * 0.2; T.lRx = -0.15; T.kR = 0.9; T.lLx = 0.7; T.kL = 1.4; }
    if (S.pose === 'point') { T.aLz = 1.55; T.aLx = -0.55; T.eL = -0.1; }
  }

  /* Haupt-Update */
  function update(dt, t, S) {
    setPose(S, t);
    const k = 1 - Math.exp(-dt * 10), m = S.mirror || 1, lx = clamp((S.look ? S.look[0] : 0) * m, -1, 1), ly = clamp(S.look ? S.look[1] : 0, -1, 1);
    T.hy += lx * 0.52 - root.rotation.y * m * 0.75; T.hx += ly * 0.3;
    for (const n in J) J[n] += (T[n] - J[n]) * k;

    const vx = S.vx || 0, vy = S.vy || 0, spd = Math.hypot(vx, vy), spinning = !!S.spin;
    root.rotation.z = clamp(-vx * 0.00062, -0.42, 0.42) + (S.spin || 0);
    root.rotation.x = clamp(0.1 + spd * 0.00038 + vy * 0.00018, -0.1, 0.6);
    root.rotation.y += (clamp((S.yaw ?? 0) + vx * 0.00028, -0.95, 0.95) - root.rotation.y) * (1 - Math.exp(-dt * 6));
    const us = spinning ? 0.8 : 1; root.scale.set((S.mirrorS ?? m) * us, us, us);
    root.position.y = Math.sin(t * 2.7) * 0.04;
    body.rotation.set(J.sx + Math.sin(t * 2.7 + 0.5) * 0.02, J.sy, J.sz); body.scale.y = 1 + Math.sin(t * 2.2) * 0.012;
    neck.rotation.set(J.hx * 0.35, J.hy * 0.35, J.hz * 0.4); head.rotation.set(J.hx * 0.65, J.hy * 0.65, J.hz * 0.6);
    armR.sh.rotation.set(J.aRx, 0, J.aRz); armR.el.rotation.x = J.eR; armL.sh.rotation.set(J.aLx, 0, J.aLz); armL.el.rotation.x = J.eL; armL.ha.rotation.z = J.wL;
    legs[0].hip.rotation.x = J.lRx; legs[0].kn.rotation.x = J.kR; legs[0].ft.rotation.x = J.fR; legs[1].hip.rotation.x = J.lLx; legs[1].kn.rotation.x = J.kL; legs[1].ft.rotation.x = J.fL;

    flap += dt * (15 + Math.min(26, spd * 0.05)); const fa = Math.sin(flap), fb = Math.sin(flap - 0.7);
    wings.forEach((w) => { w.u.rotation.y = 0.28 + fa * 0.42; w.l.rotation.y = 0.2 + fb * 0.48; w.u.rotation.z = 0.16 + fa * 0.03; w.l.rotation.z = -0.1; });
    uT.value = t; lift += (clamp(spd * 0.00042, 0, 1) - lift) * (1 - Math.exp(-dt * 7)); uLift.value = lift;
    const ax = (vx - lastVx) / Math.max(dt, 0.001), ay = (vy - lastVy) / Math.max(dt, 0.001); lastVx = vx; lastVy = vy;
    bx += ((-vx * 0.00022 - ax * 0.00002 + Math.sin(t * 2.3) * 0.016) * m - bx) * (1 - Math.exp(-dt * 5)); by += ((vy * 0.0001 - ay * 0.000012) - by) * (1 - Math.exp(-dt * 5));
    uBend.value.set(clamp(bx, -0.24, 0.24), clamp(by, -0.12, 0.12), Math.sin(t * 1.9) * 0.012 - 0.015);

    if (t > nextBlink && blinkT < 0) { blinkT = 0; nextBlink = t + 1.6 + Math.random() * 3.6; }
    if (blinkT >= 0) { blinkT += dt / 0.17; face.blink = Math.sin(Math.min(1, blinkT) * Math.PI); if (blinkT >= 1) { blinkT = -1; face.blink = 0; } }
    const happy = S.happy || 0, sur = S.surprise || 0;
    face.browY += ((sur * 0.052 + happy * 0.018 + Math.sin(t * 0.8) * 0.003) - face.browY) * k; face.browZ += ((sur * 0.1 + happy * 0.06) - face.browZ) * k;
    const talk = S.talk ? 0.34 + 0.46 * Math.abs(Math.sin(t * 13.5)) * (0.6 + 0.4 * Math.sin(t * 5.1)) : 0, open = Math.max(talk, happy * 0.82, sur * 0.45);
    face.mouth += (open - face.mouth) * (1 - Math.exp(-dt * 20)); openG.visible = face.mouth > 0.08; openG.scale.set(1 - sur * 0.3, Math.max(0.04, face.mouth), 1); smile.visible = !openG.visible;
    face.ex += ((lx * 0.42) - face.ex) * (1 - Math.exp(-dt * 16)); face.ey += ((ly * 0.3) - face.ey) * (1 - Math.exp(-dt * 16));
    eyes.forEach((e, i) => { e.ball.rotation.set(face.ey, face.ex, 0); const wn = S.wink && i === 0 ? 1 : 0, hb = happy > 0.7 ? 0.74 : 0, cl = Math.max(face.blink, wn);
      e.up.rotation.x = -0.72 - sur * 0.22 + cl * 1.22 + hb * 0.3 + face.ey * 0.3; e.lo.rotation.x = 1.02 - cl * 0.5 - hb * 0.62; e.brow.position.y = 0.3 + face.browY + cl * -0.012; e.brow.rotation.z = -e.s * face.browZ; });

    bristleT.set(S.brush || '#FB6B58'); bristle.lerp(bristleT, 1 - Math.exp(-dt * 7)); brushMat.color.copy(bristle);
    const casting = S.pose === 'cast', glow = casting ? 1 : 0.42; star.material.opacity = glow; star.scale.setScalar((casting ? 0.6 : 0.32) + Math.sin(t * 7) * 0.05); star.material.rotation = t * 1.6;
    tipO.getWorldPosition(tipV); wandLight.position.copy(tipV); wandLight.intensity = glow * 3; wandLight.color.copy(bristle).lerp(glowC, 0.5);
    renderer.render(scene, camera);
  }

  return {
    update,
    tip() { tipN.copy(tipV).project(camera); return [(tipN.x + 1) / 2 * w, (1 - tipN.y) / 2 * h]; },
    quality(q) { pr = q; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); },
    pixelRatio: () => pr,
    renderer,
  };
}
