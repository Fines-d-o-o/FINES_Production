// RAZVOJ → Analiza kosovnic: "Manjka spremljevalec" - deli, ki vedno pridejo v paru (uvodnica + matica uvodnice,
// podložka zobata M8 + matica M8, LED trak + ALU profil, motor + semering + ohišje semeringa ...).
//
// Ideja iz trgovine ("kdor kupi A, kupi tudi B"), a strožje: sama pogostost skupaj ni dovolj - v družini pečic je
// vse pogosto skupaj. Spremljevalec je par, pri katerem je KOLIČINA vezana: B je vedno v istem preprostem razmerju
// do A (1:1, 1:2, 2:1 ...), tudi ko se količina A spreminja (vsaj 3 različne količine A). Naključni pari tega ne
// izpolnijo (B ob A v ≥ 90 % sestavov, v istem razmerju v ≥ 90 %). Učenje samo iz kosovnic sestavov (do 60 neposrednih komponent) - velike ploske kosovnice izdelkov
// podvojijo vse in bi dale lažne pare. Preverjeno 3. 12. 2026: 64 pravil, vsa smiselna.
//
// Uporaba: kosovnica ima A, nima B (niti globlje v drevesu, niti v nadrejenem sestavu, niti dela z istim steblom) -> manjka;
// ima oba, a v drugem razmerju -> količina (npr. 3 uvodnice, 4 matice).

import { formatNum } from "./stevila";
import { steblo, type Baza } from "./razvojKosovnice";
import { PRAVILA, type Ugotovitev } from "./razvojAnaliza";

export type PrimerPara = { sifra: string; naziv: string; qa: number; qb: number };

export type PraviloPara = {
  a: string;
  nazivA: string;
  b: string;
  nazivB: string;
  /** Količina B na kos A (npr. 1 = 1:1). */
  razmerje: number;
  /** Kosovnice (v učnem naboru) z A. */
  zA: number;
  /** ... ki imajo tudi B. */
  skupaj: number;
  /** ... in to v razmerju `razmerje`. */
  vRazmerju: number;
  /** Različnih količin A (dokaz, da je količina res vezana). */
  kolicinA: number;
  primeri: PrimerPara[];
};

const NAJVEC_KOMPONENT = 60;
const MIN_POJAVITEV = 5;
const MIN_OSNOV = 5;
const MIN_KOLICIN_A = 3;
const DELEZ_RAZMERJE = 0.9;
/** B mora biti ob A v vsaj 90 % sestavov (matica M8 je npr. tudi brez zobate podložke - samo 80 % - ni par). */
const DELEZ_SKUPAJ = 0.9;

const zaokrozi = (x: number) => Math.round(x * 10000) / 10000;
const osnova = (s: string) => s.split(".")[0];
/** Preprosto razmerje: n : 1 (n ≤ 12) ali 1 : n (n ≤ 4). */
const preprosto = (r: number) => (r >= 1 ? Number.isInteger(r) && r <= 12 : Math.abs(1 / r - Math.round(1 / r)) < 0.001 && 1 / r <= 4);

function kolicine(komponente: { sifra: string; kolicina: number }[]) {
  const m = new Map<string, number>();
  for (const p of komponente) if (p.sifra) m.set(p.sifra, (m.get(p.sifra) ?? 0) + p.kolicina);
  return m;
}

const predpomnilnik = new WeakMap<Baza, Map<string, PraviloPara[]>>();

/** Naučena pravila, po šifri A. */
export function pravilaSpremljevalcev(baza: Baza): Map<string, PraviloPara[]> {
  const p = predpomnilnik.get(baza);
  if (p) return p;
  const ucne = [...baza.kosovnice.values()].filter((k) => k.komponente.length >= 2 && k.komponente.length <= NAJVEC_KOMPONENT);
  const qPo = new Map(ucne.map((k) => [k.sifra, kolicine(k.komponente)]));
  const pojavitve = new Map<string, number>();
  for (const q of qPo.values()) for (const s of q.keys()) pojavitve.set(s, (pojavitve.get(s) ?? 0) + 1);
  const nazivi = new Map<string, string>();
  for (const k of ucne) for (const c of k.komponente) if (!nazivi.has(c.sifra)) nazivi.set(c.sifra, c.naziv);

  type Stat = { kos: string[]; razmerja: Map<number, number>; qa: Set<number>; osnove: Set<string> };
  const pari = new Map<string, Stat>();
  for (const k of ucne) {
    const q = qPo.get(k.sifra)!;
    for (const [a, qa] of q) {
      if (qa <= 0 || (pojavitve.get(a) ?? 0) < MIN_POJAVITEV) continue;
      for (const [b, qb] of q) {
        if (b === a) continue;
        const kljuc = `${a}\u0000${b}`;
        let s = pari.get(kljuc);
        if (!s) pari.set(kljuc, (s = { kos: [], razmerja: new Map(), qa: new Set(), osnove: new Set() }));
        const r = zaokrozi(qb / qa);
        s.kos.push(k.sifra);
        s.razmerja.set(r, (s.razmerja.get(r) ?? 0) + 1);
        s.qa.add(qa);
        s.osnove.add(osnova(k.sifra));
      }
    }
  }

  const out = new Map<string, PraviloPara[]>();
  for (const [kljuc, s] of pari) {
    const [a, b] = kljuc.split("\u0000");
    const zA = pojavitve.get(a)!;
    if (s.osnove.size < MIN_OSNOV || s.qa.size < MIN_KOLICIN_A || s.kos.length < zA * DELEZ_SKUPAJ) continue;
    const [razmerje, vRazmerju] = [...s.razmerja].sort((x, y) => y[1] - x[1])[0];
    if (vRazmerju < s.kos.length * DELEZ_RAZMERJE || !preprosto(razmerje)) continue;
    const pr: PraviloPara = {
      a,
      nazivA: nazivi.get(a) ?? baza.identi.get(a)?.naziv ?? a,
      b,
      nazivB: nazivi.get(b) ?? baza.identi.get(b)?.naziv ?? b,
      razmerje,
      zA,
      skupaj: s.kos.length,
      vRazmerju,
      kolicinA: s.qa.size,
      primeri: s.kos.map((sifra) => ({ sifra, naziv: baza.kosovnice.get(sifra)?.naziv ?? "", qa: qPo.get(sifra)!.get(a)!, qb: qPo.get(sifra)!.get(b)! })),
    };
    out.set(a, [...(out.get(a) ?? []), pr]);
  }
  predpomnilnik.set(baza, out);
  return out;
}

