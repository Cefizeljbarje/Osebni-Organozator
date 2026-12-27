// Neposredna povezava brskalnik <-> Google. Brez vmesnega strežnika; žeton živi samo v tem zavihku.
import * as S from './store.js';
import { GOOGLE_CLIENT_ID } from './config.js';
import { native, call } from './native.js';
import { iso, today, addDays, p2, uid, merge, toDate } from './util.js';

const A = 'https://www.googleapis.com/', AU = A + 'auth/';
const CAL = A + 'calendar/v3/', TASKS = 'https://tasks.googleapis.com/tasks/v1/', MAIL = 'https://gmail.googleapis.com/gmail/v1/users/me/', DRIVE = A + 'drive/v3/', PEOPLE = 'https://people.googleapis.com/v1/';
export const SERVICES = {
  calendar: { name: 'Koledar', desc: 'Prikaz, dodajanje in urejanje dogodkov', scopes: ['calendar.events', 'calendar.calendarlist.readonly'] },
  tasks: { name: 'Opravila', desc: 'Dvosmerna sinhronizacija z Google Tasks', scopes: ['tasks'] },
  mail: { name: 'Gmail', desc: 'Neprebrana sporočila (samo pošiljatelj in zadeva)', scopes: ['gmail.metadata'] },
  files: { name: 'Drive', desc: 'Iskanje in nedavne datoteke (samo imena)', scopes: ['drive.metadata.readonly'] },
  contacts: { name: 'Stiki', desc: 'Iskanje stikov in rojstni dnevi', scopes: ['contacts.readonly'] },
};
const SYNC = 'drive.appdata';
export const clientId = () => native ? 'android' : S.local.clientId || GOOGLE_CLIENT_ID;
export const status = { busy: false, last: 0, errors: {} };
export const cache = { mail: null, unread: 0, files: null, contacts: null };
let tok = null, emit = () => {}, client, clientFor, again = false;
try { tok = JSON.parse(sessionStorage.getItem('org.tok')); } catch { /* prazno */ }
export const onUpdate = f => { emit = f; };
export const connected = () => !!tok && tok.exp > Date.now() + 30e3;
export const account = () => S.local.account || '';
const has = s => connected() && tok.scope.split(' ').includes(AU + s);
export const device = () => native && !!S.local.device;
export const deviceContacts = () => native && !!S.local.deviceContacts;
export { native };
export const hasCal = () => device() || !!account();
export const can = k => (k === 'calendar' && device()) || (k === 'contacts' && deviceContacts()) || S.local.services[k] && SERVICES[k].scopes.every(has);

