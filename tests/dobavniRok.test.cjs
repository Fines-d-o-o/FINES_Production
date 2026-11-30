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
const { zgradiDrevo } = require('../src/lib/kosovnice.ts');
const { izracunajPripravljenost } = require('../src/lib/pripravljenost.ts');
const { izracunajDobavniRok, prostiMaterial, primerjavaZNalogom } = require('../src/lib/dobavniRok.ts');

const DANES = '2026-11-30';
const izdaja = (st_naloga, ident, za_izdajo, zaloga, koda = 'X') => ({
  st_naloga, koda_artikla: koda, naziv_artikla: null, rok_izdelave: null, razpisana_kolicina: 1, ident, naziv: ident,
  skupina: 'Material', em: 'KOS', zaloga, porabljeno: 0, planirano: za_izdajo, za_izdajo,
});
const dobava = (stevilka, ident, odprto, rok, delovni_nalog = null) => ({
  stevilka, datum: '2026-11-01', dobavitelj: 'D', naziv_dobavitelja: 'Dob', delovni_nalog, ident, naziv: ident, em: 'KOS',
  kolicina: odprto, prevzeto: 0, odprto, rok_potrjen: rok, rok_zeljen: null, predviden: null, rok, vrsta_roka: 'potrjen',
});
const mat = (ident, zaloga) => [ident, { ident, naziv: ident, em: 'KOS', zaloga, zaloga_ostalo: 0, narocena_kolicina: null }];
const row = (vrstica, nivo, sifra, kolicina, vrsta = 'M') => ({ vrstica, nivo, sifra, kolicina, izdelek: 'R', risp_sifra: sifra, naziv: sifra, klasifikat: null, vrsta });

function pripravi({ izdaje, dobave, material }) {
  const rezultat = izracunajPripravljenost({
    izdaje,
    nalogi: [],
    postavitve: [{ krovni_dn: 'N1', nalogi: ['N1'], datum_zacetka: '2026-12-05', prosta: false, oddelek_id: 1, delovno_mesto_id: 1 }],
    material: new Map(material),
    dobave,
    izlocene: new Set(),
    danes: DANES,
  });
  return prostiMaterial({ rezultat, material: new Map(material), izdaje, dobave });
}

test('prosto = zaloga - rezervirano za naloge v planu; nalog izven plana ne rezervira', () => {
  const prosto = pripravi({
    izdaje: [izdaja('N1', 'M1', 6, 10), izdaja('N2', 'M1', 3, 10)],
    dobave: [dobava('D1', 'M1', 5, '2026-12-10')],
    material: [mat('M1', 10)],
  });
  const p = prosto('M1');
  assert.equal(p.zaloga, 10);
  assert.equal(p.rezervirano, 6);
  assert.equal(p.prostaZaloga, 4);
  assert.equal(p.dobave[0].prosto, 5);
  assert.deepEqual(p.drzitelji.map((d) => [d.st_naloga, d.izZaloge]), [['N1', 6]]);
  // ident brez potreb: vsa zaloga in dobave proste
  assert.equal(prosto('M9').prostaZaloga, 0);
});

