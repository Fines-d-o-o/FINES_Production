// RAZVOJ → Generiranje kosovnic: "Pot do izdelka" - aplikacija se iz obstoječih kosovnic nauči, kaj v kosovnici
// pomeni posamezna opcija (oznaka v nazivu: WT, L, UP1, CL, 230V ...), in jo predlaga za nov izdelek.
//
// Trije viri znanja (od najbolj do najmanj zanesljivega):
//  1. PARI IZDELKOV - izdelka, ki se v nazivu razlikujeta samo za eno oznako (FBM-60S -> FBM-60S WT). Razlika
//     njunih kosovnic je "recept" opcije. Recept je soglasje vseh parov (koliko parov ima korak), pari, ki
//     koraka nimajo, so prikazani (pogosto napaka v kosovnici).
//     Preverjeno 3. 12. 2026: WT v pečeh = + 099-20001141 Črpalka vlaženja iz rezervoarja vode (3 od 4 parov).
//  2. ZNAČILNOSTI OZNAKE - kaj imajo izdelki z oznako pogosto, izdelki iste vrste brez nje pa redko
//     (deluje tudi, ko ni čistega para).
//  3. ISKANJE PO FUNKCIJI - sestavi in identi z besedo v nazivu (nova stvar, ki je v izdelkih še ni).
// Katalog opcij so identi OP-... iz ERP (opcijska oprema, koda v narekovajih: "WT", "L", "UP1" ...).

import { jaccard, jeAktiven, kodeModela, KONCNI, steblo, type Baza } from "./razvojKosovnice";
import { kodeIzdelka } from "./razvojAnaliza";
import { aktivniOtroci, posodobi, vozelIzBaze, type Vozel } from "./razvojGenerator";
import { ujemaIskanje } from "./iskanje";

// ---------------------------------------------------------------------
// Oznake v nazivu
// ---------------------------------------------------------------------

const PREDPONA = /^(UNIKAT|PROTOTIP)\s*-\s*/i;
export const normOznaka = (t: string) => t.toUpperCase();

