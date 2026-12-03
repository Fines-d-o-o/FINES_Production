// RAZVOJ → Generiranje kosovnic: osnutek nove kosovnice = kopija podobnega izdelka + zamenjave.
//
// Ključno pravilo ("naš sistem"): sestav iz predloge je SKUPEN - uporabljen je v drugih izdelkih. Če se v njem
// kar koli spremeni, ga ne smemo spremeniti v ERP (spremenil bi se v vseh izdelkih), ampak potrebujemo
// NOV ident (kopijo sestava). Aplikacija to zazna sama (od spodaj navzgor: nov ident spodaj spremeni tudi
// vse sestave nad njim) in predlaga nove idente; razvojnik lahko pri posameznem sestavu izbere
// "spremeni obstoječega", če je sprememba res za vse izdelke.

import { pravilaSpremljevalcev, preveriSpremljevalce } from "./razvojSpremljevalci";
import { preveriOsnutekPoPravilih, type PraviloRazvoja } from "./razvojPravila";
import * as XLSX from "xlsx";
import { getSupabase } from "./supabase";
import { asciiIme } from "./prenos";
import { parseNum } from "./stevila";
import { formatNum } from "./stevila";
import { besede, jaccard, jeAktiven, razvijDrevo, steblo, uporabaVIzdelkih, type Baza, type DrevoVozlisce } from "./razvojKosovnice";
import { PRAVILA, RESNOST, preveriKosovnico, preveriSorodne, type DefKosovnice, type Ugotovitev } from "./razvojAnaliza";

export type Vozel = {
  uid: string;
  /** null = nov ident (še ni odprt v ERP). */
  sifra: string | null;
  risp: string | null;
  naziv: string;
  klasifikat: string | null;
  vrsta: string | null;
  kolicina: number;
  otroci: Vozel[];
  /** Šifra in količina v kosovnici starša pred urejanjem; null = dodano. */
  izvorSifra: string | null;
  izvorKolicina: number | null;
  /** Odstranjeno iz kosovnice (ostane vidno prečrtano, da se lahko vrne). */
  odstranjen?: boolean;
  /** Spremenjen obstoječ sestav: nov ident (privzeto) ali sprememba obstoječega (vpliva na vse izdelke). */
  odlocitev?: "nov" | "obstojeci";
  /** Nov ident, narejen iz obstoječega (npr. preimenovan sestav) - komponente se primerjajo z njim. */
  kopijaOd?: string | null;
};

export type Osnutek = {
  id: number | null;
  naziv: string;
  novaSifra: string;
  predloga: string;
  uvozId: number;
  koren: Vozel;
  posodobljen: string;
  avtor?: string | null;
};

let stevec = 0;
export const novUid = () => `v${Date.now().toString(36)}${(stevec++).toString(36)}`;

function izDrevesa(d: DrevoVozlisce): Vozel {
  return {
    uid: novUid(),
    sifra: d.sifra,
    risp: d.risp || null,
    naziv: d.naziv,
    klasifikat: d.klasifikat,
    vrsta: d.vrsta,
    kolicina: d.kolicina,
    otroci: d.otroci.map(izDrevesa),
    izvorSifra: d.sifra,
    izvorKolicina: d.kolicina,
  };
}

/** Poddrevo obstoječega identa (za zamenjavo / dodajanje) - izvor otrok je ta ident. */
export function vozelIzBaze(baza: Baza, sifra: string, kolicina: number, izvor: { sifra: string | null; kolicina: number | null }): Vozel {
  const d = razvijDrevo(baza, sifra, kolicina);
  const i = baza.identi.get(sifra);
  const v: Vozel = d
    ? izDrevesa(d)
    : { uid: novUid(), sifra, risp: i?.risp_sifra ?? null, naziv: i?.naziv ?? sifra, klasifikat: /^(\d{3})/.exec(sifra)?.[1] ?? null, vrsta: null, kolicina, otroci: [], izvorSifra: sifra, izvorKolicina: kolicina };
  if (!v.vrsta) v.vrsta = /^09[67]|^099/.test(sifra) ? "P" : /^1[01]\d/.test(sifra) ? "I" : "M";
  v.izvorSifra = izvor.sifra;
  v.izvorKolicina = izvor.kolicina;
  return v;
}

export function novOsnutek(baza: Baza, predloga: string, naziv: string, novaSifra: string): Osnutek {
  const d = razvijDrevo(baza, predloga);
  if (!d) throw new Error(`Predloga ${predloga} nima kosovnice.`);
  const koren = izDrevesa(d);
  koren.sifra = novaSifra.trim() || null;
  koren.risp = null;
  koren.naziv = naziv.trim() || `${d.naziv} (nov)`;
  koren.kolicina = 0;
  koren.vrsta = d.vrsta ?? "I";
  return { id: null, naziv: koren.naziv, novaSifra: novaSifra.trim(), predloga, uvozId: baza.uvozId, koren, posodobljen: new Date().toISOString() };
}