test('razbitje po nivojih, proste dobave, ni naročeno in kraja', () => {
  const izdaje = [izdaja('N1', 'M1', 6, 10)];
  const dobave = [dobava('D1', 'M1', 5, '2026-12-10')];
  const material = [mat('M1', 10), mat('SA', 1)];
  const prosto = pripravi({ izdaje, dobave, material });
  const koren = zgradiDrevo([row(1, 1, 'R', 0, 'I'), row(2, 2, 'SA', 1, 'P'), row(3, 3, 'M1', 2), row(4, 2, 'M2', 1)]);
  const r = izracunajDobavniRok({
    koren, kos: 5, prosto, izlocena: () => false, skupinaIdenta: () => 'Material', em: () => 'KOS', nalogi: [], danes: DANES,
  });
  const sa = r.koren.otroci[0];
  const m1 = sa.otroci[0];
  const m2 = r.koren.otroci[1];
  assert.equal(sa.izZaloge, 1); // prost polizdelek na zalogi
  assert.equal(sa.manjka, 4); // izdelati 4
  assert.equal(m1.potrebno, 8);
  assert.equal(m1.izZaloge, 4); // prosta zaloga 10 - 6
  assert.equal(m1.dobave[0].kolicina, 4);
  assert.equal(m1.stanje, 'pride');
  assert.equal(m1.kompleten, '2026-12-10');
  assert.equal(m2.manjka, 5);
  assert.equal(m2.stanje, 'ni_naroceno');
  assert.equal(r.stanje, 'ni_naroceno');
  assert.equal(r.niNarocenih, 1);
  assert.equal(r.kraje.length, 1);
  assert.equal(r.kraje[0].ident, 'M1');
  assert.equal(r.kraje[0].vzeto, 4);
  assert.deepEqual(r.kraje[0].prizadeti.map((p) => [p.st_naloga, p.vzeto]), [['N1', 4]]);
});

test('izločena skupina se ne preverja, ponovljen ident deli prosto zalogo', () => {
  const prosto = pripravi({ izdaje: [], dobave: [], material: [mat('M1', 3)] });
  const koren = zgradiDrevo([row(1, 1, 'R', 0, 'I'), row(2, 2, 'M1', 2), row(3, 2, 'A', 1, 'P'), row(4, 3, 'M1', 2), row(5, 2, 'PL', 1)]);
  const r = izracunajDobavniRok({
    koren, kos: 1, prosto, izlocena: (s) => s === 'Pločevina', skupinaIdenta: (i) => (i === 'PL' ? 'Pločevina' : 'Material'),
    em: () => 'KOS', nalogi: [], danes: DANES,
  });
  const [m1, a, pl] = r.koren.otroci;
  assert.equal(m1.izZaloge, 2);
  assert.equal(a.otroci[0].izZaloge, 1);
  assert.equal(a.otroci[0].manjka, 1);
  assert.equal(pl.izloceno, true);
  assert.equal(pl.stanje, 'zaloga');
  assert.equal(r.kraje.length, 0);
});

test('namig popolnosti: material na nalogu, ki ga ni v kosovnici', () => {
  const koren = zgradiDrevo([row(1, 1, 'R', 0, 'I'), row(2, 2, 'M1', 1)]);
  const p = primerjavaZNalogom('R', koren, [izdaja('261', 'M1', 1, 0, 'R'), izdaja('261', 'M5', 1, 0, 'R'), izdaja('262', 'M7', 1, 0, 'Y')]);
  assert.equal(p.st_naloga, '261');
  assert.deepEqual(p.manjka.map((m) => m.ident), ['M5']);
  assert.equal(primerjavaZNalogom('Q', koren, []), null);
});

test('kraja iz naročil: material brez zaloge, vsa naročila rezervirana za plan', () => {
  const prosto = pripravi({ izdaje: [izdaja('N1', 'M3', 5, 0)], dobave: [dobava('D3', 'M3', 5, '2026-12-03')], material: [mat('M3', 0)] });
  const koren = zgradiDrevo([row(1, 1, 'R', 0, 'I'), row(2, 2, 'M3', 1)]);
  const r = izracunajDobavniRok({
    koren, kos: 3, prosto, izlocena: () => false, skupinaIdenta: () => 'Material', em: () => 'KOS', nalogi: [], danes: DANES,
  });
  assert.equal(r.koren.otroci[0].manjka, 3);
  assert.equal(r.kraje.length, 1);
  assert.equal(r.kraje[0].vzeto, 0);
  assert.equal(r.kraje[0].vzetoDobave, 3);
  assert.deepEqual(r.kraje[0].prizadeti.map((p) => [p.st_naloga, p.vzetoDobave]), [['N1', 3]]);
});
