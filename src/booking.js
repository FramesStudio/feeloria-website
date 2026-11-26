/* booking.js — Buchungstool in 3 Schritten, läuft ohne Animationsbibliothek und ohne 3D.
   Ohne Backend geht die Anfrage als vorausgefüllte E-Mail raus; BOOKING.endpoint aktiviert den echten Versand.
   Ereignisse: window 'bk' mit detail { type: 'open'|'step'|'pick'|'done'|'close', step, state } */
export const BOOKING = {
  endpoint: null,          // [PLATZHALTER] URL des Buchungs-Backends (POST JSON). null = vorausgefüllte E-Mail
  mail: 'info@feeloria.de', phone: '+4915159470324', phoneLabel: '01515 9470324',
  firstDate: null,         // [PLATZHALTER] 'YYYY-MM-DD' = erster buchbarer Tag, z. B. nach dem Umbau. null = ab morgen
  monthsAhead: 5, ticket: 15, capacity: 12,
  demoSeats: true,         // [PLATZHALTER] Beispiel-Belegung, bis das echte Buchungssystem angebunden ist
  burnTime: 'ca. 4 Wochen',
  hours: { 3: [['17:00', '20:00']], 4: [['17:00', '20:00']], 5: [['15:00', '18:00'], ['19:00', '22:00']], 6: [['10:00', '13:00'], ['15:00', '18:00']], 0: [['10:00', '13:00'], ['14:00', '17:00']] },
};
const TYPES = [
  { id: 'auszeit', t: 'Kreative Auszeit', d: 'Allein oder zu zweit', c: '#46992A', direct: true },
  { id: 'freunde', t: 'Mit Freund*innen', d: 'Mädelsabend, Familie', c: '#3B9AD5', direct: true },
  { id: 'jga', t: 'JGA', d: 'Die ganze Crew', c: '#FB6B58', direct: false },
  { id: 'kids', t: 'Kindergeburtstag', d: 'Wir planen mit euch', c: '#FBD21B', direct: false },
  { id: 'firma', t: 'Firma & Team', d: 'Event mit Ergebnis', c: '#9B7AA6', direct: false },
  { id: 'kita', t: 'Kita & Schule', d: 'Projekt oder Ausflug', c: '#7DBA21', direct: false },
];
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], WDL = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'], MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const pad = (n) => String(n).padStart(2, '0'), iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dateNice = (d) => `${WD[d.getDay()]}, ${d.getDate()}. ${MON[d.getMonth()]}`;
const firstDay = () => { if (BOOKING.firstDate) { const d = new Date(BOOKING.firstDate + 'T12:00:00'); const n = new Date(); return d > n ? d : new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 12); } const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 12); };
/* Beispiel-Belegung: stabil pro Datum und Slot, ersetzt später die echten Daten */
const seats = (d, i) => { if (!BOOKING.demoSeats) return BOOKING.capacity; const s = iso(d) + i; let h = 7; for (let k = 0; k < s.length; k++) h = (h * 31 + s.charCodeAt(k)) >>> 0; h = ((h ^ (h >>> 7)) >>> 0) % 100; return h < 9 ? 0 : h < 34 ? 1 + (h % 4) : 5 + (h % (BOOKING.capacity - 4)); };
const openDay = (d) => !!BOOKING.hours[d.getDay()];

export function nextSlots(n = 3, persons = 1) {
  const out = [], d = firstDay();
  for (let i = 0; i < 90 && out.length < n; i++) { const day = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, 12); const h = BOOKING.hours[day.getDay()]; if (!h) continue; h.forEach((s, k) => { if (out.length < n && seats(day, k) >= persons) out.push({ day, k, s }); }); }
  return out;
}