// ---------------------------------------------------------------------
// Pomožno za drevo
// ---------------------------------------------------------------------

export const aktivniOtroci = (v: Vozel) => v.otroci.filter((o) => !o.odstranjen);

export function obidi(v: Vozel, fn: (v: Vozel, starsi: Vozel[]) => void, starsi: Vozel[] = []) {
  fn(v, starsi);
  for (const o of v.otroci) obidi(o, fn, [...starsi, v]);
}

/** Nespremenljiva posodobitev enega vozla (po uid). */
export function posodobi(koren: Vozel, uid: string, fn: (v: Vozel) => Vozel): Vozel {
  if (koren.uid === uid) return fn(koren);
  let spremenjeno = false;
  const otroci = koren.otroci.map((o) => {
    const n = posodobi(o, uid, fn);
    if (n !== o) spremenjeno = true;
    return n;
  });
  return spremenjeno ? { ...koren, otroci } : koren;
}

/** Izbriše vozel (samo dodane - postavke iz predloge se označijo kot odstranjene). */
export function izbrisi(koren: Vozel, uid: string): Vozel {
  if (koren.otroci.some((o) => o.uid === uid)) return { ...koren, otroci: koren.otroci.filter((o) => o.uid !== uid) };
  let spremenjeno = false;
  const otroci = koren.otroci.map((o) => {
    const n = izbrisi(o, uid);
    if (n !== o) spremenjeno = true;
    return n;
  });
  return spremenjeno ? { ...koren, otroci } : koren;
}

/** Posodobi vse vozle, za katere velja pogoj. */
export function posodobiVse(koren: Vozel, pogoj: (v: Vozel) => boolean, fn: (v: Vozel) => Vozel): Vozel {
  const otroci = koren.otroci.map((o) => posodobiVse(o, pogoj, fn));
  const nov = otroci.some((o, i) => o !== koren.otroci[i]) ? { ...koren, otroci } : koren;
  return pogoj(nov) ? fn(nov) : nov;
}

// ---------------------------------------------------------------------
// Stanje sestavov: kaj je spremenjeno, kaj potrebuje nov ident
// ---------------------------------------------------------------------

export type StanjeVozla = {
  /** Sestav, ki ima drugačne komponente kot v ERP. */
  spremenjen: boolean;
  /** Potrebuje nov ident (nov dodan, spremenjen sestav z odločitvijo "nov", nov izdelek). */
  nov: boolean;
  /** Šifra, ki jo dobi starš (null = nov ident). */
  efektivna: string | null;
  /** Obstoječ sestav z enakimi komponentami (namesto novega identa). */
  enakObstojeci: string | null;
};

const podpis = (komp: { sifra: string | null; kolicina: number }[]) =>
  komp
    .map((k) => `${k.sifra ?? "?"}:${Math.round(k.kolicina * 1e6) / 1e6}`)
    .sort()
    .join("|");

/** Podpisi vseh kosovnic iz baze (za iskanje obstoječega enakega sestava). */
export function podpisiBaze(baza: Baza): Map<string, string> {
  const m = new Map<string, string>();
  for (const k of baza.kosovnice.values()) {
    const p = podpis(k.komponente);
    if (!m.has(p) || jeAktiven(baza.identi.get(k.sifra)?.status)) m.set(p, k.sifra);
  }
  return m;
}

export function izracunajStanja(baza: Baza, koren: Vozel, podpisi: Map<string, string>): Map<string, StanjeVozla> {
  const out = new Map<string, StanjeVozla>();
  function obisk(v: Vozel, jeKoren: boolean): StanjeVozla {
    const otroci = aktivniOtroci(v).map((o) => ({ o, s: obisk(o, false) }));
    for (const o of v.otroci.filter((x) => x.odstranjen)) obisk(o, false);
    const efektivni = otroci.map(({ o, s }) => ({ sifra: s.efektivna, kolicina: o.kolicina }));
    // Referenca: obstoječ ident, iz katerega je vozel (lastna šifra ali kopija); brez nje je vse dodano
    const ref = baza.kosovnice.get(v.sifra ?? v.kopijaOd ?? "");
    const spremenjen = jeKoren ? false : ref ? podpis(ref.komponente) !== podpis(efektivni) : efektivni.length > 0;
    const nov = jeKoren || v.sifra === null || (spremenjen && v.odlocitev !== "obstojeci");
    const enak = nov && !jeKoren && efektivni.length && efektivni.every((e) => e.sifra) ? (podpisi.get(podpis(efektivni)) ?? null) : null;
    const s: StanjeVozla = { spremenjen, nov, efektivna: nov ? null : v.sifra, enakObstojeci: enak !== v.sifra ? enak : null };
    out.set(v.uid, s);
    return s;
  }
  obisk(koren, true);
  return out;
}

