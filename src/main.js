/* main.js — Regie der Seite.
   Ein einziger Takt (gsap.ticker) treibt alles: Layout einmal lesen → Bühne schreiben → 3D rendern → Fee bewegen.
   Bewegung läuft nur über transform/opacity und wird nur geschrieben, wenn sich der Wert wirklich ändert. */
import gsap from 'gsap';
import { ScrollTrigger as ST } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { initBooking, nextSlots } from './booking.js';

window.__feeBoot = true;

/* ── Konstanten zum Tunen ──────────────────────────────── */
const AUDIT = location.search.includes('audit');
const CFG = {
  smooth: AUDIT ? 1 : 0.16,            // Glättung der Szenen-Fortschrittsvariable
  ramp: 16,                            // Tempo, mit dem Texte ein- und ausfahren
  beats: [.12, .30, .48, .68, .84],    // Takt-Grenzen (passen zu --s/--e im HTML)
  tones: ['light', 'light', 'dark', 'light', 'dark', 'dark'],
  wipes: [[.10, '#DDEBCF'], [.28, '#1F4F17'], [.46, '#FBD21B'], [.66, '#120B07'], [.82, '#2F7A1E']], wipeDur: 1 / 24,
  shapeKeys: [[.30, 0], [.335, 0], [.365, 1], [.395, 1], [.425, 2], [.445, 2], [.475, 0]], // 0 Tasse · 1 Vase · 2 Schale
  paint: [.50, .675], heat: [.70, .745, .80, .85], glaze: [.80, .88], steam: [.13, .17, .26, .30],
  /* Zeitfenster der Sprechblasen: außerhalb verschwindet sie sofort */
  bubbles: [[.15, .27, 'b1'], [.33, .46, 'b2'], [.52, .65, 'b3'], [.69, .80, 'b4'], [.93, 1.01, 'b5']],
  fee: { stiff: 62, damp: 10.5, canvas: 600, canvasM: 380, hero: 1.07, heroM: .73, beat: .93, beatM: .75, near: .49, nearM: .49 },
  intro: { minMs: 450, maxMs: 1500 },
};
const SPLASH = ['#3B9AD5', '#7DBA21', '#FBD21B', '#FB6B58', '#9B7AA6'], GOLD = ['#FFF6C2', '#FBD21B', '#FFFFFF', '#A9D27A'], FIRE = ['#FFD27A', '#FF8A3D', '#FF5A1F', '#FFF6C2'];
const SAY = { hero: 'Hi, ich bin deine Fee! Scroll los – ich zaubere dir vor, wie dein Unikat entsteht.', heroM: 'Hi, ich bin deine Fee! Scroll los!', b1: 'Erstmal ankommen. Ein Heißgetränk ist schon dabei!', s1: 'Simsalabim – eine Vase!', s2: 'Oder lieber eine Schale?', s0: 'Zurück zur Tasse? Gute Wahl!', b3: 'Jetzt wird es bunt! Kein Können nötig.', b4: 'Achtung, heiß! Das übernehmen wir für dich.', b5: 'Ta-daa! Genau so holst du es ab.', paint: 'Na los, mal die Tasse an! Oder soll ich?', stamp: 'Einmal zahlen, so viel malen, wie du magst!', hz: 'Für welchen Anlass kommst du?', oculus: 'Hier wohne ich! Schau mal durchs Rundfenster.', r: 'Frag ruhig!', card: 'Psst – perfekt für Weihnachten!', home: 'Na komm, ich halte dir einen Pinsel frei!', proof: 'Das sagen unsere Gäste!', end: 'Genau darum geht es!', tickle: 'Hihi, das kitzelt!' };

const root = document.documentElement, $ = (s, c = document) => c.querySelector(s), $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const motion = !reduced;
let VW = innerWidth, VH = innerHeight, MOB = VW < 860;
const lite = !fine || VW < 860 || (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
root.classList.remove('static', 'reduced'); root.classList.add(motion ? 'motion' : 'reduced'); root.classList.toggle('lite', !!lite);

const scene = (name, fn) => { try { return fn(); } catch (err) { console.warn(`[${name}]`, err && err.message, err && err.stack); } };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), sstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, pick = (a) => a[(Math.random() * a.length) | 0];
const task = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const idle = (fn, timeout = 2500) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout }) : setTimeout(fn, 400));

let lenis = null, Fee = null, Painter = null, jg = null, Spots = null, Stage = null, Booking = null, Hz = null;
const dprCap = (c) => Math.min(devicePixelRatio || 1, c);
const Q = { step: 0, j: lite ? [1.5, 1.2, 0.9] : [1.5, 1.25, 1], f: lite ? [1.4, 1.1, 1] : [1.5, 1.25, 1] };
const J = { p: motion ? 0 : 1, sp: motion ? 0 : 1, beat: -1, shape: 0, visible: true, top: 0, bottom: VH, stage: $('.stage'), freeHero: null, freeBeat: null };

/* ── Kopfzeile, Fortschritt, Buchungsleiste ─────────────── */
const Chrome = { y: -1, lastY: 0, docMax: 1, jEnd: 0, blocked: 0, dockOn: null, scrolled: null, hidden: null };
function updateChrome(y) {
  if (y === Chrome.y) return; Chrome.y = y;
  const hdr = Chrome.hdr, mnavOpen = Chrome.mnav.classList.contains('is-open');
  const s = y > 30; if (s !== Chrome.scrolled) { Chrome.scrolled = s; hdr.classList.toggle('is-scrolled', s); }
  const dy = y - Chrome.lastY; let hide = !!Chrome.hidden; if (!MOB || y < VH || mnavOpen) hide = false; else if (dy > 2) hide = true; else if (dy < -2) hide = false;
  if (hide !== Chrome.hidden) { Chrome.hidden = hide; hdr.classList.toggle('is-hidden', hide); }
  Chrome.lastY = y;
  Chrome.bar.style.transform = `scaleX(${(y / Chrome.docMax).toFixed(4)})`;
  const dock = y > Chrome.jEnd - VH * 0.3 && Chrome.blocked === 0; if (dock !== Chrome.dockOn) { Chrome.dockOn = dock; Chrome.dock.classList.toggle('is-on', dock); }
}

/* ── Funktion (läuft immer) ─────────────────────────────── */
function initFunction() {
  Booking = scene('booking', initBooking) || null;
  scene('menu', () => {
    const burger = $('.burger'), mnav = $('#mnav');
    const setMenu = (open) => { burger.setAttribute('aria-expanded', open); burger.setAttribute('aria-label', open ? 'Menü schließen' : 'Menü öffnen'); mnav.classList.toggle('is-open', open); document.body.style.overflow = open ? 'hidden' : ''; };
    burger.addEventListener('click', () => setMenu(burger.getAttribute('aria-expanded') !== 'true'));
    $$('a', mnav).forEach((a) => a.addEventListener('click', () => setMenu(false)));
    addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
    Object.assign(Chrome, { hdr: $('.hdr'), bar: $('.progress'), dock: $('.dock'), mnav });
    const n = nextSlots(1, 2)[0]; if (n) $('.dock__next').textContent = `Nächste Malzeit: ${['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][n.day.getDay()]} ${n.s[0]}`;
    const row = $(`.hours tr[data-day="${new Date().getDay()}"]`); row && row.classList.add('is-today');
    // Die Buchungsleiste weicht überall, wo die Sektion ihre eigene Hauptaktion hat
    const busy = new Set(), ioB = new IntersectionObserver((es) => { es.forEach((e) => (e.isIntersecting ? busy.add(e.target) : busy.delete(e.target))); Chrome.blocked = busy.size; Chrome.y = -1; }, { rootMargin: '-8% 0px' });
    ioB.observe($('.paint')); ioB.observe($('.contact'));
  });
  scene('prices', () => {
    const EX = [
      { them: [22, 27], us: [22, 27], vt: 'ca. 22 – 27 €', vu: 'ca. 22 – 27 €', nu: 'Tasse 7 – 12 € + 15 € Ticket', s: 'Beim ersten Stück liegst du etwa gleichauf. Ab dem zweiten sparst du – das Ticket ist ja schon bezahlt.' },
      { them: [28, 28], us: [18, 18], vt: 'ca. 28 €', vu: 'ca. 18 €', nu: 'Teller ca. 13 € + 5 € Brennpauschale – kein zweites Ticket', s: 'Hier sparst du schon deutlich. Und wer früher fertig ist, nimmt sich einfach noch ein Stück dazu.' },
    ];
    const MAX = 30, pill = $('.seg i'), btns = $$('.seg button');
    const placePill = () => { const b = $('.seg [aria-pressed="true"]'); pill.style.width = b.offsetWidth + 'px'; pill.style.transform = `translateX(${b.offsetLeft - 4}px)`; };
    const setEx = (i) => { const e = EX[i]; btns.forEach((b, k) => b.setAttribute('aria-pressed', k === i)); placePill(); const fill = (el, [lo, hi]) => { el.style.setProperty('--w', (hi / MAX * 100) + '%'); el.style.setProperty('--range', ((hi - lo) / hi * 100) + '%'); }; fill($('.f-them'), e.them); fill($('.f-us'), e.us); $('.v-them').textContent = e.vt; $('.v-us').textContent = e.vu; $('.n-us').textContent = e.nu; $('.s-txt').textContent = e.s; };
    btns.forEach((b, i) => b.addEventListener('click', () => setEx(i)));
    requestAnimationFrame(placePill); document.fonts && document.fonts.ready.then(placePill);
    const io = new IntersectionObserver((en) => { if (en[0].isIntersecting) { setEx(0); io.disconnect(); } }, { threshold: 0.4 }); io.observe($('.bars')); addEventListener('resize', placePill);
  });
  scene('gift', () => { const gc = $('.gift__card'); if (!gc || !fine) return;
    gc.addEventListener('pointermove', (e) => { const b = gc.getBoundingClientRect(), x = (e.clientX - b.left) / b.width - 0.5, y = (e.clientY - b.top) / b.height - 0.5; gc.style.setProperty('--ry', (x * 18).toFixed(2) + 'deg'); gc.style.setProperty('--rx', (-y * 14).toFixed(2) + 'deg'); gc.style.setProperty('--sh', (x * 120).toFixed(0) + '%'); });
    gc.addEventListener('pointerleave', () => { gc.style.setProperty('--ry', '0deg'); gc.style.setProperty('--rx', '0deg'); gc.style.setProperty('--sh', '-60%'); }); });
}