/* ---------- Prijava ---------- */
let gsi;
export function preload() {
  if (native || !clientId() || gsi) return gsi;
  gsi = new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = ok; s.onerror = () => { gsi = null; s.remove(); no(new Error('Googlove prijave ni mogoče naložiti. Preveri internetno povezavo.')); };
    document.head.append(s);
  });
  gsi.catch(() => {}); return gsi;
}
const NERR = { cancelled: 'Prijava je bila prekinjena.', 'code:16': 'Prijava je bila prekinjena.', 'code:7': 'Ni povezave z Googlom.', 'code:10': 'Google te aplikacije še ne pozna. Opravi enkratno nastavitev v razdelku Google.' };
/** Android: žeton izda telefon. ask=false ga tiho obnovi, brez okna. */
async function nativeToken(ask) {
  const scopes = [AU + 'userinfo.email', AU + SYNC, ...Object.entries(SERVICES).filter(([k]) => S.local.services[k] && !(k === 'calendar' && device()) && !(k === 'contacts' && deviceContacts())).flatMap(([, v]) => v.scopes.map(s => AU + s))];
  const r = await call('authorize', { scopes, ask });
  tok = { t: r.token, exp: Date.now() + 50 * 6e4, scope: r.scope };
}
let renewing;
export const renew = () => (!native || !account() || connected() ? Promise.resolve() : (renewing ||= nativeToken(false).catch(() => {}).finally(() => { renewing = null; })));
async function whoami() {
  try {
    const mail = (await api(A + 'oauth2/v3/userinfo')).email;
    if (account() && account() !== mail) clearCache();
    S.local.account = mail; S.saveLocal();
  } catch { /* e-naslov je le za prikaz */ }
}
export async function connect() {
  if (native) {
    try { await nativeToken(true); } catch (e) { throw new Error(NERR[e.message] || `Prijava ni uspela (${e.message}). Preveri enkratno nastavitev v razdelku Google.`); }
    await whoami(); await sync(true); return;
  }
  await preload();
  const scope = ['email', AU + SYNC, ...Object.entries(SERVICES).filter(([k]) => S.local.services[k] && !(k === 'calendar' && device()) && !(k === 'contacts' && deviceContacts())).flatMap(([, v]) => v.scopes.map(s => AU + s))].join(' ');
  await new Promise((ok, no) => {
    const key = clientId() + scope;
    if (clientFor !== key) { client = google.accounts.oauth2.initTokenClient({ client_id: clientId(), scope, callback: () => {} }); clientFor = key; }
    client.callback = r => {
      if (r.error) return no(new Error(r.error === 'access_denied' ? 'Dostop ni bil odobren.' : 'Google: ' + (r.error_description || r.error)));
      tok = { t: r.access_token, exp: Date.now() + r.expires_in * 1000, scope: r.scope };
      sessionStorage.setItem('org.tok', JSON.stringify(tok)); ok();
    };
    client.error_callback = e => no(new Error(e.type === 'popup_failed_to_open' ? 'Brskalnik je blokiral prijavno okno. Dovoli pojavna okna za to stran.' : 'Prijava je bila prekinjena.'));
    client.requestAccessToken({ prompt: '', ...(account() && { login_hint: account() }) });
  });
  await whoami();
  await sync(true);
}
function clearCache() { if (!device()) S.local.gcal = { from: '', to: '', cals: [], events: [] }; Object.assign(cache, { mail: null, unread: 0, files: null, ...(!deviceContacts() && { contacts: null }) }); if (!deviceContacts()) S.local.bdays = []; }
export function disconnect() {
  if (tok && native) { const t = tok.t; fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: t }) }).catch(() => {}).then(() => call('clearToken', { token: t })).catch(() => {}); }
  if (tok && window.google) google.accounts.oauth2.revoke(tok.t, () => {});
  tok = null; sessionStorage.removeItem('org.tok'); S.local.account = ''; clearCache(); S.saveLocal(); status.errors = {}; emit();
}

/* ---------- Klic API ---------- */
async function api(url, { method = 'GET', body, type, retry } = {}) {
  await renew();
  if (!connected()) throw new Error('Povezava z Googlom je potekla. Klikni »Poveži«.');
  let r; const used = tok.t;
  try {
    r = await fetch(url, { method, headers: { Authorization: 'Bearer ' + tok.t, ...(body && { 'Content-Type': type || 'application/json' }) }, body: body && (type ? body : JSON.stringify(body)) });
  } catch { throw new Error('Ni povezave z Googlom.'); }
  if (r.status === 401 && native && !retry) { if (tok?.t === used) { tok = null; await call('clearToken', { token: used }).catch(() => {}); } return api(url, { method, body, type, retry: true }); }
  if (r.status === 401) { tok = null; sessionStorage.removeItem('org.tok'); emit(); throw new Error('Povezava z Googlom je potekla. Klikni »Poveži«.'); }
  if (!r.ok) {
    const j = await r.json().catch(() => ({})), e = new Error(/has not been used|is disabled/.test(j.error?.message) ? 'Ta API v Google Cloud projektu še ni vklopljen.' : j.error?.message || 'Google napaka ' + r.status);
    e.code = r.status; throw e;
  }
  if (r.status === 204) return null;
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
const qs = o => '?' + new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));
async function pages(url, params, key = 'items') {
  const out = []; let pageToken;
  do { const r = await api(url + qs({ ...params, pageToken })); out.push(...(r[key] || [])); pageToken = r.nextPageToken; } while (pageToken && out.length < 5000);
  return out;
}

