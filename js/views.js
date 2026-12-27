import * as S from './store.js';
import * as G from './google.js';
import { esc, today, addDays, addMonths, weekStart, weekday, fmt, relDay, DAYS, mins, hhmm, p2, iso, diffDays, plural, occurrences, holiday, md, noteTags, safeUrl, host, REPS } from './util.js';
import { icon } from './icons.js';
import { native, info } from './native.js';
import { btn, empty, opts, field, inp } from './ui.js';

export const ui = { cur: today(), sel: today(), noteTag: '', arch: false, q: '', month: today().slice(0, 7), weather: null, files: '', people: '', ...S.local.view };
export const eur = n => n.toLocaleString('sl-SI', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const head = (t, sub, acts = '') => `<header class="vh"><div><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="acts">${acts}</div></header>`;
const seg = (act, cur, o) => `<div class="seg" role="group">${Object.entries(o).map(([k, n]) => `<button type="button" data-act="${act}" data-v="${k}" aria-pressed="${String(k === cur)}">${n}</button>`).join('')}</div>`;
export const proj = id => S.get('projects', id);

/* ---------- Skupni podatki ---------- */
export function eventsIn(from, to) {
  const out = [];
  for (const e of S.all('events')) {
    const dur = diffDays(e.date, e.endDate || e.date);
    for (const d of occurrences(e.date, e.rep, addDays(from, -dur), to, e.until)) out.push({ ...e, start0: e.date, date: d, endDate: addDays(d, dur), css: `var(--c${e.color || 1})` });
  }
  if (G.hasCal()) for (const e of S.local.gcal.events) if (e.date <= to && e.endDate >= from) out.push({ ...e, css: /^#[\da-f]{3,8}$/i.test(e.color) ? e.color : 'var(--c2)' });
  for (const b of S.local.bdays || []) for (let y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) {
    const d = `${y}-${b.md}`; if (d >= from && d <= to) out.push({ id: 'b', bday: true, ro: true, title: `${b.name}${b.y ? ` (${y - b.y})` : ''} – rojstni dan`, date: d, endDate: d, time: '', css: 'var(--c4)' });
  }
  return out.filter(e => e.endDate >= from).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
}
export const onDay = (ev, d) => ev.filter(e => e.date <= d && e.endDate >= d && !(e.time && e.endDate === d && e.date < d && e.end === '00:00'));
const span = (e, d) => { const a = e.date === d ? mins(e.time) : 0, b = e.endDate === d ? mins(e.end) : 1440; return [a, Math.max(b, a + 15)]; };
function lanes(ev, d) {
  const r = ev.map(e => { const [a, b] = span(e, d); return { e, a, b }; }).sort((x, y) => x.a - y.a || y.b - x.b); let group = [], end = -1;
  const flush = () => { const n = Math.max(0, ...group.map(x => x.lane + 1)); group.forEach(x => { x.n = n; }); group = []; };
  for (const x of r) { if (x.a >= end) flush(); const used = group.filter(y => y.b > x.a).map(y => y.lane); x.lane = 0; while (used.includes(x.lane)) x.lane++; group.push(x); end = Math.max(end, x.b); }
  flush(); return r;
}
const evData = e => `data-act="${e.bday ? 'noop' : 'editEvent'}" data-id="${esc(e.id)}" data-date="${e.date}"`;
const evTime = (e, d) => (!e.time ? 'ves dan' : e.date < d ? 'do ' + e.end : e.time + (e.endDate === d && e.end !== e.time ? '–' + e.end : ''));
export const evRow = (e, d) => `<button type="button" class="ev" ${evData(e)} style="--k:${esc(e.css)}"><time>${evTime(e, d)}</time><span><b>${esc(e.title)}</b>${e.loc ? `<small>${esc(e.loc)}</small>` : ''}</span></button>`;

const sortT = (a, b) => (a.due || '9').localeCompare(b.due || '9') || (a.prio || 9) - (b.prio || 9) || (a.time || '99').localeCompare(b.time || '99') || (a.title || '').localeCompare(b.title || '', 'sl');
export const openTasks = () => S.all('tasks').filter(t => t.status !== 'done').sort(sortT);
export function taskRow(t, drag) {
  const p = proj(t.project), subs = t.subs || [], late = t.status !== 'done' && t.due && t.due < today();
  return `<div class="task ${t.status === 'done' ? 'done' : ''}" ${drag ? `draggable="true" data-drag="${esc(t.id)}"` : ''}>
    <button type="button" class="tick p${t.prio || 0}" role="checkbox" aria-checked="${t.status === 'done'}" aria-label="Opravljeno: ${esc(t.title)}" data-act="toggleTask" data-id="${esc(t.id)}">${icon('tick')}</button>
    <button type="button" class="tb" data-act="editTask" data-id="${esc(t.id)}"><b>${esc(t.title)}</b><span class="meta">
      ${t.due ? `<span class="${late ? 'late' : t.due === today() ? 'now' : ''}">${relDay(t.due)}${t.time ? ' ob ' + esc(t.time) : ''}</span>` : ''}${t.rep ? `<span title="${REPS[t.rep]}">${icon('habit')}</span>` : ''}
      ${subs.length ? `<span>${subs.filter(s => s.d).length}/${subs.length}</span>` : ''}${p ? `<span class="pr" style="--k:var(--c${p.color})">${esc(p.name)}</span>` : ''}${(t.tags || []).map(x => `<span>#${esc(x)}</span>`).join('')}${t.note ? icon('note') : ''}</span></button>${t.status === 'done' ? '' : btn('later', 'clock', 'Prestavi', `data-id="${esc(t.id)}"`)}</div>`;
}
export const favicon = l => `<span class="fav" style="--k:var(--c${([...host(l.url)].reduce((a, c) => a + c.charCodeAt(0), 0) % 8) + 1})">${esc((l.title || host(l.url) || '?')[0].toUpperCase())}${S.set().favicons ? `<img src="https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(host(l.url))}" alt="" loading="lazy">` : ''}</span>`;
const linkA = l => `<a class="lk" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">${favicon(l)}<span><b>${esc(l.title)}</b><small>${esc(host(l.url))}</small></span></a>`;

/* ---------- Danes ---------- */
const WX = c => (c === 0 ? ['sun', 'jasno'] : c <= 2 ? ['partly', 'delno oblačno'] : c === 3 ? ['cloud', 'oblačno'] : c <= 48 ? ['fog', 'megla'] : (c >= 71 && c <= 77) || c === 85 || c === 86 ? ['snow', 'sneg'] : c >= 95 ? ['storm', 'nevihte'] : ['rain', c < 60 ? 'rosenje' : 'dež']);
function strip(ev, d) {
  const L = lanes(ev.filter(e => e.time), d), now = new Date(), n = now.getHours() * 60 + now.getMinutes();
  const a = Math.floor(Math.min(420, n, ...L.map(x => x.a)) / 60), b = Math.ceil(Math.max(1260, n, ...L.map(x => x.b)) / 60), pc = m => ((m - a * 60) / ((b - a) * 60)) * 100, rows = Math.max(1, ...L.map(x => x.lane + 1));
  const hrs = []; for (let h = a; h <= b; h++) hrs.push(`<i style="left:${pc(h * 60)}%" class="${(h - a) % 2 ? 'odd' : ''}"><span>${h === b ? '' : h}</span></i>`);
  return `<div class="strip" style="--rows:${rows}"><div class="hrs">${hrs.join('')}</div>${L.map(x => `<button type="button" ${evData(x.e)} class="blk" style="--k:${esc(x.e.css)};left:${pc(x.a)}%;width:${pc(x.b) - pc(x.a)}%;top:${x.lane * 46}px" title="${esc(evTime(x.e, d) + ' ' + x.e.title)}"><b>${esc(x.e.title)}</b><small>${evTime(x.e, d)}</small></button>`).join('')}<div class="nowl" style="left:${pc(n)}%"></div>${L.length ? '' : '<p class="free">Brez dogodkov z uro. Dan je tvoj.</p>'}</div>`;
}
export const streak = h => { let n = 0, d = today(); if (!h.log?.[d]) d = addDays(d, -1); for (let i = 0; i < 3650; i++, d = addDays(d, -1)) { if (h.log?.[d]) n++; else if ((h.days || [0, 1, 2, 3, 4, 5, 6]).includes(weekday(d))) break; } return n; };
const CAP = { task: ['Opravilo', 'Npr. servis jutri ob 9h'], note: ['Zapisek', 'Kaj si želiš zapomniti?'], event: ['Dogodek', 'Npr. frizer v petek ob 16h'] };
export const place = () => (S.set().autoCity && S.local.place) || S.set().city;
function home() {
  const s = S.set(), d = today(), h = new Date().getHours(), ev = eventsIn(d, addDays(d, 7)), now = onDay(ev, d), open = openTasks(), w = ui.weather, k = CAP[S.local.cap] ? S.local.cap : 'task', shown = x => !(s.hide || []).includes(x);
  const late = open.filter(t => t.due && t.due < d), T = open.filter(t => t.due === d), undated = open.filter(t => !t.due), hol = holiday(d);
  // Dan kot en sam seznam: celodnevno, nato dogodki in opravila po uri, nato opravila brez ure
  const mix = (l, t, x) => [...l.map(e => [e.time && e.date === x ? e.time : '', evRow(e, x)]), ...t.map(y => [y.time || '99', taskRow(y)])].sort((a, b) => a[0].localeCompare(b[0])).map(y => y[1]).join('');
  const next = []; for (let i = 1; i <= 7; i++) { const x = addDays(d, i), l = onDay(ev, x).filter(e => e.date === x), t = open.filter(y => y.due === x); if (l.length + t.length) next.push(`<h3>${relDay(x)}${holiday(x) ? ', ' + holiday(x) : ''}</h3>${mix(l, t, x)}`); }
  const hb = shown('navade') ? S.all('habits').filter(x => (x.days || [0, 1, 2, 3, 4, 5, 6]).includes(weekday(d))) : [], notes = S.all('notes').filter(n => !n.archived).sort((a, b) => !!b.pin - !!a.pin || b.updated - a.updated).slice(0, 5), links = shown('povezave') ? S.all('links').filter(l => l.fav) : [];
  const greet = h < 5 ? 'Lahko noč' : h < 10 ? 'Dobro jutro' : h < 18 ? 'Dober dan' : 'Dober večer';
  return `<section class="hero"><div class="ht"><div><p>${greet}${s.name ? ', ' + esc(s.name) : ''}${hol ? '. ' + hol : ''}</p><h1>${fmt(d, { weekday: 'long' })}, ${fmt(d)}</h1></div>
    ${w ? `<button type="button" class="wx" data-act="wx" aria-label="Vremenska napoved">${icon(WX(w.code)[0])}<span><b>${Math.round(w.t)}°</b><span>${esc(place().name || 'Moja lokacija')}<em>, ${WX(w.code)[1]}</em></span></span></button>` : ''}</div>
    <form class="cap" data-form="cap"><div class="row"><input id="cap" name="q" autocomplete="off" enterkeyhint="done" aria-label="Hitri vnos" placeholder="${CAP[k][1]}">${btn('dictate', 'mic', 'Narekuj', 'data-for="cap"')}<button class="ib go" type="submit" aria-label="Dodaj" title="Dodaj">${icon('plus')}</button></div><div class="ks" role="group" aria-label="Vrsta vnosa">${Object.entries(CAP).map(([x, n]) => `<button type="button" data-act="cap" data-v="${x}" aria-pressed="${x === k}">${n[0]}</button>`).join('')}</div></form>
    ${now.some(e => e.time) ? strip(now, d) : ''}</section>
  <div class="hm"><div class="stack">${G.native && !G.hasCal() && !S.local.noCal ? `<section class="card ask"><p>Prikažem lahko tudi dogodke iz Google Koledarja na telefonu.</p><div class="bar">${btn('devCal', 'cal', 'Poveži koledar', '', 'b pri')}${btn('noCal', 'x', 'Ne zdaj', '', 'b')}</div></section>` : ''}
    <section class="card"><header><h2>Danes</h2>${late.length ? btn('allToday', 'clock', 'Zapadlo prestavi na danes', '', 'b sm') : ''}</header>${late.length ? `<h3 class="late">Zapadlo</h3>${late.map(t => taskRow(t)).join('')}${now.length + T.length ? '<h3>Danes</h3>' : ''}` : ''}${mix(now, T, d) || (late.length ? '' : empty('check', 'Danes nimaš ničesar na seznamu.'))}</section>
    ${next.length ? `<section class="card"><header><h2>Prihodnjih 7 dni</h2><a href="#koledar">Koledar</a></header>${next.join('')}</section>` : ''}
    ${undated.length ? `<section class="card"><header><h2>Brez datuma</h2><a href="#opravila">Vsa opravila</a></header>${undated.slice(0, 6).map(t => taskRow(t)).join('')}</section>` : ''}</div>
  <div class="stack">${hb.length ? `<section class="card"><header><h2>Navade</h2><a href="#navade">Vse navade</a></header>${hb.map(x => `<button type="button" class="hb ${x.log?.[d] ? 'on' : ''}" style="--k:var(--c${x.color || 3})" data-act="habit" data-id="${esc(x.id)}" data-date="${d}" aria-pressed="${!!x.log?.[d]}"><i>${icon('tick')}</i><b>${esc(x.name)}</b><span>${streak(x) ? plural(streak(x), 'dan', 'dneva', 'dni', 'dni') + ' zapored' : ''}</span></button>`).join('')}</section>` : ''}
    <section class="card"><header><h2>Zapiski</h2><a href="#zapiski">Vsi zapiski</a></header>${notes.length ? `<div class="mini">${notes.map(n => `<button type="button" data-act="editNote" data-id="${esc(n.id)}" class="n${n.color || 0}">${n.pin ? icon('pin') : ''}<b>${esc(n.title || n.text.split('\n')[0].replace(/^[-*#\s]+(\[.\] ?)?/, '') || 'Zapisek')}</b></button>`).join('')}</div>` : '<p>Zgoraj izberi »Zapisek« in napiši prvega.</p>'}</section>
    ${links.length ? `<section class="card"><header><h2>Povezave</h2><a href="#povezave">Vse povezave</a></header><div class="lg">${links.map(linkA).join('')}</div></section>` : ''}
    ${G.can('mail') ? `<section class="card"><header><h2>Neprebrana pošta</h2><a href="#google">Google</a></header>${mail(5)}</section>` : ''}</div></div>`;
}
export const forecast = () => `<ul class="fc7">${ui.weather.days.map(x => `<li><b>${relDay(x.d)}</b>${icon(WX(x.c)[0])}<span>${WX(x.c)[1]}</span><span>${Math.round(x.hi)}° <em>${Math.round(x.lo)}°</em></span></li>`).join('')}</ul>`;
const mail = n => (!G.can('mail') ? empty('mail', 'Poveži Google za pregled neprebrane pošte.', G.clientId() ? btn('gConnect', 'cloud', 'Poveži', '', 'b') : '<a class="b" href="#google">Nastavi povezavo</a>') : !G.cache.mail ? `<p>${G.status.errors.mail ? esc(G.status.errors.mail) : 'Nalagam …'}</p>` : G.cache.mail.length ? `<div class="mails">${G.cache.mail.slice(0, n).map(m => `<div><a href="https://mail.google.com/mail/u/${encodeURIComponent(G.account())}/#inbox/${esc(m.id)}" target="_blank" rel="noopener"><b>${esc(m.from)}</b><span>${esc(m.subject)}</span></a>${btn('mailTask', 'todo', 'Ustvari opravilo', `data-t="${esc(m.subject)}" data-id="${esc(m.id)}"`)}</div>`).join('')}</div>${G.cache.unread > n ? `<p>Neprebranih pogovorov: ${G.cache.unread}</p>` : ''}` : empty('mail', 'Ni neprebrane pošte.'));

/* ---------- Opravila ---------- */
const TF = { all: 'Vsa', today: 'Danes', week: '7 dni', late: 'Zapadla', none: 'Brez datuma', done: 'Opravljena' };
function tasks() {
  const f = ui.tf || 'all', d = today(), pr = ui.tp || '', board = ui.tv === 'board';
  const base = S.all('tasks').filter(t => (!pr || t.project === pr) && (!ui.q || (t.title + ' ' + (t.note || '') + ' ' + (t.tags || []).map(x => '#' + x).join(' ')).toLowerCase().includes(ui.q.toLowerCase())));
  const done = base.filter(t => t.status === 'done').sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || '') || b.updated - a.updated), open = base.filter(t => t.status !== 'done').sort(sortT);
  const list = { all: open, today: open.filter(t => t.due && t.due <= d), week: open.filter(t => t.due && t.due <= addDays(d, 7)), late: open.filter(t => t.due && t.due < d), none: open.filter(t => !t.due), done: done.slice(0, 200) }[f] || open;
  let body;
  if (board) body = `<div class="board">${[['todo', 'Za narediti', open.filter(t => t.status !== 'doing')], ['doing', 'V teku', open.filter(t => t.status === 'doing')], ['done', 'Opravljeno', done.slice(0, 30)]].map(([k, n, l]) => `<section data-drop="${k}"><h2>${n} <span>${l.length}</span></h2>${l.map(t => taskRow(t, true)).join('')}${btn('newTask', 'plus', 'Dodaj', `data-status="${k}"`, 'b ghost')}</section>`).join('')}</div>`;
  else {
    const groups = f === 'done' ? [['', list]] : [['Zapadlo', list.filter(t => t.due && t.due < d)], ['Danes', list.filter(t => t.due === d)], ['Prihodnjih 7 dni', list.filter(t => t.due > d && t.due <= addDays(d, 7))], ['Kasneje', list.filter(t => t.due > addDays(d, 7))], ['Brez datuma', list.filter(t => !t.due)]];
    body = `<div class="tl">${groups.filter(g => g[1].length).map(([n, l]) => `<section>${n ? `<h2>${n} <span>${l.length}</span></h2>` : ''}${l.map(t => taskRow(t)).join('')}</section>`).join('') || empty('check', f === 'late' ? 'Nič ni zapadlo.' : 'Tukaj ni opravil.', btn('newTask', 'plus', 'Novo opravilo', '', 'b'))}</div>`;
  }
  return head('Opravila', plural(open.length, 'odprto', 'odprti', 'odprta', 'odprtih'), seg('setView', board ? 'board' : 'list', { list: 'Seznam', board: 'Tabla' }) + btn('newTask', 'plus', 'Novo opravilo', '', 'b pri')) +
    `<form class="qa big" data-form="quickTask"><input id="qt" name="q" autocomplete="off" aria-label="Novo opravilo" placeholder="Npr. Plačaj položnice 15.1. !1 #dom @Osebno">${btn('noop', 'plus', 'Dodaj').replace('type="button"', 'type="submit"')}</form>
    <div class="bar">${board ? '' : seg('setTf', f, TF)}<select id="tp" data-set="tp" aria-label="Projekt"><option value="">Vsi projekti</option>${opts(Object.fromEntries(S.all('projects').map(p => [p.id, p.name])), pr)}<option value="+">Uredi projekte …</option></select><input id="tq" type="search" data-set="q" value="${esc(ui.q)}" placeholder="Filtriraj" aria-label="Filtriraj opravila"></div>${body}`;
}

/* ---------- Koledar ---------- */
function calendar() {
  const v = ui.cv || 'month', d = today(), c = ui.cur; let title, body, from, to;
  if (v === 'month') {
    const first = c.slice(0, 8) + '01', last = addDays(addMonths(first, 1), -1); from = weekStart(first); to = addDays(weekStart(last), 6); title = fmt(first, { month: 'long', year: 'numeric' });
    const ev = eventsIn(from, to), tk = S.all('tasks').filter(t => t.due >= from && t.due <= to && t.status !== 'done').sort(sortT), cells = [];
    for (let x = from; x <= to; x = addDays(x, 1)) {
      const l = onDay(ev, x), t = tk.filter(y => y.due === x), h = holiday(x), items = [...l.map(e => `<button type="button" class="chip ${e.time ? '' : 'full'}" ${evData(e)} style="--k:${esc(e.css)}">${e.time && e.date === x ? `<time>${e.time}</time>` : ''}<span>${esc(e.title)}</span></button>`), ...t.map(y => `<button type="button" class="chip tk" data-act="editTask" data-id="${esc(y.id)}">${icon('check')}<span>${esc(y.title)}</span></button>`)];
      cells.push(`<div class="day ${x.slice(0, 7) !== c.slice(0, 7) ? 'out' : ''} ${x === d ? 'today' : ''} ${x === ui.sel ? 'sel' : ''} ${h ? 'hol' : ''}"><button type="button" class="dn" data-act="selDay" data-date="${x}" aria-label="${fmt(x)}"><b>${+x.slice(8)}</b>${h ? `<small>${h}</small>` : ''}</button><div class="chips">${items.slice(0, items.length > 4 ? 3 : 4).join('')}${items.length > 4 ? `<button type="button" class="more" data-act="selDay" data-date="${x}">+${items.length - 3}</button>` : ''}</div><div class="dots">${l.slice(0, 3).map(e => `<i style="--k:${esc(e.css)}"></i>`).join('')}${t.length ? '<i class="t"></i>' : ''}</div></div>`);
    }
    const sl = onDay(ev, ui.sel), st = tk.filter(t => t.due === ui.sel);
    body = `<div class="calw"><div class="month"><div class="wd">${DAYS.map(n => `<span>${n}</span>`).join('')}</div><div class="grid">${cells.join('')}</div></div><aside class="card"><header><h2>${fmt(ui.sel, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>${btn('newEvent', 'plus', 'Nov dogodek', `data-date="${ui.sel}"`)}</header>${holiday(ui.sel) ? `<p>${holiday(ui.sel)}</p>` : ''}${sl.map(e => evRow(e, ui.sel)).join('')}${st.map(t => taskRow(t)).join('')}${sl.length + st.length ? '' : empty('cal', 'Prost dan.')}</aside></div>`;
  } else if (v === 'week') {
    from = weekStart(c); to = addDays(from, 6); title = `${fmt(from, { day: 'numeric', month: 'short' })} – ${fmt(to, { day: 'numeric', month: 'short', year: 'numeric' })}`;
    const ev = eventsIn(from, to), n = new Date(), ds = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(from, i));
    body = `<div class="weekw"><div class="week"><div class="wh"><span></span>${ds.map(x => `<div class="${x === d ? 'today' : ''}"><b>${DAYS[weekday(x)]} ${+x.slice(8)}.</b>${onDay(ev, x).filter(e => !e.time).map(e => `<button type="button" class="chip full" ${evData(e)} style="--k:${esc(e.css)}"><span>${esc(e.title)}</span></button>`).join('')}${openTasks().filter(t => t.due === x).map(y => `<button type="button" class="chip tk" data-act="editTask" data-id="${esc(y.id)}">${icon('check')}<span>${esc(y.title)}</span></button>`).join('')}</div>`).join('')}</div>
      <div class="wb"><div class="hh">${[...Array(24).keys()].map(h => `<span>${h ? h + ':00' : ''}</span>`).join('')}</div>${ds.map(x => `<div class="wc" data-act="slot" data-date="${x}">${lanes(onDay(ev, x).filter(e => e.time), x).map(l => `<button type="button" class="blk" ${evData(l.e)} style="--k:${esc(l.e.css)};top:${(l.a / 60) * 48}px;height:${((l.b - l.a) / 60) * 48 - 2}px;left:${(l.lane / l.n) * 100}%;width:${100 / l.n}%"><b>${esc(l.e.title)}</b><small>${evTime(l.e, x)}</small></button>`).join('')}${x === d ? `<div class="nowl" style="top:${((n.getHours() * 60 + n.getMinutes()) / 60) * 48}px"></div>` : ''}</div>`).join('')}</div></div></div>`;
  } else {
    from = c; to = addDays(c, 30); title = `Od ${fmt(c)}`; const ev = eventsIn(from, to), out = [];
    for (let x = from; x <= to; x = addDays(x, 1)) { const l = onDay(ev, x), t = openTasks().filter(y => y.due === x); if (l.length + t.length || holiday(x)) out.push(`<section class="ag"><h2 class="${x === d ? 'today' : ''}"><b>${+x.slice(8)}</b><span>${fmt(x, { weekday: 'long', month: 'long' })}</span></h2><div>${holiday(x) ? `<p>${holiday(x)}</p>` : ''}${l.map(e => evRow(e, x)).join('')}${t.map(y => taskRow(y)).join('')}</div></section>`); }
    body = out.join('') || empty('cal', 'V naslednjih 30 dneh ni ničesar.');
  }
  G.ensureRange(from, to);
  const cals = G.hasCal() ? S.local.gcal.cals.filter(x => x.shown) : [], hid = S.local.hiddenCals || [];
  return head(title, '', `${btn('calNav', 'left', 'Nazaj', 'data-n="-1"')}<button type="button" class="b" data-act="calToday">Danes</button>${btn('calNav', 'right', 'Naprej', 'data-n="1"')}${seg('setCv', v, { month: 'Mesec', week: 'Teden', agenda: 'Seznam' })}${btn('newEvent', 'plus', 'Nov dogodek', '', 'b pri')}`) + body + (cals.length ? `<div class="bar cals">${cals.map(x => `<label><input type="checkbox" data-cal="${esc(x.id)}" ${hid.includes(x.id) ? '' : 'checked'}><i style="--k:${esc(x.color)}"></i>${esc(x.name)}</label>`).join('')}</div>` : '');
}

