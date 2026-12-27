// Čiste funkcije brez DOM-a (preizkušene v tests/util.test.js)
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const p2 = n => String(n).padStart(2, '0');

/* ---------- Datumi: "LLLL-MM-DD" v lokalnem času ---------- */
export const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const today = () => iso(new Date());
export const toDate = (s, t = '00:00') => { const [y, m, d] = s.split('-').map(Number), [h, n] = t.split(':').map(Number); return new Date(y, m - 1, d, h, n); };
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const addMonths = (s, n, day) => {
  const [y, m, d] = s.split('-').map(Number), last = new Date(y, m + n, 0).getDate();
  return iso(new Date(y, m - 1 + n, Math.min(day || d, last)));
};
export const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
export const weekday = s => (toDate(s).getDay() + 6) % 7; // 0 = ponedeljek
export const weekStart = s => addDays(s, -weekday(s));
export const fmt = (s, o = { day: 'numeric', month: 'long' }) => toDate(s).toLocaleDateString('sl-SI', o);
export const DAYS = ['pon', 'tor', 'sre', 'čet', 'pet', 'sob', 'ned'];
export const relDay = (s, now = today()) => {
  const n = diffDays(now, s);
  if (n === 0) return 'danes'; if (n === 1) return 'jutri'; if (n === -1) return 'včeraj';
  if (n > 1 && n < 7) return fmt(s, { weekday: 'long' });
  return fmt(s, { day: 'numeric', month: 'short', ...(s.slice(0, 4) !== now.slice(0, 4) && { year: 'numeric' }) });
};
export const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const hhmm = m => `${p2(Math.floor(m / 60) % 24)}:${p2(m % 60)}`;
/** Slovenska množina: plural(3, 'opravilo', 'opravili', 'opravila', 'opravil') */
export const plural = (n, one, two, few, many) => { const r = Math.abs(n) % 100; return `${n} ${r === 1 ? one : r === 2 ? two : r === 3 || r === 4 ? few : many}`; };

/* ---------- Ponavljanje ---------- */
export const REPS = { '': 'Ne ponavljaj', day: 'Vsak dan', work: 'Vsak delovnik', week: 'Vsak teden', week2: 'Na dva tedna', month: 'Vsak mesec', year: 'Vsako leto' };
/** k-ta ponovitev od začetka; računa vedno od začetka, da se 31. v mesecu ne "izgubi". */
export function nth(start, rep, k, day) {
  if (rep === 'day') return addDays(start, k);
  if (rep === 'week') return addDays(start, 7 * k);
  if (rep === 'week2') return addDays(start, 14 * k);
  if (rep === 'month') return addMonths(start, k, day);
  if (rep === 'year') return addMonths(start, 12 * k, day);
  return start;
}
/** Naslednji rok po opravljenem opravilu: vedno po roku in po današnjem dnevu. */
export function nextDue(due, rep, now = today(), day) {
  const after = due > now ? due : now;
  if (rep === 'work') { let d = addDays(after, 1); while (weekday(d) > 4) d = addDays(d, 1); return d; }
  let k = 1, d; do d = nth(due, rep, k++, day); while (d <= after && k < 20000);
  return d;
}
/** Začetki ponovitev dogodka, ki se začnejo v [from, to]. */
export function occurrences(start, rep, from, to, until) {
  const end = until && until < to ? until : to, out = [];
  if (!rep) return start >= from && start <= to ? [start] : [];
  if (rep === 'work') { for (let d = start > from ? start : from; d <= end; d = addDays(d, 1)) if (weekday(d) < 5) out.push(d); return out; }
  const step = { day: 1, week: 7, week2: 14, month: 31, year: 366 }[rep];
  for (let k = Math.max(0, Math.floor(diffDays(start, from) / step)); ; k++) {
    const d = nth(start, rep, k); if (d > end) break; if (d >= from) out.push(d);
  }
  return out;
}

/* ---------- Slovenski prazniki in dela prosti dnevi ---------- */
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30,
    l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return `${y}-${p2(Math.floor(n / 31))}-${p2((n % 31) + 1)}`;
}
const FIX = { '01-01': 'Novo leto', '01-02': 'Novo leto', '02-08': 'Prešernov dan', '04-27': 'Dan upora', '05-01': 'Praznik dela', '05-02': 'Praznik dela', '06-25': 'Dan državnosti', '08-15': 'Marijino vnebovzetje', '10-31': 'Dan reformacije', '11-01': 'Dan spomina na mrtve', '12-25': 'Božič', '12-26': 'Dan samostojnosti in enotnosti' };
export function holiday(s) {
  const e = easter(+s.slice(0, 4));
  return FIX[s.slice(5)] || (s === e ? 'Velika noč' : s === addDays(e, 1) ? 'Velikonočni ponedeljek' : s === addDays(e, 49) ? 'Binkošti' : '');
}