const razmerjeBesedilo = (r: number) => (r >= 1 ? `${formatNum(r)} : 1` : `1 : ${formatNum(Math.round(1 / r))}`);

/** Ali je šifra kjer koli v drevesu pod sestavom (B je lahko vgrajen v podsestav). */
function vDrevesu(baza: Baza, koren: string, iskana: string, videni = new Set<string>()): boolean {
  if (videni.has(koren)) return false;
  videni.add(koren);
  for (const p of baza.kosovnice.get(koren)?.komponente ?? []) {
    if (p.sifra === iskana) return true;
    if (baza.kosovnice.has(p.sifra) && vDrevesu(baza, p.sifra, iskana, videni)) return true;
  }
  return false;
}

const vKosih = (baza: Baza, s: string) => {
  const em = (baza.identi.get(s)?.em ?? "KOS").toUpperCase();
  return em === "KOS" || em === "KPL";
};

/** Ali je šifra v nadrejenem sestavu (npr. navarilni vijak v zvarjencu, matica šele v sestavu nad njim). */
function vStarsih(baza: Baza, sifra: string, iskana: string): boolean {
  for (const s of baza.starsi.get(sifra) ?? []) if (baza.kosovnice.get(s)?.komponente.some((p) => p.sifra === iskana)) return true;
  return false;
}

/** Preveri eno kosovnico (iz baze ali osnutka) proti naučenim parom. */
export function preveriSpremljevalce(
  baza: Baza,
  pravila: Map<string, PraviloPara[]>,
  def: { sifra: string; komponente: { sifra: string; naziv: string; kolicina: number }[] },
): Ugotovitev[] {
  const q = kolicine(def.komponente);
  const stebla = new Set(def.komponente.map((p) => steblo(p.naziv)).filter(Boolean));
  const out: Ugotovitev[] = [];
  const videniPari = new Set<string>();
  for (const [a, qa] of q) {
    for (const pr of pravila.get(a) ?? []) {
      const primeri = pr.primeri.filter((x) => x.sifra !== def.sifra);
      const pojasnilo = `V ${pr.skupaj} od ${pr.zA} sestavov z ${pr.a} je tudi ${pr.b}, v ${pr.vRazmerju} od njih v razmerju ${razmerjeBesedilo(pr.razmerje)} (pri ${pr.kolicinA} različnih količinah).`;
      const qb = q.get(pr.b);
      if (qb === undefined) {
        // B je morda vgrajen v podsestav ali nadomeščen z delom iste vrste (drug material, izvedba)
        if (stebla.has(steblo(pr.nazivB)) || vDrevesu(baza, def.sifra, pr.b) || vStarsih(baza, def.sifra, pr.b)) continue;
        out.push({
          id: `${def.sifra}|SPREM_MANJKA|${pr.a}|${pr.b}`,
          koda: "SPREM_MANJKA",
          resnost: PRAVILA.SPREM_MANJKA.resnost,
          kosovnica: def.sifra,
          komponenta: pr.b,
          komponentaNaziv: pr.nazivB,
          opis: `Ima ${formatNum(qa)}× ${pr.nazivA} (${pr.a}), manjka pa spremljevalec ${pr.nazivB} - pričakovano ${formatNum(zaokrozi(qa * pr.razmerje))}.`,
          pojasnilo,
          par: { ...pr, primeri },
        });
        continue;
      }
      // Količino primerjamo samo pri kosih - metri (LED trak 0,2 m, profil 0,22 m) imajo dodatek za razrez
      if (!vKosih(baza, pr.a) || !vKosih(baza, pr.b)) continue;
      const pricakovano = zaokrozi(qa * pr.razmerje);
      const par = [pr.a, pr.b].sort().join("|");
      if (Math.abs(qb - pricakovano) < 1e-6 || videniPari.has(par)) continue;
      videniPari.add(par);
      out.push({
        id: `${def.sifra}|SPREM_KOLICINA|${par}`,
        koda: "SPREM_KOLICINA",
        resnost: PRAVILA.SPREM_KOLICINA.resnost,
        kosovnica: def.sifra,
        komponenta: pr.b,
        komponentaNaziv: pr.nazivB,
        opis: `${formatNum(qa)}× ${pr.nazivA}, a ${formatNum(qb)}× ${pr.nazivB} - pričakovano ${formatNum(pricakovano)} (${razmerjeBesedilo(pr.razmerje)}).`,
        pojasnilo,
        par: { ...pr, primeri },
      });
    }
  }
  return out;
}

export function ugotovitveSpremljevalcev(baza: Baza): Ugotovitev[] {
  const pravila = pravilaSpremljevalcev(baza);
  const out: Ugotovitev[] = [];
  for (const k of baza.kosovnice.values()) out.push(...preveriSpremljevalce(baza, pravila, k));
  return out;
}
