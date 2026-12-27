import { esc } from './util.js';
import { icon } from './icons.js';
import { native, call } from './native.js';
export const $ = (s, r = document) => r.querySelector(s);
export const btn = (act, ic, label, data = '', cls = 'ib') => `<button type="button" class="${cls}" data-act="${act}" ${data} ${cls.includes('ib') ? `aria-label="${esc(label)}" title="${esc(label)}"` : ''}>${icon(ic)}${cls.includes('ib') ? '' : `<span>${esc(label)}</span>`}</button>`;
export const opts = (o, v) => Object.entries(o).map(([k, n]) => `<option value="${esc(k)}" ${String(k) === String(v ?? '') ? 'selected' : ''}>${esc(n)}</option>`).join('');
export const field = (label, html, cls = '') => `<label class="f ${cls}"><span>${label}</span>${html}</label>`;
export const inp = (name, v = '', x = '') => `<input name="${name}" id="f-${name}" value="${esc(v)}" autocomplete="off" ${x}>`;
export const empty = (ic, t, act = '') => `<div class="empty">${icon(ic)}<p>${t}</p>${act}</div>`;

export function toast(msg, undo) {
  const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Razveljavi</button>' : ''}`;
  if (undo) t.querySelector('button').onclick = () => { undo(); t.remove(); };
  const box = $('#toasts'); box.replaceChildren(t); box.hidePopover?.(); box.showPopover?.(); setTimeout(() => t.remove(), undo ? 7000 : 4000);
}
/** Pogovorno okno z obrazcem. submit(values, form) naj vrne besedilo napake ali nič. */
export function dialog({ title, body, submit, save = 'Shrani', foot = '', cls = '', onClose, ready }) {
  const d = document.createElement('dialog'); d.className = cls;
  d.innerHTML = `<form method="dialog" novalidate><header><h2>${esc(title)}</h2>${btn('close', 'x', 'Zapri')}</header><div class="db">${body}</div><p class="err" role="alert" hidden></p>${submit || foot ? `<footer>${foot}<span class="sp"></span>${submit ? `<button class="b pri" type="submit">${save}</button>` : ''}</footer>` : ''}</form>`;
  document.body.append(d); const f = $('form', d);
  f.onsubmit = async e => {
    e.preventDefault(); if (!submit || f.dataset.busy) return; f.dataset.busy = 1; const s = $('[type=submit]', f); s.disabled = true; let err;
    try { err = await submit(Object.fromEntries(new FormData(f)), f); } catch (x) { err = x.message; }
    delete f.dataset.busy; s.disabled = false; const p = $('.err', d);
    if (err) { p.textContent = err; p.hidden = false; } else d.close();
  };
  d.addEventListener('click', e => { if (e.target === d && !submit) d.close(); if (e.target.closest('[data-act=close]')) d.close(); });
  d.addEventListener('close', () => { onClose?.(f); d.remove(); });
  d.showModal(); ready?.(f, d); return d;
}
export const confirmBox = (title, text, yes) => new Promise(ok => { let r = false; dialog({ title, body: `<p>${esc(text)}</p>`, save: yes, submit: () => { r = true; }, onClose: () => ok(r) }); });
export function download(name, text, type) {
  if (native) { call('save', { name, text, mime: type }).then(() => toast('Datoteka shranjena.'), e => { if (e.message !== 'cancelled') toast('Datoteke ni bilo mogoče shraniti.'); }); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const pickFile = accept => new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; if (!native) i.accept = accept; i.onchange = () => ok(i.files[0]?.text()); i.click(); });