export function initBooking() {
  const S = { step: 0, type: 'auszeit', persons: 2, day: null, slot: null, flexible: false, name: '', email: '', phone: '', note: '', privacy: false, design: null, sent: false };
  const T = () => TYPES.find((x) => x.id === S.type), isDirect = () => T().direct;
  const emit = (type) => dispatchEvent(new CustomEvent('bk', { detail: { type, step: S.step, state: S } }));

  const el = document.createElement('div'); el.className = 'bk'; el.id = 'bk'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'bk-title'); el.hidden = true;
  el.innerHTML = `<div class="bk__shell">
    <header class="bk__top"><svg class="bk__logo" viewBox="100 440 730 245" aria-hidden="true"><use href="#lg-word" fill="currentColor"/></svg>
      <ol class="bk__prog" aria-label="Fortschritt"><li>Wer</li><li>Wann</li><li>Du</li></ol>
      <button class="bk__x" type="button" aria-label="Buchung schließen"><span></span><span></span></button></header>
    <div class="bk__main">
      <form class="bk__form" novalidate><div class="bk__panes"></div>
        <div class="bk__nav"><button type="button" class="bk__back">← Zurück</button><button type="submit" class="btn btn--go bk__next"><span class="bk__next-t">Weiter</span> <span class="arr">→</span></button></div>
      </form>
      <aside class="bk__side">
        <div class="tk"><div class="tk__head"><svg viewBox="100 440 730 245" aria-hidden="true"><use href="#lg-word" fill="currentColor"/></svg><span class="mono">Atelier-Ticket</span></div>
          <div class="tk__art"></div><dl class="tk__rows"></dl><div class="tk__sum"></div><div class="tk__bar" aria-hidden="true"></div></div>
        <ul class="bk__trust"><li><b>★ 4,9</b> bei Google</li><li>Bezahlung vor Ort: bar oder EC</li><li>Keine Vorkenntnisse nötig</li><li>Absage bis 24 Std. vorher kostenfrei</li></ul>
        <a class="bk__call" href="tel:${BOOKING.phone}">Lieber anrufen? <b>${BOOKING.phoneLabel}</b></a>
      </aside>
    </div></div>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s), panes = $('.bk__panes'), form = $('.bk__form'), rows = $('.tk__rows'), sum = $('.tk__sum'), art = $('.tk__art'), nextBtn = $('.bk__next'), backBtn = $('.bk__back'), nextT = $('.bk__next-t');
  { const bar = $('.tk__bar'); let h = ''; for (let i = 0; i < 46; i++) h += `<i style="width:${1 + ((i * 7) % 4)}px"></i>`; bar.innerHTML = h; }

  /* ── Schritte ── */
  let viewMonth = null;
  const stepWho = () => `<div class="pane" data-pane="0">
      <h2 id="bk-title">Worauf hast du <em>Lust?</em></h2>
      <div class="types">${TYPES.map((x) => `<button type="button" class="type${S.type === x.id ? ' is-on' : ''}" data-type="${x.id}" aria-pressed="${S.type === x.id}" style="--c:${x.c}"><i></i><b>${x.t}</b><span>${x.d}</span></button>`).join('')}</div>
      <div class="people"><div><b>Wie viele seid ihr?</b><span class="people__hint"></span></div>
        <div class="stepper"><button type="button" data-p="-1" aria-label="Eine Person weniger">−</button><output class="stepper__n" aria-live="polite">${S.persons}</output><button type="button" data-p="1" aria-label="Eine Person mehr">+</button></div></div>
    </div>`;
  const quick = () => nextSlots(3, S.persons).map((q) => `<button type="button" class="quick" data-q="${iso(q.day)}|${q.k}"><b>${WD[q.day.getDay()]} ${q.day.getDate()}.${q.day.getMonth() + 1}.</b> ${q.s[0]} Uhr</button>`).join('');
  const stepWhen = () => `<div class="pane" data-pane="1">
      <h2 id="bk-title">${isDirect() ? 'Wann passt es <em>dir?</em>' : 'Euer <em>Wunschtermin?</em>'}</h2>
      <div class="quicks"><span class="mono">Schnell gewählt</span>${quick()}</div>
      <div class="cal"><div class="cal__head"><button type="button" class="cal__nav" data-m="-1" aria-label="Voriger Monat">←</button><b class="cal__title"></b><button type="button" class="cal__nav" data-m="1" aria-label="Nächster Monat">→</button></div>
        <div class="cal__grid" role="grid"></div></div>
      <div class="slots" aria-live="polite"></div>
      ${BOOKING.demoSeats ? '<p class="bk__demo">Beispiel-Belegung: wird mit dem Buchungssystem verbunden.</p>' : ''}
    </div>`;
  const stepYou = () => `<div class="pane" data-pane="2">
      <h2 id="bk-title">Fast <em>geschafft!</em></h2>
      <div class="fields">
        <label class="f"><span>Dein Name</span><input name="name" autocomplete="name" required value="${esc(S.name)}"><small></small></label>
        <label class="f"><span>E-Mail</span><input name="email" type="email" autocomplete="email" required value="${esc(S.email)}"><small></small></label>
        <label class="f"><span>Telefon <i>für Rückfragen, optional</i></span><input name="phone" type="tel" autocomplete="tel" value="${esc(S.phone)}"><small></small></label>
        <label class="f f--wide"><span>${isDirect() ? 'Noch ein Wunsch? <i>optional</i>' : 'Erzählt kurz: Anlass, Alter, Wünsche'}</span><textarea name="note" rows="2">${esc(S.note)}</textarea></label>
        <label class="check"><input type="checkbox" name="privacy" ${S.privacy ? 'checked' : ''}><span>Ich bin mit der Verarbeitung meiner Angaben für die Terminanfrage einverstanden. <a href="#" data-privacy>Datenschutz [PLATZHALTER]</a></span><small></small></label>
      </div>
      <p class="bk__note">Aktuell dauert das Brennen ${BOOKING.burnTime}. Wir melden uns, sobald dein Stück abholbereit ist.</p>
    </div>`;
  const stepDone = () => { const d = S.day; return `<div class="pane pane--done" data-pane="3">
      <div class="done__burst" aria-hidden="true"></div><h2 id="bk-title">${BOOKING.endpoint ? 'Danke' : 'Super'}, ${esc(S.name.split(' ')[0] || 'du')}!</h2>
      <p class="done__lead">${BOOKING.endpoint ? 'Deine Anfrage ist bei uns. Wir bestätigen dir den Termin per E-Mail.' : 'Deine E-Mail ist vorbereitet. Einfach im Mailprogramm absenden, und wir bestätigen dir den Termin.'}</p>
      <div class="done__acts"><a class="btn btn--go done__ics" download="feeloria-termin.ics" href="#">In den Kalender <span class="arr">→</span></a>
      ${BOOKING.endpoint ? '' : `<a class="btn btn--line" href="${mailto()}">E-Mail nochmal öffnen</a>`}</div>
      ${d ? `<p class="done__when">${dateNice(d)} · ${S.slot ? S.slot[0] + ' Uhr' : ''} · Lindenstr. 3A, Lohne</p>` : ''}
    </div>`; };

  function renderPane() {
    panes.innerHTML = [stepWho, stepWhen, stepYou, stepDone][S.step]();
    el.dataset.step = S.step;
    el.querySelectorAll('.bk__prog li').forEach((li, i) => { li.classList.toggle('is-on', i === S.step); li.classList.toggle('is-done', i < S.step); if (i === S.step) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    backBtn.style.visibility = S.step === 0 || S.step === 3 ? 'hidden' : 'visible'; $('.bk__nav').style.display = S.step === 3 ? 'none' : '';
    if (S.step === 0) peopleHint();
    if (S.step === 1) { if (!S.day) { const q = nextSlots(1, S.persons)[0]; S.day = q ? q.day : firstDay(); } viewMonth = new Date(S.day.getFullYear(), S.day.getMonth(), 1, 12); renderCal(); renderSlots(); }
    if (S.step === 3) { const a = $('.done__ics'); a && (a.href = icsUrl()); }
    nextLabel(); renderTicket();
    panes.firstElementChild.animate && panes.firstElementChild.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: 'cubic-bezier(.2,.7,.1,1)' });
    const h = panes.querySelector('h2'); if (h && open_) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    emit('step');
  }
  function nextLabel() { nextT.textContent = S.step === 2 ? (isDirect() ? 'Platz anfragen' : 'Anfrage senden') : S.step === 1 ? 'Weiter zu deinen Daten' : 'Weiter zum Termin'; nextBtn.disabled = S.step === 1 && !S.slot && !S.flexible; }
  function peopleHint() { const h = $('.people__hint'); if (h) h.textContent = isDirect() ? 'Jede*r bemalt ein eigenes Stück.' : 'Wir melden uns mit einem Vorschlag.'; }

  function renderCal() {
    const grid = $('.cal__grid'), t = $('.cal__title'); if (!grid) return;
    t.textContent = `${MON[viewMonth.getMonth()]} ${viewMonth.getFullYear()}`;
    const first = firstDay(), start = new Date(viewMonth), offset = (start.getDay() + 6) % 7, days = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0).getDate();
    let h = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((x) => `<span class="cal__wd">${x}</span>`).join('') + '<span></span>'.repeat(offset);
    for (let i = 1; i <= days; i++) { const d = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), i, 12), past = d < new Date(first.getFullYear(), first.getMonth(), first.getDate()), op = openDay(d) && !past, sel = S.day && iso(S.day) === iso(d);
      let free = 0; if (op) BOOKING.hours[d.getDay()].forEach((_, k) => { free = Math.max(free, seats(d, k)); });
      const can = op && free >= (isDirect() ? S.persons : 1);
      h += `<button type="button" class="cal__d${sel ? ' is-on' : ''}${can ? '' : ' is-off'}" ${can ? '' : 'disabled'} data-d="${iso(d)}" aria-label="${dateNice(d)}${can ? '' : ', nicht verfügbar'}" aria-pressed="${!!sel}">${i}</button>`; }
    grid.innerHTML = h;
    const nav = el.querySelectorAll('.cal__nav'), lim = new Date(first.getFullYear(), first.getMonth() + BOOKING.monthsAhead, 1); nav[0].disabled = viewMonth <= new Date(first.getFullYear(), first.getMonth(), 1, 12); nav[1].disabled = viewMonth >= lim;
  }
  function renderSlots() {
    const box = $('.slots'); if (!box) return; const d = S.day, hrs = d && BOOKING.hours[d.getDay()];
    if (!hrs) { box.innerHTML = '<p class="slots__empty">An diesem Tag ist das Studio geschlossen.</p>'; return; }
    box.innerHTML = `<span class="mono">${dateNice(d)}</span>` + hrs.map((s, k) => { const n = seats(d, k), ok = n >= (isDirect() ? S.persons : 1), on = S.slot && S.slot.k === k && S.slot.d === iso(d); const lab = !ok ? 'voll' : BOOKING.demoSeats ? (n <= 4 ? `noch ${n} Plätze` : 'Plätze frei') : '';
      return `<button type="button" class="slot${on ? ' is-on' : ''}" ${ok ? '' : 'disabled'} data-k="${k}" aria-pressed="${!!on}"><b>${s[0]} – ${s[1]}</b><span class="${ok && n <= 4 ? 'is-few' : ''}">${lab}</span></button>`; }).join('');
  }
  function renderTicket() {
    const t = T(), rowsH = [['Anlass', t.t], ['Personen', S.persons]];
    if (S.day && S.step > 0) rowsH.push(['Termin', S.slot ? `${dateNice(S.day)}, ${S.slot[0]} Uhr` : dateNice(S.day)]);
    rows.innerHTML = rowsH.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('');
    if (isDirect()) { const ticket = S.persons * BOOKING.ticket; sum.innerHTML = `<div class="tk__line"><span>${S.persons} × Atelier-Ticket</span><b>${ticket} €</b></div><div class="tk__line tk__line--s"><span>inkl. 3 Std., Farben, Glasur &amp; Brand, Heißgetränk</span></div><div class="tk__line tk__line--s"><span>+ Rohling deiner Wahl vor Ort</span><span>3 – 50 €</span></div><div class="tk__pay">Heute zahlst du <b>nichts</b>.</div>`; }
    else sum.innerHTML = `<div class="tk__line"><span>Paket &amp; Preis</span><b>nach Absprache</b></div><div class="tk__line tk__line--s"><span>Basis: ${BOOKING.ticket} € p. P. + Rohling 3 – 50 €</span></div><div class="tk__pay">Unverbindliche <b>Anfrage</b>.</div>`;
    art.innerHTML = S.design ? `<img src="${S.design}" alt="Dein Motiv aus der Mal-Station"><span class="mono">Dein Entwurf</span>` : '';
    art.classList.toggle('has-art', !!S.design);
  }

  /* ── Versand ── */
  const summaryText = () => { const t = T(); return [`Anlass: ${t.t}`, `Personen: ${S.persons}`, S.day ? `Wunschtermin: ${dateNice(S.day)}${S.slot ? `, ${S.slot[0]}–${S.slot[1]} Uhr` : ''}` : '', `Name: ${S.name}`, `E-Mail: ${S.email}`, S.phone ? `Telefon: ${S.phone}` : '', S.note ? `Nachricht: ${S.note}` : ''].filter(Boolean).join('\n'); };
  const mailto = () => `mailto:${BOOKING.mail}?subject=${encodeURIComponent(`Terminanfrage: ${T().t}${S.day ? ', ' + dateNice(S.day) : ''}`)}&body=${encodeURIComponent(`Hallo Feeloria-Team,\n\nich möchte gern einen Termin anfragen:\n\n${summaryText()}\n\nLiebe Grüße\n${S.name}`)}`;
  const icsUrl = () => { if (!S.day || !S.slot) return '#'; const d = iso(S.day).replace(/-/g, ''), f = (x) => x.replace(':', '') + '00'; const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Feeloria//Termin//DE', 'BEGIN:VEVENT', `UID:${Date.now()}@feeloria.de`, `DTSTART:${d}T${f(S.slot[0])}`, `DTEND:${d}T${f(S.slot[1])}`, 'SUMMARY:Keramik bemalen bei Feeloria (Anfrage)', 'LOCATION:Feeloria\\, Lindenstr. 3A\\, 49393 Lohne', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'); return URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); };
  async function send() {
    if (BOOKING.endpoint) { try { await fetch(BOOKING.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: S.type, persons: S.persons, date: S.day && iso(S.day), slot: S.slot && S.slot.slice(0, 2), name: S.name, email: S.email, phone: S.phone, note: S.note }) }); } catch (_) { location.href = mailto(); } }
    else location.href = mailto();
    S.sent = true; S.step = 3; renderPane(); emit('done');
  }
  function validate() {
    let ok = true, firstBad = null; const mark = (name, msg) => { const i = form.elements[name], box = i.closest('.f,.check'), sm = box.querySelector('small'); i.setAttribute('aria-invalid', msg ? 'true' : 'false'); sm.textContent = msg || ''; box.classList.toggle('is-bad', !!msg); if (msg) { ok = false; firstBad = firstBad || i; } };
    mark('name', S.name.trim().length > 1 ? '' : 'Wie dürfen wir dich nennen?');
    mark('email', /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(S.email) ? '' : 'Bitte eine gültige E-Mail-Adresse.');
    mark('privacy', S.privacy ? '' : 'Bitte kurz bestätigen.');
    firstBad && firstBad.focus(); return ok;
  }

  /* ── Bedienung ── */
  el.addEventListener('click', (e) => {
    const t = e.target.closest('button,a'); if (!t) return;
    if (t.matches('.bk__x')) return close();
    if (t.matches('[data-privacy]')) { e.preventDefault(); return; }
    if (t.dataset.type) { S.type = t.dataset.type; S.slot = null; S.persons = T().direct ? Math.min(S.persons, 12) : Math.max(S.persons, 6); el.querySelectorAll('.type').forEach((b) => { const on = b === t; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); }); $('.stepper__n').textContent = S.persons; peopleHint(); renderTicket(); nextLabel(); emit('pick'); return; }
    if (t.dataset.p) { const max = isDirect() ? BOOKING.capacity : 40; S.persons = Math.max(1, Math.min(max, S.persons + +t.dataset.p)); const n = $('.stepper__n'); n.textContent = S.persons; n.animate && n.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(.3,1.6,.4,1)' }); S.slot = null; peopleHint(); renderTicket(); return; }
    if (t.dataset.m) { viewMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + +t.dataset.m, 1, 12); renderCal(); return; }
    if (t.dataset.d) { S.day = new Date(t.dataset.d + 'T12:00:00'); S.slot = null; renderCal(); renderSlots(); renderTicket(); nextLabel(); emit('pick'); return; }
    if (t.dataset.k != null && t.classList.contains('slot')) { const k = +t.dataset.k; S.slot = [...BOOKING.hours[S.day.getDay()][k]]; S.slot.k = k; S.slot.d = iso(S.day); renderSlots(); renderTicket(); nextLabel(); emit('pick'); return; }
    if (t.dataset.q) { const [d, k] = t.dataset.q.split('|'); S.day = new Date(d + 'T12:00:00'); viewMonth = new Date(S.day.getFullYear(), S.day.getMonth(), 1, 12); S.slot = [...BOOKING.hours[S.day.getDay()][+k]]; S.slot.k = +k; S.slot.d = d; renderCal(); renderSlots(); renderTicket(); nextLabel(); emit('pick'); return; }
    if (t.matches('.bk__back')) { S.step = Math.max(0, S.step - 1); renderPane(); }
  });
  form.addEventListener('input', (e) => { const i = e.target; if (i.name in S) { S[i.name] = i.type === 'checkbox' ? i.checked : i.value; if (i.getAttribute('aria-invalid') === 'true') { i.setAttribute('aria-invalid', 'false'); const b = i.closest('.f,.check'); b.classList.remove('is-bad'); b.querySelector('small').textContent = ''; } } });
  form.addEventListener('submit', (e) => { e.preventDefault(); if (S.step < 2) { S.step++; renderPane(); return; } if (S.step === 2 && validate()) send(); });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); if (e.key === 'Tab') { const f = [...el.querySelectorAll('button:not([disabled]),a[href],input,textarea')].filter((x) => x.offsetParent); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } } });

  let open_ = false, lastFocus = null;
  function open({ type, design, x, y } = {}) {
    if (open_) return; lastFocus = document.activeElement;
    if (S.sent) { S.sent = false; S.step = 0; S.slot = null; }
    if (type && TYPES.find((t) => t.id === type)) { S.type = type; S.persons = T().direct ? Math.max(S.persons, 1) : Math.max(S.persons, 6); }
    if (design) S.design = design;
    el.style.setProperty('--ox', (x ?? innerWidth / 2) + 'px'); el.style.setProperty('--oy', (y ?? innerHeight / 2) + 'px');
    el.hidden = false; document.documentElement.classList.add('bk-open'); open_ = true;
    renderPane(); requestAnimationFrame(() => { el.classList.add('is-open'); requestAnimationFrame(() => { const h = panes.querySelector('h2'); h && h.focus({ preventScroll: true }); }); });
    emit('open');
  }
  function close() {
    if (!open_) return; open_ = false; el.classList.remove('is-open'); document.documentElement.classList.remove('bk-open'); emit('close');
    setTimeout(() => { if (!open_) el.hidden = true; }, 700); lastFocus && lastFocus.focus && lastFocus.focus({ preventScroll: true });
  }
  document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('[data-book]'); if (!a) return; e.preventDefault(); open({ type: a.dataset.book || undefined, x: e.clientX, y: e.clientY }); });
  if (location.hash === '#buchen') requestAnimationFrame(() => open());
  return { open, close, state: S, setDesign(d) { S.design = d; }, isOpen: () => open_, ticketRect: () => $('.tk').getBoundingClientRect() };
}
