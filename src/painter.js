/* painter.js — „Mal selbst“: Besucher bemalen die 3D-Tasse direkt im Browser. Das fertige Motiv wandert ins Buchungs-Ticket.
   Touch: Wer auf die Tasse tippt, malt. Wer daneben wischt, scrollt ganz normal weiter. */
import * as THREE from 'three';
import { SHAPES, setupRenderer, createCeramic, softShadow } from './ceramic.js';

export function createPainter(root, { onFirst, lite = false, pixelRatio = 1.5 } = {}) {
  const canvas = root.querySelector('canvas'), host = canvas.parentElement;
  const { renderer, scene } = setupRenderer(canvas, { pixelRatio });
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50); camera.position.set(0, 1.25, 7.6); camera.lookAt(0, 0.02, 0);
  const cer = createCeramic(renderer, { texW: lite ? 1024 : 1536, seg: lite ? 96 : 140, lite });
  const { spin, mesh, handle, mat, hMat, map, g, base, TW, TH, setMorph } = cer;
  const shadow = softShadow(); shadow.position.y = -SHAPES[0].h / 2 - 0.03;
  const world = new THREE.Group(); world.add(spin, shadow); scene.add(world);
  const SX = 1.42;
  let color = '#FB6B58', size = 0.03, down = false, last = null, rot = 0.5, dragRot = false, lastX = 0, painted = 0, fired = false, visible = false, raf = 0, shape = 0, dirty = false, pending = null;

  /* Treffertest gegen ein gröberes Gitter, höchstens einmal pro Bild */
  const hitGeo = new THREE.LatheGeometry(Array.from({ length: 48 }, (_, j) => new THREE.Vector2(SHAPES[0].pts[j * 2], SHAPES[0].pts[j * 2 + 1])), 40);
  const hitMesh = new THREE.Mesh(hitGeo); hitMesh.visible = false; spin.add(hitMesh);
  const ray = new THREE.Raycaster(), nd = new THREE.Vector2();
  const hit = (e) => { const b = canvas.getBoundingClientRect(); nd.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); ray.setFromCamera(nd, camera); const h = ray.intersectObject(hitMesh, false)[0]; return h ? h.uv : null; };
  const dab = (u, v) => { const x = u * TW, y = (1 - v) * TH, r = size * TH; g.fillStyle = color; const wrap = u < 0.1 ? TW : u > 0.9 ? -TW : 0; g.beginPath(); g.ellipse(x, y, r * SX, r, 0, 0, 6.283); g.fill(); if (wrap) { g.beginPath(); g.ellipse(x + wrap, y, r * SX, r, 0, 0, 6.283); g.fill(); } };
  const stroke = (a, b) => { if (Math.abs(a.x - b.x) > 0.5) { dab(b.x, b.y); return; } const d = Math.hypot((a.x - b.x) * 2, a.y - b.y), n = Math.max(1, Math.ceil(d / (size * 0.28))); for (let i = 0; i <= n; i++) { const t = i / n; dab(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t); } dirty = true; };
  const tick = () => { painted++; if (painted === 1 && onFirst) onFirst(); };
  const begin = (e) => { const uv = hit(e); if (uv) { down = true; last = uv.clone(); dab(uv.x, uv.y); dirty = true; tick(); return true; } return false; };
  const apply = () => { if (!pending) return; const e = pending; pending = null; if (down) { const uv = hit(e); if (uv) { if (last) stroke(last, uv); last = uv.clone(); tick(); } } };
  const up = () => { apply(); down = false; dragRot = false; last = null; };

  // Maus & Stift
  canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') return; canvas.setPointerCapture(e.pointerId); if (!begin(e)) { dragRot = true; lastX = e.clientX; } });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; if (down) pending = { clientX: e.clientX, clientY: e.clientY }; else if (dragRot) { rot += (e.clientX - lastX) * 0.012; lastX = e.clientX; } });
  canvas.addEventListener('pointerup', (e) => { if (e.pointerType !== 'touch') up(); }); canvas.addEventListener('pointercancel', (e) => { if (e.pointerType !== 'touch') up(); });
  // Finger: nur auf der Tasse wird das Scrollen übernommen
  const pt = (t) => ({ clientX: t.clientX, clientY: t.clientY });
  canvas.addEventListener('touchstart', (e) => { if (e.touches.length > 1) return; const t = pt(e.touches[0]); if (begin(t)) e.preventDefault(); else { lastX = t.clientX; dragRot = true; } }, { passive: false });
  canvas.addEventListener('touchmove', (e) => { const t = pt(e.touches[0]); if (down) { e.preventDefault(); pending = t; } else if (dragRot) { rot += (t.clientX - lastX) * 0.012; lastX = t.clientX; } }, { passive: false });
  canvas.addEventListener('touchend', up); canvas.addEventListener('touchcancel', up);

  const resize = () => { const W = host.clientWidth, H = host.clientHeight; if (!W || !H) return; renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); };
  resize(); new ResizeObserver(resize).observe(host);
  const sc = { a: 0, b: 0, w: 1 };
  let lastT = performance.now();
  function frame(now) {
    raf = 0; if (!visible || document.hidden) return;
    const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    apply(); if (dirty) { dirty = false; map.needsUpdate = true; }
    if (!down && !dragRot) rot += 0.21 * dt; spin.rotation.set(0.24, rot, 0);
    if (sc.w < 1) { sc.w = Math.min(1, sc.w + 0.035); const e = sc.w * sc.w * (3 - 2 * sc.w); setMorph(SHAPES[sc.a].pts, SHAPES[sc.b].pts, e); const mw = (sc.a === 0 ? 1 - e : 0) + (sc.b === 0 ? e : 0); handle.visible = mw > 0.02; handle.scale.setScalar(Math.max(0.001, mw)); const h = SHAPES[sc.a].h + (SHAPES[sc.b].h - SHAPES[sc.a].h) * e; shadow.position.y = -h / 2 - 0.03; }
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) { lastT = performance.now(); raf = requestAnimationFrame(frame); } }, { rootMargin: '80px' }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && visible && !raf) { lastT = performance.now(); raf = requestAnimationFrame(frame); } });
  if (renderer.compileAsync) renderer.compileAsync(scene, camera).catch(() => {});

  const api = {
    setColor(c) { color = c; }, setSize(s) { size = s; },
    clear() { g.drawImage(base, 0, 0); map.needsUpdate = true; painted = 0; api.fire(false); },
    setShape(i) { if (i === shape) return; sc.a = shape; sc.b = i; sc.w = 0; shape = i; },
    fire(on) { fired = on; for (const m of [mat, hMat]) { m.roughness = on ? 0.14 : 0.9; m.clearcoat = on ? 1 : 0.0001; m.envMapIntensity = on ? 1.1 : 0.55; } if (!lite) mat.sheen = on ? 0.0001 : 0.4; return fired; },
    isFired: () => fired,
    /* Die Fee malt: zufälliges, immer gut aussehendes Muster in den Logo-Farben */
    magic(cb) { const cols = ['#3B9AD5', '#FB6B58', '#FBD21B', '#7DBA21', '#9B7AA6'], rnd = Math.random, a = cols[(rnd() * 5) | 0]; let b = cols[(rnd() * 5) | 0], c = cols[(rnd() * 5) | 0]; if (b === a) b = cols[(cols.indexOf(a) + 2) % 5]; if (c === b || c === a) c = cols[(cols.indexOf(a) + 3) % 5];
      const steps = [], rows = 2 + ((rnd() * 2) | 0);
      steps.push(() => { g.fillStyle = a; g.fillRect(0, 0, TW, 0.29 * TH); });
      steps.push(() => { g.fillStyle = b; g.fillRect(0, 0.29 * TH, TW, 0.1 * TH); });
      for (let r = 0; r < rows; r++) { const y = 0.46 + r * 0.14, n = 12 + r * 2, col = [a, b, c][r % 3], rad = 0.018 + rnd() * 0.012; for (let i = 0; i < n; i++) steps.push(() => { g.fillStyle = col; g.beginPath(); g.ellipse((i + r * 0.5) / n * TW, y * TH, rad * TH * SX, rad * TH, 0, 0, 6.283); g.fill(); }); }
      for (let i = 0; i < 26; i++) steps.push(() => { const u = i / 26; g.strokeStyle = c; g.lineWidth = 0.05 * TH; g.lineCap = 'round'; g.beginPath(); g.moveTo(u * TW, (0.82 + Math.sin(u * 18.85) * 0.03) * TH); g.lineTo((u + 0.05) * TW, (0.82 + Math.sin((u + 0.05) * 18.85) * 0.03) * TH); g.stroke(); });
      let k = 0; const run = () => { for (let j = 0; j < 2 && k < steps.length; j++, k++) steps[k](); dirty = true; if (k < steps.length) setTimeout(run, 26); else { painted = Math.max(painted, 1); cb && cb(); } }; run(); },
    snapshot() { renderer.render(scene, camera); try { return canvas.toDataURL('image/png'); } catch (_) { return null; } },
    painted: () => painted,
    target() { const b = canvas.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, b.height * 0.28]; },
  };
  return api;
}