/* ---------- Koledar ---------- */
function fromG(e, c) {
  const allDay = !!e.start.date, a = allDay ? null : new Date(e.start.dateTime), b = allDay ? null : new Date(e.end.dateTime), t = d => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
  return {
    id: `g:${c.id}:${e.id}`, gid: e.id, cal: c.id, title: e.summary || '(brez naslova)', note: e.description || '', loc: e.location || '', url: e.htmlLink, meet: e.hangoutLink || '', color: c.color, calName: c.name, recurring: !!e.recurringEventId,
    ro: !c.write || (e.eventType && e.eventType !== 'default') || (e.organizer && !e.organizer.self && !e.guestsCanModify),
    date: allDay ? e.start.date : iso(a), endDate: allDay ? addDays(e.end.date, -1) : iso(b), time: allDay ? '' : t(a), end: allDay ? '' : t(b),
  };
}
const toG = e => {
  const z = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return {
    summary: e.title, description: e.note || '', location: e.loc || '',
    start: e.time ? { dateTime: `${e.date}T${e.time}:00`, timeZone: z, date: null } : { date: e.date, dateTime: null, timeZone: null },
    end: e.time ? { dateTime: `${e.endDate || e.date}T${e.end}:00`, timeZone: z, date: null } : { date: addDays(e.endDate || e.date, 1), dateTime: null, timeZone: null },
  };
};
/* ---------- Koledar in stiki iz telefona (Android), brez registracije pri Googlu ---------- */
const DERR = { denied: 'Telefon ni dovolil dostopa.', unsynced: 'Ta ponavljajoči dogodek se še ni sinhroniziral z Googlom. Poskusi čez minuto.', failed: 'Koledarja na telefonu ni bilo mogoče spremeniti.' };
const dcall = (t, a) => call(t, a).catch(e => { throw new Error(DERR[e.message] || e.message); });
const utc = ms => new Date(ms).toISOString().slice(0, 10), hm = ms => { const d = new Date(ms); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
async function loadDevice(from, to) {
  const hidden = S.local.hiddenCals || [], r = await dcall('calendar', { from: toDate(from).getTime(), to: toDate(addDays(to, 1)).getTime() }), by = new Map(r.cals.map(c => [c.id, c]));
  S.local.gcal = { from, to, cals: r.cals, events: r.events.filter(e => by.has(e.cal) && !hidden.includes(e.cal)).map(e => {
    const c = by.get(e.cal), date = e.allDay ? utc(e.begin) : iso(new Date(e.begin)), endDate = e.allDay ? utc(Math.max(e.begin, e.end - 864e5)) : iso(new Date(e.end));
    return { id: `g:${e.cal}:${e.eid}:${e.begin}`, gid: e.eid, begin: e.begin, cal: e.cal, title: e.title || '(brez naslova)', note: e.note || '', loc: e.loc || '', url: '', meet: '', color: e.color, calName: c.name, recurring: e.recurring, ro: !c.write || e.ro, date, endDate, time: e.allDay ? '' : hm(e.begin), end: e.allDay ? '' : hm(e.end) };
  }) };
  S.saveLocal(); emit();
}
export async function connectDevice() {
  if (!await call('perm', { perms: ['READ_CALENDAR', 'WRITE_CALENDAR'], ask: true })) throw new Error('Dovoli dostop do koledarja v nastavitvah telefona (Aplikacije → Organizator → Dovoljenja).');
  S.local.device = true; await loadCalendar();
}
export async function connectContacts() {
  if (!await call('perm', { perms: ['READ_CONTACTS'], ask: true })) throw new Error('Dovoli dostop do stikov v nastavitvah telefona (Aplikacije → Organizator → Dovoljenja).');
  S.local.deviceContacts = true; await loadContacts(); emit();
}
export function disconnectDevice() { S.local.device = S.local.deviceContacts = false; S.local.gcal = { from: '', to: '', cals: [], events: [] }; S.local.bdays = []; cache.contacts = null; S.saveLocal(); emit(); }
export async function refreshDevice() {
  if (device()) await loadCalendar(S.local.gcal.from || undefined, S.local.gcal.to || undefined).catch(e => { status.errors.calendar = e.message; emit(); });
  if (deviceContacts() && !cache.contacts) await loadContacts().then(emit, () => {});
}
const RR = { day: 'FREQ=DAILY', work: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', week: 'FREQ=WEEKLY', week2: 'FREQ=WEEKLY;INTERVAL=2', month: 'FREQ=MONTHLY', year: 'FREQ=YEARLY' };
let calRun = 0;
export async function loadCalendar(from = addDays(today(), -45), to = addDays(today(), 100)) {
  if (device()) return loadDevice(from, to);
  const run = ++calRun, g = S.local.gcal, hidden = S.local.hiddenCals || [];
  const cals = (await pages(CAL + 'users/me/calendarList', { maxResults: 250 })).map(c => ({ id: c.id, name: c.summaryOverride || c.summary, color: c.backgroundColor, write: /owner|writer/.test(c.accessRole), primary: !!c.primary, shown: !!c.selected || !!c.primary }));
  const use = cals.filter(c => c.shown && !hidden.includes(c.id));
  const lists = await Promise.all(use.map(async c => {
    try { return (await pages(`${CAL}calendars/${encodeURIComponent(c.id)}/events`, { singleEvents: true, orderBy: 'startTime', maxResults: 1000, timeMin: new Date(from + 'T00:00').toISOString(), timeMax: new Date(to + 'T23:59').toISOString() })).filter(e => e.status !== 'cancelled' && e.start).map(e => fromG(e, c)); }
    catch (e) { if (e.code === 404 || e.code === 403) return g.events.filter(x => x.cal === c.id); throw e; }
  }));
  if (run !== calRun) return;
  S.local.gcal = { from, to, cals, events: lists.flat() }; S.saveLocal(); emit();
}
/** Poskrbi, da je prikazano obdobje naloženo. */
export function ensureRange(from, to) {
  const g = S.local.gcal; if (!can('calendar') || !g.from || (from >= g.from && to <= g.to)) return;
  loadCalendar(from < g.from ? addDays(from, -31) : g.from, to > g.to ? addDays(to, 31) : g.to).catch(e => { status.errors.calendar = e.message; emit(); });
}
const rule = e => (e.rep ? `${RR[e.rep]}${e.until ? `;UNTIL=${e.until.replace(/-/g, '')}${e.time ? 'T235959Z' : ''}` : ''}` : '');
export async function saveEvent(e) {
  if (device()) {
    const day = !e.time, ms = (d, t) => (day ? Date.parse(d + 'T00:00:00Z') : toDate(d, t).getTime());
    await dcall('eventSave', { eid: e.gid || null, begin: e.begin || 0, recurring: !!e.recurring, cal: e.cal, title: e.title, loc: e.loc || '', note: e.note || '', allDay: day, start: ms(e.date, e.time), end: day ? ms(addDays(e.endDate || e.date, 1)) : ms(e.endDate || e.date, e.end), rrule: rule(e), remind: e.remind === '' || e.remind == null ? null : +e.remind });
    return loadCalendar(S.local.gcal.from || undefined, S.local.gcal.to || undefined);
  }
  const base = `${CAL}calendars/${encodeURIComponent(e.cal)}/events`;
  if (e.gid) await api(`${base}/${encodeURIComponent(e.gid)}`, { method: 'PATCH', body: toG(e) });
  else await api(base, { method: 'POST', body: { ...toG(e), ...(e.rep && { recurrence: ['RRULE:' + rule(e)] }), ...(e.remind !== '' && e.remind != null && { reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: +e.remind }] } }) } });
  await loadCalendar(S.local.gcal.from || undefined, S.local.gcal.to || undefined);
}
export async function deleteEvent(e) {
  if (device()) { await dcall('eventDelete', { eid: e.gid, begin: e.begin, recurring: !!e.recurring }); return loadCalendar(S.local.gcal.from || undefined, S.local.gcal.to || undefined); }
  try { await api(`${CAL}calendars/${encodeURIComponent(e.cal)}/events/${encodeURIComponent(e.gid)}`, { method: 'DELETE' }); } catch (x) { if (x.code !== 410 && x.code !== 404) throw x; }
  await loadCalendar(S.local.gcal.from || undefined, S.local.gcal.to || undefined);
}