// ---------------------------------------------------------------------
// Spremembe za ERP (po sestavih) in novi identi
// ---------------------------------------------------------------------

export type Akcija = "Dodaj" | "Odstrani" | "Zamenjaj" | "Količina";
export type Sprememba = {
  sestavUid: string;
  sestav: string;
  sestavOpis: string;
  akcija: Akcija;
  izSifra: string | null;
  izNaziv: string | null;
  izKolicina: number | null;
  vSifra: string | null;
  vNaziv: string | null;
  vKolicina: number | null;
  /** Vozel, na katerega se sprememba nanaša (za skok v drevo). */
  uid: string;
};

/** Oznaka novega identa v izvozih: NOV-1, NOV-2 ... (po vrstnem redu v drevesu). */
export function oznakeNovih(koren: Vozel, stanja: Map<string, StanjeVozla>): Map<string, string> {
  const m = new Map<string, string>();
  let n = 0;
  obidi(koren, (v, starsi) => {
    if (v.odstranjen || starsi.some((s) => s.odstranjen)) return;
    if (stanja.get(v.uid)?.nov) m.set(v.uid, v === koren && v.sifra ? v.sifra : `NOV-${++n}`);
  });
  return m;
}

export function izracunajSpremembe(baza: Baza, koren: Vozel, stanja: Map<string, StanjeVozla>, oznake: Map<string, string>): Sprememba[] {
  const out: Sprememba[] = [];
  const sifraV = (v: Vozel) => (stanja.get(v.uid)?.nov ? (oznake.get(v.uid) ?? "NOV") : v.sifra);
  obidi(koren, (v, starsi) => {
    if (v.odstranjen || starsi.some((s) => s.odstranjen)) return;
    const st = stanja.get(v.uid);
    const jeKoren = v === koren;
    // Spremembe se pišejo za sestave, ki so drugačni od izvora: nov izdelek, spremenjen sestav
    if (!jeKoren && !st?.spremenjen) return;
    const sestav = sifraV(v) ?? "NOV";
    const sestavOpis = jeKoren
      ? `Nov izdelek - kopija ${koren.izvorSifra ?? ""}`
      : st?.nov
        ? (v.sifra ?? v.kopijaOd) ? `Nov ident - kopija ${v.sifra ?? v.kopijaOd}` : "Nov ident - nov sestav"
        : `Obstoječi ${v.sifra} - vpliva na ${uporabaVIzdelkih(baza, v.sifra!).length} izdelkov`;
    for (const o of v.otroci) {
      const os = sifraV(o);
      const osnova = { sestavUid: v.uid, sestav, sestavOpis, uid: o.uid };
      if (o.odstranjen) {
        if (o.izvorSifra) out.push({ ...osnova, akcija: "Odstrani", izSifra: o.izvorSifra, izNaziv: baza.identi.get(o.izvorSifra)?.naziv ?? o.naziv, izKolicina: o.izvorKolicina, vSifra: null, vNaziv: null, vKolicina: null });
      } else if (!o.izvorSifra) {
        out.push({ ...osnova, akcija: "Dodaj", izSifra: null, izNaziv: null, izKolicina: null, vSifra: os, vNaziv: o.naziv, vKolicina: o.kolicina });
      } else if (os !== o.izvorSifra) {
        out.push({ ...osnova, akcija: "Zamenjaj", izSifra: o.izvorSifra, izNaziv: baza.identi.get(o.izvorSifra)?.naziv ?? null, izKolicina: o.izvorKolicina, vSifra: os, vNaziv: o.naziv, vKolicina: o.kolicina });
      } else if (Math.abs(o.kolicina - (o.izvorKolicina ?? 0)) > 1e-9) {
        out.push({ ...osnova, akcija: "Količina", izSifra: o.izvorSifra, izNaziv: o.naziv, izKolicina: o.izvorKolicina, vSifra: os, vNaziv: o.naziv, vKolicina: o.kolicina });
      }
    }
  });
  return out;
}

export type NovIdent = { uid: string; oznaka: string; naziv: string; klasifikat: string | null; vrsta: string | null; stars: string; kopijaOd: string | null; enakObstojeci: string | null; enakNaziv: string | null };

