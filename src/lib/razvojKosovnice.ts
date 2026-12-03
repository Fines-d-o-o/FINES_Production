// RAZVOJ → Kosovnice: skupni podatki za Analizo in Generiranje kosovnic.
//
// Izvoz Kosovnice.xlsx je "razstreljen" (vsak izdelek do zadnjega kosa), a vsak sestav, ki ima komponente,
// je v izvozu tudi samostojna kosovnica (preverjeno: 2.404 staršev = 2.404 korenov, vsak starš ima povsod
// enake komponente). Zato beremo samo nivo 1-2 (enonivojske kosovnice, ~30 tisoč vrstic namesto 137 tisoč)
// in drevo razvijemo rekurzivno. Podatki se shranijo v brskalnik (IndexedDB) po številki aktivnega uvoza -
// drugo odprtje strani je takojšnje, nov uvoz kosovnic pomeni nov ključ.

import { fetchAll, getSupabase } from "./supabase";

export type IdentR = {
  sifra: string;
  risp_sifra: string | null;
  naziv: string | null;
  status: string | null;
  neaktiven: boolean | null;
  em: string | null;
  kratica: string | null;
  druzina: string | null;
  model: string | null;
  pripadnost: string | null;
  oznaka_dokumenta: string | null;
  urejenost_nab_param: boolean | null;
  urejenost_teh_dok: boolean | null;
  neto_teza: number | null;
};

/** Komponenta v enonivojski kosovnici. */
export type Postavka = {
  sifra: string;
  risp: string;
  naziv: string;
  klasifikat: string | null;
  vrsta: string | null;
  kolicina: number;
  /** Zaporedje v kosovnici starša (0, 1, 2 ...). */
  poz: number;
};

/** Kosovnica (koren v izvozu) = sestav z vsemi neposrednimi komponentami. */
export type Kosovnica = {
  sifra: string;
  risp: string;
  naziv: string;
  klasifikat: string | null;
  vrsta: string | null;
  komponente: Postavka[];
};

export type Baza = {
  uvozId: number;
  uvozCas: string;
  kosovnice: Map<string, Kosovnica>;
  identi: Map<string, IdentR>;
  /** Kje je ident uporabljen: ident -> šifre staršev (neposredno). */
  starsi: Map<string, Set<string>>;
};

// ---------------------------------------------------------------------
// Predpomnilnik v brskalniku (IndexedDB) - ena shramba, ključ = uvoz
// ---------------------------------------------------------------------

const DB = "fp-razvoj";
const SHRAMBA = "kosovnice";
type Zapis = { uvozId: number; uvozCas: string; vrstice: SurovaVrstica[] };
type SurovaVrstica = [izdelek: string, vrstica: number, nivo: number, risp: string, sifra: string, naziv: string, klasifikat: string | null, vrsta: string | null, kolicina: number];

function odpriDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(SHRAMBA);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function preberiPredpomnilnik(uvozId: number): Promise<Zapis | null> {
  const db = await odpriDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const req = db.transaction(SHRAMBA, "readonly").objectStore(SHRAMBA).get("zadnji");
    req.onsuccess = () => {
      const z = req.result as Zapis | undefined;
      resolve(z && z.uvozId === uvozId ? z : null);
    };
    req.onerror = () => resolve(null);
  });
}

