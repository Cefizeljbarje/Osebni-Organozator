// Most do Android ovoja (android/). V navadnem brskalniku je `native` enak false.
const A = window.OrgAndroid, wait = new Map(); let n = 0;
export const native = !!A;
export const info = () => (A ? JSON.parse(A.info()) : {});
export const call = (type, args = {}) => new Promise((ok, no) => { const id = String(++n); wait.set(id, [ok, no]); A.call(id, type, JSON.stringify(args)); });
if (A) window.orgReply = (id, err, v) => { const w = wait.get(id); wait.delete(id); if (w) err ? w[1](new Error(err)) : w[0](v); };
export const openUrl = u => (A ? call('open', { url: u }).catch(() => {}) : window.open(u, '_blank', 'noopener'));
export const copy = t => (A ? call('copy', { text: t }) : navigator.clipboard.writeText(t));