export function noviIdenti(baza: Baza, koren: Vozel, stanja: Map<string, StanjeVozla>, oznake: Map<string, string>): NovIdent[] {
  const poNazivu = new Map<string, string>();
  for (const i of baza.identi.values()) if (i.naziv) poNazivu.set(i.naziv.trim().toLowerCase(), i.sifra);
  const out: NovIdent[] = [];
  obidi(koren, (v, starsi) => {
    if (v.odstranjen || starsi.some((s) => s.odstranjen)) return;
    const st = stanja.get(v.uid);
    if (!st?.nov) return;
    const stars = starsi.at(-1);
    out.push({
      uid: v.uid,
      oznaka: oznake.get(v.uid) ?? "NOV",
      naziv: v.naziv,
      klasifikat: v.klasifikat,
      vrsta: v.vrsta,
      stars: stars ? (stanja.get(stars.uid)?.nov ? (oznake.get(stars.uid) ?? "NOV") : (stars.sifra ?? "")) : "",
      kopijaOd: v === koren ? koren.izvorSifra : (v.sifra ?? v.kopijaOd ?? null),
      enakObstojeci: st.enakObstojeci,
      enakNaziv: v.sifra !== null && v.naziv.trim().toLowerCase() === (baza.identi.get(v.sifra)?.naziv ?? "").trim().toLowerCase() ? v.sifra : (poNazivu.get(v.naziv.trim().toLowerCase()) ?? null),
    });
  });
  return out;
}

// ---------------------------------------------------------------------
// Kontrola osnutka (pravila iz Analize na novih in spremenjenih sestavih)
// ---------------------------------------------------------------------

export function kontrolaOsnutka(
  baza: Baza,
  koren: Vozel,
  stanja: Map<string, StanjeVozla>,
  oznake: Map<string, string>,
  sorodnePredloge: string[],
  pravilaRazvoja: PraviloRazvoja[] = [],
): Ugotovitev[] {
  const imaVDrevesu = new Set<string>();
  obidi(koren, (v) => {
    if (!aktivniOtroci(v).length) return;
    if (v.sifra) imaVDrevesu.add(v.sifra);
    const o = oznake.get(v.uid);
    if (o) imaVDrevesu.add(o);
  });
  const out: Ugotovitev[] = [];
  const oznaka = (v: Vozel) => (stanja.get(v.uid)?.nov ? (oznake.get(v.uid) ?? "NOV") : (v.sifra ?? "NOV"));
  // Nov izdelek ima kratico in družino predloge (za pravilo "Del za drug model", npr. OC-A v peči OC-B)
  let identi = baza.identi;
  const predIdent = koren.izvorSifra ? baza.identi.get(koren.izvorSifra) : undefined;
  if (predIdent && !baza.identi.has(oznaka(koren))) {
    identi = new Map(baza.identi);
    identi.set(oznaka(koren), { ...predIdent, sifra: oznaka(koren), naziv: koren.naziv });
  }
  const ctx = { identi, imaKosovnico: (s: string) => baza.kosovnice.has(s) || imaVDrevesu.has(s) };
  obidi(koren, (v, starsi) => {
    if (v.odstranjen || starsi.some((s) => s.odstranjen)) return;
    const st = stanja.get(v.uid);
    const aktivni = aktivniOtroci(v);
    if (v !== koren && !(st?.nov || st?.spremenjen)) return;
    const def: DefKosovnice = {
      sifra: oznaka(v),
      naziv: v.naziv,
      aktiven: true,
      komponente: aktivni.map((o) => ({ sifra: o.sifra ?? oznaka(o), naziv: o.naziv, klasifikat: o.klasifikat, vrsta: o.vrsta, kolicina: o.kolicina })),
    };
    // Komponenta = nov ident: ni v šifrantu, a to ni napaka
    const ugot = preveriKosovnico(def, ctx).filter((u) => PRAVILA[u.koda].privzeto && !(u.koda === "IDENT_NI" && u.komponenta?.startsWith("NOV")));
    out.push(...ugot.map((u) => ({ ...u, id: `${v.uid}|${u.id}` })));
    // Deli v paru (uvodnica + matica, motor + semering): ali je ob novem delu tudi njegov spremljevalec
    out.push(...preveriSpremljevalce(baza, pravilaSpremljevalcev(baza), def).map((u) => ({ ...u, id: `${v.uid}|${u.id}` })));
    // Pravila razvoja (»Popravi povsod«) veljajo tudi za nove kosovnice
    out.push(...preveriOsnutekPoPravilih(baza, pravilaRazvoja, { ...def, klasifikat: v.klasifikat, aktivna: true }, `${v.uid}|`));
    if (v === koren) {
      const sor = sorodnePredloge.map((s) => ({ sifra: s, komponente: baza.kosovnice.get(s)?.komponente ?? [] })).filter((s) => s.komponente.length);
      out.push(...preveriSorodne(def, sor).filter((u) => PRAVILA[u.koda].privzeto).map((u) => ({ ...u, id: `${v.uid}|${u.id}` })));
    }
  });
  // Nov ident brez spremembe naziva - verjetno pozabljen
  for (const n of noviIdenti(baza, koren, stanja, oznake)) {
    if (!n.naziv.trim())
      out.push({ id: `${n.uid}|naziv`, koda: "BREZ_SIFRE", resnost: "napaka", kosovnica: n.stars || n.oznaka, komponenta: n.oznaka, komponentaNaziv: "", opis: "Nov ident nima naziva.", pojasnilo: null });
  }
  return out.sort((a, b) => RESNOST[a.resnost].red - RESNOST[b.resnost].red);
}

