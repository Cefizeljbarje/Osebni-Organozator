import * as S from './store.js';
import * as G from './google.js';
import { esc, today, addDays, addMonths, fmt, relDay, mins, hhmm, diffDays, weekday, iso, parseQuick, isUrl, safeUrl, host, parseAmount, toggleLine, nextDue, REPS, DAYS, clean, csv, ics, toDate } from './util.js';
import { icon } from './icons.js';
import { native, call, openUrl, copy } from './native.js';
import { $, btn, opts, field, inp, toast, dialog, confirmBox, download, pickFile } from './ui.js';
import { VIEWS, ui, left, mmss, CATS, CATS_IN, openTasks, eventsIn, place, forecast } from './views.js';

const main = $('#main');
const route = () => (VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'danes');
let last = '';

/* ---------- Izris ---------- */
function render() {
  const r = route(), keep = {}, act = document.activeElement, focusId = main.contains(act) ? act.id : '', sel = focusId && act.selectionStart != null ? [act.selectionStart, act.selectionEnd] : null;
  if (r === last) main.querySelectorAll('input[id],textarea[id],select[id]').forEach(e => { if (e.type !== 'checkbox') keep[e.id] = e.value; });
  const sc = $('.weekw', main)?.scrollTop, sx = $('.weekw', main)?.scrollLeft;
  main.innerHTML = VIEWS[r][2]();
  if (r === last) for (const k in keep) { const e = document.getElementById(k); if (e && main.contains(e)) e.value = keep[k]; }
  if (focusId && r === last) { const e = document.getElementById(focusId); e?.focus({ preventScroll: true }); if (sel) try { e.setSelectionRange(...sel); } catch { /* tip brez izbora */ } }
  const w = $('.weekw', main); if (w) { w.scrollTop = sc ?? 7 * 48; w.scrollLeft = sx ?? 0; }
  document.body.dataset.r = r;
  if (r !== last) { scrollTo(0, 0); document.title = VIEWS[r][0] + ' · Organizator'; }
  last = r;
  const late = openTasks().filter(t => t.due && t.due <= today()).length;
  const item = k => `<a href="#${k}" ${k === r ? 'aria-current="page"' : ''}>${icon(VIEWS[k][1])}<span>${VIEWS[k][0]}</span>${k === 'opravila' && late ? `<b>${late}</b>` : ''}</a>`;
  $('#nav').innerHTML = Object.keys(VIEWS).filter(k => !(S.set().hide || []).includes(k)).map(item).join('');
  $('#tabs').innerHTML = ['danes', 'opravila', 'koledar', 'zapiski'].map(item).join('') + `<button type="button" data-act="more" ${['danes', 'opravila', 'koledar', 'zapiski'].includes(r) ? '' : 'aria-current="page"'}>${icon('more')}<span>Več</span></button>`;
  const err = Object.keys(G.status.errors).length;
  $('#sync').innerHTML = !G.clientId() || (native && !G.account()) ? '' : G.connected() ? `<button type="button" data-act="gSync" class="ib ${G.status.busy ? 'spin' : ''} ${err ? 'bad' : ''}" aria-label="Sinhroniziraj z Googlom" title="${err ? 'Napaka pri sinhronizaciji' : 'Sinhroniziraj z Googlom'}">${icon('sync')}</button>` : btn('gConnect', 'cloud', 'Poveži Google', '', 'b');
}
let raf; const draw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); };
const theme = () => { const t = S.set().theme; if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; };
const remember = o => { Object.assign(ui, o); const { tf, tp, tv, cv } = ui; S.local.view = { tf, tp, tv, cv }; S.saveLocal(); draw(); };

let pushT;
S.onChange(({ quiet }) => { draw(); theme(); planSoon(); if (!quiet && G.connected()) { clearTimeout(pushT); pushT = setTimeout(() => G.sync(), 4000); } });
S.onSaveError(() => toast('Shranjevanje ni uspelo: prostor brskalnika je poln ali onemogočen. Naredi varnostno kopijo.'));
G.onUpdate(draw);
addEventListener('hashchange', () => { ui.q = ''; render(); if (route() === 'google') G.preload()?.catch(() => {}); });

/* ---------- Pomožno ---------- */
const guard = async f => { try { await f(); } catch (e) { toast(e.message); } };
function remove(col, id, msg) { S.del(col, id); toast(msg, () => S.undel(col, id)); }
const delBtn = (col, id, msg) => (id ? `<button type="button" class="b dng" data-act="del" data-col="${col}" data-id="${esc(id)}" data-msg="${msg}">${icon('trash')}<span>Izbriši</span></button>` : '');
const colors = (v, n = 8, from = 1) => `<fieldset class="cl"><legend>Barva</legend>${Array.from({ length: n }, (_, i) => i + from).map(i => `<label><input type="radio" name="color" value="${i}" ${+v === i ? 'checked' : ''} aria-label="Barva ${i}"><i class="${from ? 'c' : 'n'}${i}" style="${from ? `--k:var(--c${i})` : ''}"></i></label>`).join('')}</fieldset>`;
const REM = { '': 'Brez', 0: 'Ob času', 10: '10 min prej', 30: '30 min prej', 60: '1 uro prej', 1440: '1 dan prej' };
const projectId = name => { if (!name) return ''; const p = S.all('projects').find(x => x.name.toLowerCase().replace(/\s/g, '') === name.toLowerCase()); return (p || S.put('projects', { name, color: (S.all('projects').length % 8) + 1 })).id; };
const taskFrom = r => ({ title: r.title, due: r.due, time: r.time, prio: r.prio, tags: r.tags, project: projectId(r.project), rep: r.rep, rday: r.due ? +r.due.slice(8) : 0, status: 'todo', subs: [], note: '', remind: r.time ? 10 : '' });
function toggleTask(id) {
  const t = S.get('tasks', id); if (!t) return;
  if (t.status === 'done') return S.put('tasks', { id, status: 'todo', doneAt: '' });
  S.put('tasks', { id, status: 'done', doneAt: today() });
  let nx; if (t.rep && t.due) { const { gid, glist, gremote, gsynced, ...c } = t; nx = S.put('tasks', { ...c, id: '', status: 'todo', due: nextDue(t.due, t.rep, today(), t.rday), subs: (t.subs || []).map(s => ({ ...s, d: false })) }); }
  toast(nx ? `Opravljeno. Naslednjič ${relDay(nx.due)}.` : 'Opravljeno.', () => { S.put('tasks', { id, status: t.status, doneAt: '' }); if (nx) S.del('tasks', nx.id); });
}