/* ---------- Opravila: dvosmerno, zmaga zadnja sprememba ---------- */
const toT = t => ({ title: t.title, notes: t.note || '', due: t.due ? t.due + 'T00:00:00.000Z' : null, status: t.status === 'done' ? 'completed' : 'needsAction' });
async function syncTasks() {
  const list = (await api(TASKS + 'users/@me/lists/@default')).id, base = `${TASKS}lists/${encodeURIComponent(list)}/tasks`;
  const remote = await pages(base, { maxResults: 100, showCompleted: true, showHidden: true, showDeleted: true });
  const raw = () => S.data.tasks, byG = new Map(raw().filter(t => t.gid && t.glist === list).map(t => [t.gid, t.id]));
  const link = (id, r, sent) => { const c = raw().find(t => t.id === id), u = c.updated + 1; S.putRaw('tasks', { ...c, gid: r.id, glist: list, gremote: r.updated, updated: u, gsynced: c.updated === sent ? u : sent }); };
  for (const r of remote) {
    const id = byG.get(r.id), t = id && raw().find(x => x.id === id);
    const pull = () => ({ title: r.title || '(brez naslova)', note: r.notes || '', due: r.due ? r.due.slice(0, 10) : '', status: r.status === 'completed' ? 'done' : t?.status === 'doing' ? 'doing' : 'todo', doneAt: r.completed ? iso(new Date(r.completed)) : '', gid: r.id, glist: list, gremote: r.updated });
    if (!t) {
      if (r.deleted || !(r.title || '').trim() || r.status === 'completed') continue;
      const now = Date.now(); S.putRaw('tasks', { id: 'g-' + r.id, prio: 0, tags: [], subs: [], ...pull(), updated: now, gsynced: now }); continue;
    }
    if (t.deleted) { if (!r.deleted) await api(`${base}/${r.id}`, { method: 'DELETE' }); continue; }
    const mine = t.updated !== t.gsynced, theirs = r.updated !== t.gremote;
    if (theirs && (!mine || Date.parse(r.updated) > t.updated)) {
      const u = Math.max(Date.now(), t.updated + 1);
      S.putRaw('tasks', r.deleted ? { ...t, deleted: true, updated: u } : { ...t, ...pull(), ...(!r.due && { time: '', rep: '' }), updated: u, gsynced: u });
    } else if (mine && !r.deleted) { const sent = t.updated; link(t.id, await api(`${base}/${r.id}`, { method: 'PATCH', body: toT(t) }), sent); }
  }
  for (const { id } of raw().filter(t => !t.gid && !t.deleted && t.status !== 'done' && t.title)) {
    const t = raw().find(x => x.id === id), sent = t.updated;
    link(id, await api(base, { method: 'POST', body: toT(t) }), sent);
  }
}

