/* ceramic.js — das morphbare Keramikstück (Tasse ▸ Vase ▸ Schale) für Journey und Mal-Station */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const NP = 48;

const profile = (r, h) => {
  const th = 0.065, bot = 0.14, pts = [], r0 = r(0);
  for (let i = 0; i < 4; i++) pts.push([0.002 + (r0 - 0.05) * (i / 3), 0]);
  for (let i = 0; i < 26; i++) { const t = 0.015 + 0.985 * (i / 25); pts.push([r(t), t * h]); }
  const r1 = r(1);
  for (let i = 1; i <= 4; i++) { const a = i / 5 * Math.PI; pts.push([r1 - th / 2 + Math.cos(a) * th / 2, h + Math.sin(a) * th * 0.6]); }
  for (let i = 0; i < 10; i++) { const t = 1 - (1 - bot / h) * ((i + 1) / 10); pts.push([Math.max(0.02, r(t) - th), t * h]); }
  const rb = Math.max(0.02, r(bot / h) - th);
  for (let i = 1; i <= 4; i++) pts.push([0.002 + (rb - 0.002) * (1 - i / 4), bot]);
  const out = new Float32Array(NP * 2);
  pts.forEach(([x, y], i) => { out[i * 2] = x; out[i * 2 + 1] = y - h / 2; });
  return { pts: out, h };
};
export const SHAPES = [
  profile((t) => 0.74 + 0.07 * Math.sin(Math.PI * t * 0.92) - 0.02 * t + 0.04 * sstep(0, 0.06, t) - 0.04, 1.86),
  profile((t) => 0.22 + 0.58 * Math.exp(-Math.pow((t - 0.34) / 0.27, 2)) + 0.14 * sstep(0.82, 1, t) + 0.08 * sstep(0, 0.1, t), 2.5),
  profile((t) => 0.5 + 0.82 * Math.pow(Math.sin(t * Math.PI / 2), 0.75), 0.82),
];

export function setupRenderer(canvas, { pixelRatio = 1.5 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.04; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xf6fbe8, 0x2a3a1c, 0.55));
  const key = new THREE.DirectionalLight(0xfff6e6, 1.7); key.position.set(4, 6, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xe6f7c8, 1); rim.position.set(-5, 2.5, -4); scene.add(rim);
  return { renderer, scene };
}

export function createCeramic(renderer, { texW = 1536, seg = 140, lite = false } = {}) {
  const SEG = seg;
  const TW = texW, TH = TW / 2;
  const tex = document.createElement('canvas'); tex.width = TW; tex.height = TH; const g = tex.getContext('2d');
  const base = document.createElement('canvas'); base.width = TW; base.height = TH; const bg = base.getContext('2d');
  let s = 7; const rand = () => ((s = Math.imul(s ^ (s >>> 15), 1 | s) + 0x6D2B79F5 | 0), ((s ^ (s >>> 13)) >>> 0) / 4294967296);
  bg.fillStyle = '#F1ECDF'; bg.fillRect(0, 0, TW, TH);
  for (let i = 0, n = Math.round(2600 * TW / 2048); i < n; i++) { bg.fillStyle = `rgba(${100 + rand() * 60 | 0},${85 + rand() * 40 | 0},${60 + rand() * 30 | 0},${0.08 + rand() * 0.22})`; bg.beginPath(); bg.arc(rand() * TW, rand() * TH, (0.4 + rand() * 1.3) * TW / 2048, 0, 6.283); bg.fill(); }
  g.drawImage(base, 0, 0);
  const map = new THREE.CanvasTexture(tex); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping;
  // Die Textur wird beim Malen laufend neu hochgeladen: ohne Mipmaps kostet das nur einen Bruchteil.
  map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;

  // clearcoat und sheen bleiben immer > 0: sonst kompiliert three beim Glasieren mitten im Scrollen einen neuen Shader.
  const mat = new THREE.MeshPhysicalMaterial({ map, roughness: 0.9, metalness: 0, clearcoat: 0.0001, clearcoatRoughness: 0.06, sheen: lite ? 0 : 0.4, sheenRoughness: 0.8, sheenColor: new THREE.Color(0xf6fbe8), emissive: new THREE.Color(0xff4a12), emissiveIntensity: 0, envMapIntensity: 0.55 });
  const geo = new THREE.LatheGeometry(Array.from({ length: NP }, () => new THREE.Vector2(1, 0)), SEG);
  const pos = geo.attributes.position, nor = geo.attributes.normal, cur = new Float32Array(NP * 2), n2 = new Float32Array(NP * 2);
  const setMorph = (A, B, w) => {
    for (let i = 0; i < NP * 2; i++) cur[i] = A[i] + (B[i] - A[i]) * w;
    for (let j = 0; j < NP; j++) { const a = Math.max(0, j - 1), b = Math.min(NP - 1, j + 1), dx = cur[b * 2] - cur[a * 2], dy = cur[b * 2 + 1] - cur[a * 2 + 1], l = Math.hypot(dx, dy) || 1; n2[j * 2] = dy / l; n2[j * 2 + 1] = -dx / l; }
    let v = 0;
    for (let i = 0; i <= SEG; i++) { const phi = i / SEG * Math.PI * 2, si = Math.sin(phi), co = Math.cos(phi);
      for (let j = 0; j < NP; j++, v++) { const x = cur[j * 2]; pos.setXYZ(v, x * si, cur[j * 2 + 1], x * co); nor.setXYZ(v, n2[j * 2] * si, n2[j * 2 + 1], n2[j * 2] * co); } }
    pos.needsUpdate = true; nor.needsUpdate = true; geo.computeBoundingSphere();
  };
  setMorph(SHAPES[0].pts, SHAPES[0].pts, 0);
  const mesh = new THREE.Mesh(geo, mat);
  const hMat = new THREE.MeshPhysicalMaterial({ color: 0xF1ECDF, roughness: 0.9, clearcoat: 0.0001, clearcoatRoughness: 0.06, emissive: new THREE.Color(0xff4a12), emissiveIntensity: 0, envMapIntensity: 0.55 });
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.09, lite ? 16 : 24, lite ? 40 : 64, Math.PI * 1.32), hMat);
  handle.rotation.z = -Math.PI * 0.66; handle.position.set(0.72, 0.04, 0);
  const spin = new THREE.Group(); spin.add(mesh, handle);
  return { spin, mesh, handle, mat, hMat, map, tex, g, base, TW, TH, setMorph, rand, lite };
}

export function softShadow() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const sg = c.getContext('2d');
  const grd = sg.createRadialGradient(128, 128, 0, 128, 128, 128); grd.addColorStop(0, 'rgba(20,30,10,.55)'); grd.addColorStop(0.5, 'rgba(20,30,10,.16)'); grd.addColorStop(1, 'rgba(20,30,10,0)'); sg.fillStyle = grd; sg.fillRect(0, 0, 256, 256);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m;
}