/* ── Text ──────────────────────────────────────────────── */
function splitWords(el) {
  if (el._words) return el._words;
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [], words = [];
  while (w.nextNode()) nodes.push(w.currentNode);
  nodes.forEach((n) => { if (!n.nodeValue.trim()) return; const f = document.createDocumentFragment();
    n.nodeValue.split(/(\s+)/).forEach((part) => { if (!part) return; if (/^\s+$/.test(part)) return f.appendChild(document.createTextNode(part)); const m = document.createElement('span'); m.className = 'rv-m'; const i = document.createElement('span'); i.className = 'rv-i'; i.textContent = part; m.appendChild(i); f.appendChild(m); words.push(i); });
    n.parentNode.replaceChild(f, n); });
  return (el._words = words);
}
function initReveal() {
  $$('[data-reveal]').forEach((el) => { const words = splitWords(el); gsap.set(words, { yPercent: 118, rotate: 7 }); gsap.to(words, { yPercent: 0, rotate: 0, duration: 1.3, stagger: 0.06, clearProps: 'transform', onComplete: () => el.classList.add('is-done'), scrollTrigger: { trigger: el, start: 'top 90%', once: true } }); });
  $$('[data-fade]').forEach((el) => gsap.from(el, { opacity: 0, y: 40, duration: 1.1, clearProps: 'opacity,transform', scrollTrigger: { trigger: el, start: 'top 94%', once: true } }));
  $$('[data-stagger]').forEach((el) => gsap.from(el.children, { opacity: 0, y: 70, duration: 1.2, stagger: 0.1, clearProps: 'opacity,transform', scrollTrigger: { trigger: el, start: 'top 88%', once: true } }));
  $$('[data-drop]').forEach((el) => gsap.from(el, { y: -180, opacity: 0, duration: 1.5, ease: 'elastic.out(1,.62)', clearProps: 'opacity,transform', scrollTrigger: { trigger: el, start: 'top 86%', once: true }, onComplete: () => { const s = $('.stamp', el); s && (s.classList.add('is-hit'), setTimeout(() => s.classList.remove('is-hit'), 380)); } }));
  const sw = $('.swash path'); if (sw) { const L = sw.getTotalLength(); gsap.set(sw, { strokeDasharray: L, strokeDashoffset: L }); gsap.to(sw, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: '.statement', start: 'top 30%', end: 'bottom 60%', scrub: 0.6 } }); }
}
function initReadlight() { $$('[data-readlight]').forEach((el) => { const words = splitWords(el); gsap.set(words, { opacity: 0.12 }); gsap.to(words, { opacity: 1, stagger: 0.1, ease: 'none', scrollTrigger: { trigger: el, start: 'top 84%', end: 'bottom 56%', scrub: 0.6 } }); }); }
function initCount() { $$('[data-count]').forEach((el) => { const end = parseFloat(el.dataset.count), dec = +(el.dataset.decimals ?? 2), o = { v: 0 }, fmt = new Intl.NumberFormat('de-DE', { minimumFractionDigits: dec, maximumFractionDigits: dec }); gsap.to(o, { v: end, duration: 2, ease: 'power3.out', onUpdate: () => (el.textContent = fmt.format(o.v)), scrollTrigger: { trigger: el, start: 'top 88%', once: true } }); }); }
function initMagnetic() { if (!fine) return; $$('[data-magnetic]').forEach((el) => { el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); el.style.setProperty('--mx', (((e.clientX - r.left) / r.width - 0.5) * 16).toFixed(1) + 'px'); el.style.setProperty('--my', (((e.clientY - r.top) / r.height - 0.5) * 11).toFixed(1) + 'px'); }); el.addEventListener('pointerleave', () => { el.style.setProperty('--mx', '0px'); el.style.setProperty('--my', '0px'); }); }); }
function initMarquee() {
  const m = $('.marquee'), track = $('.marquee__track');
  const tw = gsap.to(track, { xPercent: -50, duration: 32, ease: 'none', repeat: -1, paused: true }), skew = gsap.quickTo(track, 'skewX', { duration: 0.6, ease: 'power3.out' }); let calm = 0;
  ST.create({ trigger: m, start: 'top bottom', end: 'bottom top', onToggle: (s) => tw.paused(!s.isActive), onUpdate: (s) => { const v = s.getVelocity(); skew(clamp(-v / 260, -12, 12)); gsap.to(tw, { timeScale: 1 + Math.min(3, Math.abs(v) / 900), duration: 0.25, overwrite: true }); clearTimeout(calm); calm = setTimeout(() => { skew(0); gsap.to(tw, { timeScale: 1, duration: 0.8, overwrite: true }); }, 140); } });
}
function initRemise() {
  const img = '.remise__img img';
  if (lite) { gsap.from(img, { scale: 1.15, duration: 1.6, clearProps: 'transform', scrollTrigger: { trigger: '.remise__img', start: 'top 85%', once: true } }); return; }
  gsap.fromTo(img, { '--r': '3.6%', '--sc': 1.18 }, { '--r': '120%', '--sc': 1, ease: 'none', scrollTrigger: { trigger: '.remise__img', start: 'top 80%', end: 'top 15%', scrub: 0.6 } });
}
function initFaq() { let t = 0; const later = () => { clearTimeout(t); t = setTimeout(() => ST.refresh(), 120); }; $$('.qa').forEach((d) => { const s = $('summary', d), body = $('.ans', d); s.addEventListener('click', (e) => { e.preventDefault(); if (d.open) gsap.fromTo(body, { height: body.offsetHeight }, { height: 0, duration: 0.45, ease: 'power3.inOut', onComplete: () => { d.open = false; gsap.set(body, { clearProps: 'height' }); later(); } }); else { d.open = true; const h = body.offsetHeight; gsap.fromTo(body, { height: 0 }, { height: h, duration: 0.6, onComplete: () => { gsap.set(body, { clearProps: 'height' }); later(); } }); } }); }); }