/** Oznake (besede) naziva: "Peč konvekcijska FBM-60S PA WT" -> [PEČ, KONVEKCIJSKA, FBM-60S, PA, WT]. */
export function oznakeNaziva(naziv: string | null | undefined): string[] {
  return (naziv ?? "")
    .replace(PREDPONA, "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(normOznaka);
}

/** Razlika nazivov: katere oznake ima nov izdelek več / manj kot predloga. */
export function razlikaNazivov(predloga: string, nov: string): { skupne: string[]; dodane: string[]; odvzete: string[]; vse: { oznaka: string; tip: "skupna" | "dodana" | "odvzeta" }[] } {
  const a = oznakeNaziva(predloga);
  const b = oznakeNaziva(nov);
  const sa = new Set(a);
  const sb = new Set(b);
  const dodane = b.filter((t) => !sa.has(t));
  const odvzete = a.filter((t) => !sb.has(t));
  return {
    skupne: b.filter((t) => sa.has(t)),
    dodane,
    odvzete,
    vse: [...b.map((t) => ({ oznaka: t, tip: sa.has(t) ? ("skupna" as const) : ("dodana" as const) })), ...odvzete.map((t) => ({ oznaka: t, tip: "odvzeta" as const }))],
  };
}

// ---------------------------------------------------------------------
// Katalog opcij (identi OP-...)
// ---------------------------------------------------------------------

export type OpcijaKatalog = { sifra: string; naziv: string; koda: string | null; status: string | null };

export function katalogOpcij(baza: Baza, znaneOznake: Set<string>): OpcijaKatalog[] {
  const out: OpcijaKatalog[] = [];
  for (const i of baza.identi.values()) {
    if (!/^OP-/i.test(i.sifra) || !i.naziv || /^SKUPINA/i.test(i.naziv)) continue;
    // Koda v narekovajih ("WT", »L«), sicer znana oznaka v nazivu (E1, UP1 ...)
    const v = /["“”„«»]([A-Za-z0-9+]{1,6})["“”„«»]/.exec(i.naziv)?.[1];
    const koda = v ? normOznaka(v) : (oznakeNaziva(i.naziv).find((t) => /^[A-Z][A-Z0-9+]{0,4}$/.test(t) && znaneOznake.has(t)) ?? null);
    out.push({ sifra: i.sifra, naziv: i.naziv, koda, status: i.status });
  }
  return out.sort((a, b) => a.naziv.localeCompare(b.naziv, "sl"));
}

// ---------------------------------------------------------------------
// Pari izdelkov (razlika samo v eni oznaki)
// ---------------------------------------------------------------------

export type ParOpcije = { brez: string; z: string; oznaka: string; vrsta: string };

/** Vrsta izdelka (kratica iz šifranta, npr. OC = peč konvekcijska; sicer prva beseda naziva). */
export function vrstaIzdelka(baza: Baza, sifra: string): string {
  const i = baza.identi.get(sifra);
  return (i?.kratica || oznakeNaziva(i?.naziv ?? baza.kosovnice.get(sifra)?.naziv)[0] || "?").toUpperCase();
}

const predpomnilnikPari = new WeakMap<Baza, Map<string, ParOpcije[]>>();

/** Vsi pari končnih izdelkov (isti klasifikat), ki se v nazivu razlikujejo za eno oznako. Ključ = oznaka. */
export function naucenePare(baza: Baza): Map<string, ParOpcije[]> {
  const shranjeno = predpomnilnikPari.get(baza);
  if (shranjeno) return shranjeno;
  const koncni = [...baza.kosovnice.values()].filter((k) => KONCNI.has(k.klasifikat ?? "") && k.komponente.length);
  const kljuc = (t: string[]) => [...t].sort().join(" ");
  const poKljucu = new Map<string, typeof koncni>();
  for (const k of koncni) {
    const c = kljuc(oznakeNaziva(k.naziv));
    poKljucu.set(c, [...(poKljucu.get(c) ?? []), k]);
  }
  const out = new Map<string, ParOpcije[]>();
  for (const k of koncni) {
    const t = oznakeNaziva(k.naziv);
    if (t.length < 2) continue;
    t.forEach((oznaka, i) => {
      const brez = kljuc(t.filter((_, j) => j !== i));
      for (const a of poKljucu.get(brez) ?? []) {
        if (a.klasifikat !== k.klasifikat) continue;
        const l = out.get(oznaka) ?? [];
        l.push({ brez: a.sifra, z: k.sifra, oznaka, vrsta: vrstaIzdelka(baza, k.sifra) });
        out.set(oznaka, l);
      }
    });
  }
  predpomnilnikPari.set(baza, out);
  return out;
}

// ---------------------------------------------------------------------
// Recept opcije: soglasje razlik kosovnic v parih
// ---------------------------------------------------------------------

export type TipKoraka = "dodaj" | "odstrani" | "zamenjaj" | "kolicina";

export type Korak = {
  kljuc: string;
  tip: TipKoraka;
  /** Ident, ki pride v kosovnico (dodaj, zamenjaj) oz. ki se spremeni (odstrani, kolicina). */
  sifra: string;
  naziv: string;
  kolicina: number;
  /** Zamenjaj: kaj se zamenja; kolicina: stara količina. */
  iz: string | null;
  izNaziv: string | null;
  izKolicina: number | null;
  /** Zamenjava sestava iste vrste: spremembe v njem (za primer, ko predloga nima istega sestava). */
  podkoraki: Korak[];
};

const zaokrozi = (x: number) => Math.round(x * 1e6) / 1e6;

function vsote(baza: Baza, sifra: string) {
  const m = new Map<string, { naziv: string; kolicina: number }>();
  for (const p of baza.kosovnice.get(sifra)?.komponente ?? []) {
    const e = m.get(p.sifra);
    if (e) e.kolicina = zaokrozi(e.kolicina + p.kolicina);
    else m.set(p.sifra, { naziv: p.naziv, kolicina: p.kolicina });
  }
  return m;
}

/** Razlika dveh kosovnic po korakih; zamenjava = odstranjen in dodan del iste vrste (steblo, klasifikat). */
export function razlikaKosovnic(baza: Baza, a: string, b: string, globina = 0): Korak[] {
  const A = vsote(baza, a);
  const B = vsote(baza, b);
  const odstranjeni = [...A].filter(([s]) => !B.has(s));
  const dodani = [...B].filter(([s]) => !A.has(s));
  const out: Korak[] = [];
  const porabljeni = new Set<string>();
  const prva = (n: string) => steblo(n).split(" ")[0];
  const bes = (n: string) => new Set(n.toLowerCase().split(/[\s,]+/).filter(Boolean));
  for (const [x, ex] of odstranjeni) {
    const st = steblo(ex.naziv);
    // Zamenjava: isti klasifikat in ista vrsta dela (steblo), sicer ista prva beseda in podoben naziv (vrata desna -> vrata leva)
    const par =
      dodani.find(([y, ey]) => !porabljeni.has(y) && st && steblo(ey.naziv) === st && x.slice(0, 3) === y.slice(0, 3)) ??
      dodani.find(([y, ey]) => !porabljeni.has(y) && st && x.slice(0, 3) === y.slice(0, 3) && prva(ey.naziv) === prva(ex.naziv) && jaccard(bes(ex.naziv), bes(ey.naziv)) >= 0.4);
    if (par) {
      const [y, ey] = par;
      porabljeni.add(y);
      const oba = baza.kosovnice.has(x) && baza.kosovnice.has(y);
      out.push({
        kljuc: `zamenjaj|${x}|${y}`,
        tip: "zamenjaj",
        sifra: y,
        naziv: ey.naziv,
        kolicina: ey.kolicina,
        iz: x,
        izNaziv: ex.naziv,
        izKolicina: ex.kolicina,
        podkoraki: oba && globina < 3 ? razlikaKosovnic(baza, x, y, globina + 1) : [],
      });
    } else out.push({ kljuc: `odstrani|${x}`, tip: "odstrani", sifra: x, naziv: ex.naziv, kolicina: 0, iz: x, izNaziv: ex.naziv, izKolicina: ex.kolicina, podkoraki: [] });
  }
  for (const [y, ey] of dodani)
    if (!porabljeni.has(y)) out.push({ kljuc: `dodaj|${y}`, tip: "dodaj", sifra: y, naziv: ey.naziv, kolicina: ey.kolicina, iz: null, izNaziv: null, izKolicina: null, podkoraki: [] });
  for (const [s, eb] of B) {
    const ea = A.get(s);
    if (ea && Math.abs(ea.kolicina - eb.kolicina) > 1e-9)
      out.push({ kljuc: `kolicina|${s}|${eb.kolicina}`, tip: "kolicina", sifra: s, naziv: eb.naziv, kolicina: eb.kolicina, iz: s, izNaziv: eb.naziv, izKolicina: ea.kolicina, podkoraki: [] });
  }
  return out;
}

export type KorakRecepta = Korak & { podpora: number; pari: string[] };
export type ParRecepta = ParOpcije & { skladen: boolean; manjka: string[] };
export type Recept = {
  oznaka: string;
  /** Dodana oznaka (true) ali odvzeta (recept v obratni smeri). */
  dodana: boolean;
  /** Iz katerih izdelkov so pari: isti model kot predloga (npr. HTB), ista vrsta (OC) ali vsi. */
  obseg: string;
  pari: ParRecepta[];
  koraki: KorakRecepta[];
};

/** Model izdelka iz šifranta (pri različicah brez modela iz osnovne šifre: 100-301.2001 -> 100-301). */
export function modelIzdelka(baza: Baza, sifra: string): string | null {
  const i = baza.identi.get(sifra);
  return (i?.model || baza.identi.get(sifra.split(".")[0])?.model || null)?.toUpperCase() ?? null;
}

/** Vrsta dela za štetje korakov med pari različnih velikosti: klasifikat + steblo naziva. */
/** Lastni deli (096-099) se štejejo po vrsti (vrata HTB-5 = vrata HTB-8), kupljeni (vijaki, kabli ...) po točni šifri. */
const lastenDel = (sifra: string) => /^09[6-9]/.test(sifra);
const vrstaDela = (sifra: string | null, naziv: string | null) => (sifra ? (lastenDel(sifra) ? `${sifra.slice(0, 3)}:${steblo(naziv) || sifra}` : sifra) : "");
const kljucVrste = (k: Korak) => (k.tip === "kolicina" ? k.kljuc : `${k.tip}|${vrstaDela(k.iz, k.izNaziv)}|${k.tip === "odstrani" ? "" : vrstaDela(k.sifra, k.naziv)}`);

/**
 * Recept za oznako: koraki, ki jih ima vsaj polovica parov (pri enem paru vsi). Pari se iščejo najprej v istem
 * modelu kot predloga (HTB), nato v isti vrsti izdelka (OC), nato povsod. Koraki se štejejo po vrsti dela
 * (vrata HTB-5 in vrata HTB-8 sta isti korak), konkretni ident pa je iz para, ki je predlogi najbolj podoben.
 * dodana=false: predloga ima oznako, nov izdelek ne -> pari v obratni smeri (z -> brez).
 */
export function receptOznake(baza: Baza, oznaka: string, predloga: string, dodana = true): Recept | null {
  const vsi = naucenePare(baza).get(normOznaka(oznaka)) ?? [];
  if (!vsi.length) return null;
  const vrsta = vrstaIzdelka(baza, predloga);
  const model = modelIzdelka(baza, predloga);
  const obsegi: [string, ParOpcije[]][] = [
    [`model ${model}`, model ? vsi.filter((p) => modelIzdelka(baza, p.z) === model && modelIzdelka(baza, p.brez) === model) : []],
    [`vrsta ${vrsta}`, vsi.filter((p) => p.vrsta === vrsta)],
    ["vsi izdelki", vsi],
  ];
  const mnozicaPredloge = new Set(baza.kosovnice.get(predloga)?.komponente.map((p) => p.sifra) ?? []);
  let zadnji: Recept | null = null;
  let prviZKoraki: Recept | null = null;
  for (const [obseg, izbor] of obsegi) {
    if (!izbor.length) continue;
    // Najbolj podoben par predlogi najprej - njegovi identi so predlog
    const pari = [...izbor].sort((a, b) => {
      const sa = dodana ? a.brez : a.z;
      const sb = dodana ? b.brez : b.z;
      const pa = sa === predloga ? 2 : jaccard(mnozicaPredloge, new Set(baza.kosovnice.get(sa)?.komponente.map((p) => p.sifra)));
      const pb = sb === predloga ? 2 : jaccard(mnozicaPredloge, new Set(baza.kosovnice.get(sb)?.komponente.map((p) => p.sifra)));
      return pb - pa;
    });
    const razlike = pari.map((p) => (dodana ? razlikaKosovnic(baza, p.brez, p.z) : razlikaKosovnic(baza, p.z, p.brez)));
    const stetje = new Map<string, { k: Korak; pari: string[] }>();
    razlike.forEach((r, i) => {
      for (const k of r) {
        const kv = kljucVrste(k);
        const e = stetje.get(kv) ?? { k, pari: [] };
        const s = dodana ? pari[i].z : pari[i].brez;
        if (!e.pari.includes(s)) e.pari.push(s);
        stetje.set(kv, e);
      }
    });
    const prag = pari.length === 1 ? 1 : Math.ceil(pari.length / 2);
    const koraki = [...stetje.entries()]
      .filter(([, e]) => e.pari.length >= prag)
      .map(([kv, e]) => ({ ...e.k, kljuc: kv, podpora: e.pari.length, pari: e.pari }))
      .sort((a, b) => b.podpora - a.podpora || a.tip.localeCompare(b.tip));
    const kljuci = new Set(koraki.map((k) => k.kljuc));
    zadnji = {
      oznaka: normOznaka(oznaka),
      dodana,
      obseg,
      pari: pari.map((p, i) => {
        const imajo = new Set(razlike[i].map(kljucVrste));
        const manjka = [...kljuci].filter((k) => !imajo.has(k));
        return { ...p, skladen: manjka.length === 0, manjka };
      }),
      koraki,
    };
    // En sam par je slab dokaz - raje širši obseg z več pari, če ima korake
    if (koraki.length && pari.length >= 2) return zadnji;
    if (koraki.length && !prviZKoraki) prviZKoraki = zadnji;
  }
  return prviZKoraki ?? zadnji;
}

// ---------------------------------------------------------------------
// Značilnosti oznake: kaj imajo izdelki z oznako (pogosto), izdelki brez nje pa redko
// ---------------------------------------------------------------------

export type Znacilnost = { sifra: string; naziv: string; delezZ: number; delezBrez: number; primeri: string[] };

const predpomnilnikVsebine = new WeakMap<Baza, Map<string, Set<string>>>();

/** Vsi identi v drevesu izdelka (sestavi in kosi, brez korena). */
function vsebinaIzdelka(baza: Baza, sifra: string): Set<string> {
  let m = predpomnilnikVsebine.get(baza);
  if (!m) predpomnilnikVsebine.set(baza, (m = new Map()));
  const shranjeno = m.get(sifra);
  if (shranjeno) return shranjeno;
  const out = new Set<string>();
  const sklad = [sifra];
  while (sklad.length) {
    const s = sklad.pop()!;
    for (const p of baza.kosovnice.get(s)?.komponente ?? []) {
      if (out.has(p.sifra)) continue;
      out.add(p.sifra);
      sklad.push(p.sifra);
    }
  }
  m.set(sifra, out);
  return out;
}

export function znacilnostiOznake(baza: Baza, oznaka: string, vrsta: string): { z: string[]; brez: number; komponente: Znacilnost[] } {
  const o = normOznaka(oznaka);
  const izdelki = [...baza.kosovnice.values()].filter((k) => KONCNI.has(k.klasifikat ?? "") && k.komponente.length && vrstaIzdelka(baza, k.sifra) === vrsta);
  const z = izdelki.filter((k) => oznakeNaziva(k.naziv).includes(o));
  const brez = izdelki.filter((k) => !oznakeNaziva(k.naziv).includes(o));
  if (!z.length) return { z: [], brez: brez.length, komponente: [] };
  const stej = (l: typeof izdelki) => {
    const m = new Map<string, string[]>();
    for (const k of l) for (const s of vsebinaIzdelka(baza, k.sifra)) m.set(s, [...(m.get(s) ?? []), k.sifra]);
    return m;
  };
  const mz = stej(z);
  const mb = stej(brez);
  let kand: Znacilnost[] = [];
  for (const [s, pri] of mz) {
    const dz = pri.length / z.length;
    const db = (mb.get(s)?.length ?? 0) / Math.max(1, brez.length);
    if (dz >= 0.5 && dz - db >= 0.4) kand.push({ sifra: s, naziv: baza.identi.get(s)?.naziv ?? baza.kosovnice.get(s)?.naziv ?? s, delezZ: dz, delezBrez: db, primeri: pri.slice(0, 6) });
  }
  // Del, ki je značilen samo zato, ker je v značilnem sestavu, ni samostojen predlog
  const izbrani = new Set(kand.map((k) => k.sifra));
  const podSestavi = new Set<string>();
  for (const s of izbrani) if (baza.kosovnice.has(s)) for (const x of vsebinaIzdelka(baza, s)) podSestavi.add(x);
  kand = kand.filter((k) => !podSestavi.has(k.sifra));
  kand.sort((a, b) => b.delezZ - b.delezBrez - (a.delezZ - a.delezBrez) || Number(baza.kosovnice.has(b.sifra)) - Number(baza.kosovnice.has(a.sifra)));
  return { z: z.map((k) => k.sifra), brez: brez.length, komponente: kand.slice(0, 15) };
}

// ---------------------------------------------------------------------
// Iskanje po funkciji: sestavi in identi z besedo v nazivu
// ---------------------------------------------------------------------

export type ZadetekFunkcije = { sifra: string; naziv: string; status: string | null; sestav: boolean; uporaba: number; izdelki: string[] };

export function iskanjePoFunkciji(baza: Baza, iskanje: string, n = 40): ZadetekFunkcije[] {
  if (iskanje.trim().length < 2) return [];
  const out: ZadetekFunkcije[] = [];
  for (const i of baza.identi.values()) {
    if (!i.naziv || /^(OP|1[01]\d)-/.test(i.sifra) || !ujemaIskanje(iskanje, [i.naziv, i.sifra])) continue;
    const st = baza.starsi.get(i.sifra);
    out.push({ sifra: i.sifra, naziv: i.naziv, status: i.status, sestav: baza.kosovnice.has(i.sifra), uporaba: st?.size ?? 0, izdelki: [...(st ?? [])].slice(0, 5) });
  }
  return out
    .sort((a, b) => Number(jeAktiven(b.status)) - Number(jeAktiven(a.status)) || Number(b.sestav) - Number(a.sestav) || b.uporaba - a.uporaba)
    .slice(0, n);
}

// ---------------------------------------------------------------------
// Uporaba koraka na osnutku
// ---------------------------------------------------------------------

export type Prilagoditev = "kot_je" | "alternativa" | "nov_ident";

export type Umestitev = {
  /** pripravljen: korak se lahko izvede; ze: osnutek to že ima; ni: v osnutku ni dela, ki bi ga spremenili. */
  stanje: "pripravljen" | "ze" | "ni";
  /** Kaj bo narejeno (berljivo). */
  opis: string;
  /** Vozel, ki se spremeni (zamenjaj, odstrani, kolicina) ali starš (dodaj). */
  uid: string | null;
  /** Ident v osnutku se razlikuje od tistega v receptu (isti del za drug model) - zamenjava po vrsti. */
  poVrsti: boolean;
  /** Ident iz recepta je za drug model (npr. OC-A v peči OC-B). */
  drugModel: string | null;
  /** Identi iste vrste za model osnutka. */
  alternative: { sifra: string; naziv: string }[];
};

/** Kode modela osnutka: iz naziva in šifranta predloge (kratica + družina). */
export function kodeOsnutka(baza: Baza, koren: Vozel, predloga: string) {
  const k = kodeIzdelka(baza.kosovnice.get(predloga)?.naziv ?? "", baza.identi.get(predloga));
  for (const [kr, d] of kodeModela(koren.naziv)) k.set(kr, d);
  return k;
}

function drugModel(naziv: string, kode: Map<string, Set<string>>): string | null {
  for (const [kr, druzine] of kodeModela(naziv)) {
    const moje = kode.get(kr);
    if (moje && ![...druzine].some((d) => moje.has(d))) return `${kr}-${[...druzine].join(",")}`;
  }
  return null;
}

/** Identi iste vrste (steblo, klasifikat), ki so za model osnutka. */
function alternativeZaModel(baza: Baza, sifra: string, naziv: string, kode: Map<string, Set<string>>) {
  const st = steblo(naziv);
  const kl = sifra.slice(0, 3);
  const out: { sifra: string; naziv: string; p: number }[] = [];
  for (const i of baza.identi.values()) {
    if (i.sifra === sifra || !i.naziv || !i.sifra.startsWith(kl) || steblo(i.naziv) !== st || !jeAktiven(i.status)) continue;
    const km = kodeModela(i.naziv);
    const ustreza = [...km].some(([kr, d]) => kode.get(kr) && [...d].some((x) => kode.get(kr)!.has(x)));
    if (!ustreza) continue;
    out.push({ sifra: i.sifra, naziv: i.naziv, p: jaccard(new Set(i.naziv.split(/\s+/)), new Set(naziv.split(/\s+/))) });
  }
  return out.sort((a, b) => b.p - a.p).slice(0, 6);
}

/** Vozli pod `v` po nivojih (najprej neposredni otroci) - del je lahko v predlogi globlje kot v paru. */
function poNivojih(v: Vozel): Vozel[] {
  const out: Vozel[] = [];
  let nivo = aktivniOtroci(v);
  while (nivo.length) {
    out.push(...nivo);
    nivo = nivo.flatMap(aktivniOtroci);
  }
  return out;
}

/** Vsi vozli pod `v`, tudi odstranjeni (za prepoznavo že narejenih korakov). */
function vsiVozli(v: Vozel, out: Vozel[] = []): Vozel[] {
  for (const o of v.otroci) {
    out.push(o);
    vsiVozli(o, out);
  }
  return out;
}

/** Del iz predloge, ki ga je razvojnik že spremenil (zamenjal ali odstranil). */
const spremenjenDel = (o: Vozel) => !!o.izvorSifra && (!!o.odstranjen || o.sifra !== o.izvorSifra);

type Najdeno = { o: Vozel; poVrsti: boolean } | { ze: true } | { vec: number } | null;

/**
 * Del osnutka, na katerega se korak nanaša: točna šifra kjerkoli v drevesu; sicer nespremenjen SESTAV iste vrste
 * (samo če je en sam - pri več istih delih se ne ugiba). { ze } = tak del je že spremenjen.
 */
function najdiDel(baza: Baza, v: Vozel, sifra: string | null, naziv: string | null): Najdeno {
  const vsi = poNivojih(v);
  const tocen = sifra ? vsi.find((o) => o.sifra === sifra) : undefined;
  if (tocen) return { o: tocen, poVrsti: false };
  const vkljucno = vsiVozli(v);
  if (sifra && vkljucno.some((o) => o.izvorSifra === sifra && spremenjenDel(o))) return { ze: true };
  const st = steblo(naziv);
  const kl = sifra?.slice(0, 3);
  if (!st || !sifra || !lastenDel(sifra)) return null;
  const iste = (o: Vozel, s: string | null) => !!s && s.startsWith(kl!) && steblo(baza.identi.get(s)?.naziv ?? o.naziv) === st;
  const kandidati = vsi.filter((o) => o.otroci.length > 0 && !spremenjenDel(o) && iste(o, o.sifra));
  if (kandidati.length === 1) return { o: kandidati[0], poVrsti: true };
  if (kandidati.length > 1) return { vec: kandidati.length };
  return vkljucno.some((o) => spremenjenDel(o) && iste(o, o.izvorSifra)) ? { ze: true } : null;
}

/** Kje in kako bi se korak izvedel v osnutku (pod vozlom `v`, privzeto koren). */
export function umestiKorak(baza: Baza, v: Vozel, k: Korak, kode: Map<string, Set<string>>): Umestitev {
  const dm = k.tip === "dodaj" || k.tip === "zamenjaj" ? drugModel(k.naziv, kode) : null;
  const alt = dm ? alternativeZaModel(baza, k.sifra, k.naziv, kode) : [];
  const osnova = { drugModel: dm, alternative: alt, poVrsti: false };
  if (k.tip === "dodaj") {
    if (poNivojih(v).some((o) => o.sifra === k.sifra || (o.kopijaOd === k.sifra && !o.odstranjen))) return { ...osnova, stanje: "ze", opis: "Osnutek že ima ta ident.", uid: null };
    return { ...osnova, stanje: "pripravljen", opis: `Dodaj v ${v.naziv}`, uid: v.uid };
  }
  if (k.tip === "zamenjaj" && poNivojih(v).some((o) => o.sifra === k.sifra)) return { ...osnova, stanje: "ze", opis: "Osnutek že ima novi ident.", uid: null };
  const n = najdiDel(baza, v, k.iz, k.izNaziv);
  if (n && "ze" in n) return { ...osnova, stanje: "ze", opis: "Ta del je v osnutku že spremenjen.", uid: null };
  if (n && "vec" in n) return { ...osnova, stanje: "ni", opis: `Osnutek ima ${n.vec} dele iste vrste - spremeni pravega ročno v drevesu.`, uid: null };
  if (!n) return { ...osnova, stanje: "ni", opis: k.tip === "zamenjaj" ? `V osnutku ni dela »${steblo(k.izNaziv) || k.iz}« - po potrebi ga dodaj.` : "Osnutek tega dela nima.", uid: null };
  const { o, poVrsti } = n;
  if (k.tip === "zamenjaj")
    return {
      ...osnova,
      poVrsti,
      stanje: "pripravljen",
      uid: o.uid,
      opis: poVrsti ? `Osnutek ima drug sestav iste vrste: ${o.sifra} ${o.naziv}${k.podkoraki.length ? ` - v njem naredi iste spremembe (${k.podkoraki.length})` : " - zamenjaj ga"}` : `Zamenjaj ${o.sifra} ${o.naziv}`,
    };
  if (k.tip === "odstrani") return { ...osnova, poVrsti, stanje: "pripravljen", opis: poVrsti ? `Odstrani sestav iste vrste: ${o.sifra} ${o.naziv}` : `Odstrani ${o.sifra}`, uid: o.uid };
  if (poVrsti) return { ...osnova, stanje: "ni", opis: "Osnutek tega identa nima.", uid: null };
  if (Math.abs(o.kolicina - k.kolicina) < 1e-9) return { ...osnova, stanje: "ze", opis: "Količina je že taka.", uid: null };
  return { ...osnova, stanje: "pripravljen", opis: `Količina ${formatKol(o.kolicina)} → ${formatKol(k.kolicina)}`, uid: o.uid };
}

const formatKol = (x: number) => String(Math.round(x * 1000) / 1000).replace(".", ",");

/** Naziv kopije za model osnutka: "… sestav OC-A" -> "… sestav OC-B". */
export function nazivZaModel(naziv: string, kode: Map<string, Set<string>>): string {
  return naziv.replace(/(?:^|[^A-Za-z])((?:[A-Z]{2}[,/])*[A-Z]{2})-([A-D](?:,[A-D])*)(?=-|\b)/g, (cel, kr: string, d: string) => {
    const moje = kode.get(kr.split(/[,/]/)[0]);
    if (!moje || d.split(",").some((x) => moje.has(x))) return cel;
    return cel.replace(`${kr}-${d}`, `${kr}-${[...moje].sort().join(",")}`);
  });
}

/** Nov vozel za ident iz recepta po izbrani prilagoditvi za model. */
function vozelZaKorak(baza: Baza, k: Korak, kolicina: number, izvor: { sifra: string | null; kolicina: number | null }, prilagoditev: Prilagoditev, alternativa: string | null, kode: Map<string, Set<string>>): Vozel {
  if (prilagoditev === "alternativa" && alternativa) return vozelIzBaze(baza, alternativa, kolicina, izvor);
  const v = vozelIzBaze(baza, k.sifra, kolicina, izvor);
  if (prilagoditev !== "nov_ident") return v;
  // Kopija sestava za model osnutka: nov ident (komponente enake, naziv z modelom osnutka)
  return { ...v, sifra: null, risp: null, naziv: nazivZaModel(v.naziv, kode), kopijaOd: k.sifra };
}

/** Izvede korak na osnutku; vrne nov koren (ali istega, če ni kaj narediti). */
export function uporabiKorak(
  baza: Baza,
  koren: Vozel,
  stars: Vozel,
  k: Korak,
  kode: Map<string, Set<string>>,
  prilagoditev: Prilagoditev = "kot_je",
  alternativa: string | null = null,
): Vozel {
  const u = umestiKorak(baza, stars, k, kode);
  if (u.stanje !== "pripravljen" || !u.uid) return koren;
  if (k.tip === "dodaj") return posodobi(koren, u.uid, (v) => ({ ...v, otroci: [...v.otroci, vozelZaKorak(baza, k, k.kolicina, { sifra: null, kolicina: null }, prilagoditev, alternativa, kode)] }));
  if (k.tip === "odstrani") return posodobi(koren, u.uid, (v) => ({ ...v, odstranjen: true }));
  if (k.tip === "kolicina") return posodobi(koren, u.uid, (v) => ({ ...v, kolicina: k.kolicina }));
  // zamenjaj
  return posodobi(koren, u.uid, (v) => {
    // Drug del iste vrste in znane spremembe v sestavu: iste spremembe naredi v delu osnutka (postane nov ident)
    if (u.poVrsti && k.podkoraki.length && prilagoditev === "kot_je") {
      let n = v;
      for (const p of k.podkoraki) n = uporabiKorak(baza, n, n, p, kode);
      return n;
    }
    return { ...vozelZaKorak(baza, k, v.kolicina, { sifra: v.izvorSifra, kolicina: v.izvorKolicina }, prilagoditev, alternativa, kode), uid: v.uid };
  });
}

/** Za oznako iz naziva: berljivo ime opcije iz kataloga (OP-...), če obstaja. */
export function opisOznake(katalog: OpcijaKatalog[], oznaka: string): OpcijaKatalog | undefined {
  return katalog.find((o) => o.koda === normOznaka(oznaka));
}

