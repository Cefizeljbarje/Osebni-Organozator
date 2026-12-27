import { uid, merge, clean, COLS } from './util.js';
const KEY = 'org.data.v1', LOC = 'org.local.v1';
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const subs = new Set();
let onError = () => {};
export const onChange = f => subs.add(f);
export const onSaveError = f => { onError = f; };

const SEED = {
  projects: [['osebno', 'Osebno', 1], ['delo', 'Delo', 2], ['dom', 'Dom', 3]].map(([id, name, color]) => ({ id, name, color, updated: 1 })),
  links: [
    ['Google', 'Gmail', 'https://mail.google.com/'], ['Google', 'Koledar', 'https://calendar.google.com/'], ['Google', 'Drive', 'https://drive.google.com/'],
    ['Google', 'Fotografije', 'https://photos.google.com/'], ['Google', 'Zemljevidi', 'https://maps.google.com/'], ['Google', 'Prevajalnik', 'https://translate.google.com/?sl=auto&tl=sl'],
    ['Novice', 'RTV SLO', 'https://www.rtvslo.si/'], ['Novice', '24ur', 'https://www.24ur.com/'], ['Novice', 'Delo', 'https://www.delo.si/'],
    ['Uporabno', 'ARSO vreme', 'https://meteo.arso.gov.si/'], ['Uporabno', 'eUprava', 'https://e-uprava.gov.si/'], ['Uporabno', 'eDavki', 'https://edavki.durs.si/'], ['Uporabno', 'YouTube', 'https://www.youtube.com/'],
  ].map(([group, title, url], i) => ({ id: 'seed-' + i, group, title, url, fav: i < 3 || i === 6 || i === 9, updated: 1 })),
};
export const DEFAULTS = { name: '', theme: 'auto', city: { name: 'Ljubljana', lat: 46.05, lon: 14.51 }, budget: 0, work: 25, rest: 5, favicons: true, autoCity: true, hide: [] };

/** Sinhronizirani podatki. `local` ostane samo na tej napravi. */
export let data = clean(read(KEY) || { ...SEED, settings: { updated: 0 } });
export const local = Object.assign({ clientId: '', services: { calendar: true, tasks: true, mail: true, files: true, contacts: true }, gcal: { from: '', to: '', cals: [], events: [] }, fired: {}, view: {} }, read(LOC));

export const set = () => ({ ...DEFAULTS, ...data.settings });
export const all = c => data[c].filter(x => !x.deleted);
export const get = (c, id) => data[c].find(x => x.id === id && !x.deleted);

function save(quiet) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { onError(e); }
  subs.forEach(f => f({ quiet }));
}
export function saveLocal() { try { localStorage.setItem(LOC, JSON.stringify(local)); } catch (e) { onError(e); } }

export function put(col, obj, quiet) {
  const i = obj.id ? data[col].findIndex(x => x.id === obj.id) : -1, prev = i < 0 ? null : data[col][i];
  const next = { ...prev, ...obj, id: obj.id || uid(), updated: Math.max(Date.now(), (prev?.updated || 0) + 1) };
  if (i < 0) data[col].push(next); else data[col][i] = next;
  save(quiet); return next;
}
export function putMany(col, arr) { for (const o of arr) data[col].push({ ...o, id: uid(), updated: Date.now() }); save(); }
/** Zapis natančno takšen, kot je (za sinhronizacijo). */
export function putRaw(col, obj) { const i = data[col].findIndex(x => x.id === obj.id); if (i < 0) data[col].push(obj); else data[col][i] = obj; save(true); }
export const del = (col, id) => put(col, { id, deleted: true });
export const undel = (col, id) => put(col, { id, deleted: false });
export function setSettings(o) { data.settings = { ...data.settings, ...o, updated: Math.max(Date.now(), (data.settings.updated || 0) + 1) }; save(); }
export function mergeIn(other, quiet) { const m = merge(data, other); if (JSON.stringify(m) === JSON.stringify(merge(data, null))) return false; data = m; save(quiet); return true; }
export function wipe() { localStorage.removeItem(KEY); localStorage.removeItem(LOC); sessionStorage.clear(); }

// Drug zavihek je shranil spremembe: združi, ne prepiši.
addEventListener('storage', e => { if (e.key === KEY && e.newValue) { try { data = merge(data, JSON.parse(e.newValue)); subs.forEach(f => f({ quiet: true })); } catch { /* neveljaven zapis */ } } });
export { COLS };