/* ---------- Hitri vnos v naravnem jeziku ---------- */
const WD = [/ponedelj(?:ek|ka)/, /tor(?:ek|ka)/, /sred[aoe]/, /četrt(?:ek|ka)/, /pet(?:ek|ka)/, /sobot[aoe]/, /nedelj[aoe]/];
export function parseQuick(text, now = today()) {
  const r = { title: '', due: '', time: '', prio: 0, tags: [], project: '', rep: '' };
  let s = ' ' + text.trim() + ' ';
  const take = (re, fn) => { s = s.replace(new RegExp(`(?<=\\s)(?:${re})(?=[\\s,;])`, 'iu'), (m, ...g) => fn(g) === false ? m : ' '); };
  s = s.replace(/(?<=\s)#([\p{L}\d_-]+)/gu, (_, t) => { r.tags.push(t.toLowerCase()); return ' '; });
  take('@([\\p{L}\\d_-]+)', g => { r.project = g[0]; });
  take('!([1-3])', g => { r.prio = +g[0]; });
  take('!', () => { r.prio = 1; });
  take('vsak delovnik', () => { r.rep = 'work'; r.due = weekday(now) < 5 ? now : nextDue(now, 'work', now); });
  take('vsak dan', () => { r.rep = 'day'; r.due = now; });
  take('vsak teden', () => { r.rep = 'week'; r.due = now; });
  take('vsak mesec', () => { r.rep = 'month'; r.due = now; });
  take('vsako leto', () => { r.rep = 'year'; r.due = now; });
  take('pojutrišnjem|pojutrišnji', () => { r.due = addDays(now, 2); });
  take('jutri', () => { r.due = addDays(now, 1); });
  take('danes|nocoj', () => { r.due = now; });
  take('čez (\\d{1,3}) (dan|dni|dneva|teden|tedna|tedne|tednov|mesec|meseca|mesece|mesecev)', g => {
    r.due = g[1][0].toLowerCase() === 'd' ? addDays(now, +g[0]) : g[1][0].toLowerCase() === 't' ? addDays(now, 7 * g[0]) : addMonths(now, +g[0]);
  });
  take('(?:dne )?(\\d{1,2})\\. ?(\\d{1,2})\\.(?: ?(\\d{4}))?', g => {
    const mk = y => { const d = new Date(y, g[1] - 1, +g[0]); return d.getMonth() === g[1] - 1 && d.getDate() === +g[0] ? iso(d) : ''; };
    let d = mk(+(g[2] || now.slice(0, 4))); if (!d) return false;
    if (!g[2] && d < now) d = mk(+now.slice(0, 4) + 1) || d;
    r.due = d;
  });
  WD.forEach((re, i) => take(`(vsak[oa]? |v |ob )?(?:naslednj[oi] )?${re.source}`, g => {
    if (r.due && !r.rep) return false;
    r.due = addDays(now, (i - weekday(now) + 7) % 7 || 7);
    if (/^vsak/i.test(g[0] || '')) r.rep = 'week';
  }));
  const tm = (h, m) => { if (h > 23 || m > 59) return false; r.time = `${p2(h)}:${p2(m)}`; if (!r.due) r.due = now; };
  take('(?:ob )?(\\d{1,2}):(\\d{2})h?', g => tm(+g[0], +g[1]));
  if (!r.time) take('ob (\\d{1,2})(?:[.](\\d{2}))? ?(?:h|uri)?', g => tm(+g[0], +(g[1] || 0)));
  if (!r.time) take('(\\d{1,2}) ?h', g => tm(+g[0], 0));
  r.title = s.replace(/\s+/g, ' ').replace(/\s+([,;])/g, '$1').replace(/^[\s,;]+|[\s,;]+$/g, '');
  return r;
}
export const isUrl = s => /^(https?:\/\/|www\.)\S+$/i.test(s.trim()) || /^[\w-]+(\.[\w-]+)*\.(si|com|net|org|eu|io|app|dev|hr|at|it|de)(\/\S*)?$/i.test(s.trim());
/** Dovoli samo http(s); vse ostalo (javascript:, data: …) vrne prazno. */
export function safeUrl(s) {
  s = String(s || '').trim(); if (!s) return '';
  if (!/^[a-z][a-z\d+.-]*:/i.test(s) || /^[\w.-]+:\d+/.test(s)) s = 'https://' + s;
  try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; }
}
export const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
/** "1.234,50", "1234.5", "12,5" -> število ali NaN */
export function parseAmount(s) {
  s = String(s).replace(/[\s€]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d+(\.\d+)?$/.test(s) ? Math.round(s * 100) / 100 : NaN;
}

/* ---------- Zapiski: majhen nabor Markdowna ---------- */
const inline = s => esc(s)
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/https?:\/\/[^\s<]+/g, m => { const u = m.replace(/(&quot;|&#39;|&gt;|[.,;:!?)])+$/, ''); return `<a href="${u}" target="_blank" rel="noopener noreferrer">${u.replace(/^https?:\/\/(www\.)?/, '')}</a>${m.slice(u.length)}`; });
export function md(text, id) {
  return String(text || '').split('\n').map((l, i) => {
    let m;
    if ((m = l.match(/^\s*[-*] \[( |x)\] ?(.*)$/i))) { const on = m[1] !== ' '; return `<button type="button" class="ck ${on ? 'on' : ''}" role="checkbox" aria-checked="${on}" data-act="noteCheck" data-id="${esc(id)}" data-line="${i}"><i></i><span>${inline(m[2])}</span></button>`; }
    if ((m = l.match(/^#{1,3} (.*)$/))) return `<h4>${inline(m[1])}</h4>`;
    if ((m = l.match(/^\s*[-*] (.*)$/))) return `<div class="li">${inline(m[1])}</div>`;
    return l.trim() ? `<div>${inline(l)}</div>` : '<div class="gap"></div>';
  }).join('');
}
export const toggleLine = (text, i) => { const a = text.split('\n'); if (a[i] != null) a[i] = a[i].replace(/\[( |x)\]/i, (_, c) => (c === ' ' ? '[x]' : '[ ]')); return a.join('\n'); };
export const noteTags = t => [...new Set([...String(t || '').matchAll(/(?:^|\s)#([\p{L}][\p{L}\d_-]*)/gu)].map(m => m[1].toLowerCase()))];

/* ---------- Podatki in združevanje med napravami ---------- */
export const COLS = ['tasks', 'projects', 'events', 'notes', 'links', 'habits', 'expenses', 'sessions'];
/** Iz tujega JSON-a (uvoz, Drive) naredi veljavno obliko. */
export function clean(d) {
  const out = { settings: d && typeof d.settings === 'object' && d.settings ? d.settings : { updated: 0 } };
  for (const c of COLS) out[c] = (Array.isArray(d?.[c]) ? d[c] : []).filter(x => x && typeof x === 'object' && typeof x.id === 'string' && x.id).map(x => ({ ...x, updated: Number(x.updated) || 0 }));
  return out;
}
/** Zadnja sprememba posameznega zapisa zmaga; izbrisi so "nagrobniki" (deleted). */
export function merge(a, b, now = Date.now()) {
  a = clean(a); b = clean(b);
  const out = { settings: (b.settings.updated || 0) > (a.settings.updated || 0) ? b.settings : a.settings };
  for (const c of COLS) {
    const m = new Map(a[c].map(x => [x.id, x]));
    for (const x of b[c]) { const y = m.get(x.id); if (!y || x.updated > y.updated || (x.updated === y.updated && JSON.stringify(x) > JSON.stringify(y))) m.set(x.id, x); }
    out[c] = [...m.values()].filter(x => !x.deleted || now - x.updated < 180 * 864e5).sort((x, y) => (x.id < y.id ? -1 : 1));
  }
  return out;
}

/* ---------- Izvoz ---------- */
export const csv = rows => rows.map(r => r.map(v => { v = String(v ?? ''); if (/^[=+@\t]/.test(v) || /^-\D/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; }).join(';')).join('\r\n');
export function ics(events, tasks) {
  const e = s => String(s || '').replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'), d = s => s.replace(/-/g, ''), t = (a, b) => `${d(a)}T${b.replace(':', '')}00`;
  const R = { day: 'DAILY', work: 'WEEKLY;BYDAY=MO,TU,WE,TH,FR', week: 'WEEKLY', week2: 'WEEKLY;INTERVAL=2', month: 'MONTHLY', year: 'YEARLY' };
  const st = new Date().toISOString().replace(/[-:]|\.\d+/g, ''), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Organizator//SL'];
  const add = (id, title, a, b, x) => L.push('BEGIN:VEVENT', `UID:${id}@organizator`, `DTSTAMP:${st}`, a, b, `SUMMARY:${e(title)}`, ...(x.loc ? [`LOCATION:${e(x.loc)}`] : []), ...(x.note ? [`DESCRIPTION:${e(x.note)}`] : []), ...(x.rep ? [`RRULE:FREQ=${R[x.rep]}${x.until ? `;UNTIL=${d(x.until)}${x.time ? 'T235959' : ''}` : ''}`] : []), 'END:VEVENT');
  for (const x of events) x.time
    ? add(x.id, x.title, `DTSTART:${t(x.date, x.time)}`, `DTEND:${t(x.endDate || x.date, x.end || x.time)}`, x)
    : add(x.id, x.title, `DTSTART;VALUE=DATE:${d(x.date)}`, `DTEND;VALUE=DATE:${d(addDays(x.endDate || x.date, 1))}`, x);
  for (const x of tasks) if (x.due) add(x.id, '☐ ' + x.title, `DTSTART;VALUE=DATE:${d(x.due)}`, `DTEND;VALUE=DATE:${d(addDays(x.due, 1))}`, { note: x.note });
  return [...L, 'END:VCALENDAR'].join('\r\n');
}