/* ---------- Obrazci ---------- */
const dayChoices = () => { const d = today(), sat = addDays(d, (5 - weekday(d) + 7) % 7 || 7), mon = addDays(d, 7 - weekday(d)); return [[d, 'Danes'], [addDays(d, 1), 'Jutri'], [sat, 'Sobota'], [mon, 'Naslednji teden']].filter(([v], i, l) => l.findIndex(x => x[0] === v) === i); };
const defCal = cals => (cals.find(c => c.primary) || cals[0])?.id || '';
function later(id) {
  const t = S.get('tasks', id); if (!t) return;
  const mv = due => { S.put('tasks', { id, due, ...(!due && { time: '', rep: '' }), rday: due ? +due.slice(8) : 0 }); toast(due ? `Prestavljeno: ${relDay(due)}.` : 'Datum odstranjen.', () => S.put('tasks', { id, due: t.due, time: t.time, rep: t.rep, rday: t.rday })); };
  dialog({ title: 'Prestavi', cls: 'md', body: `<p>${esc(t.title)}</p><div class="ld">${dayChoices().filter(([v]) => v !== t.due).map(([v, n]) => `<button type="button" class="b" data-day="${v}"><b>${n}</b><small>${fmt(v, { weekday: 'short', day: 'numeric', month: 'numeric' })}</small></button>`).join('')}${t.due ? '<button type="button" class="b" data-day=""><b>Brez datuma</b></button>' : ''}</div>${field('Drug datum', inp('d', '', 'type="date"'))}`, ready: (f, d) => { f.addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (b) { d.close(); mv(b.dataset.day); } }); f.d.onchange = () => { if (f.d.value) { d.close(); mv(f.d.value); } }; } });
}
/** Dogodek iz hitrega vnosa shrani takoj, v povezan koledar ali v organizator. */
async function addEvent(r) {
  const date = r.due || today(), m = r.time ? mins(r.time) + 60 : 0, e = { title: r.title, date, endDate: addDays(date, m >= 1440 ? 1 : 0), time: r.time, end: r.time ? hhmm(m) : '', loc: '', note: '', rep: r.rep || '', until: '', remind: r.time ? 30 : '' };
  const cal = G.can('calendar') && defCal(S.local.gcal.cals.filter(c => c.write)), msg = `Dogodek dodan: ${relDay(date)}${r.time ? ' ob ' + r.time : ''}.`;
  if (cal) { await G.saveEvent({ ...e, cal }); toast(msg); } else { const n = S.put('events', { ...e, color: 1 }); toast(msg, () => S.del('events', n.id)); }
}
function editTask(id, preset = {}) {
  const t = (id && S.get('tasks', id)) || { title: '', status: 'todo', prio: 0, subs: [], tags: [], ...preset };
  const sub = (s = { t: '', d: false }) => `<div class="sub"><input type="checkbox" ${s.d ? 'checked' : ''} aria-label="Opravljeno"><input value="${esc(s.t)}" placeholder="Korak" aria-label="Korak">${btn('subDel', 'x', 'Odstrani korak')}</div>`;
  dialog({
    title: id ? 'Opravilo' : 'Novo opravilo', foot: delBtn('tasks', id, 'Opravilo izbrisano.'),
    body: `${field('Naslov', inp('title', t.title, id ? '' : 'autofocus'))}<div class="chips2">${[['', 'Brez datuma'], ...dayChoices()].map(([v, n]) => `<button type="button" data-day="${v}">${n}</button>`).join('')}</div><div class="r2">${field('Datum', inp('due', t.due, 'type="date"'))}${field('Ura', inp('time', t.time, 'type="time"'))}</div>${field('Opis', `<textarea name="note" rows="2">${esc(t.note || '')}</textarea>`)}
      <details class="more2" ${id && (t.prio || t.rep || (t.subs || []).length || (t.tags || []).length || t.status === 'doing') || (t.subs || []).length ? 'open' : ''}><summary>Več možnosti</summary><div class="db"><div class="r2">${field('Projekt', `<select name="project"><option value="">Brez</option>${opts(Object.fromEntries(S.all('projects').map(p => [p.id, p.name])), t.project)}</select>`)}${field('Prioriteta', `<select name="prio">${opts({ 0: 'Brez', 1: 'Visoka', 2: 'Srednja', 3: 'Nizka' }, t.prio)}</select>`)}${field('Ponavljanje', `<select name="rep">${opts(REPS, t.rep)}</select>`)}${field('Opomnik', `<select name="remind">${opts(REM, t.remind ?? (id ? '' : 10))}</select>`)}${field('Stanje', `<select name="status">${opts({ todo: 'Za narediti', doing: 'V teku', done: 'Opravljeno' }, t.status)}</select>`)}${field('Oznake', inp('tags', (t.tags || []).join(', '), 'placeholder="dom, nakup"'))}</div><div class="f"><span>Koraki</span><div class="subs">${(t.subs || []).map(sub).join('')}</div>${btn('noop', 'plus', 'Dodaj korak', 'data-addsub', 'b ghost')}</div></div></details>`,
    ready: f => { const mark = () => f.querySelectorAll('[data-day]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.day === f.due.value))); mark(); f.due.onchange = mark; f.addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (b) { f.due.value = b.dataset.day; if (!b.dataset.day) { f.time.value = ''; f.rep.value = ''; } mark(); } }); $('[data-addsub]', f).onclick = () => { $('.subs', f).insertAdjacentHTML('beforeend', sub()); $('.subs .sub:last-child input:last-of-type', f).focus(); }; f.addEventListener('click', e => { if (e.target.closest('[data-act=subDel]')) e.target.closest('.sub').remove(); }); },
    submit: (v, f) => {
      if (!v.title.trim()) return 'Vpiši naslov opravila.'; if ((v.rep || v.time) && !v.due) return 'Za uro ali ponavljanje izberi rok.';
      const subs = [...f.querySelectorAll('.sub')].map(s => ({ d: s.children[0].checked, t: s.children[1].value.trim() })).filter(s => s.t), finish = v.status === 'done' && t.status !== 'done';
      const n = S.put('tasks', { ...(id && { id }), title: v.title.trim(), due: v.due, time: v.time, remind: v.remind === '' || (!v.time && !t.time && v.remind === '10' && !id) ? '' : +v.remind, prio: +v.prio, project: v.project, status: finish ? 'todo' : v.status, rep: v.rep, rday: v.due === t.due && t.rday ? t.rday : v.due ? +v.due.slice(8) : 0, tags: v.tags.split(/[,\s]+/).map(x => x.replace(/^#/, '').toLowerCase()).filter(Boolean), note: v.note, subs });
      if (finish) toggleTask(n.id);
    },
  });
}
function editEvent(id, date, preset = {}) {
  const g = id?.startsWith('g:') && S.local.gcal.events.find(e => e.id === id), src = g || (id && S.get('events', id)) || null, now = new Date(), h = Math.min(22, now.getHours() + 1);
  const e = src || { title: '', date: date || ui.sel || today(), time: hhmm(h * 60), end: hhmm(h * 60 + 60), color: 1, remind: 10, ...preset }, cals = G.can('calendar') ? S.local.gcal.cals.filter(c => c.write) : [];
  if (g?.ro || (g && !G.can('calendar'))) return dialog({ title: g.title, body: `<p>${fmt(g.date, { weekday: 'long', day: 'numeric', month: 'long' })}${g.time ? `, ${g.time}–${g.end}` : ''}</p>${g.loc ? `<p>${icon('map')} ${esc(g.loc)}</p>` : ''}${g.note ? `<p class="pre">${esc(g.note.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))}</p>` : ''}<p>${esc(g.calName)}. ${g.ro ? 'Tega dogodka ne moreš urejati.' : 'Za urejanje poveži Google.'}</p>`, foot: g.url ? `<a class="b" href="${esc(safeUrl(g.url))}" target="_blank" rel="noopener">${icon('ext')}<span>Odpri v Googlu</span></a>` : '' });
  dialog({
    title: src ? 'Dogodek' : 'Nov dogodek', foot: g ? btn('gDelEvent', 'trash', 'Izbriši', `data-id="${esc(id)}"`, 'b dng') : delBtn('events', src?.id, e.rep ? 'Vse ponovitve izbrisane.' : 'Dogodek izbrisan.'),
    body: `${field('Naslov', inp('title', e.title, src ? '' : 'autofocus'))}<label class="cx"><input type="checkbox" name="allday" ${e.time ? '' : 'checked'}><span>Ves dan</span></label><div class="r2">${field('Od', inp('date', e.date, 'type="date"'))}${field('Ura', inp('time', e.time || '09:00', 'type="time"'), 'tm')}</div><div class="r2">${field('Do', inp('endDate', e.endDate || e.date, 'type="date"'))}${field('Ura', inp('end', e.end || '10:00', 'type="time"'), 'tm')}</div>
      ${field('Lokacija', inp('loc', e.loc))}${g?.recurring ? '<p>Dogodek se ponavlja. Spremenila se bo samo ta ponovitev.</p>' : ''}
      <details class="more2" ${e.rep || e.note ? 'open' : ''}><summary>Več možnosti</summary><div class="db">${g ? '' : `<div class="r2">${field('Ponavljanje', `<select name="rep">${opts(REPS, e.rep)}</select>`)}${field('Ponavljaj do', inp('until', e.until, 'type="date"'))}</div>${field('Opomnik', `<select name="remind">${opts(REM, e.remind)}</select>`)}`}${field('Opis', `<textarea name="note" rows="3">${esc(e.note || '')}</textarea>`)}${!src && cals.length ? field('Shrani v', `<select name="cal"><option value="">Samo organizator</option>${opts(Object.fromEntries(cals.map(c => [c.id, (G.device() ? '' : 'Google: ') + c.name])), defCal(cals))}</select>`) : ''}${g ? '' : colors(e.color || 1)}</div></details>
      ${g ? `<p>${esc(g.calName)}${g.url ? ` · <a href="${esc(safeUrl(g.url))}" target="_blank" rel="noopener">Odpri v Googlu</a>` : ''}${g.meet ? ` · <a href="${esc(safeUrl(g.meet))}" target="_blank" rel="noopener">Pridruži se klicu</a>` : ''}</p>` : ''}`,
    ready: f => { const u = () => f.querySelectorAll('.tm').forEach(x => { x.hidden = f.allday.checked; }); f.allday.onchange = u; u(); let pd = f.date.value; f.date.onchange = () => { if (f.date.value && pd) f.endDate.value = addDays(f.date.value, Math.max(0, diffDays(pd, f.endDate.value || pd))); pd = f.date.value || pd; }; let pt = f.time.value; f.time.onchange = () => { if (f.time.value && pt && f.endDate.value === f.date.value) { const m = mins(f.time.value) + Math.max(15, mins(f.end.value || f.time.value) - mins(pt)); f.end.value = hhmm(Math.min(m, 1439)); } pt = f.time.value || pt; }; },
    submit: async v => {
      if (!v.title.trim()) return 'Vpiši naslov dogodka.'; if (!v.date) return 'Izberi datum.'; if (!v.allday && (!v.time || !v.end)) return 'Izberi začetek in konec.';
      const o = { title: v.title.trim(), date: v.date, endDate: v.endDate || v.date, time: v.allday ? '' : v.time, end: v.allday ? '' : v.end, loc: v.loc, note: v.note };
      if (o.endDate + o.end < o.date + o.time) return 'Konec mora biti po začetku.';
      if (v.rep && v.until && v.until < v.date) return 'Ponavljanje se konča pred začetkom.';
      const x = { rep: v.rep || '', until: v.rep ? v.until : '', remind: v.remind === '' ? '' : +v.remind };
      if (g) await G.saveEvent({ ...o, cal: g.cal, gid: g.gid, begin: g.begin, recurring: g.recurring }); else if (v.cal) await G.saveEvent({ ...o, ...x, cal: v.cal });
      else S.put('events', { ...(src && { id: src.id }), ...o, ...x, color: +v.color || 1 });
      ui.sel = o.date; draw();
    },
  });
}
function editNote(id, preset = {}) {
  let n = (id && S.get('notes', id)) || { title: '', text: '', color: 0, ...preset }, t;
  const save = f => { const v = Object.fromEntries(new FormData(f)); if (n.gone || (!n.id && !v.title.trim() && !v.text.trim())) return; if (n.id && v.title === n.title && v.text === n.text && +v.color === (n.color || 0)) return; n = S.put('notes', { ...(n.id && { id: n.id }), title: v.title, text: v.text, color: +v.color || 0 }); };
  dialog({
    title: id ? 'Zapisek' : 'Nov zapisek', cls: 'nd', onClose: f => { clearTimeout(t); save(f); },
    body: `${inp('title', n.title, 'placeholder="Naslov" aria-label="Naslov"')}<textarea name="text" id="nt" rows="12" aria-label="Besedilo" placeholder="Besedilo …">${esc(n.text)}</textarea><div class="bar">${btn('noop', 'todo', 'Kljukica', 'data-ins="- [ ] "')}${btn('noop', 'list', 'Alineja', 'data-ins="- "')}${btn('dictate', 'mic', 'Narekuj', 'data-for="nt"')}${btn('noop', 'copy', 'Kopiraj', 'data-do="copy"')}</div>${colors(n.color || 0, 7, 0)}`,
    foot: `${btn('noop', 'trash', 'Izbriši', 'data-do="del"')}${btn('noop', 'archive', n.archived ? 'Vrni iz arhiva' : 'Arhiviraj', 'data-do="arch"')}${btn('noop', 'check', 'V opravilo', 'data-do="task"', 'b')}<button type="button" class="b pri" data-act="close">Končaj</button>`,
    ready: (f, d) => {
      const a = $('#nt', f); if (!id) a.focus(); a.setSelectionRange(a.value.length, a.value.length);
      f.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => save(f), 600); });
      a.addEventListener('keydown', e => { // Enter nadaljuje seznam
        if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return; const s = a.selectionStart, line = a.value.slice(a.value.lastIndexOf('\n', s - 1) + 1, s), m = line.match(/^(\s*[-*] (?:\[[ x]\] ?)?)(.*)$/i); if (!m) return;
        e.preventDefault(); if (m[2].trim()) a.setRangeText('\n' + m[1].replace(/\[x\]/i, '[ ]'), s, a.selectionEnd, 'end'); else a.setRangeText('', s - line.length, s, 'end'); a.dispatchEvent(new Event('input', { bubbles: true }));
      });
      f.addEventListener('click', async e => {
        const b = e.target.closest('[data-ins],[data-do]'); if (!b) return; const k = b.dataset.do;
        if (b.dataset.ins) { const s = a.value.lastIndexOf('\n', a.selectionStart - 1) + 1; a.setRangeText(b.dataset.ins, s, s, 'end'); a.setSelectionRange(a.value.length, a.value.length); a.focus(); a.dispatchEvent(new Event('input', { bubbles: true })); return; }
        if (k === 'copy') { await copy([f.title.value, a.value].filter(Boolean).join('\n')).then(() => toast('Kopirano.'), () => toast('Kopiranje ni dovoljeno.')); return; }
        clearTimeout(t); save(f); const cur = n;
        if (k === 'del') { if (cur.id) remove('notes', cur.id, 'Zapisek izbrisan.'); n.gone = true; d.close(); }
        if (k === 'arch') { if (cur.id) { n = S.put('notes', { id: cur.id, archived: !cur.archived }); toast(n.archived ? 'Arhivirano.' : 'Vrnjeno med zapiske.'); } d.close(); }
        if (k === 'task') { d.close(); const L = cur.text.split('\n').filter(Boolean), cks = L.filter(l => /^\s*[-*] \[/.test(l)); editTask('', { title: cur.title || (L[0] || '').replace(/^[-*#\s]+(\[.\] ?)?/, ''), note: L.filter(l => !cks.includes(l)).join('\n'), subs: cks.map(l => ({ t: l.replace(/^\s*[-*] \[.\] ?/, ''), d: /\[x\]/i.test(l) })) }); }
      });
    },
  });
}
function editLink(id, preset = {}) {
  const l = (id && S.get('links', id)) || { title: '', url: '', group: '', ...preset };
  dialog({ title: id ? 'Povezava' : 'Nova povezava', foot: delBtn('links', id, 'Povezava izbrisana.'), body: `${field('Naslov strani (URL)', inp('url', l.url, `inputmode="url" ${id ? '' : 'autofocus'} placeholder="www.primer.si"`))}${field('Ime', inp('title', l.title))}${field('Skupina', inp('group', l.group, 'list="grp"') + `<datalist id="grp">${[...new Set(S.all('links').map(x => x.group))].map(g => `<option value="${esc(g)}">`).join('')}</datalist>`)}<label class="cx"><input type="checkbox" name="fav" ${l.fav ? 'checked' : ''}><span>Pokaži na začetni strani</span></label>`, submit: v => { const url = safeUrl(v.url); if (!url || !host(url)) return 'Vpiši veljaven spletni naslov.'; S.put('links', { ...(id && { id }), url, title: v.title.trim() || host(url), group: v.group.trim() || 'Ostalo', fav: !!v.fav }); } });
}
function editHabit(id) {
  const h = (id && S.get('habits', id)) || { name: '', color: 3, days: [0, 1, 2, 3, 4, 5, 6] };
  dialog({ title: id ? 'Navada' : 'Nova navada', foot: delBtn('habits', id, 'Navada izbrisana.'), body: `${field('Ime', inp('name', h.name, 'autofocus placeholder="Npr. sprehod"'))}<fieldset class="dy"><legend>Dnevi</legend>${DAYS.map((d, i) => `<label><input type="checkbox" name="d${i}" ${h.days.includes(i) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</fieldset>${colors(h.color)}`, submit: v => { const days = DAYS.map((_, i) => i).filter(i => v['d' + i]); if (!v.name.trim()) return 'Vpiši ime navade.'; if (!days.length) return 'Izberi vsaj en dan.'; S.put('habits', { ...(id && { id }), name: v.name.trim(), days, color: +v.color || 3, ...(!id && { log: {} }) }); } });
}
function editExpense(id, preset = {}) {
  const e = (id && S.get('expenses', id)) || { type: 'out', amount: '', cat: 'Hrana', date: today(), note: '', ...preset };
  const c = (t, v) => opts(Object.fromEntries((t === 'in' ? CATS_IN : CATS).map(x => [x, x])), v);
  dialog({ title: id ? 'Vnos' : 'Nov vnos', foot: delBtn('expenses', id, 'Vnos izbrisan.'), body: `<div class="r2">${field('Vrsta', `<select name="type">${opts({ out: 'Odhodek', in: 'Prihodek' }, e.type)}</select>`)}${field('Znesek (€)', inp('amount', String(e.amount).replace('.', ','), 'inputmode="decimal" autofocus'))}</div><div class="r2">${field('Kategorija', `<select name="cat">${c(e.type, e.cat)}</select>`)}${field('Datum', inp('date', e.date, 'type="date"'))}</div>${field('Opis', inp('note', e.note))}`, ready: f => { f.elements.type.onchange = () => { f.elements.cat.innerHTML = c(f.elements.type.value); }; }, submit: v => { const amount = parseAmount(v.amount); if (!(amount > 0)) return 'Vpiši znesek, npr. 12,50.'; if (!v.date) return 'Izberi datum.'; S.put('expenses', { ...(id && { id }), type: v.type, amount, cat: v.cat, date: v.date, note: v.note.trim() }); ui.month = v.date.slice(0, 7); draw(); } });
}
function projects() {
  const row = (p = { id: '', name: '', color: 1 }) => `<div class="sub" data-id="${esc(p.id)}"><select aria-label="Barva">${opts({ 1: 'Modra', 2: 'Zelena', 3: 'Rumena', 4: 'Rožnata', 5: 'Vijolična', 6: 'Rdeča', 7: 'Turkizna', 8: 'Siva' }, p.color)}</select><input value="${esc(p.name)}" aria-label="Ime projekta" placeholder="Ime projekta">${btn('noop', 'trash', 'Odstrani', 'data-rm')}</div>`;
  dialog({ title: 'Projekti', body: `<div class="subs">${S.all('projects').map(row).join('')}</div>${btn('noop', 'plus', 'Dodaj projekt', 'data-addp', 'b ghost')}`, ready: f => { $('[data-addp]', f).onclick = () => { $('.subs', f).insertAdjacentHTML('beforeend', row()); $('.sub:last-child input', f).focus(); }; f.addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b) b.closest('.sub').remove(); }); }, submit: (_, f) => { const r = [...f.querySelectorAll('.sub')], ids = r.map(x => x.dataset.id); S.all('projects').forEach(p => { if (!ids.includes(p.id)) { S.del('projects', p.id); S.all('tasks').filter(t => t.project === p.id).forEach(t => S.put('tasks', { id: t.id, project: '' })); if (ui.tp === p.id) ui.tp = ''; } }); r.forEach(x => { const name = x.children[1].value.trim(), color = +x.children[0].value, p = S.get('projects', x.dataset.id); if (name && (!p || p.name !== name || p.color !== color)) S.put('projects', { ...(p && { id: p.id }), name, color }); }); } });
}

/* ---------- Hitri vnos in iskanje ---------- */
const KINDS = { note: 'Zapisek', task: 'Opravilo', event: 'Dogodek', link: 'Povezava', money: 'Strošek' };
function quick(text = '', kind) {
  let k = kind || S.local.kind || 'note', manual = !!kind;
  const hint = v => { const r = parseQuick(v); if (k === 'task' || k === 'event') return [r.title && `<b>${esc(r.title)}</b>`, r.due && relDay(r.due), r.time && 'ob ' + r.time, r.rep && REPS[r.rep].toLowerCase(), r.prio && 'prioriteta ' + r.prio, r.project && '@' + esc(r.project), ...r.tags.map(t => '#' + esc(t))].filter(Boolean).join(', ') || 'Npr. Zobozdravnik v torek ob 15h'; if (k === 'money') return 'Npr. 12,50 kosilo'; if (k === 'link') return 'Prilepi spletni naslov'; return 'Shrani se takoj, urediš lahko kasneje.'; };
  dialog({
    title: 'Hitri vnos', save: 'Shrani', foot: btn('dictate', 'mic', 'Narekuj', 'data-for="qk"'),
    body: `<div class="seg" role="group">${Object.entries(KINDS).map(([a, n]) => `<button type="button" data-k="${a}">${n}</button>`).join('')}</div><textarea name="q" id="qk" rows="4" aria-label="Vnos" autofocus>${esc(text)}</textarea><p class="hint"></p>`,
    ready: f => {
      const a = $('#qk', f), up = () => { if (!manual && isUrl(a.value)) k = 'link'; f.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === k))); $('.hint', f).innerHTML = hint(a.value); };
      f.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { k = b.dataset.k; manual = true; up(); a.focus(); } });
      a.oninput = up; a.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing && (e.ctrlKey || e.metaKey || (k !== 'note' && !e.shiftKey))) { e.preventDefault(); f.requestSubmit(); } }; up();
    },
    submit: async v => {
      const q = v.q.trim(); if (!q) return 'Vpiši besedilo.'; S.local.kind = k === 'link' ? S.local.kind : k; S.saveLocal();
      if (k === 'note') { S.put('notes', noteFrom(q)); toast('Zapisek shranjen.'); }
      if (k === 'task') { const r = parseQuick(q); if (!r.title) return 'Vpiši še naslov opravila.'; S.put('tasks', taskFrom(r)); toast('Opravilo dodano.'); }
      if (k === 'link') { const url = safeUrl(q); if (!isUrl(q) || !url) return 'To ni veljaven spletni naslov.'; S.put('links', { url, title: host(url), group: 'Ostalo' }); toast('Povezava shranjena.'); }
      if (k === 'money') { const m = q.match(/(\d[\d.]*(?:,\d+)?)\s*€?/), n = m && parseAmount(m[1]); if (!(n > 0)) return 'Vpiši znesek, npr. 12,50 kosilo.'; const note = q.replace(m[0], '').trim(); editExpense('', { amount: n, note }); }
      if (k === 'event') { const r = parseQuick(q); if (!r.title) return 'Vpiši še naslov dogodka.'; await addEvent(r); }
    },
  });
}
const noteFrom = q => { const [a, ...b] = q.split('\n'), t = b.length && a.length < 80 && !/^\s*[-*] /.test(a); return { title: t ? a.replace(/^#+ /, '') : '', text: t ? b.join('\n').trim() : q, color: 0 }; };
function search() {
  dialog({
    title: 'Iskanje', cls: 'sd', body: `<input id="sq" type="search" aria-label="Išči" autocomplete="off" autofocus placeholder="Opravila, dogodki, zapiski, povezave, splet"><div class="sr"></div>`,
    ready: (f, d) => {
      const i = $('#sq', f), box = $('.sr', f), up = () => {
        const q = i.value.trim().toLowerCase(), m = (...a) => a.join(' ').toLowerCase().includes(q), r = [];
        for (const k in VIEWS) if (m(VIEWS[k][0])) r.push([VIEWS[k][1], VIEWS[k][0], 'Odpri', `data-go="${k}"`]);
        if (q) {
          r.unshift(...S.all('tasks').filter(t => m(t.title, t.note, ...(t.tags || []))).slice(0, 8).map(t => ['check', t.title, t.status === 'done' ? 'opravljeno' : t.due ? relDay(t.due) : 'opravilo', `data-act="editTask" data-id="${esc(t.id)}"`]),
            ...[...S.all('events'), ...(G.hasCal() ? S.local.gcal.events : [])].filter(e => m(e.title, e.loc)).slice(0, 8).map(e => ['cal', e.title, relDay(e.date), `data-act="editEvent" data-id="${esc(e.id)}"`]),
            ...S.all('notes').filter(n => m(n.title, n.text)).slice(0, 8).map(n => ['note', n.title || n.text.slice(0, 80), 'zapisek', `data-act="editNote" data-id="${esc(n.id)}"`]),
            ...S.all('links').filter(l => m(l.title, l.url)).slice(0, 8).map(l => ['link', l.title, host(l.url), `data-url="${esc(safeUrl(l.url))}"`]));
          r.push(['search', i.value.trim(), 'Išči v Googlu', `data-url="https://www.google.com/search?q=${encodeURIComponent(i.value.trim())}"`]);
        }
        box.innerHTML = r.map(([ic, t, s, a]) => `<button type="button" ${a}>${icon(ic)}<b>${esc(t)}</b><small>${esc(s)}</small></button>`).join('');
      };
      i.oninput = up; up();
      f.addEventListener('keydown', e => { const b = [...box.children], n = b.indexOf(document.activeElement); if (e.key === 'ArrowDown') { e.preventDefault(); b[Math.min(n + 1, b.length - 1)]?.focus(); } if (e.key === 'ArrowUp') { e.preventDefault(); (b[n - 1] || i).focus(); } if (e.key === 'Enter' && document.activeElement === i) { e.preventDefault(); b[0]?.click(); } });
      box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.go) location.hash = b.dataset.go; if (b.dataset.url) openUrl(b.dataset.url); d.close(); });
    },
  });
}
let rec;
function dictate(id, b) {
  if (native) { call('speech').then(t => { const a = document.getElementById(id); if (!a || !t) return; a.value += (a.value && !/\s$/.test(a.value) ? ' ' : '') + t; a.dispatchEvent(new Event('input', { bubbles: true })); }, () => toast('Narekovanje na tem telefonu ni na voljo.')); return; }
  const R = window.SpeechRecognition || window.webkitSpeechRecognition; if (!R) return toast('Ta brskalnik ne podpira narekovanja. Poskusi v Chromu.');
  if (rec) { rec.stop(); return; }
  rec = new R(); rec.lang = 'sl-SI'; rec.continuous = true; b.classList.add('rec');
  rec.onresult = e => { const a = document.getElementById(id); if (!a) return rec.stop(); for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) { a.value += (a.value && !/\s$/.test(a.value) ? ' ' : '') + e.results[i][0].transcript.trim(); a.dispatchEvent(new Event('input', { bubbles: true })); } };
  rec.onerror = e => { if (e.error !== 'aborted' && e.error !== 'no-speech') toast(e.error === 'not-allowed' ? 'Dovoli uporabo mikrofona.' : 'Narekovanje ni uspelo.'); };
  rec.onend = () => { rec = null; document.querySelectorAll('.rec').forEach(x => x.classList.remove('rec')); }; rec.start();
}

/* ---------- Fokus ---------- */
let ac;
function beep() { try { ac ||= new AudioContext(); [0, 0.25, 0.5].forEach(t => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 740; g.gain.setValueAtTime(0.2, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + t + 0.2); o.connect(g).connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.2); }); } catch { /* brez zvoka */ } }
function startFocus(kind) { const len = +(kind === 'rest' ? S.set().rest : S.set().work); ac ||= window.AudioContext && new AudioContext(); S.local.focus = { kind, len, end: Date.now() + len * 6e4, paused: null, task: kind === 'rest' ? '' : $('#ft')?.value || '' }; S.saveLocal(); planSoon(); draw(); }
function endFocus(done) {
  const f = S.local.focus; if (!f) return; const min = Math.round(f.len - left() / 60); S.local.focus = null; S.saveLocal(); planSoon();
  if (f.kind === 'work' && min > 0) S.put('sessions', { date: today(), min, task: f.task }); else draw();
  if (done) { beep(); notify(f.kind === 'rest' ? 'Odmor je končan' : 'Čas za odmor', f.kind === 'rest' ? 'Nazaj na delo.' : `Opravil si ${min} min zbranega dela.`); toast(f.kind === 'rest' ? 'Odmor je končan.' : 'Čas za odmor.'); }
}

/* ---------- Opomniki ---------- */
async function notify(title, body, tag) { if (native || !('Notification' in window) || Notification.permission !== 'granted') return; const o = { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag }; const r = await navigator.serviceWorker?.getRegistration(); if (r) r.showNotification(title, o); else new Notification(title, o); }
let day = today();
/** Android: prihodnje opomnike preda telefonu, da delujejo tudi ob zaprti aplikaciji. */
function plan() {
  if (!native) return; const now = Date.now(), L = [], f = S.local.focus;
  const add = (id, title, date, time, rem) => { if (rem === '' || rem == null) return; const at = toDate(date, time || '08:00').getTime() - rem * 6e4; if (at > now) L.push({ id: `${id}@${at}`, at, title, body: `${relDay(date, iso(new Date(at)))}${time ? ' ob ' + time : ''}` }); };
  for (const t of openTasks()) if (t.due) add(t.id, t.title, t.due, t.time, t.remind);
  for (const e of eventsIn(today(), addDays(today(), 60))) if (!e.gid && !e.bday) add(e.id, e.title, e.date, e.time, e.remind);
  if (f && f.paused == null && f.end > now) L.push({ id: 'focus', at: f.end, title: f.kind === 'rest' ? 'Odmor je končan' : 'Čas za odmor', body: f.kind === 'rest' ? 'Nazaj na delo.' : 'Zbrano delo je končano.' });
  call('remind', { list: JSON.stringify(L.sort((a, b) => a.at - b.at).slice(0, 200)) }).catch(() => {});
}
let planT; const planSoon = () => { clearTimeout(planT); planT = setTimeout(plan, 300); };
function tick() {
  const now = Date.now(), F = S.local.fired;
  const check = (id, title, date, time, rem) => { if (rem === '' || rem == null) return; const at = toDate(date, time || '08:00').getTime() - rem * 6e4, k = `${id}@${at}`; if (now >= at && now - at < 36e5 && !F[k]) { F[k] = now; S.saveLocal(); const b = `${relDay(date)}${time ? ' ob ' + time : ''}`; notify(title, b, k); toast(`${title}: ${b}`); } };
  for (const t of openTasks()) if (t.due) check(t.id, t.title, t.due, t.time, t.remind);
  for (const e of localEvents()) check(e.id, e.title, e.date, e.time, e.remind);
  for (const k in F) if (now - F[k] > 3 * 864e5) delete F[k];
  if (day !== today()) { if (ui.sel === day) ui.sel = ui.cur = today(); day = today(); weather(); planSoon(); }
  if (route() === 'danes' && !document.querySelector('dialog')) draw();
}
const localEvents = () => eventsIn(addDays(today(), -1), addDays(today(), 2)).filter(e => !e.gid && !e.bday);

/* ---------- Vreme ---------- */
/** Kraj za vreme: približna lokacija naprave; če ni dovoljena, ostane izbrani kraj. */
async function locate(ask) {
  if (!S.set().autoCity) return; const old = S.local.place; if (!ask && old && Date.now() - old.at < 18e5) return;
  try {
    let p;
    if (native) { const first = !S.local.askedPlace; S.local.askedPlace = true; S.saveLocal(); if (!await call('perm', { perms: ['ACCESS_COARSE_LOCATION'], ask: !!ask || first })) return; p = await call('place'); }
    else {
      const c = (await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, { maximumAge: 18e5, timeout: 15e3 }))).coords, lat = Math.round(c.latitude * 100) / 100, lon = Math.round(c.longitude * 100) / 100;
      p = { lat, lon, name: '' }; try { const j = await (await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=sl`)).json(); p.name = j.city || j.locality || ''; } catch { /* ime ni nujno */ }
    }
    S.local.place = { ...p, at: Date.now() }; S.saveLocal(); draw(); weather();
  } catch { /* lokacija ni na voljo */ }
}
async function weather() {
  const c = place();
  try {
    const r = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=4`)).json();
    ui.weather = { t: r.current.temperature_2m, code: r.current.weather_code, days: r.daily.time.map((d, i) => ({ d, c: r.daily.weather_code[i], hi: r.daily.temperature_2m_max[i], lo: r.daily.temperature_2m_min[i] })) }; draw();
  } catch { /* brez povezave: vreme se ne prikaže */ }
}

/* ---------- Dejanja ---------- */
const A = {
  noop() {}, close() {}, subDel() {}, quick() { const r = route(); if (r === 'koledar') editEvent('', ui.sel); else if (r === 'zapiski') editNote(); else if (r === 'finance') editExpense(); else if (r === 'povezave') editLink(); else if (r === 'navade') editHabit(); else if (r === 'opravila') editTask('', { project: ui.tp || '' }); else quick(); },
  later: d => later(d.id), cap(d) { S.local.cap = d.v; S.saveLocal(); render(); $('#cap')?.focus(); },
  allToday() { const l = openTasks().filter(t => t.due && t.due < today()); l.forEach(t => S.put('tasks', { id: t.id, due: today() })); toast('Zapadla opravila so prestavljena na danes.', () => l.forEach(t => S.put('tasks', { id: t.id, due: t.due }))); },
  wx: () => dialog({ title: `Vreme${place().name ? ', ' + place().name : ''}`, cls: 'md', body: forecast() }),
  devCal: () => guard(async () => { await G.connectDevice(); toast('Koledar je povezan.'); }), devPeople: () => guard(async () => { await G.connectContacts(); toast('Stiki so povezani.'); }), devOff: () => G.disconnectDevice(), noCal() { S.local.noCal = true; S.saveLocal(); draw(); },
  search, projects, dictate: (d, b) => dictate(d.for, b),
  more: () => dialog({ title: 'Razdelki', cls: 'md', body: `<nav class="mn">${Object.entries(VIEWS).slice(4).filter(([k]) => !(S.set().hide || []).includes(k)).map(([k, v]) => `<a href="#${k}" data-act="close">${icon(v[1])}<span>${v[0]}</span></a>`).join('')}</nav>`, ready: (f, d) => f.addEventListener('click', e => { const a = e.target.closest('a'); if (a) { e.preventDefault(); d.close(); location.hash = a.getAttribute('href'); } }) }),
  del(d, b) { const dlg = b.closest('dialog'); remove(d.col, d.id, d.msg); dlg.close(); },
  toggleTask: d => toggleTask(d.id), editTask: d => editTask(d.id), newTask: d => editTask('', { status: d.status || 'todo', project: ui.tp || '' }),
  setView: d => remember({ tv: d.v }), setTf: d => remember({ tf: d.v }), setCv: d => remember({ cv: d.v }),
  editEvent: d => editEvent(d.id, d.date), newEvent: d => editEvent('', d.date || (route() === 'koledar' ? ui.sel : today())),
  slot(d, b, e) { const m = Math.max(0, Math.min(1410, Math.floor((e.clientY - b.getBoundingClientRect().top) / 24) * 30)); editEvent('', d.date, { time: hhmm(m), end: hhmm(Math.min(1439, m + 60)) }); },
  selDay(d) { ui.sel = d.date; ui.cur = d.date; draw(); }, calToday() { ui.cur = ui.sel = today(); draw(); },
  calNav(d) { const v = ui.cv || 'month'; ui.cur = v === 'month' ? addMonths(ui.cur.slice(0, 8) + '01', +d.n) : addDays(ui.cur, d.n * (v === 'week' ? 7 : 30)); if (v === 'month') ui.sel = ui.cur.slice(0, 7) === today().slice(0, 7) ? today() : ui.cur; draw(); },
  async gDelEvent(d, b) { const e = S.local.gcal.events.find(x => x.id === d.id), dlg = b.closest('dialog'); if (e && await confirmBox('Izbriši dogodek', `»${e.title}« bo izbrisan iz koledarja${e.recurring ? ' (samo ta ponovitev)' : ''}.`, 'Izbriši')) guard(async () => { await G.deleteEvent(e); dlg.close(); toast('Dogodek izbrisan.'); }); },
  editNote: d => editNote(d.id), noteCheck(d) { const n = S.get('notes', d.id); if (n) S.put('notes', { id: n.id, text: toggleLine(n.text, +d.line) }); }, pin(d) { S.put('notes', { id: d.id, pin: !S.get('notes', d.id).pin }); }, arch() { ui.arch = !ui.arch; ui.noteTag = ''; draw(); }, noteTag(d) { ui.noteTag = ui.noteTag === d.v ? '' : d.v; draw(); },
  editLink: d => editLink(d.id), favLink(d) { S.put('links', { id: d.id, fav: !S.get('links', d.id).fav }); },
  async importLinks() { const t = await pickFile('.html,.htm'); if (!t) return; const have = new Set(S.all('links').map(l => l.url)), add = []; new DOMParser().parseFromString(t, 'text/html').querySelectorAll('a[href]').forEach(a => { const url = safeUrl(a.getAttribute('href')); if (!url || have.has(url)) return; have.add(url); add.push({ url, title: a.textContent.trim() || host(url), group: a.closest('dl')?.parentElement?.querySelector(':scope > h3')?.textContent.trim() || 'Uvoženo' }); }); S.putMany('links', add); toast(add.length ? `Uvoženih povezav: ${add.length}` : 'V datoteki ni novih povezav.'); },
  editHabit: d => editHabit(d.id), habit(d) { const h = S.get('habits', d.id), log = { ...h.log }; if (log[d.date]) delete log[d.date]; else log[d.date] = 1; S.put('habits', { id: h.id, log }); },
  focusStart: () => startFocus('work'), focusRest: () => startFocus('rest'), focusStop: () => endFocus(false), focusPause() { const f = S.local.focus; if (f.paused != null) { f.end = Date.now() + f.paused * 1000; f.paused = null; } else f.paused = left(); S.saveLocal(); planSoon(); draw(); },
  editExpense: d => editExpense(d.id), monNav(d) { ui.month = addMonths(ui.month + '-01', +d.n).slice(0, 7); draw(); },
  csv() { download(`finance-${ui.month}.csv`, '\ufeff' + csv([['Datum', 'Vrsta', 'Kategorija', 'Opis', 'Znesek'], ...S.all('expenses').filter(e => e.date.startsWith(ui.month)).map(e => [e.date, e.type === 'in' ? 'Prihodek' : 'Odhodek', e.cat, e.note, String(e.amount).replace('.', ',')])]), 'text/csv'); },
  gConnect: () => guard(async () => { await G.connect(); toast('Povezano z Googlom.'); }), gSync: () => G.sync(true), gOff: () => { G.disconnect(); toast('Povezava prekinjena. Tvoji podatki ostanejo na napravi.'); },
  mailTask(d) { editTask('', { title: d.t, note: `https://mail.google.com/mail/u/${encodeURIComponent(G.account())}/#inbox/${d.id}` }); },
  copyOrigin: () => copy(location.origin).then(() => toast('Kopirano.')), copyText: d => copy(d.t).then(() => toast('Kopirano.')),
  async notify() { await (native ? call('notif') : Notification.requestPermission()); draw(); }, async install() { ui.install.prompt(); await ui.install.userChoice; ui.install = null; draw(); },
  backup: () => download(`organizator-${today()}.json`, JSON.stringify(S.data, null, 1), 'application/json'),
  async restore() { const t = await pickFile('.json'); if (!t) return; guard(async () => { let j; try { j = JSON.parse(t); } catch { throw new Error('Datoteka ni veljavna varnostna kopija.'); } if (!Array.isArray(j?.tasks)) throw new Error('Datoteka ni varnostna kopija organizatorja.'); S.mergeIn(clean(j)); toast('Varnostna kopija je združena s podatki.'); }); },
  ics: () => download('organizator.ics', ics(S.all('events'), openTasks()), 'text/calendar'),
  async wipe() { if (await confirmBox('Izbriši podatke', 'Vsi podatki na tej napravi bodo izbrisani. Kopija v Google Drivu ostane.', 'Izbriši vse')) { S.wipe(); location.reload(); } },
};
document.addEventListener('click', e => { if (e.target.closest('a') && !e.target.closest('a[data-act]')) return; const b = e.target.closest('[data-act]'); if (b && A[b.dataset.act]) A[b.dataset.act](b.dataset, b, e); });
const FORMS = {
  async cap(q, f) {
    if (!q) return; const k = S.local.cap || 'task', r = parseQuick(q); if (k !== 'note' && !r.title) return toast('Vpiši še naslov.');
    f.reset();
    if (k === 'note') { const n = S.put('notes', noteFrom(q)); toast('Zapisek shranjen.', () => S.del('notes', n.id)); }
    else if (k === 'task') { const n = S.put('tasks', taskFrom(r)); toast(n.due ? `Dodano: ${relDay(n.due)}${n.time ? ' ob ' + n.time : ''}.` : 'Dodano brez datuma.', () => S.del('tasks', n.id)); }
    else try { await addEvent(r); } catch (e) { $('#cap').value = q; toast(e.message); }
  },
  quickTask(q, f) { const r = parseQuick(q); if (!r.title) return; f.reset(); S.put('tasks', { ...taskFrom(r), ...(!r.project && route() === 'opravila' && ui.tp && { project: ui.tp }) }); },
  quickNote(q, f) { if (!q) return; f.reset(); S.put('notes', noteFrom(q)); toast('Zapisek shranjen.'); },
  web(q, f) { if (!q) return; const e = f.elements.e.value, u = encodeURIComponent(q); S.local.engine = e; S.saveLocal(); openUrl(e === 'g' && isUrl(q) ? safeUrl(q) : { g: 'https://www.google.com/search?q=', y: 'https://www.youtube.com/results?search_query=', m: 'https://www.google.com/maps/search/', w: 'https://sl.wikipedia.org/w/index.php?search=', t: 'https://translate.google.com/?sl=auto&tl=sl&text=', d: 'https://duckduckgo.com/?q=' }[e] + u); },
  clientId(q) { if (q && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(q)) return toast('To ni Client ID. Konča se z .apps.googleusercontent.com'); S.local.clientId = q; S.saveLocal(); G.preload()?.catch(() => {}); toast(q ? 'Shranjeno. Zdaj klikni »Poveži z Googlom«.' : 'Client ID odstranjen.'); last = ''; draw(); },
  files(q) { ui.files = q; guard(() => G.loadFiles(q)); },
  async settings(_, f) {
    const v = Object.fromEntries(new FormData(f)), s = S.set(), p = $('.err', f), fail = t => { p.textContent = t; p.hidden = false; }; let city = s.city; const budget = v.budget.trim() ? parseAmount(v.budget) : 0; if (Number.isNaN(budget)) return fail('Proračun mora biti število.');
    if (!(+v.work >= 1 && +v.work <= 180 && +v.rest >= 1 && +v.rest <= 60)) return fail('Preveri trajanje fokusa in odmora.');
    if (v.city.trim() && v.city.trim() !== s.city.name) { try { const r = (await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=sl&name=${encodeURIComponent(v.city.trim())}`)).json()).results?.[0]; if (!r) return fail('Kraja ni bilo mogoče najti.'); city = { name: r.name, lat: r.latitude, lon: r.longitude }; } catch { return fail('Kraja brez povezave ni mogoče preveriti.'); } }
    last = ''; S.setSettings({ name: v.name.trim(), theme: v.theme, city, budget, work: +v.work, rest: +v.rest, favicons: !!v.favicons, autoCity: !!v.autoCity, hide: ['povezave', 'navade', 'fokus', 'finance'].filter(k => !v['show-' + k]) }); locate(true); toast('Nastavitve shranjene.'); weather();
  },
};
document.addEventListener('submit', e => { const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault(); FORMS[f.dataset.form](String(new FormData(f).get('q') ?? '').trim(), f); });
document.addEventListener('input', e => { const k = e.target.dataset.set; if (k && e.target.tagName === 'INPUT') { ui[k] = e.target.value; draw(); } });
document.addEventListener('change', e => {
  const t = e.target; if (t.dataset.set && t.value === '+') { t.value = ui.tp || ''; projects(); return; } if (t.dataset.set && t.tagName === 'SELECT') remember({ [t.dataset.set]: t.value }); if (t.id === 'ft') ui.ft = t.value;
  if (t.dataset.svc) { S.local.services[t.dataset.svc] = t.checked; S.saveLocal(); if (G.connected() && t.checked && !G.can(t.dataset.svc)) A.gConnect(); else draw(); }
  if (t.dataset.cal) { const h = new Set(S.local.hiddenCals || []); if (t.checked) h.delete(t.dataset.cal); else h.add(t.dataset.cal); S.local.hiddenCals = [...h]; S.local.gcal.events = S.local.gcal.events.filter(x => !h.has(x.cal)); S.saveLocal(); draw(); if (t.checked) guard(() => G.loadCalendar(S.local.gcal.from, S.local.gcal.to)); }
});
document.addEventListener('load', e => { if (e.target.matches?.('.fav img')) e.target.classList.add('ok'); }, true);
document.addEventListener('error', e => { if (e.target.matches?.('.fav img')) e.target.remove(); }, true);
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!$('dialog[open]')) search(); return; }
  if (e.target.id === 'qn' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.target.form.requestSubmit(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || $('dialog[open]') || e.target.matches('input,textarea,select')) return;
  if (e.key.toLowerCase() === 'n') { e.preventDefault(); quick(); } else if (e.key === '/') { e.preventDefault(); search(); } else if (/^[1-9]$/.test(e.key)) location.hash = Object.keys(VIEWS)[e.key - 1];
});
// Vlečenje kartic na tabli
let drag; document.addEventListener('dragstart', e => { drag = e.target.dataset?.drag; if (drag) e.dataTransfer.setData('text/plain', drag); });
document.addEventListener('dragover', e => { if (drag && e.target.closest('[data-drop]')) e.preventDefault(); });
document.addEventListener('drop', e => { const z = e.target.closest?.('[data-drop]'), t = drag && S.get('tasks', drag); drag = null; if (!z || !t) return; e.preventDefault(); const s = z.dataset.drop; if (s === t.status) return; if (s === 'done') toggleTask(t.id); else S.put('tasks', { id: t.id, status: s, doneAt: '' }); });

/* ---------- Zagon ---------- */
theme(); render(); weather(); tick(); planSoon();
// Gumb Nazaj na Androidu: zapri okno, nato se vrni na Danes, nato zapusti aplikacijo
if (native) window.orgBack = () => { const d = [...document.querySelectorAll('dialog[open]')].pop(); if (d) { d.close(); return true; } if (route() !== 'danes') { location.hash = 'danes'; return true; } return false; };
setInterval(tick, 3e4);
setInterval(() => { const f = S.local.focus; if (!f) return; const l = left(); if (f.paused == null && !l) return endFocus(true); const c = $('#clock'); if (c) { c.textContent = mmss(l); $('#cbar').style.width = `${100 - (l / (f.len * 60)) * 100}%`; } if (f.paused == null) document.title = `${mmss(l)} · Fokus`; }, 1000);
setInterval(() => { locate(); weather(); }, 36e5); locate(); G.refreshDevice();
if (G.connected() || (native && G.account())) G.sync(true); else G.preload()?.catch(() => {});
setInterval(() => { if (!document.hidden) G.sync(true); }, 3e5);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); if (Date.now() - G.status.last > 6e4) G.sync(true); } });
addEventListener('online', () => { G.sync(true); weather(); });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ui.install = e; draw(); });
// Deljenje iz drugih aplikacij in bližnjice na ikoni
const P = new URLSearchParams(location.search);
if ([...P.keys()].length) { history.replaceState(null, '', location.pathname + location.hash); if (P.has('add')) quick('', KINDS[P.get('add')] ? P.get('add') : 'note'); else { const t = [P.get('title'), P.get('text'), P.get('url')].filter(Boolean); if (t.length) { const u = t.find(isUrl); if (u && !P.get('text')?.replace(u, '').trim()) editLink('', { url: u, title: P.get('title') || '' }); else quick([...new Set(t)].join('\n'), 'note'); } } }
navigator.storage?.persist?.();
if (!native && 'serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
