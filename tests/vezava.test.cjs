/* eslint-disable @typescript-eslint/no-require-imports -- Node CommonJS loader transpiluje testirane TS module. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, filename);
};
const { izracunajVezavo, vrstaElektro } = require('../src/lib/vezava.ts');

const NORME = { PEC: { elektro: 0.5, montaza: 2 }, PLOSCA: { elektro: 0.8, montaza: 0 }, BREZ: { elektro: 0, montaza: 1 } };
const post = (kosi, extra = {}) => ({
  id: 1, krovni_dn: 'K', prosta: false, rocne_ure: false, nalogi: Object.keys(kosi),
  kosi: Object.fromEntries(Object.entries(kosi).map(([st, kos]) => [st, { kos, od: 100 }])), ...extra,
});
const izracun = (p, dnevi, izjeme = new Map(), elektroDela = undefined) => izracunajVezavo({
  postavitve: [p],
  razpored: new Map([[p.id, {
    dnevi: new Map(Object.entries(dnevi)), od: Object.keys(dnevi)[0] ?? null, do: Object.keys(dnevi).at(-1) ?? null, nerazporejeno: 0,
  }]]),
  nalog: (st) => ({ st_naloga: st, ident: st.split('-')[0], naziv: null }),
  normativ: (i) => NORME[i],
  izjeme,
  elektroDela,
});
const DNI5 = { '2026-12-07': 4, '2026-12-08': 4, '2026-12-09': 4, '2026-12-10': 4, '2026-12-11': 4 };

test('10 kosov x 0,5 h na 5 enakih dni = 1 h na dan', () => {
  assert.deepEqual([...izracun(post({ 'PEC-1': 10 }), DNI5).poDnevih.values()], [1, 1, 1, 1, 1]);
});

test('neenaki dnevi: razmerje montažnih ur', () => {
  const r = izracun(post({ 'PEC-1': 10 }), { '2026-12-07': 14, '2026-12-08': 6 });
  assert.ok(Math.abs(r.poDnevih.get('2026-12-07') - 3.5) < 1e-9);
  assert.ok(Math.abs(r.poDnevih.get('2026-12-08') - 1.5) < 1e-9);
});

test('šteje planirane kose postavitve (40 od 100)', () => {
  assert.equal(izracun(post({ 'PEC-1': 40 }), DNI5).postavitve[0].ure, 20);
});

test('brez kapacitete montaže: ure ostanejo, dnevov ni', () => {
  const r = izracun(post({ 'PEC-1': 10 }), {});
  assert.equal(r.postavitve[0].ure, 5);
  assert.equal(r.poDnevih.size, 0);
});

test('prosta naloga, ročne ure brez nalogov in nalog brez elektra nimajo vezave', () => {
  assert.equal(izracun(post({ 'PEC-1': 10 }, { prosta: true }), DNI5).postavitve.length, 0);
  assert.equal(izracun(post({}, { nalogi: null, kosi: {} }), DNI5).postavitve.length, 0);
  assert.equal(izracun(post({ 'BREZ-1': 10 }), DNI5).postavitve.length, 0);
});

test('izjema "zaloga" izloči nalog iz vezave', () => {
  assert.equal(izracun(post({ 'PEC-1': 10 }), DNI5, new Map([['PEC', 'zaloga']])).postavitve.length, 0);
});

test('dan brez ljudi na elektru: ure gredo na ostale dni, vsota ostane', () => {
  const r = izracun(post({ 'PEC-1': 10 }), DNI5, new Map(), (d) => d !== '2026-12-08');
  assert.equal(r.poDnevih.has('2026-12-08'), false);
  assert.deepEqual([...r.poDnevih.values()], [1.25, 1.25, 1.25, 1.25]);
});

test('elektro ne dela noben dan montaže: ure ostanejo brez datuma', () => {
  const v = izracun(post({ 'PEC-1': 10 }), DNI5, new Map(), () => false).postavitve[0];
  assert.equal(v.ure, 5);
  assert.equal(v.dnevi.size, 0);
});

test('dan kot 2263: 21 h od 172,26 h montaže in 19,14 h vezave = 2,33 h, zadnji dan 0,47 h', () => {
  const dnevi = { ...Object.fromEntries(['11-26', '11-27', '11-30', '12-01', '12-02', '12-03', '12-04', '12-07'].map((d) => [`2026-${d}`, 21])), '2026-12-08': 4.26 };
  const r = izracun(post({ 'PEC-1': 38.28 }), dnevi); // 38,28 x 0,5 = 19,14 h
  assert.equal(r.poDnevih.get('2026-12-01').toFixed(2), '2.33');
  assert.equal(r.poDnevih.get('2026-12-08').toFixed(2), '0.47');
});

test('pravilo vezava / zaloga in prednost izjeme', () => {
  const brez = new Map();
  assert.equal(vrstaElektro('PEC', NORME.PEC, false, brez), 'vezava');
  assert.equal(vrstaElektro('PLOSCA', NORME.PLOSCA, false, brez), 'zaloga');
  assert.equal(vrstaElektro('PLOSCA', NORME.PLOSCA, true, brez), 'vezava');
  assert.equal(vrstaElektro('PLOSCA', NORME.PLOSCA, false, new Map([['PLOSCA', 'vezava']])), 'vezava');
  assert.equal(vrstaElektro('BREZ', NORME.BREZ, true, brez), null);
  assert.equal(vrstaElektro('X', undefined, true, brez), null);
});