/* ---------- Gmail, Drive, Stiki ---------- */
async function loadMail() {
  const l = await api(MAIL + 'messages?labelIds=INBOX&labelIds=UNREAD&maxResults=12');
  cache.unread = (await api(MAIL + 'labels/INBOX')).threadsUnread || 0;
  cache.mail = await Promise.all((l.messages || []).map(async m => {
    const r = await api(`${MAIL}messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`), h = n => r.payload?.headers?.find(x => x.name.toLowerCase() === n)?.value || '';
    return { id: m.threadId, from: h('from').replace(/\s*<.*>$/, '').replace(/^"|"$/g, '') || h('from'), subject: h('subject') || '(brez zadeve)', at: +r.internalDate };
  }));
}
export async function loadFiles(q = '') {
  const s = q.replace(/[\\']/g, '\\$&');
  cache.files = (await api(DRIVE + 'files' + qs({ pageSize: 20, orderBy: 'viewedByMeTime desc', q: `trashed=false and mimeType!='application/vnd.google-apps.folder'${s ? ` and name contains '${s}'` : ''}`, fields: 'files(id,name,mimeType,webViewLink,modifiedTime)' }))).files || [];
  emit();
}
async function loadContacts() {
  if (deviceContacts()) cache.contacts = (await dcall('contacts')).map(c => { const m = /^(\d{4}|-)-(\d\d)-(\d\d)/.exec(c.bday || ''); return { name: c.name, mail: c.mail || '', tel: c.tel || '', bday: m && { year: +m[1] || 0, month: +m[2], day: +m[3] } }; }).sort((a, b) => a.name.localeCompare(b.name, 'sl'));
  else cache.contacts = (await pages(PEOPLE + 'people/me/connections', { pageSize: 1000, personFields: 'names,emailAddresses,phoneNumbers,birthdays' }, 'connections')).map(p => ({ name: p.names?.[0]?.displayName || p.emailAddresses?.[0]?.value || '', mail: p.emailAddresses?.[0]?.value || '', tel: p.phoneNumbers?.[0]?.value || '', bday: p.birthdays?.map(b => b.date).find(d => d?.month && d?.day) })).filter(c => c.name).sort((a, b) => a.name.localeCompare(b.name, 'sl'));
  S.local.bdays = cache.contacts.filter(c => c.bday).map(c => ({ name: c.name, md: `${p2(c.bday.month)}-${p2(c.bday.day)}`, y: c.bday.year || 0 })); S.saveLocal();
}

/* ---------- Sinhronizacija naprav prek skrite mape aplikacije na Drivu ---------- */
const FILE = 'organizator.json';
async function syncDrive() {
  const f = (await api(DRIVE + 'files' + qs({ spaces: 'appDataFolder', q: `name='${FILE}'`, orderBy: 'createdTime', fields: 'files(id)' }))).files || [];
  let remote = null;
  for (const x of f) remote = merge(remote, await api(`${DRIVE}files/${x.id}?alt=media`));
  if (remote) S.mergeIn(remote, true);
  const mine = merge(S.data, null), body = JSON.stringify(mine);
  if (remote && f.length === 1 && JSON.stringify(remote) === body) return;
  if (f.length) await api(`${A}upload/drive/v3/files/${f[0].id}?uploadType=media`, { method: 'PATCH', type: 'application/json', body });
  else { const b = 'org' + uid(); await api(`${A}upload/drive/v3/files?uploadType=multipart`, { method: 'POST', type: `multipart/related; boundary=${b}`, body: `--${b}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify({ name: FILE, parents: ['appDataFolder'] })}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--` }); }
}

export async function sync(full) {
  if (full) refreshDevice();
  await renew();
  if (!connected()) return;
  if (status.busy) { again = true; return; }
  status.busy = true; status.errors = {}; emit();
  const step = async (k, ok, fn) => { if (ok && connected()) try { await fn(); } catch (e) { status.errors[k] = e.message; } };
  await step('sync', has(SYNC), syncDrive);
  await step('tasks', can('tasks') && !status.errors.sync, syncTasks);
  if (can('tasks')) await step('sync', has(SYNC) && !status.errors.sync, syncDrive);
  if (full) await Promise.all([
    step('calendar', !device() && can('calendar'), () => loadCalendar(S.local.gcal.from || undefined, S.local.gcal.to || undefined)),
    step('mail', can('mail'), loadMail), step('files', can('files') && !cache.files, loadFiles), step('contacts', can('contacts') && !cache.contacts, loadContacts),
  ]);
  if (connected()) for (const k in SERVICES) if (S.local.services[k] && !can(k)) status.errors[k] = 'Dovoljenje ni bilo odobreno.';
  status.busy = false; status.last = Date.now(); emit();
  if (again) { again = false; sync(); }
}