async function zapisiPredpomnilnik(z: Zapis) {
  const db = await odpriDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(SHRAMBA, "readwrite");
    tx.objectStore(SHRAMBA).put(z, "zadnji");
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

// ---------------------------------------------------------------------
// Nalaganje
// ---------------------------------------------------------------------

const STOLPCI = "izdelek, vrstica, nivo, risp_sifra, sifra, naziv, klasifikat, vrsta, kolicina";
type VrsticaDb = { izdelek: string; vrstica: number; nivo: number; risp_sifra: string; sifra: string; naziv: string; klasifikat: string | null; vrsta: string | null; kolicina: number | string };

async function naloziVrstice(uvozId: number, napredek?: (n: number, vseh: number) => void): Promise<SurovaVrstica[]> {
  const sb = getSupabase();
  const { count, error } = await sb.from("spl_kosovnice").select("id", { count: "exact", head: true }).eq("uvoz_id", uvozId).lte("nivo", 2).eq("visible", true);
  if (error) throw new Error(error.message);
  const vseh = count ?? 0;
  const VEL = 1000;
  const strani = Math.ceil(vseh / VEL);
  const rezultat: SurovaVrstica[][] = new Array(strani);
  let nalozeno = 0;
  let naslednja = 0;
  // 6 zahtev hkrati - ~30 strani se naloži v nekaj sekundah
  async function delavec() {
    while (naslednja < strani) {
      const s = naslednja++;
      const { data, error: e } = await sb
        .from("spl_kosovnice")
        .select(STOLPCI)
        .eq("uvoz_id", uvozId)
        .lte("nivo", 2)
        .eq("visible", true)
        .order("izdelek")
        .order("vrstica")
        .range(s * VEL, s * VEL + VEL - 1);
      if (e) throw new Error(e.message);
      rezultat[s] = ((data ?? []) as VrsticaDb[]).map((r) => [r.izdelek, r.vrstica, r.nivo, r.risp_sifra, r.sifra, r.naziv, r.klasifikat, r.vrsta, Number(r.kolicina)]);
      nalozeno += rezultat[s].length;
      napredek?.(nalozeno, vseh);
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, strani) }, delavec));
  const vse = rezultat.flat();
  // Delno naloženo se ne sme shraniti v brskalnik (ostalo bi do naslednjega uvoza)
  if (vse.length !== vseh) throw new Error(`Kosovnice niso naložene v celoti (${vse.length} od ${vseh}) - osveži stran.`);
  return vse;
}

export async function naloziIdenteR(): Promise<IdentR[]> {
  return fetchAll<IdentR>((od, doV) =>
    getSupabase()
      .from("spl_identi")
      .select("sifra, risp_sifra, naziv, status, neaktiven, em, kratica, druzina, model, pripadnost, oznaka_dokumenta, urejenost_nab_param, urejenost_teh_dok, neto_teza")
      .eq("visible", true)
      .order("sifra")
      .range(od, doV),
  );
}

function sestavi(vrstice: SurovaVrstica[]): Pick<Baza, "kosovnice" | "starsi"> {
  const kosovnice = new Map<string, Kosovnica>();
  const poIzdelku = new Map<string, Kosovnica>();
  const urejene = [...vrstice].sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] < b[0] ? -1 : 1));
  for (const [izdelek, , nivo, risp, sifra, naziv, klasifikat, vrsta, kolicina] of urejene) {
    if (nivo === 1) {
      const k: Kosovnica = { sifra, risp, naziv, klasifikat, vrsta, komponente: [] };
      poIzdelku.set(izdelek, k);
      kosovnice.set(sifra, k);
    } else {
      const k = poIzdelku.get(izdelek);
      if (k) k.komponente.push({ sifra, risp, naziv, klasifikat, vrsta, kolicina, poz: k.komponente.length });
    }
  }
  const starsi = new Map<string, Set<string>>();
  for (const k of kosovnice.values())
    for (const p of k.komponente) {
      const s = starsi.get(p.sifra) ?? new Set<string>();
      s.add(k.sifra);
      starsi.set(p.sifra, s);
    }
  return { kosovnice, starsi };
}

/** Naloži kosovnice aktivnega uvoza (iz predpomnilnika, če je isti uvoz) in identi. */
export async function naloziBazo(napredek?: (opis: string) => void): Promise<Baza> {
  const sb = getSupabase();
  const { data: uvoz, error } = await sb.from("spl_kosovnice_uvozi").select("id, created_at").eq("aktiven", true).eq("visible", true).maybeSingle();
  if (error) throw new Error(`Kosovnice niso dosegljive: ${error.message}`);
  if (!uvoz) throw new Error("Kosovnice še niso uvožene - uvozi Kosovnice.xlsx na strani Podatki.");
  const identiP = naloziIdenteR();
  let z = await preberiPredpomnilnik(uvoz.id);
  if (!z) {
    napredek?.("Nalagam kosovnice iz baze ...");
    const vrstice = await naloziVrstice(uvoz.id, (n, vseh) => napredek?.(`Nalagam kosovnice ${n.toLocaleString("sl-SI")} / ${vseh.toLocaleString("sl-SI")} ...`));
    z = { uvozId: uvoz.id, uvozCas: uvoz.created_at, vrstice };
    void zapisiPredpomnilnik(z);
  }
  napredek?.("Nalagam idente ...");
  const identi = await identiP;
  return { uvozId: z.uvozId, uvozCas: z.uvozCas, ...sestavi(z.vrstice), identi: new Map(identi.map((i) => [i.sifra, i])) };
}

