import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as u from '../js/util.js';
const eq = assert.deepEqual, NOW = '2026-12-27'; // nedelja
const q = s => { const r = u.parseQuick(s, NOW); return [r.title, r.due, r.time]; };

test('hitri vnos: datumi in ure', () => {
  eq(q('Zobozdravnik jutri ob 15h'), ['Zobozdravnik', '2026-12-28', '15:00']);
  eq(q('Sestanek v četrtek ob 9:30'), ['Sestanek', '2026-12-31', '09:30']);
  eq(q('Plačaj položnice 15.1.'), ['Plačaj položnice', '2027-01-15', '']);
  eq(q('Kosilo ob 12.30'), ['Kosilo', '2026-12-27', '12:30']);
  eq(q('Servis čez 2 tedna'), ['Servis', '2027-01-10', '']);
  eq(q('Kupi 3 jabolka'), ['Kupi 3 jabolka', '', '']);
  eq(q('Datum 31.2. ne obstaja'), ['Datum 31.2. ne obstaja', '', '']);
  eq(q('Pokliči petkovo ekipo'), ['Pokliči petkovo ekipo', '', '']);
});
test('hitri vnos: oznake, projekt, prioriteta, ponavljanje', () => {
  const r = u.parseQuick('Smeti vsak torek !1 #dom @Gospodinjstvo', NOW);
  eq([r.title, r.due, r.rep, r.prio, r.tags, r.project], ['Smeti', '2026-12-29', 'week', 1, ['dom'], 'Gospodinjstvo']);
});
test('ponavljanje ohrani konec meseca in preskoči zamujene', () => {
  eq(u.occurrences('2026-01-31', 'month', '2026-01-01', '2026-04-30'), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
  eq(u.nextDue('2026-12-01', 'week', NOW), '2026-12-29');
  eq(u.nextDue('2027-01-05', 'day', NOW), '2027-01-06');
  eq(u.nextDue('2027-02-28', 'month', NOW, 31), '2027-03-31');
  eq(u.occurrences('2024-02-29', 'year', '2028-01-01', '2028-12-31'), ['2028-02-29']);
  eq(u.occurrences('2020-01-06', 'week', '2026-12-27', '2027-01-05', '2026-12-30'), ['2026-12-28']);
  eq(u.nextDue('2027-01-01', 'work', NOW), '2027-01-04');
});
test('prazniki', () => {
  eq(u.easter(2026), '2026-04-05'); eq(u.easter(2027), '2027-03-28');
  eq(u.holiday('2027-03-29'), 'Velikonočni ponedeljek'); eq(u.holiday('2026-02-08'), 'Prešernov dan');
});
test('združevanje: novejše zmaga, izbris ostane izbrisan, vrstni red ni pomemben', () => {
  const a = { tasks: [{ id: '1', title: 'staro', updated: 1 }, { id: '2', deleted: true, updated: 9 }], settings: { updated: 1 } };
  const b = { tasks: [{ id: '1', title: 'novo', updated: 5 }, { id: '2', title: 'x', updated: 3 }, { id: '3', updated: 1 }], settings: { updated: 2, name: 'N' } };
  const m = u.merge(a, b, 100);
  eq(m.tasks.map(t => [t.id, t.title, !!t.deleted]), [['1', 'novo', false], ['2', undefined, true], ['3', undefined, false]]);
  eq(m, u.merge(b, a, 100)); eq(m.settings.name, 'N');
  eq(u.merge(null, { tasks: 'pokvarjeno' }).tasks, []);
});
test('varnost: URL in HTML', () => {
  eq(u.safeUrl('javascript:alert(1)'), ''); eq(u.safeUrl('rtvslo.si'), 'https://rtvslo.si/'); eq(u.safeUrl('localhost:8080/a'), 'https://localhost:8080/a');
  assert(!u.md('<img src=x onerror=1> **a**', 'n').includes('<img'));
  assert(u.md('https://a.si/"onx', 'n').includes('&quot;'));
  eq(u.toggleLine('a\n- [ ] b', 1), 'a\n- [x] b');
});
test('zneski in izvoz', () => {
  eq([u.parseAmount('1.234,50'), u.parseAmount('12,5'), u.parseAmount('12.5'), u.parseAmount('1.200')], [1234.5, 12.5, 12.5, 1200]);
  assert(Number.isNaN(u.parseAmount('abc')));
  eq(u.csv([['=1+1', 'a"b']]), `"'=1+1";"a""b"`);
  assert(u.ics([{ id: 'a', title: 'X, y', date: '2026-12-31', time: '10:00', end: '11:00' }], []).includes('DTSTART:20261231T100000'));
  eq(u.plural(2, 'opravilo', 'opravili', 'opravila', 'opravil'), '2 opravili');
});