/* Flut: drei Glasur-Wellen steigen über die grüne Bühne (reine Verschiebung statt Pfade neu zu berechnen) */
function initFlood() {
  const box = $('.flood'), waves = $$('i', box); let H = box.clientHeight, W = box.clientWidth; addEventListener('resize', () => { H = box.clientHeight; W = box.clientWidth; });
  const draw = (p) => waves.forEach((w, i) => { const k = clamp(p * 1.5 - i * 0.2), y = H + 10 - k * (H + 170), x = Math.sin(p * 7 + i * 1.7) * W * 0.05; w.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; });
  draw(0); ST.create({ trigger: box, start: 'top bottom', end: 'bottom top', onUpdate: (s) => draw(s.progress) });
}
/* Tropfen: die Farbe der vorigen Sektion läuft in die nächste (ein Trigger für alle Tropfen) */
function initDrips() {
  $$('[data-drips]').forEach((box) => { const c = box.dataset.drips, n = MOB ? 12 : 26, e = new Float32Array(n), last = new Float32Array(n).fill(-1); let h = `<i style="--x:0;--w:100%;--h:6px;--c:${c}"></i>`;
    for (let i = 0; i < n; i++) { const w = 1.4 + Math.random() * 4.2, x = Math.min(i / n * 100 + Math.random() * 1.5, 100 - w), H = 18 + Math.pow(Math.random(), 2) * 82; e[i] = 0.45 + Math.random() * 0.55; h += `<i data-d style="--x:${x.toFixed(1)}%;--w:${w.toFixed(1)}%;--h:${H.toFixed(0)}%;--c:${c};transform:scaleY(0)"></i>`; }
    box.innerHTML = h; const ds = $$('[data-d]', box);
    ST.create({ trigger: box, start: 'top 96%', end: 'top 25%', onUpdate: (s) => { const p = s.progress; for (let i = 0; i < n; i++) { const v = clamp(p / e[i]); if (Math.abs(v - last[i]) > 0.004) { last[i] = v; ds[i].style.transform = `scaleY(${v.toFixed(3)})`; } } } }); });
}
/* Riesenwörter in den Anlass-Tafeln: passen immer ganz hinein */
function fitPanWords() {
  $$('.pan').forEach((p) => { const w = $('.pan__word', p), b = $('.pan__body', p); w.style.fontSize = '100px'; const tw = w.offsetWidth || 1, pw = p.clientWidth, cs = getComputedStyle(p), avail = pw - parseFloat(cs.paddingLeft) * 2, top = parseFloat(getComputedStyle(w).top) || 60, maxH = (p.clientHeight - b.offsetHeight - parseFloat(cs.paddingBottom) - top - 40) / 0.98; w.style.fontSize = Math.max(44, Math.min(100 * avail * 0.9 / tw, maxH, VW * 0.26)).toFixed(1) + 'px'; });
}
/* Anlässe: quer durch die Farben fahren */
function initHz() {
  scene('panwords', fitPanWords); addEventListener('resize', () => scene('panwords', fitPanWords)); document.fonts && document.fonts.ready.then(() => scene('panwords', fitPanWords));
  if (VW < 1000) return; root.classList.add('hz-pin'); scene('panwords', fitPanWords);
  const track = $('.hz__track'), dist = () => track.scrollWidth - innerWidth;
  const tw = gsap.to(track, { x: () => -dist(), ease: 'none', scrollTrigger: { trigger: '.hz', pin: true, start: 'top top', end: () => '+=' + dist(), scrub: 0.8, invalidateOnRefresh: true, anticipatePin: 1 } });
  /* Für die Fee: Wo ist gerade die Kante der nächsten Tafel? (ohne Layout zu lesen: Versatz + Spur-Position) */
  const pans = $$('.pan', track), cols = pans.map((p) => getComputedStyle(p).getPropertyValue('--c').trim() || '#FBD21B');
  let offs = []; const measureHz = () => { offs = pans.map((p) => p.offsetLeft); }; measureHz(); ST.addEventListener('refresh', measureHz);
  Hz = { active: () => !!(tw.scrollTrigger && tw.scrollTrigger.isActive),
    /* Die Kante der Tafel, die gerade von rechts hereinkommt (oder null, wenn keine im Bild ist) */
    edge() { const x = gsap.getProperty(track, 'x'); for (let i = 0; i < pans.length; i++) { const l = x + offs[i]; if (l > VW * 0.3 && l < VW + 40) return { x: l, i, c: cols[i] }; } return null; } };
  $$('.pan').forEach((p) => { const a = $('.pan__art', p), b = $('.pan__body', p), r0 = gsap.getProperty(a, 'rotation') || 0;
    gsap.fromTo(a, { rotation: r0 - 22, scale: 0.8 }, { rotation: r0 + 16, scale: 1.02, ease: 'none', scrollTrigger: { trigger: p, containerAnimation: tw, start: 'left right', end: 'right left', scrub: true } });
    gsap.from(b, { y: 60, opacity: 0, duration: 1, scrollTrigger: { trigger: p, containerAnimation: tw, start: 'left 62%', toggleActions: 'play none none reverse' } }); });
}
function initProof() { gsap.from('.proof__st', { scale: 0.4, opacity: 0, duration: 1.1, ease: 'elastic.out(1,.5)', clearProps: 'opacity,transform', scrollTrigger: { trigger: '.proof__st', start: 'top 90%', once: true } }); }
function initCursor() { if (!fine) return; const c = $('.cur'), sx = gsap.quickTo(c, 'x', { duration: 0.35, ease: 'power3' }), sy = gsap.quickTo(c, 'y', { duration: 0.35, ease: 'power3' }); addEventListener('pointermove', (e) => { c.classList.add('is-on'); sx(e.clientX); sy(e.clientY); c.classList.toggle('is-hot', !!(e.target.closest && e.target.closest('a,button,summary,canvas[aria-label]'))); }, { passive: true }); }