// ---------------------------------------------------------------------
// Predlogi: podobni izdelki (predloga) in podobni identi (zamenjava)
// ---------------------------------------------------------------------

export function podobnePredloge(baza: Baza, naziv: string, n = 8): { sifra: string; naziv: string; podobnost: number; komponent: number }[] {
  const b = besede(naziv);
  if (!b.size) return [];
  const out: { sifra: string; naziv: string; podobnost: number; komponent: number }[] = [];
  for (const k of baza.kosovnice.values()) {
    const p = jaccard(b, besede(k.naziv));
    if (p > 0) out.push({ sifra: k.sifra, naziv: k.naziv, podobnost: p + (jeAktiven(baza.identi.get(k.sifra)?.status) ? 0.001 : 0), komponent: k.komponente.length });
  }
  return out.sort((a, b2) => b2.podobnost - a.podobnost).slice(0, n);
}

export type PredlogZamenjave = { sifra: string; naziv: string; status: string | null; podobnost: number; uporaba: number };

/** Identi iste vrste (isto steblo naziva, isti klasifikat) - kandidati za zamenjavo. */
export function predlogiZamenjave(baza: Baza, sifra: string | null, naziv: string, klasifikat: string | null, n = 12): PredlogZamenjave[] {
  const st = steblo(naziv);
  const b = besede(naziv);
  const out: PredlogZamenjave[] = [];
  for (const i of baza.identi.values()) {
    if (i.sifra === sifra || !i.naziv) continue;
    if (klasifikat && !i.sifra.startsWith(klasifikat)) continue;
    if (st && steblo(i.naziv) !== st) continue;
    const p = jaccard(b, besede(i.naziv));
    if (p < 0.2) continue;
    out.push({ sifra: i.sifra, naziv: i.naziv, status: i.status, podobnost: p + (jeAktiven(i.status) ? 0.05 : 0), uporaba: baza.starsi.get(i.sifra)?.size ?? 0 });
  }
  return out.sort((a, c) => c.podobnost - a.podobnost).slice(0, n);
}

/** Najdi in zamenjaj v nazivu: za vsak ident z besedilom predlaga ident z zamenjanim nazivom. */
export type ZadetekZamenjave = { sifra: string; naziv: string; pojavitev: number; ciljNaziv: string; cilj: string | null; ciljStatus: string | null };

const normNaziv = (t: string) => t.replace(/\s+/g, " ").trim().toLowerCase();