/* ---------- Zapiski ---------- */
function notes() {
  const src = S.all('notes').filter(n => !!n.archived === !!ui.arch), tags = [...new Set(src.flatMap(n => noteTags(n.text)))].sort(), q = ui.nq || '';
  const l = src.filter(n => (!ui.noteTag || noteTags(n.text).includes(ui.noteTag)) && (!q || ((n.title || '') + ' ' + n.text).toLowerCase().includes(q.toLowerCase()))).sort((a, b) => !!b.pin - !!a.pin || b.updated - a.updated);
  return head('Zapiski', plural(src.length, 'zapisek', 'zapiska', 'zapiski', 'zapiskov') + (ui.arch ? ' v arhivu' : ''), btn('arch', 'archive', ui.arch ? 'Nazaj na zapiske' : 'Arhiv', '', 'b') + btn('editNote', 'plus', 'Nov zapisek', '', 'b pri')) +
    `<form class="qn big" data-form="quickNote"><textarea id="qn" name="q" rows="2" aria-label="Hitri zapisek" placeholder="Hiter zapisek … (#oznaka, - [ ] kljukica, **krepko**)"></textarea><div>${btn('dictate', 'mic', 'Narekuj', 'data-for="qn"')}<button class="b" type="submit">Shrani zapisek</button></div></form>
    <div class="bar"><input id="nq" type="search" data-set="nq" value="${esc(q)}" placeholder="Išči po zapiskih" aria-label="Išči po zapiskih">${tags.map(t => `<button type="button" class="tag" data-act="noteTag" data-v="${esc(t)}" aria-pressed="${t === ui.noteTag}">#${esc(t)}</button>`).join('')}</div>
    <div class="notes">${l.map(n => `<article class="note n${n.color || 0}"><div class="nt"><button type="button" data-act="editNote" data-id="${esc(n.id)}"><h3>${esc(n.title || 'Zapisek')}</h3></button>${btn('pin', 'pin', n.pin ? 'Odpni' : 'Pripni', `data-id="${esc(n.id)}" aria-pressed="${!!n.pin}"`)}</div><div class="md" data-act="editNote" data-id="${esc(n.id)}">${md(n.text, n.id)}</div><footer>${relDay(iso(new Date(n.updated)))}</footer></article>`).join('')}</div>${l.length ? '' : empty('note', q || ui.noteTag ? 'Ni zadetkov.' : ui.arch ? 'Arhiv je prazen.' : 'Prvi zapisek napiši kar zgoraj.')}`;
}

/* ---------- Povezave ---------- */
function links() {
  const q = (ui.lq || '').toLowerCase(), l = S.all('links').filter(x => !q || (x.title + x.url + x.group).toLowerCase().includes(q)), g = [...new Set(l.map(x => x.group || 'Ostalo'))];
  return head('Povezave', plural(l.length, 'povezava', 'povezavi', 'povezave', 'povezav'), btn('importLinks', 'up', 'Uvozi zaznamke', '', 'b') + btn('editLink', 'plus', 'Nova povezava', '', 'b pri')) +
    `<form class="qa big" data-form="web">${icon('search')}<input id="web" name="q" type="search" autocomplete="off" aria-label="Išči po spletu" placeholder="Išči po spletu"><select name="e" id="webe" aria-label="Iskalnik">${opts({ g: 'Google', y: 'YouTube', m: 'Zemljevidi', w: 'Wikipedija', t: 'Prevajalnik', d: 'DuckDuckGo' }, S.local.engine || 'g')}</select><button class="b pri" type="submit">Išči</button></form>
    <div class="bar"><input id="lq" type="search" data-set="lq" value="${esc(ui.lq || '')}" placeholder="Filtriraj povezave" aria-label="Filtriraj povezave"></div>
    ${g.map(n => `<section class="lgw"><h2>${esc(n)}</h2><div class="lg wide">${l.filter(x => (x.group || 'Ostalo') === n).map(x => `<div class="lr">${linkA(x)}${btn('favLink', 'star', x.fav ? 'Odstrani z začetne strani' : 'Pokaži na začetni strani', `data-id="${esc(x.id)}" aria-pressed="${!!x.fav}"`)}${btn('editLink', 'edit', 'Uredi', `data-id="${esc(x.id)}"`)}</div>`).join('')}</div></section>`).join('') || empty('link', 'Ni povezav.')}`;
}

/* ---------- Navade ---------- */
function habits() {
  const d = today(), days = [6, 5, 4, 3, 2, 1, 0].map(i => addDays(d, -i)), l = S.all('habits');
  return head('Navade', 'Klikni dan, da ga označiš.', btn('editHabit', 'plus', 'Nova navada', '', 'b pri')) + (l.length ? `<div class="card hbs"><div class="hr hd"><span></span>${days.map(x => `<span class="${x === d ? 'today' : ''}">${DAYS[weekday(x)]}<b>${+x.slice(8)}</b></span>`).join('')}<span>Zapored</span><span class="wide-only">30 dni</span></div>${l.map(h => {
    const plan = h.days || [0, 1, 2, 3, 4, 5, 6]; let p = 0, k = 0; for (let i = 0; i < 30; i++) { const x = addDays(d, -i); if (plan.includes(weekday(x))) { p++; if (h.log?.[x]) k++; } }
    return `<div class="hr" style="--k:var(--c${h.color || 3})"><button type="button" class="hn" data-act="editHabit" data-id="${esc(h.id)}">${esc(h.name)}</button>${days.map(x => `<button type="button" class="hd1 ${h.log?.[x] ? 'on' : ''} ${plan.includes(weekday(x)) ? '' : 'off'}" data-act="habit" data-id="${esc(h.id)}" data-date="${x}" aria-pressed="${!!h.log?.[x]}" aria-label="${esc(h.name)}, ${fmt(x)}">${icon('tick')}</button>`).join('')}<b>${streak(h)}</b><span class="wide-only">${p ? Math.round((100 * k) / p) : 0} %</span></div>`;
  }).join('')}</div>` : empty('habit', 'Začni z eno majhno navado, npr. 10 minut branja.', btn('editHabit', 'plus', 'Nova navada', '', 'b')));
}

/* ---------- Fokus ---------- */
export const left = () => { const f = S.local.focus; return !f ? S.set().work * 60 : f.paused != null ? f.paused : Math.max(0, Math.round((f.end - Date.now()) / 1000)); };
export const mmss = s => `${p2(Math.floor(s / 60))}:${p2(s % 60)}`;
function focus() {
  const f = S.local.focus, s = S.set(), d = today(), ss = S.all('sessions'), days = [6, 5, 4, 3, 2, 1, 0].map(i => addDays(d, -i)), sum = days.map(x => ss.filter(y => y.date === x).reduce((a, y) => a + y.min, 0)), mx = Math.max(60, ...sum), total = (f ? f.len : s.work) * 60;
  return head('Fokus', 'Delaj zbrano, nato si vzemi odmor.') + `<div class="fw"><section class="fc ${f?.kind === 'rest' ? 'rest' : ''}"><p>${f ? (f.kind === 'rest' ? 'Odmor' : 'Zbrano delo') : 'Pripravljen za začetek'}</p><div id="clock" class="clk" role="timer">${mmss(left())}</div><div class="pb"><i id="cbar" style="width:${100 - (left() / total) * 100}%"></i></div>
    <select id="ft" data-focus aria-label="Opravilo" ${f ? 'disabled' : ''}><option value="">Brez izbranega opravila</option>${opts(Object.fromEntries(openTasks().map(t => [t.id, t.title])), f?.task || ui.ft)}</select>
    <div class="fb">${!f ? btn('focusStart', 'play', `Začni ${s.work} min`, '', 'b pri') + btn('focusRest', 'sun', `Odmor ${s.rest} min`, '', 'b') : (f.paused != null ? btn('focusPause', 'play', 'Nadaljuj', '', 'b pri') : btn('focusPause', 'pause', 'Premor', '', 'b pri')) + btn('focusStop', 'stop', 'Končaj', '', 'b')}</div></section>
    <section class="card"><header><h2>Zadnjih 7 dni</h2><span>${Math.floor(sum.reduce((a, b) => a + b, 0) / 60)} h ${sum.reduce((a, b) => a + b, 0) % 60} min</span></header><div class="bars">${days.map((x, i) => `<div><span>${sum[i] || ''}</span><i style="height:${(sum[i] / mx) * 100}%"></i><b>${DAYS[weekday(x)]}</b></div>`).join('')}</div><p>Minute zbranega dela na dan. Trajanje spremeniš v nastavitvah.</p></section></div>`;
}

/* ---------- Finance ---------- */
export const CATS = ['Hrana', 'Dom', 'Prevoz', 'Računi', 'Zdravje', 'Prosti čas', 'Oblačila', 'Otroci', 'Drugo'], CATS_IN = ['Plača', 'Nakazilo', 'Drugo'];
function money() {
  const m = ui.month, l = S.all('expenses').filter(e => e.date.startsWith(m)).sort((a, b) => b.date.localeCompare(a.date) || b.updated - a.updated), sum = k => l.filter(e => e.type === k).reduce((a, e) => a + e.amount, 0), out = sum('out'), inn = sum('in'), bud = S.set().budget;
  const cat = Object.entries(l.filter(e => e.type === 'out').reduce((a, e) => ({ ...a, [e.cat]: (a[e.cat] || 0) + e.amount }), {})).sort((a, b) => b[1] - a[1]);
  return head('Finance', fmt(m + '-01', { month: 'long', year: 'numeric' }), btn('monNav', 'left', 'Prejšnji mesec', 'data-n="-1"') + btn('monNav', 'right', 'Naslednji mesec', 'data-n="1"') + btn('csv', 'down', 'Izvozi CSV', '', 'b') + btn('editExpense', 'plus', 'Nov vnos', '', 'b pri')) +
    `<div class="kp"><div><span>Odhodki</span><b>${eur(out)}</b></div><div><span>Prihodki</span><b>${eur(inn)}</b></div><div><span>Razlika</span><b>${eur(inn - out)}</b></div>${bud ? `<div class="${out > bud ? 'over' : ''}"><span>${out > bud ? 'Čez proračun' : 'Ostane od ' + eur(bud)}</span><b>${eur(Math.abs(bud - out))}</b><div class="pb"><i style="width:${Math.min(100, (out / bud) * 100)}%"></i></div></div>` : ''}</div>` +
    (l.length ? `<div class="two"><section class="card"><header><h2>Po kategorijah</h2></header>${cat.map(([n, v]) => `<div class="cb"><span>${esc(n)}</span><b>${eur(v)}</b><div class="pb"><i style="width:${(v / cat[0][1]) * 100}%"></i></div></div>`).join('') || '<p>Ta mesec še ni odhodkov.</p>'}</section><section class="card"><header><h2>Vnosi</h2></header>${l.map(e => `<button type="button" class="ex" data-act="editExpense" data-id="${esc(e.id)}"><time>${fmt(e.date, { day: 'numeric', month: 'numeric' })}</time><span><b>${esc(e.note || e.cat)}</b><small>${esc(e.cat)}</small></span><b class="${e.type}">${e.type === 'in' ? '+' : '−'}${eur(e.amount)}</b></button>`).join('')}</section></div>` : empty('money', 'V tem mesecu še ni vnosov.', btn('editExpense', 'plus', 'Dodaj vnos', '', 'b')));
}

/* ---------- Google ---------- */
const APPS = [['Gmail', 'mail.google.com'], ['Koledar', 'calendar.google.com'], ['Drive', 'drive.google.com'], ['Dokumenti', 'docs.google.com/document/'], ['Preglednice', 'docs.google.com/spreadsheets/'], ['Predstavitve', 'docs.google.com/presentation/'], ['Fotografije', 'photos.google.com'], ['Keep', 'keep.google.com'], ['Stiki', 'contacts.google.com'], ['Zemljevidi', 'maps.google.com'], ['Meet', 'meet.google.com'], ['Prevajalnik', 'translate.google.com'], ['YouTube', 'www.youtube.com'], ['Gemini', 'gemini.google.com']];
function google() {
  const on = G.connected(), id = G.clientId(), st = G.status, sv = S.local.services, C = G.cache;
  const apps = `<section class="card span"><header><h2>Google aplikacije</h2></header><div class="apps">${APPS.map(([n, u]) => `<a href="https://${u}" target="_blank" rel="noopener">${n}${icon('ext')}</a>`).join('')}</div><div class="bar">${[['Nov dokument', 'docs'], ['Nova preglednica', 'sheets'], ['Nova predstavitev', 'slides'], ['Nov sestanek Meet', 'meet']].map(([n, k]) => `<a class="b" href="https://${k}.new" target="_blank" rel="noopener">${icon('plus')}<span>${n}</span></a>`).join('')}<a class="b" href="https://mail.google.com/mail/?view=cm&fs=1" target="_blank" rel="noopener">${icon('mail')}<span>Novo sporočilo</span></a></div></section>`;
  const nat = native ? info() : {}, api = `Vklopi API-je: ${[['Calendar', 'calendar-json'], ['Tasks', 'tasks'], ['Gmail', 'gmail'], ['Drive', 'drive'], ['People', 'people']].map(([n, k]) => `<a href="https://console.cloud.google.com/apis/library/${k}.googleapis.com" target="_blank" rel="noopener">${n}</a>`).join(', ')}.`;
  const dev = !native ? '' : `<section class="card span"><header><h2>Iz telefona</h2>${G.device() || G.deviceContacts() ? btn('devOff', 'x', 'Odklopi') : ''}</header><p>Google Koledar in stiki, ki so že na tem telefonu. Dovolj je en dotik, brez nastavljanja.</p><div class="svc"><div><b>Koledar</b><small>Prikaz, dodajanje in urejanje dogodkov</small>${G.device() ? '<small class="ok">Povezano</small>' : btn('devCal', 'cal', 'Poveži koledar', '', 'b pri')}</div><div><b>Stiki</b><small>Iskanje in rojstni dnevi</small>${G.deviceContacts() ? '<small class="ok">Povezano</small>' : btn('devPeople', 'user', 'Poveži stike', '', 'b pri')}</div></div>${st.errors.calendar && G.device() ? `<p class="late">${esc(st.errors.calendar)}</p>` : ''}</section>`;
  const setup = native ? `<section class="card span setup"><header><h2>Enkratna nastavitev (približno 5 minut)</h2></header><p>Potrebno samo za Gmail, Drive, Google Tasks in iste podatke na več napravah. Znane aplikacije je pri Googlu registriral njihov razvijalec. Ta je samo tvoja, zato jo enkrat registriraš ti. Je brezplačno in najlažje na računalniku.</p><ol>
    <li>Odpri <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noopener">Google Cloud Console</a> in ustvari projekt »Organizator«.</li><li>${api}</li>
    <li>V <a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noopener">Google Auth Platform</a> izberi »External« in pod »Audience« dodaj svoj Gmail naslov med testne uporabnike.</li>
    <li>Pod »Clients« ustvari »Android« in vpiši:<br>ime paketa <code>${esc(nat.pkg)}</code> ${btn('copyText', 'copy', 'Kopiraj ime paketa', `data-t="${esc(nat.pkg)}"`)}<br>SHA-1 <code>${esc(nat.sha1)}</code> ${btn('copyText', 'copy', 'Kopiraj SHA-1', `data-t="${esc(nat.sha1)}"`)}</li>
    <li>Počakaj nekaj minut in zgoraj pritisni »Poveži z Googlom«. Ničesar ni treba prepisovati nazaj v aplikacijo.</li></ol></section>` : `<section class="card span setup"><header><h2>Enkratna nastavitev (približno 5 minut)</h2></header><p>Znane aplikacije je pri Googlu registriral njihov razvijalec. Ta je samo tvoja, zato jo enkrat registriraš ti. Client ID je brezplačen in ni geslo. Podatki potujejo neposredno med tvojim brskalnikom in Googlom.</p><ol>
    <li>Odpri <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noopener">Google Cloud Console</a> in ustvari projekt »Organizator«.</li>
    <li>Vklopi API-je: ${[['Calendar', 'calendar-json'], ['Tasks', 'tasks'], ['Gmail', 'gmail'], ['Drive', 'drive'], ['People', 'people']].map(([n, k]) => `<a href="https://console.cloud.google.com/apis/library/${k}.googleapis.com" target="_blank" rel="noopener">${n}</a>`).join(', ')}.</li>
    <li>V <a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noopener">Google Auth Platform</a> izberi »External« in pod »Audience« dodaj svoj Gmail naslov med testne uporabnike.</li>
    <li>Pod »Clients« ustvari »Web application« in v »Authorized JavaScript origins« vpiši <code>${esc(location.origin)}</code> ${btn('copyOrigin', 'copy', 'Kopiraj')}</li>
    <li>Prilepi Client ID:</li></ol><form class="qa" data-form="clientId"><input id="cid" name="q" autocomplete="off" spellcheck="false" aria-label="Client ID" value="${esc(id)}" placeholder="1234567890-abc.apps.googleusercontent.com"><button class="b pri" type="submit">Shrani</button></form></section>`;
  const sel = `<section class="card span"><header><h2>Storitve</h2></header><div class="svc">${Object.entries(G.SERVICES).filter(([k]) => !(k === 'calendar' && G.device()) && !(k === 'contacts' && G.deviceContacts())).map(([k, v]) => `<label><input type="checkbox" data-svc="${k}" ${sv[k] ? 'checked' : ''}><span><b>${v.name}</b><small>${v.desc}</small>${st.errors[k] ? `<small class="late">${esc(st.errors[k])}</small>` : on && G.can(k) ? '<small class="ok">Povezano</small>' : ''}</span></label>`).join('')}</div><p>Podatki organizatorja se hranijo tudi v skriti mapi na tvojem Drivu, da so enaki na vseh napravah.${st.errors.sync ? ` <span class="late">${esc(st.errors.sync)}</span>` : ''}</p></section>`;
  const acts = !id || (native && !on && !G.account()) ? '' : on ? btn('gSync', 'sync', st.busy ? 'Sinhroniziram …' : 'Sinhroniziraj', '', 'b') + btn('gOff', 'x', 'Prekini', '', 'b') : btn('gConnect', 'cloud', 'Poveži z Googlom', '', 'b pri');
  const pq = ui.people.toLowerCase(), pp = (C.contacts || []).filter(c => pq && (c.name + c.mail + c.tel).toLowerCase().includes(pq)).slice(0, 15);
  return head('Google', on ? `Povezano${G.account() ? ' kot ' + esc(G.account()) : ''}${st.last ? ', sinhronizirano ob ' + hhmm(new Date(st.last).getHours() * 60 + new Date(st.last).getMinutes()) : ''}` : id ? (native ? 'Koledar in stiki delujejo brez nastavljanja.' : 'Ni povezano. Google zaradi varnosti prijavo omeji na eno uro.') : 'Še ni nastavljeno', acts) + `<div class="two">${dev}${!id ? setup : ''}${on ? `
    <section class="card"><header><h2>Neprebrana pošta</h2></header>${mail(12)}</section>
    <section class="card"><header><h2>Drive</h2></header>${G.can('files') ? `<form class="qa" data-form="files"><input id="fq" name="q" type="search" value="${esc(ui.files)}" aria-label="Išči po Drivu" placeholder="Išči datoteke"><button class="b" type="submit">Išči</button></form>${(C.files || []).map(f => `<a class="fl" href="${esc(safeUrl(f.webViewLink))}" target="_blank" rel="noopener">${icon('file')}<b>${esc(f.name)}</b><small>${f.modifiedTime ? relDay(iso(new Date(f.modifiedTime))) : ''}</small></a>`).join('') || `<p>${C.files ? 'Ni zadetkov.' : 'Nalagam …'}</p>`}` : '<p>Drive ni povezan.</p>'}</section>
` : ''}${G.can('contacts') ? `<section class="card span"><header><h2>Stiki</h2></header>${`<div class="qa"><input id="pq" type="search" data-set="people" value="${esc(ui.people)}" aria-label="Išči stike" placeholder="Ime, e-pošta ali telefon"></div>${pp.map(c => `<div class="ct"><b>${esc(c.name)}</b>${c.tel ? `<a href="tel:${esc(c.tel.replace(/[^\d+]/g, ''))}">${icon('phone')}${esc(c.tel)}</a>` : ''}${c.mail ? `<a href="mailto:${esc(c.mail)}">${icon('mail')}${esc(c.mail)}</a>` : ''}</div>`).join('') || `<p>${pq ? 'Ni zadetkov.' : plural((C.contacts || []).length, 'stik', 'stika', 'stiki', 'stikov')}</p>`}`}</section>` : ''}${id && (!native || on || G.account()) ? sel : ''}${apps}${id && !on ? `<details class="span"><summary>${native ? 'Napredno: Gmail, Drive, Google Tasks in sinhronizacija naprav' : 'Spremeni Client ID'}</summary>${native && !G.account() ? `<div class="bar">${btn('gConnect', 'cloud', 'Poveži z Googlom', '', 'b pri')}</div>` : ''}${setup}</details>` : ''}</div>`;
}

/* ---------- Nastavitve ---------- */
function settings() {
  const s = S.set(), n = native ? info().notif : 'Notification' in window ? Notification.permission : 'none';
  return head('Nastavitve') + `<div class="two"><form class="card fm" data-form="settings"><header><h2>Splošno</h2></header>${field('Ime', inp('name', s.name))}${field('Videz', `<select name="theme" id="f-theme">${opts({ auto: 'Kot naprava', light: 'Svetel', dark: 'Temen' }, s.theme)}</select>`)}<label class="cx"><input type="checkbox" name="autoCity" ${s.autoCity ? 'checked' : ''}><span>Samodejno zaznaj kraj za vreme${s.autoCity && S.local.place ? ` (zdaj: ${esc(S.local.place.name || 'zaznana lokacija')})` : ''}</span></label>${field('Kraj, če lokacija ni na voljo', inp('city', s.city.name))}${field('Mesečni proračun (€)', inp('budget', s.budget || '', 'inputmode="decimal"'))}<div class="r2">${field('Fokus (min)', inp('work', s.work, 'type="number" min="1" max="180"'))}${field('Odmor (min)', inp('rest', s.rest, 'type="number" min="1" max="60"'))}</div><fieldset class="dy"><legend>Prikazani razdelki</legend>${['povezave', 'navade', 'fokus', 'finance'].map(k => `<label><input type="checkbox" name="show-${k}" ${(s.hide || []).includes(k) ? '' : 'checked'}><span>${VIEWS[k][0]}</span></label>`).join('')}</fieldset><label class="cx"><input type="checkbox" name="favicons" ${s.favicons ? 'checked' : ''}><span>Prikaži ikone strani (domene povezav se pošljejo Googlu)</span></label><p class="err" role="alert" hidden></p><button class="b pri" type="submit">Shrani</button></form>
    <div class="stack"><section class="card"><header><h2>Opomniki</h2></header><p>${n === 'granted' ? native ? 'Obvestila so vklopljena in delujejo tudi, ko je aplikacija zaprta.' : 'Obvestila so vklopljena. Prikažejo se, dokler je organizator odprt ali v ozadju. Za opomnike ob zaprti aplikaciji shrani dogodek v Google Koledar.' : n === 'denied' ? 'Obvestila so blokirana v nastavitvah ' + (native ? 'telefona.' : 'brskalnika.') : n === 'none' ? 'Ta brskalnik ne podpira obvestil.' : 'Dovoli obvestila za opravila in dogodke.'}</p>${n === 'default' ? btn('notify', 'bell', 'Vklopi obvestila', '', 'b') : ''}</section>
    <section class="card"><header><h2>Podatki</h2></header><p>Shranjeni so ${native ? 'v tej aplikaciji' : 'v tem brskalniku'}${G.connected() ? ' in v tvojem Google Drivu' : '. Brez Google povezave občasno prenesi varnostno kopijo'}.</p><div class="bar">${btn('backup', 'down', 'Varnostna kopija', '', 'b')}${btn('restore', 'up', 'Obnovi iz kopije', '', 'b')}${btn('ics', 'cal', 'Izvozi koledar (.ics)', '', 'b')}</div>${btn('wipe', 'trash', 'Izbriši vse s te naprave', '', 'b dng')}</section>
    ${ui.install ? `<section class="card"><header><h2>Aplikacija</h2></header>${btn('install', 'down', 'Namesti na napravo', '', 'b')}</section>` : ''}<section class="card"><header><h2>Bližnjice</h2></header><dl><dt><kbd>N</kbd></dt><dd>Hitri vnos</dd><dt><kbd>Ctrl</kbd> <kbd>K</kbd></dt><dd>Iskanje</dd><dt><kbd>1</kbd>–<kbd>9</kbd></dt><dd>Preklop med razdelki</dd></dl></section></div></div>`;
}
export const VIEWS = {
  danes: ['Danes', 'sun', home], opravila: ['Opravila', 'check', tasks], koledar: ['Koledar', 'cal', calendar], zapiski: ['Zapiski', 'note', notes], povezave: ['Povezave', 'link', links],
  navade: ['Navade', 'habit', habits], fokus: ['Fokus', 'focus', focus], finance: ['Finance', 'money', money], google: ['Google', 'cloud', google], nastavitve: ['Nastavitve', 'gear', settings],
};