/* ══ BÜHNE: alle Takte aus einem einzigen Fortschrittswert ══ */
function initStage() {
  const journey = $('.journey'), stage = J.stage, wipe = $('.wipe'), glow = $('.bgs__glow'), railFill = $('.rail__fill'), rail = $('.rail');
  let jTop = 0, jH = 1, stH = 1, pinEnd = 0, lastSp = -1, wipeState = -2, wipeD = 600, railLast = -1;
  const parts = (el) => Array.from(el.children).filter((c) => c.tagName !== 'H2').map((c) => ({ el: c, k: +c.style.getPropertyValue('--k') || 0 }));
  const Scenes = [$('.hero'), ...$$('.beat')].map((el) => {
    const h = $('h2', el), words = h ? splitWords(h) : [];
    return { el, s: +el.style.getPropertyValue('--s'), e: +el.style.getPropertyValue('--e'), parts: parts(el), words, n: words.length - 1, hero: el.classList.contains('hero'),
      lits: $$('.chips li,.ovens li', el).map((x) => ({ el: x, at: +x.style.getPropertyValue('--at'), on: false })), vis: -1, moving: false, ptr: false, hold: null };
  });
  const Big = $$('.bigwords span').map((el) => ({ el, s: +el.style.getPropertyValue('--s'), e: +el.style.getPropertyValue('--e'), m: +el.style.getPropertyValue('--m'), o: -1 }));
  const Drops = $$('.drops i').map((el) => ({ el, y0: +el.dataset.y / 100, z: +el.dataset.z, sz: el.offsetWidth, on: null }));

  function fitBig() { Big.forEach((w) => { w.el.style.fontSize = '100px'; const tw = w.el.offsetWidth || 1, region = MOB ? VW * 0.88 : VW * 0.42; w.el.style.fontSize = Math.min(100 * region / tw, VH * (MOB ? 0.2 : 0.56)).toFixed(1) + 'px'; }); }
  function measure() {
    VW = innerWidth; VH = innerHeight;
    const r = journey.getBoundingClientRect(); jTop = r.top + window.scrollY; jH = journey.offsetHeight; stH = stage.offsetHeight; pinEnd = jTop + jH - stH;
    Chrome.docMax = Math.max(1, root.scrollHeight - VH); Chrome.jEnd = jTop + jH; Chrome.y = -1; wipeD = Math.max(VW, VH) * (lite ? 0.5 : 0.7); wipe.style.width = wipe.style.height = wipeD + 'px'; wipeState = -2;
    if (MOB) { const hero = $('.hero'), h1 = $('h1', hero), cta = $('.hero__cta', hero); J.freeHero = [h1.offsetTop + h1.offsetHeight + 4, cta.offsetTop - 6]; J.freeBeat = [68, Math.min(...$$('.beat').map((b) => b.offsetTop)) - 8]; }
    else { J.freeHero = J.freeBeat = null; const b = $('.beat'); J.textRight = b.offsetLeft + b.offsetWidth; }
  }
  const applyScene = (sc, p) => {
    const inn = clamp((p - sc.s) * CFG.ramp), out = clamp((sc.e - p) * CFG.ramp), vis = Math.min(inn, out), st = sc.el.style;
    if (vis <= 0) { if (sc.vis !== 0) { sc.vis = 0; st.visibility = 'hidden'; st.opacity = 0; if (sc.ptr) { sc.ptr = false; st.pointerEvents = 'none'; } } return; }
    if (sc.vis <= 0) st.visibility = 'visible';
    if (vis !== sc.vis) { st.opacity = vis.toFixed(3); sc.vis = vis; }
    const ptr = vis > 0.6; if (ptr !== sc.ptr) { sc.ptr = ptr; st.pointerEvents = ptr ? 'auto' : 'none'; }
    const moving = inn < 1 || out < 1;
    if (moving) {
      for (const c of sc.parts) { const m = MOB ? 0.22 : 1, x = m * (sc.hero ? (out - 1) * (120 + c.k * 60) : (1 - inn) * (-70 - c.k * 30) + (1 - out) * (50 + c.k * 20)); c.el.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`; }
      for (let i = 0; i < sc.words.length; i++) { const t = clamp(inn * 2.4 - i * 0.22), u = clamp(out * 2.4 - (sc.n - i) * 0.16); sc.words[i].style.transform = `translate3d(0,${((1 - t) * 114 - (1 - u) * 114).toFixed(1)}%,0) rotate(${((1 - t) * 9 - (1 - u) * 5).toFixed(2)}deg)`; }
    } else if (sc.moving) { for (const c of sc.parts) c.el.style.transform = ''; for (const w of sc.words) w.style.transform = ''; }
    sc.moving = moving;
    const hold = inn >= 1 && out >= 1; if (hold !== sc.hold) { sc.hold = hold; sc.el.classList.toggle('is-hold', hold); }
    for (const l of sc.lits) { const on = p >= l.at; if (on !== l.on) { l.on = on; l.el.classList.toggle('is-lit', on); } }
  };
  function applyWipe(p) {
    let idx = -1; for (let i = 0; i < CFG.wipes.length; i++) if (p >= CFG.wipes[i][0]) idx = i;
    const w = idx < 0 ? 1 : clamp((p - CFG.wipes[idx][0]) / CFG.wipeDur), running = idx >= 0 && w < 1, state = idx + (running ? 0.5 : 0);
    if (state !== wipeState) { wipeState = state; const under = running ? (idx > 0 ? CFG.wipes[idx - 1][1] : '') : (idx >= 0 ? CFG.wipes[idx][1] : ''); stage.style.backgroundColor = under; wipe.style.visibility = running ? 'visible' : 'hidden'; if (running) wipe.style.backgroundColor = CFG.wipes[idx][1]; }
    if (running) { const mx = jg ? jg.mug.x : VW * 0.7, my = jg ? jg.mug.y - J.top : VH * 0.5, R = Math.hypot(Math.max(mx, VW - mx), Math.max(my, VH - my)) + 40, sc = (R * 2 / wipeD) * Math.pow(w, 1.25); wipe.style.transform = `translate3d(${(mx - wipeD / 2).toFixed(1)}px,${(my - wipeD / 2).toFixed(1)}px,0) scale(${sc.toFixed(3)})`; }
    const g = sstep(0.85, 0.89, p); if (g !== glow._o) { glow._o = g; glow.style.opacity = g.toFixed(3); glow.style.visibility = g > 0 ? 'visible' : 'hidden'; }
  }
  function applyBig(p) {
    for (const w of Big) { const inn = clamp((p - w.s) * CFG.ramp), out = clamp((w.e - p) * CFG.ramp), o = Math.min(inn, out); if (o <= 0) { if (w.o !== 0) { w.o = 0; w.el.style.visibility = 'hidden'; } continue; }
      if (w.o <= 0) w.el.style.visibility = 'visible'; w.o = o; w.el.style.opacity = o.toFixed(3); const x = (w.m - p) * (MOB ? 30 : 36) * VW / 100; w.el.style.transform = `translate3d(${x.toFixed(1)}px,-50%,0)`; }
  }
  function applyDrops(p) { for (const d of Drops) { const y = d.y0 * VH - p * d.z, on = y > -d.sz && y < VH + d.sz; if (on !== d.on) { d.on = on; d.el.style.visibility = on ? 'visible' : 'hidden'; } if (on) d.el.style.transform = `translate3d(0,${y.toFixed(1)}px,0)`; } }
  function setBeat(b) {
    const up = b > J.beat && J.beat >= 0; J.beat = b; stage.dataset.beat = b; stage.dataset.tone = CFG.tones[b];
    if (up && jg) { Fee && Fee.shock(jg.mug.x, jg.mug.y, b === 4 ? '#FF8A3D' : '#FBD21B'); const c = jg.canvas; gsap.fromTo(c, { scale: b === 4 ? 1.12 : 1.08, transformOrigin: `${(jg.mug.x - jg.cropL).toFixed(0)}px ${(jg.mug.y - J.top).toFixed(0)}px` }, { scale: 1, duration: 0.9, ease: 'elastic.out(1,.55)', clearProps: 'transform' }); }
  }
  let tone = '', first = true;
  function update(y, dt) {
    J.top = y <= pinEnd ? Math.max(0, jTop - y) : pinEnd - y; J.bottom = J.top + stH; J.visible = J.bottom > 0;
    J.p = clamp((y - jTop) / Math.max(1, jH - stH));
    if (first) { first = false; J.sp = J.p; J.beat = -1; }
    J.sp += (J.p - J.sp) * (1 - Math.exp(-dt * 60 * CFG.smooth)); if (Math.abs(J.p - J.sp) < 1e-4) J.sp = J.p;
    /* Bühne scrollt weg: Kopfzeile bekommt Grund, damit kein Text unter ihr durchläuft */
    const nt = J.bottom > 80 ? CFG.tones[Math.max(0, J.beat)] + (J.top < -2 ? '-plain' : '') : 'light-plain'; if (nt !== tone) { tone = nt; root.dataset.tone = nt; }
    if (J.sp === lastSp) return; lastSp = J.sp; const p = J.sp;
    let b = 0; for (const x of CFG.beats) if (p >= x) b++; if (b !== J.beat) setBeat(b);
    if (!J.visible) return;
    applyWipe(p); for (const sc of Scenes) applyScene(sc, p); applyBig(p); if (!MOB) applyDrops(p);
    if (!MOB) { const f = clamp((p - 0.12) / 0.88); if (Math.abs(f - railLast) > 0.001) { railLast = f; railFill.style.transform = `scaleX(${f.toFixed(4)})`; rail.classList.toggle('is-on', p > 0.11); } }
  }
  const remeasure = () => { measure(); lastSp = -1; };
  measure(); fitBig(); remeasure();
  let lastW = VW; addEventListener('resize', () => { const nw = innerWidth; if (nw !== lastW) { lastW = nw; MOB = nw < 860; fitBig(); } remeasure(); });
  document.fonts && document.fonts.ready.then(() => { fitBig(); remeasure(); });
  ST.addEventListener('refresh', remeasure);
  return { update, measure: remeasure };
}

/* ══ FREIE PLÄTZE: wo darf die Fee sitzen, ohne Text zu verdecken? ══ */
function initSpots() {
  const SEL = 'h1,h2,h3,p,li,th,td,summary,blockquote,address,.btn,.qs,.cbox,.seg,.bars,.stamp,.pan__word,.mono,.tool,.pal,.paint__hint,.big,.plus,.t,.proof__n,.proof__st,.fine,small,.save,.bar__note,.footer span,.footer a';
  const on = new Set(), anchors = new Set(), rects = [];
  const list = $$(SEL).filter((el) => !el.closest('.stage,.bk,.intro,.hdr,.mnav,.dock,.say'));
  const io = new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? on.add(e.target) : on.delete(e.target))), { rootMargin: '12% 0px' });
  list.forEach((el) => io.observe(el));
  const ioA = new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? anchors.add(e.target) : anchors.delete(e.target))), { rootMargin: '10% 0px' });
  $$('[data-fee]').forEach((el) => ioA.observe(el));
  let at = 0;
  const api = { fresh: false, sy: 0, anchors,
    read(now) { api.fresh = false; if (now - at < (MOB ? 400 : 250)) return; at = now; api.fresh = true; api.sy = window.scrollY; rects.length = 0; for (const el of on) { const r = el.getBoundingClientRect(); if (r.bottom > 0 && r.top < VH && r.width > 0 && r.height > 0) rects.push(r); }
      D.anchorRects.clear(); for (const el of anchors) D.anchorRects.set(el, el.getBoundingClientRect()); },
    hit(l, t, r, b) { let a = 0; for (const q of rects) { const w = Math.min(r, q.right + 8) - Math.max(l, q.left - 8); if (w <= 0) continue; const h = Math.min(b, q.bottom + 8) - Math.max(t, q.top - 8); if (h > 0) a += w * h; } return a; },
    pick(cx, cy, pref, W, H) {
      const top = 84 + H / 2, cands = []; if (pref) cands.push({ x: pref[0], y: pref[1], bias: -0.05, src: 'pref' }); cands.push({ x: cx, y: cy, bias: -0.03, src: 'cur' });
      for (const x of [VW - W / 2 - 12, W / 2 + 12, VW * 0.5, VW * 0.72, VW * 0.28]) for (const k of [0.24, 0.42, 0.6, 0.78]) cands.push({ x, y: Math.max(top, k * VH), bias: 0 });
      let best = null, bc = 1e9, ba = 0;
      for (const c of cands) { const x = clamp(c.x, W / 2 + 6, VW - W / 2 - 6), y = clamp(c.y, top, VH - H / 2 - 6), a = api.hit(x - W / 2, y - H / 2, x + W / 2, y + H / 2) / (W * H), d = Math.hypot(x - cx, y - cy) / (VW * 8), cost = a + d + c.bias; if (cost < bc) { bc = cost; best = { x, y, src: c.src || 'grid' }; ba = a; } }
      best.area = ba; return best;
    } };
  return api;
}

/* ══ DIE FEE: Physik, Effekte, Sprechblase ═══════════════ */
function initFee() {
  const el = $('.fee'), cv = $('canvas', el), bub = $('.say'), bubT = $('.say__t'), fx = $('.fx'), g = fx.getContext('2d');
  const CW = MOB ? CFG.fee.canvasM : CFG.fee.canvas, CH = CW; el.style.width = CW + 'px'; el.style.height = CH + 'px';
  const fxPR = lite ? 1 : Math.min(devicePixelRatio || 1, 1.25), CAP = lite ? 140 : 500; let FW = 0, FH = 0;
  const sizeFx = () => { FW = innerWidth; FH = fx.clientHeight || innerHeight; fx.width = FW * fxPR; fx.height = FH * fxPR; }; sizeFx(); let fxW = FW; addEventListener('resize', () => { if (innerWidth !== fxW) { fxW = innerWidth; sizeFx(); } });
  const F = { x: VW * 0.8, y: VH * 0.4, vx: 0, vy: 0, tx: VW * 0.8, ty: VH * 0.4, s: 0.9, sT: 0.9, mirror: 1, mirrorS: 1, spin: 0, live: false, off: false, cast: null, castT: 0, greetT: -9, giggle: 0 };
  const S = { pose: 'idle', aim: [-1, 0], look: [0, 0], smile: 0.4, happy: 0, surprise: 0, talk: false, wink: false, vx: 0, vy: 0, mirror: 1, mirrorS: 1, yaw: -0.2, spin: 0, brush: '#FB6B58' };
  const P = [], ptr = { x: -999, y: -999, t: -99 }; let fairy = null;
  const ready = (async () => { await task(); const m = await import('./fairy.js'); await task(); fairy = await m.createFairy(cv, { w: CW, h: CH, pixelRatio: dprCap(Q.f[0]), lite }); })().catch((e) => { console.warn('[fee]', e && e.message); root.classList.add('no-fee'); el.classList.add('is-off'); });

  fine && addEventListener('pointermove', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.t = performance.now(); if (Math.random() < 0.18) emit(e.clientX, e.clientY, { n: 1, cols: SPLASH, sp: 0.4, life: 0.8, r: 2.2, g: 30 }); }, { passive: true });

  function emit(x, y, o) { for (let i = 0; i < (o.n || 1) && P.length < CAP; i++) { const a = Math.random() * 6.283, s = (o.sp || 1) * (30 + Math.random() * 90); P.push({ k: 0, x, y, vx: Math.cos(a) * s + (o.vx || 0), vy: Math.sin(a) * s + (o.vy || 0), age: 0, life: (o.life || 1.2) * (0.6 + Math.random() * 0.7), r: (o.r || 3) * (0.5 + Math.random()), c: pick(o.cols || GOLD), st: Math.random() < (o.star ?? 0.4), g: o.g ?? 40 }); } }
  function ring(x, y, col, r1 = 110, w = 3) { P.push({ k: 2, x, y, age: 0, life: 0.75, r: 8, r1, c: col, w }); }
  function beam(x0, y0, x1, y1, cols) { if (P.length >= CAP) return; const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, d = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / (d || 1), ny = (x1 - x0) / (d || 1), bend = (Math.random() - 0.5) * d * 0.5; P.push({ k: 1, x0, y0, cx: mx + nx * bend, cy: my + ny * bend - d * 0.12, x1, y1, t: 0, sp: 1.1 + Math.random() * 0.9, r: 2.2 + Math.random() * 3.6, c: pick(cols), age: 0, life: 9 }); }
  const tip = () => { if (!fairy) return [F.x, F.y]; const [tx, ty] = fairy.tip(); return [F.x + (tx - CW / 2) * F.s, F.y + (ty - CH / 2) * F.s]; };

  /* Sprechblase: gehört zu genau einer Szene. Szene vorbei = Blase weg, sofort. */
  const B = { on: false, key: null, full: '', i: 0, end: 0, w: 0, h: 0, cta: null, tail: -1, below: null }; let curScene = ''; const said = new Set();
  const bubPos = () => { const below = MOB, bx = clamp(F.x - B.w * 0.5, 10, VW - B.w - 10); let by = below ? F.y + CH * F.s * 0.36 : F.y - CH * F.s * 0.42 - B.h; if (below && J.freeBeat && curScene[0] === 'b') by = J.freeBeat[1] - B.h - 4;  /* Handy: Blase in die Lücke zwischen Becher und Text */ by = Math.max(by, below ? 66 : 84); return [bx, by]; };
  const hideBub = () => { if (!B.on) return; B.on = false; B.key = null; bub.classList.remove('is-on'); if (B.cta) { B.cta.remove(); B.cta = null; } };
  const setScene = (name) => { if (name === curScene) return; curScene = name; said.clear(); hideBub(); };
  function say(key, text, { life = 2.4, cta = null, again = false } = {}) {
    if (!text || (!again && said.has(key)) || F.off) return; said.add(key);
    if (B.cta) { B.cta.remove(); B.cta = null; }
    // Einmal messen, Größe festhalten: das Tippen löst danach kein Layout mehr aus
    bub.style.width = ''; bub.style.height = ''; bubT.textContent = text;
    if (cta) { B.cta = document.createElement('a'); B.cta.className = 'say__cta'; B.cta.href = '#kontakt'; B.cta.setAttribute('data-book', ''); B.cta.textContent = cta; bub.appendChild(B.cta); }
    const br = bub.getBoundingClientRect(); B.w = Math.ceil(br.width) + 1; B.h = Math.ceil(br.height); bub.style.width = B.w + 'px'; bub.style.height = B.h + 'px'; bubT.textContent = '';
    if (curScene.startsWith('c:') && Spots) { const [bx, by] = bubPos(); if (Spots.hit(bx, by, bx + B.w, by + B.h) > 0) { bub.classList.remove('is-on'); B.on = false; if (B.cta) { B.cta.remove(); B.cta = null; } return; } }
    B.on = true; B.key = key; B.full = text; B.i = 0; B.end = performance.now() + text.length * 22 + life * 1000; bub.classList.add('is-on');
  }

  const api = {
    ready, F, S, size: [CW, CH], loaded: () => !!fairy,
    place(x, y, s) { el.classList.add('is-live'); F.x = F.tx = x; F.y = F.ty = y; F.vx = F.vy = 0; F.s = F.sT = s; F.live = true; F.mirror = F.mirrorS = 1; },
    join() { if (!fairy || F.live) return; const m = jg ? jg.mug : { x: VW * 0.7, y: VH * 0.45, r: 120 }; const x = MOB ? VW * 0.76 : m.x + m.r * 1.6, y = MOB ? 130 : m.y - m.r * 0.2; api.place(x, y, MOB ? CFG.fee.heroM : CFG.fee.hero); api.burst(x, y, SPLASH, 36, true); api.greet(); },
    greet() { F.greetT = performance.now() / 1000; setScene('hero'); say('hero', MOB ? SAY.heroM : SAY.hero, { life: 3.4 }); },
    target(x, y, s) { F.tx = x; F.ty = y; if (s) F.sT = s; },
    castTo(x, y, cols, rate = 1) { F.cast = { x, y, cols, rate: lite ? rate * 0.45 : rate }; },
    burst(x, y, cols = SPLASH, n = 24, withRing = false) { emit(x, y, { n: lite ? Math.ceil(n * 0.5) : n, cols, sp: 1.8, life: 1.15, r: 3.6, g: 70, star: 0.5 }); withRing && ring(x, y, pick(cols)); },
    shock(x, y, col) { const R = Math.max(VW, VH); ring(x, y, col, R * 0.42, 7); ring(x, y, '#fff', R * 0.26, 3); emit(x, y, { n: lite ? 22 : 60, cols: SPLASH.concat(GOLD), sp: 3.6, life: 1.3, r: 4.2, g: 90, star: 0.55 }); },
    poke(x, y) { if (!F.off && Math.hypot(x - F.x, y - F.y) < CW * F.s * 0.3) { F.spin = 1; F.giggle = 1.4; api.burst(F.x, F.y, GOLD, 34, true); say('tickle', SAY.tickle, { cta: 'Soll ich dir einen Platz sichern? →', again: true, life: 2 }); } },
    say, tip, scene: setScene, curScene: () => curScene, hideBub, bubPos,
    hide(v) { if (v === F.off) return; F.off = v; el.classList.toggle('is-off', v); if (v) hideBub(); else { F.x = F.tx; F.y = F.ty; F.vx = F.vy = 0; F.s = F.sT; api.burst(F.x, F.y, GOLD, 24, true); } },
    bubble: B,
    quality(q) { fairy && fairy.quality(q); },
    frame,
  };

  let t = 0, renderSkip = 0, acc = 0;
  function frame(now, dt) {
    t += dt;
    if (F.live) {
      S.pose = 'idle'; S.happy = 0; S.surprise = 0; S.smile = 0.5; S.wink = false; let yawBase = null, lookAt = null;
      director(t, api, (o) => { if (o.pose) S.pose = o.pose; if (o.happy) S.happy = o.happy; if (o.surprise) S.surprise = o.surprise; if (o.brush) S.brush = o.brush; if (o.mirror) F.mirror = o.mirror; if (o.yaw != null) yawBase = o.yaw; if (o.look) lookAt = o.look; if (o.wink) S.wink = o.wink; });
      if (now / 1000 - F.greetT < 3.2) { S.pose = 'wave'; S.happy = 0.6; }
      if (F.giggle > 0) { F.giggle -= dt; S.happy = 1; S.pose = F.spin > 0 ? 'cheer' : S.pose; }
      const mx = CW * F.s * 0.36, my = CH * F.s * 0.4;
      const topY = Math.max(my, (Chrome.hidden ? 6 : MOB ? 64 : 82) + CH * F.s * 0.34);
      const tx = clamp(F.tx + Math.sin(t * 0.9) * 12 + Math.sin(t * 2.3) * 4, mx, VW - mx), ty = clamp(F.ty + Math.sin(t * 1.4) * 9, topY, VH - my);
      const k = CFG.fee.stiff, c = CFG.fee.damp;
      F.vx += ((tx - F.x) * k - F.vx * c) * dt; F.vy += ((ty - F.y) * k - F.vy * c) * dt; F.x += F.vx * dt; F.y += F.vy * dt;
      F.s += (F.sT - F.s) * Math.min(1, dt * 3.2); F.spin = Math.max(0, F.spin - dt * 1.3);
      const speed = Math.hypot(F.vx, F.vy);
      if (F.cast) { const dx = F.cast.x - F.x, dy = F.cast.y - F.y, d = Math.hypot(dx, dy) || 1; S.pose = 'cast'; S.aim = [dx / d, dy / d]; F.mirror = dx < 0 ? 1 : -1; yawBase = (dx < 0 ? -1 : 1) * 0.42; lookAt = [F.cast.x, F.cast.y]; S.brush = F.cast.cols[0]; }
      F.mirrorS += (F.mirror - F.mirrorS) * Math.min(1, dt * 11);
      const near = ptr.t > now - 2400 && fine, L = lookAt || (near ? [ptr.x, ptr.y] : [F.x + (F.mirror > 0 ? -160 : 160), F.y + 40]);
      S.look = [clamp((L[0] - F.x) / (VW * 0.34), -1, 1), clamp((L[1] - F.y) / (VH * 0.42), -1, 1)];
      S.vx = F.vx; S.vy = F.vy; S.mirror = F.mirror; S.mirrorS = Math.abs(F.mirrorS) < 0.12 ? 0.12 * (F.mirrorS < 0 ? -1 : 1) : F.mirrorS; S.yaw = yawBase ?? -F.mirror * 0.22; S.spin = F.spin > 0 ? (1 - F.spin) * 6.283 : 0;
      S.talk = B.on && B.i < B.full.length;
      if (!F.off) {
        // Fee rendern (auf Handys und nach Herabstufung: jedes zweite Bild; Bewegung bleibt flüssig)
        acc += dt; renderSkip++;
        if (fairy && (!(lite || Q.step >= 2) || renderSkip % 2 === 0)) { fairy.update(acc, t, S); acc = 0; }
        el.style.transform = `translate3d(${(F.x - CW * F.s / 2).toFixed(1)}px,${(F.y - CH * F.s / 2).toFixed(1)}px,0) scale(${F.s.toFixed(3)})`;
        const [wx, wy] = tip();
        if (Math.random() < (lite ? 0.14 : 0.38) + speed * 0.002) emit(F.x, F.y + CH * F.s * 0.16, { n: 1, cols: GOLD, sp: 0.25, vx: -F.vx * 0.16, vy: -F.vy * 0.16 + 20, life: 1.3, r: 2.6, g: 26, star: 0.6 });
        if (!lite && Math.random() < 0.25) emit(wx, wy, { n: 1, cols: GOLD, sp: 0.22, life: 0.7, r: 2.2, g: -10, star: 0.7 });
        if (F.cast) { F.castT += dt * 60 * F.cast.rate; while (F.castT > 1) { F.castT--; beam(wx, wy, F.cast.x + (Math.random() - 0.5) * 34, F.cast.y + (Math.random() - 0.5) * 34, F.cast.cols); } }
      }
      F.cast = null;
      // Sprechblase: Text tippen, Lebensdauer prüfen, mitführen
      if (B.on) {
        if (B.i < B.full.length) { B.i = Math.min(B.full.length, B.i + Math.max(1, Math.round(dt * 46))); bubT.textContent = B.full.slice(0, B.i); }
        if (now > B.end) hideBub();
        else { const below = MOB, [bx, by] = bubPos(); if (below !== B.below) { B.below = below; bub.classList.toggle('is-below', below); } bub.style.transform = `translate3d(${bx.toFixed(1)}px,${by.toFixed(1)}px,0)`; const tl = Math.round(clamp(F.x - bx, 18, B.w - 18)); if (Math.abs(tl - B.tail) > 2) { B.tail = tl; bub.style.setProperty('--tail', tl + 'px'); } }
      }
    }
    if (P.length || drew) draw(dt);
  }
  /* Partikel */
  let drew = false;
  const starPath = (x, y, r) => { g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r); g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r); };
  const kill = (i) => { P[i] = P[P.length - 1]; P.pop(); };
  function draw(dt) {
    g.setTransform(fxPR, 0, 0, fxPR, 0, 0); g.clearRect(0, 0, FW, FH); drew = P.length > 0; g.globalCompositeOperation = jg && jg.mug.heat > 0.3 && J.visible ? 'lighter' : 'source-over';
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.age += dt;
      if (p.k === 1) { p.t += dt * p.sp; const u = 1 - p.t; if (p.t >= 1) { const ex = p.x1, ey = p.y1, ec = p.c; kill(i); if (!lite) emit(ex, ey, { n: 1, cols: [ec], sp: 0.8, life: 0.6, r: 2.8, g: 40 }); continue; } const x = u * u * p.x0 + 2 * u * p.t * p.cx + p.t * p.t * p.x1, y = u * u * p.y0 + 2 * u * p.t * p.cy + p.t * p.t * p.y1; g.fillStyle = p.c; if (!lite) { g.globalAlpha = 0.28; g.beginPath(); g.arc(x, y, p.r * 2.6, 0, 6.283); g.fill(); } g.globalAlpha = 1; g.beginPath(); starPath(x, y, p.r * 1.5); g.fill(); continue; }
      const k = p.age / p.life; if (k >= 1) { kill(i); continue; }
      if (p.k === 2) { g.globalAlpha = (1 - k) * 0.85; g.strokeStyle = p.c; g.lineWidth = p.w * (1 - k) + 0.5; g.beginPath(); g.arc(p.x, p.y, p.r + (p.r1 - p.r) * (1 - Math.pow(1 - k, 3)), 0, 6.283); g.stroke(); continue; }
      p.vx *= 1 - dt * 1.8; p.vy = p.vy * (1 - dt * 1.8) + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; const a = 1 - k * k, r = p.r * (1 - k * 0.5); g.globalAlpha = a; g.fillStyle = p.c; g.beginPath(); if (p.st) starPath(p.x, p.y, r * 1.8); else g.arc(p.x, p.y, r * 0.65, 0, 6.283); g.fill(); }
    g.globalAlpha = 1;
  }
  addEventListener('bk', (e) => { const d = e.detail; if (d.type === 'open' || d.type === 'step') { setScene('bk' + d.step); if (d.step === 3) { api.shock(VW / 2, VH / 2, '#FBD21B'); F.giggle = 3; } } if (d.type === 'pick') { F.giggle = Math.max(F.giggle, 0.5); const [wx, wy] = tip(); api.burst(wx, wy, SPLASH, 16, false); } if (d.type === 'close') { setScene(''); D.tk = null; } });
  return api;
}

/* ══ REGIE: wohin fliegt die Fee, was zaubert sie ═════════ */
const D = { sy: 0, anchor: null, enterT: 0, lastShape: 0, magic: false, confetti: false, anchorRects: new Map(), pst: null, tk: null, spot: null, clear: 0, mode: null, rect: null };
function director(t, fee, set) {
  const mob = MOB, f = CFG.fee, [CW, CH] = fee.size, F = fee.F;
  /* Buchung offen: sie sitzt neben dem Ticket und feuert an */
  if (Booking && Booking.isOpen()) {
    if (VW <= 980) { fee.hide(true); return; }
    D.anchor = null;
    if (Spots.fresh || !D.tk) { D.tk = Booking.ticketRect(); D.side = $('.bk__side').getBoundingClientRect(); fee.hide(VH - D.side.bottom < CH * 0.42 * 0.72); }
    const r = D.tk; fee.target(r.left + r.width * 0.62, VH - CH * 0.42 * 0.36, 0.42); set({ mirror: -1, yaw: -0.2, look: [r.left - 400, r.top + 200], happy: Booking.state.step === 3 ? 1 : 0.35, pose: Booking.state.step === 3 ? 'cheer' : 'point' });
    return;
  }
  if (fee.curScene().startsWith('bk')) fee.scene('');
  /* Mal-Station */
  if (D.magic) { if (Spots.fresh || !D.pst) D.pst = $('.paint__stage').getBoundingClientRect(); const b = D.pst, mx = b.left + b.width / 2, my = b.top + b.height * 0.5; fee.scene('paint-magic'); fee.hide(false); fee.target(b.right - CW * 0.2 * (mob ? 0.6 : 1), b.top + b.height * 0.3, mob ? f.nearM : f.near + 0.06); fee.castTo(mx, my, ['#FB6B58', '#FBD21B', '#3B9AD5', '#7DBA21', '#9B7AA6'], 1.6); return; }

  /* Journey */
  if (J.visible && J.bottom > VH * 0.55 && jg) {
    fee.hide(false); D.anchor = null; D.spot = null;
    const p = J.sp, m = jg.mug, mx = m.x, my = m.y, r = m.r, sc = mob ? f.beatM : f.beat;
    let win = null; for (const w of CFG.bubbles) if (p > w[0] && p < w[1]) win = w[2];
    fee.scene(win || (p < 0.03 ? 'hero' : 'stage'));
    if (p < 0.12) { const fh = J.freeHero, hs = mob && fh ? Math.min(f.heroM, (fh[1] - fh[0]) * 0.86 / (CH * 0.76)) : f.hero; fee.target(mob ? VW * 0.74 : mx + r * 1.62, mob && fh ? fh[0] + CH * hs * 0.4 : my - r * 0.2, hs); set({ mirror: 1, happy: 0.1 }); if (t % 5 < 0.8 && t > 5) fee.castTo(mx, my - r * 0.2, GOLD, 0.4); }
    else if (p < 0.30) { fee.target(mob ? VW * 0.74 : mx + r * 1.7, mob ? my - r * 0.75 : my - r * 0.65, sc); set({ mirror: -1, yaw: -0.25, pose: 'point' }); if (win) fee.say('b1', SAY.b1); }
    else if (p < 0.48) { fee.target(mob ? VW * 0.78 : mx + r * 1.8, mob ? my - r * 0.5 : my - r * 0.3, sc); set({ mirror: 1, surprise: m.morph ? 0.7 : 0 }); if (m.morph) fee.castTo(mx, my, ['#FFFFFF', '#FFF6C2', '#BCEB86', '#FBD21B'], 2.2); if (m.shape !== D.lastShape) { fee.shock(mx, my, '#BCEB86'); D.lastShape = m.shape; if (win) fee.say('s' + m.shape, SAY['s' + m.shape], { life: 1.2, again: true }); } }
    else if (p < 0.68) { const q = clamp((p - CFG.paint[0]) / (CFG.paint[1] - CFG.paint[0])), w = Math.sin(q * Math.PI * 2); const sP = mob ? f.beatM * 0.82 : sc * 0.88;
      /* Malen: Sie bleibt neben dem Becher (nie davor oder darauf) und zaubert die Farbe von dort hinüber */
      fee.target(mob ? VW * 0.8 : mx + r * 1.72, mob ? my - r * 1.02 + w * r * 0.08 : my - r * 0.5 + w * r * 0.26, sP); set({ mirror: 1, happy: 0.45 });
      const cols = q < 0.35 ? ['#2E86C9', '#3B9AD5'] : q < 0.6 ? ['#FB6B58', '#FBD21B'] : q < 0.8 ? ['#FB6B58', '#9B7AA6', '#FBD21B'] : ['#9B7AA6', '#3B9AD5', '#46992A']; if (q > 0 && q < 1) fee.castTo(mx + Math.cos(q * Math.PI * 3) * r * 0.45, my + (Math.random() - 0.35) * r * 0.8, cols, 1.8); if (win) fee.say('b3', SAY.b3); }
    else if (p < 0.84) { const ign = p < 0.735; fee.target(mob ? VW * 0.78 : mx + r * (ign ? 1.7 : 2), mob ? my - r * 0.9 : my - r * (ign ? 0.3 : 0.95), sc * (ign ? 1 : 0.8)); set({ mirror: 1, surprise: ign ? 0.3 : 1 }); if (ign && p > 0.69) fee.castTo(mx, my, FIRE, 2.6); if (win) fee.say('b4', SAY.b4, { life: 2 }); }
    else { const k = clamp((p - 0.84) / 0.09), a = -Math.PI * 0.5 + k * Math.PI * 2; if (k < 1) { fee.target(mob ? VW * 0.78 + Math.cos(a) * 18 : mx + r * 1.72 + Math.cos(a) * r * 0.2, mob ? my - r * 0.95 + Math.sin(a) * 18 : my - r * 0.42 + Math.sin(a) * r * 0.28, sc * 0.9); set({ mirror: 1 }); if (k > 0) fee.castTo(mx, my - r * 0.3, GOLD.concat(SPLASH), 1); } else { fee.target(mob ? VW * 0.74 : mx + r * 1.7, mob ? my - r * 0.9 : my - r * 0.45, sc); set({ mirror: 1, happy: 1, pose: 'cheer' }); if (win) fee.say('b5', SAY.b5, { cta: 'Platz sichern →', life: 3.4 }); } if (k >= 1 && !D.confetti) { D.confetti = true; fee.shock(mx, my, '#FBD21B'); } if (k < 0.9) D.confetti = false; }
    if (!mob && p >= 0.1) F.tx = Math.max(F.tx, J.textRight + CW * F.sT * 0.34);
    /* Handy: neben dem Becher ist kaum Platz. Klein und oben rechts, damit sie das Motiv nicht verdeckt */
    if (mob && p >= 0.12) { F.tx = Math.max(F.tx, VW * 0.83); F.ty = Math.min(F.ty, my - r * 0.95); F.sT = Math.min(F.sT, 0.52); }
    return;
  }

  /* Begleiterin: sucht sich freie Plätze, verdeckt nie Text. Kein Platz frei = sie wartet unsichtbar. */
  const sN = mob ? f.nearM : f.near, W = CW * sN * 0.62, H = CH * sN * 0.76, wR = W / 2, hR = H / 2;
  /* Anlässe (Desktop): Sie fasst die Kante der nächsten Farbtafel und zieht sie mit Zauber herein.
     Ist gerade keine Kante im Bild, wartet sie am rechten Rand, wo die nächste Tafel auftaucht. */
  if (Hz && !mob && Hz.active()) {
    if (D.mode !== 'hz') { D.mode = 'hz'; D.anchor = null; D.rect = null; D.enterT = t; fee.scene('c:hz'); }
    const e = Hz.edge(); fee.hide(false); D.spot = null;
    if (e) { fee.target(Math.min(e.x - wR, VW - wR - 12), VH * 0.44, sN); set({ mirror: -1, pose: 'point', happy: 0.3 }); fee.castTo(e.x + 30, VH * (0.42 + Math.sin(t * 2.2) * 0.12), [e.c, '#FFFFFF', '#FBD21B'], 0.9); }
    else { fee.target(VW - wR - 12, VH * 0.46, sN); set({ mirror: 1, pose: 'idle' }); }
    if (t - D.enterT > 0.6) fee.say('hz', SAY.hz);
    return;
  }
  if (Spots.fresh) {
    let best = null, bd = 1e9, bR = null;
    for (const [el, b] of D.anchorRects) { if (b.bottom < VH * 0.1 || b.top > VH * 0.84) continue; const d = Math.abs((b.top + Math.min(b.height, VH) * 0.3) - VH * 0.4); if (d < bd) { bd = d; best = el; bR = b; } }
    const mode = best ? best.dataset.fee : null;
    if (best !== D.anchor) { D.anchor = best; D.enterT = t; fee.scene('c:' + (mode || 'none')); }
    D.mode = mode; D.rect = bR;
    let pref = null;
    if (mode && bR) { const b = bR;
      if (mode === 'end') pref = [b.right - wR, b.bottom + hR + 10];
      else if (mode === 'paint') pref = [b.right - wR * 0.6, b.top + hR * 0.9];
      else if (mode === 'stamp') pref = [b.left + b.width / 2, b.top - hR - 16];
      else if (mode === 'hz') pref = [VW - wR - 12, VH * 0.5];
      else if (mode === 'proof') pref = [b.right + wR, b.top + hR];
      else if (mode === 'card') pref = [b.right - wR * 0.2, b.top - hR * 0.6];
      else if (mode === 'oculus') { const ox = b.left + b.width * 0.497, oy = b.top + b.height * 0.177; pref = [ox + wR * 1.8, oy + hR * 0.2]; }
      else if (mode === 'home') pref = [b.left + b.width * 0.84, b.top - hR * 0.4];
      else if (mode === 'r') { const ws = best.querySelectorAll('.rv-i'), lr = ws.length ? ws[ws.length - 1].getBoundingClientRect() : b; pref = [lr.right + wR * 1.25, lr.top + lr.height * 0.72]; }
      else pref = [b.right + wR, b.top + hR];
    }
    const spot = Spots.pick(F.tx, F.ty, pref, W, H);
    D.spot = spot; D.sy = Spots.sy;
    if (spot.area < 0.015) { D.clear++; if (D.clear >= 2 || !F.off) { fee.target(spot.x, spot.y, sN); if (F.off) fee.hide(false); } }
    else { D.clear = 0; if (spot.area > 0.05) fee.hide(true); else fee.target(spot.x, spot.y, sN); }
    if (!F.off && mode && SAY[mode]) fee.say(mode, SAY[mode], mode === 'home' ? { cta: 'Termin sichern →', life: 3.4 } : {});
    if (fee.bubble.on && !F.off) { const [bx, by] = fee.bubPos(); if (Spots.hit(bx, by, bx + fee.bubble.w, by + fee.bubble.h) > 0) fee.hideBub(); }
  }
  /* Platz an einem Element: gleitet zwischen den Messungen mit dem Inhalt mit. Feste Warteplätze bleiben stehen. */
  if (D.spot && D.spot.src === 'pref' && !F.off) { F.tx = D.spot.x; F.ty = D.spot.y - (window.scrollY - D.sy); }
  if (F.off) return;
  const since = t - D.enterT, b = D.rect, mode = D.mode;
  let pose = 'idle', mirror = F.tx < VW * 0.5 ? -1 : 1;
  if (mode === 'paint' || mode === 'hz') pose = 'point';
  if (mode === 'home') { set({ happy: 0.7 }); pose = 'wave'; }
  if (b) {
    if (mode === 'stamp' && since > 0.5 && since < 1.4) fee.castTo(b.left + b.width / 2, b.top + b.height / 2, SPLASH, 1.4);
    if (mode === 'card' && since < 1.6) fee.castTo(b.left + b.width * 0.6, b.top + b.height * 0.4, SPLASH, 1.1);
    if (mode === 'oculus' && !lite && b.top < VH * 0.8 && b.top > VH * 0.14) fee.castTo(b.left + b.width * 0.497, b.top + b.height * 0.177, GOLD, 1.2);
  }
  set({ mirror, pose });
}

/* ══ JOURNEY ═════════════════════════════════════════════ */
function initJourney() {
  const glHost = $('.gl');
  return import('./journey.js').then(async ({ createJourney }) => { await task(); jg = await createJourney(glHost, CFG, { fine, still: !motion, lite, pixelRatio: dprCap(Q.j[0]) }); glHost.classList.add('is-ready');
    if (!motion) { const once = () => { J.top = $('.gl').getBoundingClientRect().top; jg.render(performance.now(), 1, J); }; once(); addEventListener('resize', once); } })
    .catch((e) => { console.warn('[gl]', e && e.message, e && e.stack); glHost.classList.add('is-failed'); });
}

/* ══ MAL-STATION ═════════════════════════════════════════ */
function initPainter() {
  const st = $('.paint__stage'); if (!st) return; let started = false;
  const start = () => { if (started) return; started = true; import('./painter.js').then(({ createPainter }) => { Painter = createPainter(st, { lite, pixelRatio: dprCap(Q.j[0]), onFirst: () => { st.classList.add('was-painted'); if (Fee) { Fee.scene('paint-done'); Fee.say('p1', 'Wow, sieht schon toll aus!', { life: 2 }); } } }); }).catch((e) => { console.warn('[painter]', e); st.classList.add('is-failed'); }); };
  // Im Leerlauf vorbereiten, nie während des Scrollens; spätestens kurz bevor man hinkommt
  idle(start, 15000);  /* nicht nach 4 s erzwingen: das fiel sonst oft mitten ins Scrollen der Becher-Strecke */
  new IntersectionObserver((en, io) => { if (en[0].isIntersecting) { start(); io.disconnect(); } }, { rootMargin: '900px' }).observe(st);
  $$('.pal button').forEach((b) => b.addEventListener('click', () => { $$('.pal button').forEach((x) => x.classList.toggle('is-on', x === b)); Painter && Painter.setColor(b.dataset.col); }));
  $$('[data-tool]').forEach((b) => b.addEventListener('click', () => { if (!Painter) return; const k = b.dataset.tool;
    if (k === 'magic') { st.classList.add('was-painted'); D.magic = true; D.pst = null; Fee && Fee.say('p2', 'Hokuspokus …', { life: 1 }); Painter.magic(() => { D.magic = false; if (Fee) { const [x, y] = Painter.target(); Fee.shock(x, y, '#FBD21B'); Fee.scene('paint-done'); Fee.say('p3', 'Ta-daa! Magst du das in echt?', { cta: 'Platz sichern →', life: 3 }); } }); }
    if (k === 'size') { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); b.classList.toggle('is-on', on); Painter.setSize(on ? 0.06 : 0.03); }
    if (k === 'fire') { const on = !Painter.isFired(); Painter.fire(on); b.setAttribute('aria-pressed', on); b.classList.toggle('is-on', on); if (on && Fee) { const [x, y] = Painter.target(); Fee.shock(x, y, '#FF8A3D'); } }
    if (k === 'clear') { Painter.clear(); st.classList.remove('was-painted'); const f = $('[data-tool="fire"]'); f.classList.remove('is-on'); f.setAttribute('aria-pressed', false); } }));
  $('[data-paint-book]').addEventListener('click', (e) => { e.preventDefault(); const design = Painter && Painter.painted() ? Painter.snapshot() : null; Booking && Booking.open({ design, x: e.clientX, y: e.clientY }); });
}

/* ══ INTRO: das Logo steht sofort, nichts wartet ═════════ */
function initIntro(jReady) {
  const intro = $('.intro'), go = () => { jReady.then(() => jg && jg.start()); };
  const handled = () => { try { sessionStorage.setItem('fl-intro', '1'); } catch (_) { /* privat */ } };
  if (!root.classList.contains('intro-on')) { root.classList.add('ready'); go(); Fee && Fee.ready.then(() => Fee.join()); intro && intro.remove(); return; }
  const svg = $('svg', intro), begin = performance.now(); let left = false; lenis && lenis.stop();
  const leave = () => { if (left) return; left = true; handled(); root.classList.add('ready'); go(); lenis && lenis.start();
    if (Fee) { if (Fee.loaded()) { const m = svg.getScreenCTM(); const fig = $('.i-fee', intro); if (m) { const cx = m.a * 680 + m.e, cy = m.d * 450 + m.f, s = Math.min(1.1, (m.a * 620) / Fee.size[1]) * 1.15; Fee.place(cx, cy, s); fig.style.opacity = 0; Fee.shock(cx, cy, '#FBD21B'); Fee.burst(cx, cy, SPLASH, 50, true); Fee.greet(); } else Fee.join(); } else Fee.ready.then(() => Fee.join()); }
    intro.classList.add('is-out'); setTimeout(() => { root.classList.remove('intro-on'); intro.remove(); }, 950); };
  const skip = () => leave();
  $('.intro__skip', intro).addEventListener('click', skip); intro.addEventListener('pointerdown', skip); addEventListener('wheel', skip, { once: true, passive: true }); addEventListener('keydown', skip, { once: true }); addEventListener('touchmove', skip, { once: true, passive: true });
  Promise.race([Promise.all([Fee ? Fee.ready : null, jReady]), delay(CFG.intro.maxMs)]).then(async () => { const wait = CFG.intro.minMs - (performance.now() - begin); if (wait > 0) await delay(wait); leave(); });
}

/* ══ TAKT ════════════════════════════════════════════════ */
let qN = 0, qS = 0, booted = 0;
function adaptQuality(ms) {
  if (!booted || document.hidden || ms > 250 || performance.now() - booted < 2500) return;
  qS += ms; qN++; if (qN < 45) return; const avg = qS / qN; qN = qS = 0;
  if (avg > 24 && Q.step < 2) { Q.step++; jg && jg.quality(dprCap(Q.j[Q.step])); Fee && Fee.quality(dprCap(Q.f[Q.step])); }
}
function tick(time, deltaMs) {
  const now = performance.now(), dt = Math.min(0.05, deltaMs / 1000), open = Booking && Booking.isOpen();
  if (Spots) Spots.read(now);
  if (lenis) lenis.raf(now);
  const y = lenis ? lenis.animatedScroll : window.scrollY;
  Stage && Stage.update(y, dt);
  updateChrome(y);
  if (jg && J.visible && !open) jg.render(now, dt * 60, J);
  Fee && Fee.frame(now, dt);
  adaptQuality(deltaMs);
}

/* ══ START ═══════════════════════════════════════════════ */
async function boot() {
  initFunction();
  if (!motion) { root.classList.remove('intro-on'); root.classList.add('ready'); $('.intro') && $('.intro').remove(); scene('static', () => { Chrome.docMax = Math.max(1, root.scrollHeight - VH); Chrome.jEnd = $('.journey').getBoundingClientRect().bottom + scrollY; addEventListener('scroll', () => updateChrome(scrollY), { passive: true }); updateChrome(scrollY); }); scene('journey', initJourney); scene('painter', initPainter); return; }

  gsap.registerPlugin(ST); gsap.defaults({ ease: 'expo.out' }); ST.config({ ignoreMobileResize: true });
  gsap.ticker.lagSmoothing(0);
  scene('lenis', () => { if (!fine || VW < 1024) return; lenis = new Lenis({ lerp: 0.12, wheelMultiplier: 0.95, autoRaf: false }); root.classList.add('lenis'); lenis.on('scroll', ST.update); });
  scene('anchors', () => document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a || a.classList.contains('skip') || a.hasAttribute('data-book') || a.hasAttribute('data-paint-book') || e.defaultPrevented) return; const id = a.getAttribute('href'), t = id.length > 1 && $(id); if (!t) return; e.preventDefault(); const top = id === '#top' ? 0 : t.getBoundingClientRect().top + scrollY - (id === '#ablauf' ? 0 : 40); lenis ? lenis.scrollTo(top, { duration: 2 }) : scrollTo({ top, behavior: 'smooth' }); }));
  addEventListener('bk', (e) => { const d = e.detail; if (d.type === 'open') lenis && lenis.stop(); if (d.type === 'close') lenis && lenis.start(); });

  const fatal = scene('stage', () => { Stage = initStage(); return true; }); if (!fatal) { root.classList.remove('motion', 'intro-on'); root.classList.add('static', 'ready'); return; }
  $('.h1-in') && $('.h1-in').addEventListener('animationend', (() => { const h = $('.h1-in'), last = $$('.rv-i', h).pop(); return (e) => { if (e.target === last) h.classList.add('is-done'); }; })());
  Fee = scene('fee', initFee) || null;
  const jReady = scene('journey', initJourney) || Promise.resolve();
  gsap.ticker.add(tick, false, true);
  scene('intro', () => initIntro(jReady));
  scene('punch', () => addEventListener('pointerdown', (e) => { if (!Fee) return; const t = e.target.closest && e.target.closest('a,button,summary'); if (e.target.closest && e.target.closest('.paint__stage')) return; Fee.burst(e.clientX, e.clientY, t ? SPLASH : GOLD, t ? 22 : 10, !!t); Fee.poke(e.clientX, e.clientY); }, { passive: true }));

  // Der Rest kommt häppchenweise, damit der Hauptthread frei bleibt
  for (const [n, fn] of [['reveal', initReveal], ['readlight', initReadlight], ['count', initCount], ['magnetic', initMagnetic], ['marquee', initMarquee], ['remise', initRemise], ['faq', initFaq], ['flood', initFlood], ['drips', initDrips], ['hz', initHz], ['cursor', initCursor], ['proof', initProof]]) { await task(); scene(n, fn); }
  await task(); ST.refresh(); Stage.measure();
  await task(); Spots = scene('spots', initSpots) || { fresh: false, read() {}, hit: () => 0, pick: (x, y) => ({ x, y, area: 0 }) };
  booted = performance.now();
  scene('painter', initPainter);
  let t = 0; const later = () => { clearTimeout(t); t = setTimeout(() => ST.refresh(), 150); };
  document.fonts && document.fonts.ready.then(later); addEventListener('load', later, { once: true });
  if (AUDIT) window.__fl = { J, D, get Fee() { return Fee; }, get jg() { return jg; }, Q, get bubble() { return Fee && Fee.bubble; }, get painter() { return Painter; } };
}
boot().catch((e) => { console.error(e); root.classList.remove('intro-on', 'motion'); root.classList.add('static', 'ready'); });