// ---------------------------------------------------------------------
// Pomožno: statusi, kode modelov, uporaba
// ---------------------------------------------------------------------

export const jeAktiven = (status: string | null | undefined) => /^AKTIVEN/i.test(status ?? "");
export const POLIZDELKI = new Set(["096", "097", "099"]);
/** Končni izdelki (100 izdelek, 110 unikat, 111 prototip). */
export const KONCNI = new Set(["100", "110", "111"]);

/**
 * Kode družin v nazivu: "OC-B-08HTB" -> OC:{B}; "HC,HV,HN-B,C-116" -> HC/HV/HN:{B,C}.
 * Vrne kratica -> množica družin.
 */
export function kodeModela(naziv: string | null | undefined): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const re = /(?:^|[^A-Za-z])((?:[A-Z]{2}[,/])*[A-Z]{2})-([A-D](?:,[A-D])*)(?=-|\b)/g;
  for (const m of (naziv ?? "").matchAll(re)) {
    for (const kr of m[1].split(/[,/]/)) {
      const s = out.get(kr) ?? new Set<string>();
      for (const d of m[2].split(",")) s.add(d);
      out.set(kr, s);
    }
  }
  return out;
}

/** Končni izdelki (100/110/111), v katerih je ident uporabljen (prek vseh sestavov). */
export function uporabaVIzdelkih(baza: Baza, sifra: string): string[] {
  const izdelki = new Set<string>();
  const videni = new Set<string>();
  const vrsta = [sifra];
  while (vrsta.length) {
    const s = vrsta.pop()!;
    if (videni.has(s)) continue;
    videni.add(s);
    const k = baza.kosovnice.get(s);
    if (k && KONCNI.has(k.klasifikat ?? "") && s !== sifra) izdelki.add(s);
    for (const st of baza.starsi.get(s) ?? []) vrsta.push(st);
  }
  return [...izdelki];
}

/** "Steblo" naziva - vrsta dela brez modela ("Plošča elektro 400V/3N - sestav OC-B" -> "plošča elektro"). */
export function steblo(naziv: string | null | undefined): string {
  const pred = (naziv ?? "").split(/\s+-\s+/)[0];
  return pred
    .toLowerCase()
    .split(/\s+/)
    .filter((b) => b && !/\d/.test(b))
    .slice(0, 2)
    .join(" ");
}