export function najdiZamenjave(baza: Baza, koren: Vozel, najdi: string, zamenjaj: string): ZadetekZamenjave[] {
  if (!najdi.trim()) return [];
  const poNazivu = new Map<string, { sifra: string; status: string | null }>();
  for (const i of baza.identi.values()) {
    if (!i.naziv) continue;
    const k = normNaziv(i.naziv);
    const prej = poNazivu.get(k);
    if (!prej || (!jeAktiven(prej.status) && jeAktiven(i.status))) poNazivu.set(k, { sifra: i.sifra, status: i.status });
  }
  const re = new RegExp(najdi.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  const zadetki = new Map<string, ZadetekZamenjave>();
  obidi(koren, (v, starsi) => {
    if (v === koren || v.odstranjen || starsi.some((s) => s.odstranjen) || !v.sifra) return;
    if (!re.test(v.naziv)) return;
    re.lastIndex = 0;
    const z = zadetki.get(v.sifra);
    if (z) {
      z.pojavitev++;
      return;
    }
    const ciljNaziv = v.naziv.replace(re, zamenjaj.trim());
    re.lastIndex = 0;
    const cilj = poNazivu.get(normNaziv(ciljNaziv));
    zadetki.set(v.sifra, { sifra: v.sifra, naziv: v.naziv, pojavitev: 1, ciljNaziv, cilj: cilj?.sifra ?? null, ciljStatus: cilj?.status ?? null });
  });
  return [...zadetki.values()].sort((a, b) => (a.cilj ? 0 : 1) - (b.cilj ? 0 : 1) || a.naziv.localeCompare(b.naziv, "sl"));
}

// ---------------------------------------------------------------------
// Excel: ista struktura kot izvoz Kosovnice.xlsx iz ERP + spremembe, novi identi, kontrola
// ---------------------------------------------------------------------

export const STOLPCI_IZVOZA = [
  "Izdelek",
  "Nivo",
  "Šifra",
  "Proiz.šifra",
  "Vrsta",
  "Oznaka dokumenta",
  "Naziv",
  "Pripadnost",
  "Klasifikat",
  "Količina",
  "Urejenost nabavnih parametrov",
  "Urejenost tehnične dokumentacije",
  "Kreiraj/Izdelaj DN",
  "Masa",
  "Površina",
  "Dimenzija A",
] as const;

const daNe = (b: boolean | null | undefined) => (b === true ? "DA" : b === false ? "NE" : "");

export function izvoziExcel(baza: Baza, o: Osnutek, stanja: Map<string, StanjeVozla>, oznake: Map<string, string>, spremembe: Sprememba[], novi: NovIdent[], kontrola: Ugotovitev[]) {
  const wb = XLSX.utils.book_new();
  const korenRisp = "NOV";
  const vrstice: (string | number)[][] = [[...STOLPCI_IZVOZA]];
  obidi(o.koren, (v, starsi) => {
    if (v.odstranjen || starsi.some((s) => s.odstranjen)) return;
    const st = stanja.get(v.uid);
    const i = v.sifra ? baza.identi.get(v.sifra) : undefined;
    const nov = !!st?.nov;
    vrstice.push([
      korenRisp,
      starsi.length + 1,
      nov ? "" : (v.risp ?? i?.risp_sifra ?? ""),
      nov ? (oznake.get(v.uid) ?? "NOV") : (v.sifra ?? ""),
      v.vrsta ?? "",
      nov ? "" : (i?.oznaka_dokumenta ?? ""),
      v.naziv,
      nov ? "" : (i?.pripadnost ?? ""),
      v.klasifikat ?? "",
      starsi.length === 0 ? 0 : v.kolicina,
      nov ? "" : daNe(i?.urejenost_nab_param),
      nov ? "" : daNe(i?.urejenost_teh_dok),
      "",
      nov ? "" : (i?.neto_teza ?? ""),
      "",
      "",
    ]);
  });
  const ws = XLSX.utils.aoa_to_sheet(vrstice);
  ws["!cols"] = [8, 5, 8, 16, 6, 14, 60, 18, 9, 9, 10, 10, 10, 8, 8, 10].map((w) => ({ wch: w }));
  ws["!autofilter"] = { ref: `A1:P${vrstice.length}` };
  XLSX.utils.book_append_sheet(wb, ws, "Kosovnica");

  const sp = [
    ["Sestav", "Opis sestava", "Akcija", "Iz šifre", "Iz naziva", "Iz količine", "V šifro", "V naziv", "V količino"],
    ...spremembe.map((s) => [s.sestav, s.sestavOpis, s.akcija, s.izSifra ?? "", s.izNaziv ?? "", s.izKolicina ?? "", s.vSifra ?? "", s.vNaziv ?? "", s.vKolicina ?? ""]),
  ];
  const ws2 = XLSX.utils.aoa_to_sheet(sp.length > 1 ? sp : [["Ni sprememb glede na predlogo."]]);
  ws2["!cols"] = [14, 40, 10, 16, 50, 10, 16, 50, 10].map((w) => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws2, "Spremembe za ERP");

  const ni = [
    ["Oznaka", "Naziv", "Klasifikat", "Vrsta", "V sestavu", "Kopija od", "Enak obstoječ sestav", "Ident z enakim nazivom"],
    ...novi.map((n) => [n.oznaka, n.naziv, n.klasifikat ?? "", n.vrsta ?? "", n.stars, n.kopijaOd ?? "", n.enakObstojeci ?? "", n.enakNaziv ?? ""]),
  ];
  const ws3 = XLSX.utils.aoa_to_sheet(ni);
  ws3["!cols"] = [14, 60, 9, 6, 14, 16, 18, 18].map((w) => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws3, "Novi identi");

  const ko = [
    ["Resnost", "Pravilo", "Sestav", "Komponenta", "Naziv komponente", "Opis", "Pojasnilo"],
    ...kontrola.map((u) => [RESNOST[u.resnost].naslov, PRAVILA[u.koda].naslov, u.kosovnica, u.komponenta ?? "", u.komponentaNaziv ?? "", u.opis, u.pojasnilo ?? ""]),
  ];
  const ws4 = XLSX.utils.aoa_to_sheet(ko.length > 1 ? ko : [["Kontrola ni našla napak."]]);
  ws4["!cols"] = [10, 28, 14, 16, 50, 50, 40].map((w) => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws4, "Kontrola");

  XLSX.writeFile(wb, `${asciiIme(`Kosovnica ${o.novaSifra || o.naziv}`)}.xlsx`);
}

/**
 * Uvoz urejene kosovnice iz Excela (prvi list, stolpci kot izvoz). Proiz.šifra "NOV-..." ali prazna = nov ident.
 * Izvor se poveže z ERP po šifri pod istim staršem; česar ni več, je odstranjeno.
 */
export async function uvoziExcel(baza: Baza, file: Pick<File, "arrayBuffer">, o: Osnutek, oznake: Map<string, string>): Promise<Osnutek> {
  // NOV-n iz izvoza tega osnutka -> isti vozel (izvorna šifra, kopija, odločitev)
  const stari = new Map<string, Vozel>();
  obidi(o.koren, (v) => {
    const oz = oznake.get(v.uid);
    if (oz) stari.set(oz.toUpperCase(), v);
  });
  const wb = XLSX.read(await file.arrayBuffer());
  const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: null });
  const txt = (v: unknown) => String(v ?? "").trim();
  const glava = rows.findIndex((r) => ["Nivo", "Proiz.šifra", "Naziv", "Količina"].every((g) => r.some((c) => txt(c) === g)));
  if (glava < 0) throw new Error("V prvem listu manjkajo stolpci Nivo, Proiz.šifra, Naziv, Količina.");
  const g = rows[glava].map(txt);
  const st = (r: unknown[], ime: string) => r[g.indexOf(ime)];
  const sklad: Vozel[] = [];
  let koren: Vozel | null = null;
  for (const [i, r] of rows.slice(glava + 1).entries()) {
    if (!r.some((c) => txt(c))) continue;
    const nivo = parseNum(st(r, "Nivo"));
    if (!nivo || nivo < 1 || nivo > sklad.length + 1) throw new Error(`Neveljaven nivo v vrstici ${glava + i + 2}.`);
    if (nivo === 1 && koren) break; // samo prvi izdelek
    const ps = txt(st(r, "Proiz.šifra"));
    const nov = !ps || /^NOV/i.test(ps);
    const star = nov && ps ? stari.get(ps.toUpperCase()) : undefined;
    const sifra = nov ? (star && star !== o.koren ? star.sifra : null) : ps;
    const v: Vozel = {
      uid: novUid(),
      sifra,
      risp: nov ? null : txt(st(r, "Šifra")) || (baza.identi.get(ps)?.risp_sifra ?? null),
      naziv: txt(st(r, "Naziv")) || (sifra ? (baza.identi.get(sifra)?.naziv ?? sifra) : ""),
      klasifikat: txt(st(r, "Klasifikat")) || (sifra ? (/^(\d{3})/.exec(sifra)?.[1] ?? null) : null),
      vrsta: txt(st(r, "Vrsta")) || null,
      kolicina: parseNum(st(r, "Količina")) ?? 0,
      otroci: [],
      izvorSifra: null,
      izvorKolicina: null,
      kopijaOd: star?.kopijaOd ?? null,
      odlocitev: star?.odlocitev,
    };
    if (nivo === 1) koren = v;
    else sklad[nivo - 2].otroci.push(v);
    sklad.length = nivo;
    sklad[nivo - 1] = v;
  }
  if (!koren) throw new Error("V datoteki ni kosovnice.");
  // Sestav v Excelu brez svojih vrstic (npr. dodan ročno) = cel sestav iz ERP
  function dopolni(v: Vozel) {
    for (const [i, o2] of v.otroci.entries()) {
      if (o2.sifra && !o2.otroci.length && baza.kosovnice.has(o2.sifra)) {
        v.otroci[i] = { ...vozelIzBaze(baza, o2.sifra, o2.kolicina, { sifra: null, kolicina: null }), uid: o2.uid, naziv: o2.naziv || baza.kosovnice.get(o2.sifra)!.naziv };
      } else dopolni(o2);
    }
  }
  dopolni(koren);
  // Poveži z izvorom: koren s predlogo, ostali sestavi s svojo kosovnico v ERP
  function uskladi(v: Vozel, ref: string | null) {
    const def = ref ? baza.kosovnice.get(ref) : undefined;
    const proste = [...(def?.komponente ?? [])];
    for (const o2 of v.otroci) {
      const idx = proste.findIndex((p) => p.sifra === o2.sifra);
      if (idx >= 0) {
        o2.izvorSifra = proste[idx].sifra;
        o2.izvorKolicina = proste[idx].kolicina;
        proste.splice(idx, 1);
      }
    }
    // Zamenjave: ostanek izvora iste vrste (steblo) z ostankom dodanih
    for (const p of [...proste]) {
      const kand = v.otroci.find((o2) => !o2.izvorSifra && steblo(o2.naziv) === steblo(p.naziv));
      if (kand) {
        kand.izvorSifra = p.sifra;
        kand.izvorKolicina = p.kolicina;
        proste.splice(proste.indexOf(p), 1);
      }
    }
    for (const p of proste) {
      const odstranjen = vozelIzBaze(baza, p.sifra, p.kolicina, { sifra: p.sifra, kolicina: p.kolicina });
      odstranjen.odstranjen = true;
      v.otroci.push(odstranjen);
    }
    for (const o2 of v.otroci) if (!o2.odstranjen && o2.otroci.length) uskladi(o2, o2.sifra ?? o2.kopijaOd ?? null);
  }
  const k = koren as Vozel;
  uskladi(k, o.predloga);
  k.izvorSifra = o.predloga;
  k.sifra = o.novaSifra.trim() || null;
  return { ...o, koren: k, naziv: k.naziv, posodobljen: new Date().toISOString() };
}

