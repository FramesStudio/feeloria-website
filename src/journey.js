/* journey.js — die 3D-Hauptszene: Rohling, Formwechsel, Bemalen, Ofen mit echtem Feuer-Shader, Glanz.
   Alles, was später im Scroll erscheint (Feuer, Glut, Dampf), wird schon beim Laden kompiliert:
   so gibt es mitten in der Fahrt keinen Shader-Hänger mehr. */
import * as THREE from 'three';
import { SHAPES, setupRenderer, createCeramic, softShadow } from './ceramic.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const bell = ([a, b, c, d], v) => sstep(a, b, v) * (1 - sstep(c, d, v));
const pause = () => new Promise((r) => setTimeout(r, 0));

export async function createJourney(host, CFG, { fine, still, lite = false, pixelRatio = 1.5 }) {
  const canvas = host.querySelector('canvas');
  const { renderer, scene } = setupRenderer(canvas, { pixelRatio });
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100); camera.position.set(0, 0.9, 9); camera.lookAt(0, 0, 0);
  const kiln = new THREE.PointLight(0xff6a2a, 0, 12, 1.6); kiln.position.set(0, -0.6, 2.6); scene.add(kiln);
  const sweep = new THREE.PointLight(0xffffff, 0, 8, 1.6); scene.add(sweep);
  await pause();

  const cer = createCeramic(renderer, { texW: lite ? 1024 : 1536, seg: lite ? 96 : 140, lite });
  const { spin, handle, mat, hMat, map, g, base, TW, TH, setMorph, rand } = cer;

  /* Malplan: Innen, Rand, Pinselwelle, Tupfen, Stempel, Sprenkel.
     u = Lage auf dem Umfang: nur Striche an der Naht werden zusätzlich auf die Gegenseite gezeichnet. */
  const C = { blue: '#2E86C9', lime: '#A9D27A', yellow: '#F5C518', coral: '#F6624C', lilac: '#8C6A9E', green: '#46992A', ink: '#22281C' };
  const SX = 1.42, Y0 = 0.405, Y1 = 0.905, OPS = []; const add = (q, fn, u) => OPS.push({ q, fn, w: u == null ? 0 : u < 0.1 ? 1 : u > 0.9 ? -1 : 0 });
  add(0, (c) => { c.fillStyle = C.lime; c.fillRect(0, 0, TW, 0.3 * TH); });
  add(0.06, (c) => { c.fillStyle = C.green; c.fillRect(0, 0.295 * TH, TW, 0.1 * TH); });
  const wave = (u) => (0.79 + 0.03 * Math.sin(u * Math.PI * 2 * 3)) * TH, BR = lite ? [-3, -1, 0, 1, 3] : [-4, -3, -2, -1, 0, 1, 2, 3, 4];
  for (let i = 0; i < 64; i++) { const u0 = i / 64, u1 = (i + 1.15) / 64;
    add(0.1 + 0.22 * (i / 64), (c) => { c.lineCap = 'round'; for (const b of BR) { c.strokeStyle = b === 0 ? C.blue : `rgba(${b % 2 ? '25,90,150' : '80,150,215'},${0.5 - Math.abs(b) * 0.05})`; c.lineWidth = (b === 0 ? 0.066 : 0.012) * TH; c.beginPath(); for (let s = 0; s <= 6; s++) { const u = u0 + (u1 - u0) * s / 6, y = wave(u) + b * 0.0075 * TH; s ? c.lineTo(u * TW, y) : c.moveTo(u * TW, y); } c.stroke(); } }, u0); }
  for (let i = 0; i < 40; i++) add(0.3 + 0.05 * (i / 40), (c) => { c.strokeStyle = C.green; c.lineWidth = 0.008 * TH; c.beginPath(); c.moveTo(i / 40 * TW, 0.872 * TH); c.lineTo((i + 1.1) / 40 * TW, 0.872 * TH); c.stroke(); }, i / 40);
  const dot = (c, u, y, r, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(u * TW, y, r * SX, r, 0, 0, 6.283); c.fill(); c.fillStyle = 'rgba(255,255,255,.2)'; c.beginPath(); c.ellipse(u * TW - r * 0.35 * SX, y - r * 0.35, r * 0.35 * SX, r * 0.3, 0, 0, 6.283); c.fill(); };
  for (let i = 0; i < 22; i++) { add(0.36 + 0.2 * (i / 44), (c) => dot(c, i / 22, 0.47 * TH, 0.021 * TH, i % 2 ? C.yellow : C.coral), i / 22); add(0.36 + 0.2 * ((i + 22) / 44), (c) => dot(c, (i + 0.5) / 22, 0.545 * TH, 0.013 * TH, C.coral), (i + 0.5) / 22); }
  const flower = (c, u, y, s, petal) => { c.save(); c.translate(u * TW, y); c.scale(SX, 1); for (let k = 0; k < 5; k++) { c.save(); c.rotate(k / 5 * 6.283 + u * 4); c.fillStyle = petal; c.globalAlpha = 0.93; c.beginPath(); c.ellipse(0, -s * 0.55, s * 0.32, s * 0.52, 0, 0, 6.283); c.fill(); c.restore(); } c.globalAlpha = 1; c.fillStyle = C.yellow; c.beginPath(); c.arc(0, 0, s * 0.22, 0, 6.283); c.fill(); c.restore(); };
  for (let i = 0; i < 8; i++) { const u = (i + 0.25) / 8, y = (0.655 + (i % 2 ? 0.03 : -0.01)) * TH; add(0.6 + 0.18 * (i / 8), (c) => flower(c, u, y, 0.07 * TH, i % 3 === 1 ? C.lilac : C.coral), u); }
  for (let i = 0, N = lite ? 130 : 260; i < N; i++) { const u = rand(), y = (Y0 + 0.01 + rand() * (Y1 - Y0 - 0.03)) * TH, r = (0.0018 + Math.pow(rand(), 3) * 0.008) * TH, col = [C.lilac, C.blue, C.ink, C.green][i % 4]; add(0.8 + 0.2 * (i / N), (c) => { c.fillStyle = col; c.globalAlpha = 0.85; c.beginPath(); c.ellipse(u * TW, y, r * SX, r, 0, 0, 6.283); c.fill(); c.globalAlpha = 1; }, u); }
  OPS.sort((a, b) => a.q - b.q);

  /* Zwischenstände: rückwärts scrollen zeichnet nicht jedes Mal den ganzen Plan neu */
  const CKPT = [0.25, 0.5, 0.75].map((f) => ({ idx: Math.round(OPS.length * f), n: null, cv: null }));
  let drawn = 0, lastPaint = -1e9;
  const drawOp = (op) => { op.fn(g); if (op.w) { g.save(); g.translate(op.w * TW, 0); op.fn(g); g.restore(); } };
  const paintTo = (q, now, force) => {
    let n = 0; while (n < OPS.length && OPS[n].q <= q) n++;
    if (n === drawn) return false;
    if (!force && now - lastPaint < (lite ? 66 : 33)) return false;     // Textur höchstens 15–30× pro Sekunde
    lastPaint = now;
    if (n < drawn) { let from = null; for (const c of CKPT) if (c.n != null && c.n <= n && (!from || c.n > from.n)) from = c; g.drawImage(from ? from.cv : base, 0, 0); drawn = from ? from.n : 0; }
    for (let i = drawn; i < n; i++) drawOp(OPS[i]);
    drawn = n;
    for (const c of CKPT) if (c.n == null && n >= c.idx) { c.cv = document.createElement('canvas'); c.cv.width = TW; c.cv.height = TH; c.cv.getContext('2d').drawImage(g.canvas, 0, 0); c.n = n; }
    return true;
  };

  const shadow = softShadow();
  await pause();

  /* Feuer: Rauschen im Fragment-Shader, Flammen steigen hinter dem Stück auf */
  const fireU = { uT: { value: 0 }, uA: { value: 0 } }, OCT = lite ? 3 : 4;
  const fire = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 5.2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: fireU,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float uT; uniform float uA; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float v=0.,a=.5; for(int i=0;i<${OCT};i++){ v+=a*n(p); p=p*2.02+vec2(1.7,9.2); a*=.5; } return v; }
      void main(){ vec2 p=vUv; float x=(p.x-.5)*2.; float s0=(1.-p.y*1.1)*(1.-pow(abs(x),1.9))*smoothstep(0.,.22,p.y); if(s0<=0.||uA<=0.) discard;
        vec2 q=vec2(x*2.6,p.y*3.4-uT*1.5); float d=fbm(q+fbm(q*1.6+uT*.4)*.8);
        float f=clamp(d*1.5*s0*1.75-.3,0.,1.)*uA;
        vec3 c=mix(vec3(.62,.06,.01),vec3(1.,.42,.05),smoothstep(.1,.45,f)); c=mix(c,vec3(1.,.82,.34),smoothstep(.45,.8,f)); c=mix(c,vec3(1.,.9,.55),smoothstep(.72,.98,f));
        float al=smoothstep(.02,.3,f); gl_FragColor=vec4(c,al*uA*.92);
        #include <colorspace_fragment>
      }` }));
  fire.position.set(0, 0.86, -1.2); fire.renderOrder = -5;

  /* Partikel: Dampf, Glut, Feenstaub (Glut und Staub sind je ein einziger Zeichenbefehl) */
  const spriteTex = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const softTex = spriteTex((c) => { const r = c.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 128, 128); });
  const starTex = spriteTex((c) => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(64, 6); c.quadraticCurveTo(64, 64, 122, 64); c.quadraticCurveTo(64, 64, 64, 122); c.quadraticCurveTo(64, 64, 6, 64); c.quadraticCurveTo(64, 64, 64, 6); c.fill(); });
  const STN = lite ? 4 : 7, steam = Array.from({ length: STN }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); s.userData.ph = i / STN; return s; });
  const EN = lite ? 110 : 280, ePos = new Float32Array(EN * 3), eSeed = Float32Array.from({ length: EN * 4 }, Math.random), eCol = new Float32Array(EN * 3);
  for (let i = 0; i < EN; i++) { const c = new THREE.Color().setHSL(0.04 + eSeed[i * 4] * 0.07, 1, 0.55 + eSeed[i * 4 + 1] * 0.2); eCol.set([c.r, c.g, c.b], i * 3); }
  const eGeo = new THREE.BufferGeometry(); eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3)); eGeo.setAttribute('color', new THREE.BufferAttribute(eCol, 3));
  const embers = new THREE.Points(eGeo, new THREE.PointsMaterial({ size: 0.085, map: softTex, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  embers.frustumCulled = false;
  const SPC = [0x3B9AD5, 0x7DBA21, 0xFBD21B, 0xFB6B58, 0x9B7AA6, 0xffffff], SN = lite ? 14 : 30;
  const sPos = new Float32Array(SN * 3), sCol = new Float32Array(SN * 3), sA = new Float32Array(SN), sS = new Float32Array(SN), sU = [];
  for (let i = 0; i < SN; i++) { const c = new THREE.Color(SPC[i % SPC.length]); sCol.set([c.r, c.g, c.b], i * 3); sU.push({ a: Math.random() * 6.283, y: (Math.random() - 0.5) * 2.8, r: 1.25 + Math.random(), ph: Math.random() * 6.283, sz: 0.07 + Math.random() * 0.14, sp: 0.15 + Math.random() * 0.3 }); }
  const sGeo = new THREE.BufferGeometry(); sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3)); sGeo.setAttribute('aC', new THREE.BufferAttribute(sCol, 3)); sGeo.setAttribute('aA', new THREE.BufferAttribute(sA, 1)); sGeo.setAttribute('aS', new THREE.BufferAttribute(sS, 1));
  const sU2 = { map: { value: starTex }, uPx: { value: 1 } };
  const sparks = new THREE.Points(sGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: sU2,
    vertexShader: 'attribute vec3 aC; attribute float aA; attribute float aS; uniform float uPx; varying vec3 vC; varying float vA; void main(){ vC=aC; vA=aA; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=aS*uPx/-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ float a=texture2D(map,gl_PointCoord).a*vA; if(a<.01) discard; gl_FragColor=vec4(vC,a);\n#include <colorspace_fragment>\n }' }));
  sparks.frustumCulled = false;
  const world = new THREE.Group(); world.add(fire, spin, shadow, embers, sparks, ...steam); scene.add(world);

  /* Nur der Bereich rund um das Stück wird gezeichnet: spart ein Drittel der Pixel */
  let W = 1, H = 1, CW = 1, cropL = 0, halfW = 1, halfH = 1, mobile = false, pr = pixelRatio;
  const resize = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; W = w; H = h; mobile = W < 860;
    camera.aspect = W / H; camera.clearViewOffset(); camera.updateProjectionMatrix();
    halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.length(); halfW = halfH * camera.aspect;
    const crop = mobile || still ? 1 : Math.min(1, (halfW - (halfW * 0.3 - 3)) / (2 * halfW)); CW = Math.round(W * crop); cropL = W - CW;
    canvas.style.left = cropL + 'px'; canvas.style.width = CW + 'px';
    renderer.setSize(CW, H, false); if (crop < 1) camera.setViewOffset(W, H, cropL, 0, CW, H); };
  resize(); new ResizeObserver(resize).observe(host);
  const ptr = { x: 0, y: 0, sx: 0, sy: 0 };
  fine && addEventListener('pointermove', (e) => { ptr.x = e.clientX / innerWidth - 0.5; ptr.y = e.clientY / innerHeight - 0.5; }, { passive: true });

  let born = null; const t0 = performance.now(), cA = new THREE.Color(0xF1ECDF), cB = new THREE.Color(C.green), tmpC = new THREE.Color(), V = new THREE.Vector3(), V2 = new THREE.Vector3();
  const mug = { x: innerWidth * 0.7, y: innerHeight * 0.5, r: 100, morph: 0, shape: 0, heat: 0 }; let shapeKey = -1, emberOn = false;

  function render(now, dt, st) {
    const t = (now - t0) / 1000, p = st.sp;
    ptr.sx += (ptr.x - ptr.sx) * 0.05 * dt; ptr.sy += (ptr.y - ptr.sy) * 0.05 * dt;
    const K = CFG.shapeKeys; let a = K[0][1], b = a, w = 0;
    for (let i = 0; i < K.length - 1; i++) if (p >= K[i][0] && p < K[i + 1][0]) { a = K[i][1]; b = K[i + 1][1]; w = sstep(K[i][0], K[i + 1][0], p); }
    if (p >= K[K.length - 1][0]) { a = b = K[K.length - 1][1]; w = 0; }
    const key = a * 10 + b + w; if (key !== shapeKey) { shapeKey = key; setMorph(SHAPES[a].pts, SHAPES[b].pts, w); }
    const shapeNow = w < 0.5 ? a : b; if (shapeNow !== st.shape) { st.shape = shapeNow; st.stage.dataset.shape = shapeNow; }
    const mugW = (a === 0 ? 1 - w : 0) + (b === 0 ? w : 0); handle.scale.setScalar(Math.max(0.0001, sstep(0.2, 1, mugW))); handle.visible = mugW > 0.01;
    const hNow = SHAPES[a].h + (SHAPES[b].h - SHAPES[a].h) * w;
    const morphing = a !== b && w > 0.01 && w < 0.99, pulse = morphing ? Math.sin(w * Math.PI) : 0;

    const q = (p - CFG.paint[0]) / (CFG.paint[1] - CFG.paint[0]);
    if (paintTo(still ? 2 : q, now, still)) map.needsUpdate = true;
    hMat.color.copy(tmpC.copy(cA).lerp(cB, sstep(-0.02, 0.08, still ? 1 : q)));
    const heat = still ? 0 : bell(CFG.heat, p), glaze = still ? 1 : sstep(CFG.glaze[0], CFG.glaze[1], p), flick = 0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 3.7);
    for (const m of [mat, hMat]) { m.emissiveIntensity = heat * 0.34 * flick; m.roughness = 0.9 - 0.76 * glaze; m.clearcoat = Math.max(0.0001, glaze * 0.75); m.envMapIntensity = 0.55 - 0.12 * glaze + pulse * 0.8; }
    if (!lite) mat.sheen = Math.max(0.0001, 0.4 * (1 - glaze) + pulse);
    kiln.intensity = heat * 22 * flick; renderer.toneMappingExposure = 1.04 - heat * 0.08 + pulse * 0.08;
    fire.visible = heat > 0.003; fireU.uT.value = t; fireU.uA.value = heat;
    const shine = bell([0.84, 0.87, 0.9, 0.93], p); sweep.intensity = shine * 26; sweep.position.set(Math.cos(t * 3) * 3, 1 + Math.sin(t * 2), 3 + Math.sin(t * 3));

    const toBeats = still ? 0 : sstep(0.05, 0.16, p), intro = still ? 1 : born == null ? 0 : 1 - Math.pow(1 - clamp((now - born) / 1500), 4);
    let x, y, s;
    if (mobile) { // Das Stück bleibt immer im freien Bereich zwischen Kopfzeile und Text
      const pxY = (py) => halfH * (1 - 2 * py / H);
      const [t0h, b0h] = st.freeHero || [H * 0.3, H * 0.75], [t1b, b1b] = st.freeBeat || [70, H * 0.55];
      const tp = t0h + (t1b - t0h) * toBeats, bt = b0h + (b1b - b0h) * toBeats, unit = (bt - tp) / H * halfH;
      x = 0; y = pxY((tp + bt) / 2); s = Math.max(0.3, Math.min(halfW * 0.62, 0.8, unit / 1.22));
    } else { x = halfW * (0.36 + toBeats * 0.04); y = -0.14 + toBeats * 0.08; s = Math.min(1.14, halfH * 0.56, halfW * 0.33); }
    s *= (2.1 / Math.max(1.9, hNow * 0.82 + 0.55)) ** 0.35;
    world.position.set(x, y + (1 - intro) * -0.8, 0); world.scale.setScalar(s * (0.7 + 0.3 * intro) * (1 + pulse * 0.08));
    const rotY = (still ? 0.6 : t * 0.22) + p * Math.PI * 5 + ptr.sx * 0.6 + (1 - intro) * 2 + pulse * 2.4;
    spin.rotation.set(0.2 + ptr.sy * 0.18 + Math.sin(t * 0.6) * 0.02, rotY, Math.sin(t * 0.5) * 0.025 + pulse * 0.1);
    spin.position.y = Math.sin(t * 1.1) * 0.035 * (1 - heat) + pulse * 0.18 + heat * Math.sin(t * 40) * 0.006;
    shadow.position.y = -hNow / 2 - 0.04; shadow.material.opacity = (1 - heat) * 0.9 * (1 - pulse * 0.5); shadow.scale.setScalar(1 + (hNow < 1 ? 0.25 : 0));
    const sAmt = still ? 0 : bell(CFG.steam, p);
    steam.forEach((sp) => { sp.visible = sAmt > 0.001; if (!sp.visible) return; const f = (t * 0.22 + sp.userData.ph) % 1; sp.position.set(Math.sin(t * 0.7 + sp.userData.ph * 9) * 0.2 * f, hNow / 2 + 0.1 + f * 1.5, 0.2); sp.scale.setScalar(0.34 + f * 0.8); sp.material.opacity = sAmt * Math.sin(Math.PI * f) * 0.34; });
    emberOn = heat > 0.002; embers.visible = emberOn; embers.material.opacity = heat;
    if (emberOn) { for (let i = 0; i < EN; i++) { const S = eSeed, f = (t * (0.14 + S[i * 4 + 2] * 0.3) + S[i * 4 + 3]) % 1, aa = S[i * 4] * 6.283 + t * 0.3, rr = 0.8 + S[i * 4 + 1] * 2; ePos[i * 3] = Math.cos(aa) * rr + Math.sin(t * 2 + i) * 0.06; ePos[i * 3 + 1] = -1.4 + f * 4.4; ePos[i * 3 + 2] = Math.sin(aa) * rr * 0.6; } eGeo.attributes.position.needsUpdate = true; }
    const spAmt = still ? 0.8 : Math.max(0.3 * (1 - sstep(0.06, 0.12, p)), sstep(0.86, 0.92, p), pulse);
    sparks.visible = spAmt > 0.01;
    if (sparks.visible) { for (let i = 0; i < SN; i++) { const u = sU[i], aa = u.a + t * u.sp * (1 + pulse * 5), tw = Math.max(0, Math.sin(t * 2.2 + u.ph)); sPos[i * 3] = Math.cos(aa) * u.r; sPos[i * 3 + 1] = u.y + Math.sin(t * 0.8 + u.ph) * 0.1; sPos[i * 3 + 2] = Math.sin(aa) * u.r * 0.7; sS[i] = u.sz * (0.3 + tw * 0.9) * 2.4; sA[i] = spAmt * (0.25 + tw * 0.75); } sGeo.attributes.position.needsUpdate = true; sGeo.attributes.aA.needsUpdate = true; sGeo.attributes.aS.needsUpdate = true; sU2.uPx.value = H * pr / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * world.scale.x; }
    renderer.render(scene, camera);

    V.copy(world.position).project(camera); V2.set(world.position.x + s * 0.85, world.position.y, 0).project(camera);
    mug.x = cropL + (V.x + 1) / 2 * CW; mug.y = (st.top || 0) + (1 - V.y) / 2 * H; mug.r = Math.abs(V2.x - V.x) / 2 * CW; mug.morph = morphing ? 1 : 0; mug.shape = shapeNow; mug.heat = heat;
  }

  /* Alles vorab kompilieren und einmal zeichnen (hinter dem Intro), damit später nichts mehr hakt */
  [fire, embers, sparks, ...steam].forEach((o) => { o.visible = true; });
  await pause();
  if (renderer.compileAsync) await renderer.compileAsync(scene, camera).catch(() => {});
  await pause();
  renderer.render(scene, camera);

  return {
    render, mug,
    start() { if (born == null) born = performance.now(); },
    quality(q) { pr = q; renderer.setPixelRatio(pr); renderer.setSize(CW, H, false); },
    canvas, get cropL() { return cropL; },
  };
}