/** Besede naziva za iskanje podobnih (brez šumnikov, male črke). */
export function besede(naziv: string | null | undefined): Set<string> {
  return new Set(
    (naziv ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .split(/[\s,/()+]+/)
      .filter((b) => b.length > 0 && b !== "-"),
  );
}

export function jaccard<T>(a: Set<T>, b: Set<T>): number {
  if (!a.size && !b.size) return 0;
  let skupno = 0;
  for (const x of a) if (b.has(x)) skupno++;
  return skupno / (a.size + b.size - skupno);
}

// ---------------------------------------------------------------------
// Sorodne kosovnice (po sestavi): Jaccard neposrednih komponent
// ---------------------------------------------------------------------

export type Sorodna = { sifra: string; podobnost: number };

/**
 * Ali se kosovnici primerjata: samo isti klasifikat (peč 100 s pečjo 100, ne z osnovo 099 - tesnila osnove in cele
 * peči nista primerljiva). Unikat / prototip (110, 111) se primerja tudi s 100, iz katerih je izpeljan.
 */
export function primerljivKlasifikat(moj: string | null, drug: string | null): boolean {
  return (moj ?? "") === (drug ?? "") || ((moj === "110" || moj === "111") && drug === "100");
}

/** Za vsako kosovnico do 12 najbližjih z vsaj `prag` skupnih komponent (Jaccard po šifrah), istega klasifikata. */
export function izracunajSorodne(baza: Baza, prag = 0.6): Map<string, Sorodna[]> {
  const mnozice = new Map<string, Set<string>>();
  for (const k of baza.kosovnice.values()) mnozice.set(k.sifra, new Set(k.komponente.map((p) => p.sifra)));
  // obrnjen indeks: komponenta -> kosovnice
  const indeks = new Map<string, string[]>();
  for (const [s, m] of mnozice)
    for (const c of m) {
      const l = indeks.get(c);
      if (l) l.push(s);
      else indeks.set(c, [s]);
    }
  const out = new Map<string, Sorodna[]>();
  for (const [s, m] of mnozice) {
    if (m.size < 2) continue;
    const skupno = new Map<string, number>();
    for (const c of m) for (const d of indeks.get(c) ?? []) if (d !== s) skupno.set(d, (skupno.get(d) ?? 0) + 1);
    const kandidati: Sorodna[] = [];
    const klas = baza.kosovnice.get(s)?.klasifikat ?? null;
    for (const [d, n] of skupno) {
      if (!primerljivKlasifikat(klas, baza.kosovnice.get(d)?.klasifikat ?? null)) continue;
      const j = n / (m.size + (mnozice.get(d)?.size ?? 0) - n);
      if (j >= prag) kandidati.push({ sifra: d, podobnost: j });
    }
    kandidati.sort((a, b) => b.podobnost - a.podobnost);
    out.set(s, kandidati.slice(0, 12));
  }
  return out;
}

// ---------------------------------------------------------------------
// Drevo (rekurzivno iz enonivojskih kosovnic)
// ---------------------------------------------------------------------

export type DrevoVozlisce = {
  sifra: string;
  risp: string;
  naziv: string;
  klasifikat: string | null;
  vrsta: string | null;
  kolicina: number;
  otroci: DrevoVozlisce[];
  /** Ciklična referenca - razvoj ustavljen. */
  cikel?: boolean;
};

export function razvijDrevo(baza: Baza, sifra: string, kolicina = 1, pot: string[] = []): DrevoVozlisce | null {
  const k = baza.kosovnice.get(sifra);
  const ident = baza.identi.get(sifra);
  if (!k && !ident) return null;
  const cikel = pot.includes(sifra);
  return {
    sifra,
    risp: k?.risp ?? ident?.risp_sifra ?? "",
    naziv: k?.naziv ?? ident?.naziv ?? sifra,
    klasifikat: k?.klasifikat ?? /^(\d{3})/.exec(sifra)?.[1] ?? null,
    vrsta: k?.vrsta ?? null,
    kolicina,
    cikel: cikel || undefined,
    otroci:
      k && !cikel
        ? k.komponente.map(
            (p) =>
              razvijDrevo(baza, p.sifra, p.kolicina, [...pot, sifra]) ?? {
                sifra: p.sifra,
                risp: p.risp,
                naziv: p.naziv,
                klasifikat: p.klasifikat,
                vrsta: p.vrsta,
                kolicina: p.kolicina,
                otroci: [],
              },
          )
        : [],
  };
}

/** Vsi kosi (listi) z vsotami za en kos izdelka - za primerjavo "razvito do kosov". */
export function razvijDoKosov(baza: Baza, sifra: string): Map<string, number> {
  const out = new Map<string, number>();
  function obisk(s: string, f: number, pot: Set<string>) {
    const k = baza.kosovnice.get(s);
    if (!k || pot.has(s)) return;
    pot.add(s);
    for (const p of k.komponente) {
      if (baza.kosovnice.has(p.sifra)) obisk(p.sifra, f * p.kolicina, pot);
      else out.set(p.sifra, (out.get(p.sifra) ?? 0) + f * p.kolicina);
    }
    pot.delete(s);
  }
  obisk(sifra, 1, new Set());
  return out;
}

/** Za vsak ident: v koliko končnih izdelkih (100/110/111) je uporabljen. */
export function stejUporabo(baza: Baza): Map<string, number> {
  const out = new Map<string, number>();
  for (const k of baza.kosovnice.values()) {
    if (!KONCNI.has(k.klasifikat ?? "")) continue;
    const videni = new Set<string>();
    const sklad = [k.sifra];
    while (sklad.length) {
      const s = sklad.pop()!;
      for (const p of baza.kosovnice.get(s)?.komponente ?? []) {
        if (videni.has(p.sifra)) continue;
        videni.add(p.sifra);
        sklad.push(p.sifra);
      }
    }
    for (const s of videni) out.set(s, (out.get(s) ?? 0) + 1);
  }
  return out;
}
