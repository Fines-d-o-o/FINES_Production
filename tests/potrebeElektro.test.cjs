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
const { izracunajPotrebe, minusDelovni, razbijKosovnico } = require('../src/lib/potrebeElektro.ts');

const k = (...v) => v.map(([nivo, sifra, kolicina], i) => ({ vrstica: i, izdelek: 'x', nivo, sifra, kolicina }));
const nalog = (st, ident, kos, extra = {}) => ({
  st_naloga: st, krovni_dn: `K${st}`, koda_artikla: ident, naziv_artikla: ident, razpisana_kolicina: kos, izdelana_kolicina: 0, preostala: kos,
  datum_pricetka: '2027-01-11', rok_izdelave: '2027-01-15', status: 'O', normativ: null, ...extra,
});
const mat = (zaloga, min = 0, pp = 0) => ({ zaloga, min_zaloga: min, planirano_proizvodnja: pp, naziv: null });
const KOS = new Map([['PEC', k([1, 'PEC', 0], [2, 'FANTOM', 2], [3, 'PL', 1], [4, 'OZ', 3])], ['PL', k([1, 'PL', 0], [2, 'OZ', 3])]]);
const racun = (o = {}) => {
  const { planKos = {}, zacetek = {}, konec = {}, montaza = {}, material = {}, ...r } = o;
  const m = (x) => new Map(Object.entries(x));
  return izracunajPotrebe({
    kosovnice: KOS, porabljeno: new Map(), material: m({ PL: mat(0, 1), OZ: mat(0, 1), ...material }), jeElektro: (i) => i === 'PL' || i === 'OZ',
    naPlanu: (st) => st in montaza, planE: { kos: m(planKos), zacetek: m(zacetek), konec: m(konec) }, zacetkiMontaze: m(montaza),
    rezervaMontaza: 5, rezervaElektro: 1, dniIzdelave: () => 2, danes: '2026-12-01', ...r,
  });
};
const id = (r, i) => r.identi.find((x) => x.ident === i);

test('delovni dnevi čez vikend', () => {
  assert.equal(minusDelovni('2026-12-08', 5), '2026-12-01');
  assert.equal(minusDelovni('2026-12-07', 1), '2026-12-04');
});

test('razbitje skozi fantom, ustavi se pri prvem vodenem', () => {
  assert.deepEqual([...razbijKosovnico(KOS.get('PEC'), (s) => s === 'PL' || s === 'OZ')], [['PL', 2]]);
  assert.deepEqual([...razbijKosovnico(KOS.get('PEC'), (s) => s === 'OZ')], [['OZ', 6]]);
});

test('po vodenem polizdelku se sosednja veja šteje', () => {
  const v = k([1, 'X', 0], [2, 'PL', 1], [3, 'OZ', 3], [2, 'S', 1], [3, 'OZ', 2]);
  assert.deepEqual([...razbijKosovnico(v, (s) => s === 'PL' || s === 'OZ')], [['PL', 1], ['OZ', 2]]);
});

test('zaloga, že izdano in manjka', () => {
  const r = racun({ nalogi: [nalog('1', 'PEC', 10)], material: { PL: mat(8) , OZ: mat(1) }, montaza: { 1: '2026-12-08' }, porabljeno: new Map([['1|PL', 4]]) });
  const p = id(r, 'PL');
  assert.deepEqual([p.potreba, p.izZaloge, p.manjka, p.status, p.datum], [16, 8, 8, 'manjka', '2026-12-01']);
});

test('nalog brez plana elektra ni zelen; na planu pravočasno je, prepozno ni', () => {
  const o = { nalogi: [nalog('1', 'PEC', 10), nalog('2', 'PL', 20)], montaza: { 1: '2026-12-15' } };
  assert.equal(id(racun(o), 'PL').status, 'ni_na_planu');
  const plan = (konec) => id(racun({ ...o, planKos: { 2: 20 }, zacetek: { 2: '2026-12-04' }, konec: { 2: konec } }), 'PL').status;
  assert.equal(plan('2026-12-08'), 'plan');
  assert.equal(plan('2026-12-09'), 'pozno');
});

test('druga raven: ožičenje 1 delovni dan pred začetkom plošče na planu elektra', () => {
  const r = racun({ nalogi: [nalog('2', 'PL', 20)], planKos: { 2: 20 }, zacetek: { 2: '2026-12-07' }, konec: { 2: '2026-12-08' } });
  const p = id(r, 'OZ');
  assert.deepEqual([p.potreba, p.datum, p.ocena], [60, '2026-12-04', false]);
});

test('planirana montaža ima prednost pred staro oceno iz ERP', () => {
  const r = racun({
    nalogi: [nalog('1', 'PEC', 10, { datum_pricetka: '2026-08-01' }), nalog('3', 'PEC', 10)], material: { PL: mat(20) }, montaza: { 3: '2027-01-11' },
  });
  assert.deepEqual(id(r, 'PL').potrebe.map((x) => [x.nalog.st_naloga, x.status]), [['3', 'zaloga'], ['1', 'manjka']]);
  assert.equal(id(racun({ nalogi: [nalog('1', 'PEC', 10)], samoPlan: true }), 'PL').potreba, 0);
});

test('Predviden ne šteje, razen na planu montaže', () => {
  const n = [nalog('1', 'PEC', 10, { status: '1' })];
  assert.equal(id(racun({ nalogi: n }), 'PL').potreba, 0);
  assert.equal(id(racun({ nalogi: n, montaza: { 1: '2026-12-15' } }), 'PL').potreba, 20);
});

test('plošča izven plana: ožičenje do roka plošče minus čas izdelave in rezerva', () => {
  const o = { nalogi: [nalog('1', 'PEC', 10), nalog('2', 'PL', 20)], material: { OZ: mat(0, 1) }, montaza: { 1: '2026-12-15' } };
  const p = id(racun(o), 'OZ').potrebe[0];
  // plošča do 8. 12. (krovni 15. 12. - 5), izdelava 2 dni -> začetek 4. 12., ožičenje do 3. 12.
  assert.deepEqual([p.zacetek, p.potrebnoDo, p.ocena, p.poPlosci], ['2026-12-04', '2026-12-03', false, { rok: '2026-12-08', dni: 2 }]);
  // plošča brez potrebe montaže (na zalogo): datum iz ERP
  const z = id(racun({ ...o, montaza: {}, nalogi: [nalog('2', 'PL', 20)] }), 'OZ').potrebe[0];
  assert.deepEqual([z.zacetek, z.ocena, z.poPlosci], ['2027-01-11', true, undefined]);
});