// ---------------------------------------------------------------------
// Shranjevanje osnutkov: baza (fp_kos_osnutki, migracija 048) + samodejno v brskalnik
// ---------------------------------------------------------------------

const LOKALNO = "fp-razvoj-osnutek";

export function shraniLokalno(o: Osnutek | null) {
  try {
    if (o) localStorage.setItem(LOKALNO, JSON.stringify(o));
    else localStorage.removeItem(LOKALNO);
  } catch {
    // poln localStorage - osnutek ostane samo v spominu
  }
}

export function preberiLokalno(): Osnutek | null {
  try {
    const t = localStorage.getItem(LOKALNO);
    return t ? (JSON.parse(t) as Osnutek) : null;
  } catch {
    return null;
  }
}

export type OsnutekVrstica = { id: number; naziv: string; nova_sifra: string | null; predloga: string; avtor: string | null; uredil: string | null; updated_at: string };

const MANJKA_TABELA = (m: string) => /schema cache|PGRST205|42P01|relation .*fp_kos_osnutki.* does not exist/i.test(m);
export const SPOROCILO_048 = "Shranjevanje osnutkov v bazo še ni pripravljeno - zaženi skripto 048_razvoj_kosovnice.sql v Supabase SQL Editorju. Do takrat se osnutek hrani samo v tem brskalniku.";

export async function naloziOsnutke(): Promise<{ vrstice: OsnutekVrstica[]; manjka: boolean }> {
  const { data, error } = await getSupabase().from("fp_kos_osnutki").select("id, naziv, nova_sifra, predloga, avtor, uredil, updated_at").eq("visible", true).order("updated_at", { ascending: false });
  if (error) {
    if (MANJKA_TABELA(error.message)) return { vrstice: [], manjka: true };
    throw new Error(error.message);
  }
  return { vrstice: (data ?? []) as OsnutekVrstica[], manjka: false };
}

export async function odpriOsnutek(id: number): Promise<Osnutek> {
  const { data, error } = await getSupabase().from("fp_kos_osnutki").select("id, vsebina, avtor").eq("id", id).single();
  if (error) throw new Error(error.message);
  return { ...(data.vsebina as Osnutek), id: data.id, avtor: data.avtor };
}

export async function shraniOsnutek(o: Osnutek): Promise<Osnutek> {
  const sb = getSupabase();
  const zapis = { naziv: o.koren.naziv || o.naziv, nova_sifra: o.novaSifra || null, predloga: o.predloga, uvoz_id: o.uvozId, vsebina: { ...o, id: null } };
  const { data, error } = o.id
    ? await sb.from("fp_kos_osnutki").update(zapis).eq("id", o.id).select("id").single()
    : await sb.from("fp_kos_osnutki").insert(zapis).select("id").single();
  if (error) throw new Error(MANJKA_TABELA(error.message) ? SPOROCILO_048 : error.message);
  return { ...o, id: data.id };
}

export async function odstraniOsnutek(id: number) {
  const { error } = await getSupabase().from("fp_kos_osnutki").update({ visible: false }).eq("id", id);
  if (error) throw new Error(error.message);
}

export const opisKolicine = (v: Vozel) => (v.izvorKolicina !== null && Math.abs(v.kolicina - v.izvorKolicina) > 1e-9 ? `${formatNum(v.izvorKolicina)} → ${formatNum(v.kolicina)}` : formatNum(v.kolicina));
