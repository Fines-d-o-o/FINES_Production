// RAZVOJ → Analiza kosovnic: "Popravi povsod" in pravila razvoja.
//
// Ugotovitev v eni kosovnici (npr. 100-601.1012 Refresh ima 1 o-ring, vse Refresh 2) je redko edina - enaka napaka je
// pogosto v vseh kosovnicah iste vrste. Razvoj določi pravilo (komponenta + pričakovano stanje + obseg kosovnic),
// aplikacija pokaže VSE kosovnice v obsegu (ustreza / popraviti), izvozi seznam popravkov za ERP in pravilo shrani.
// Shranjeno pravilo se preverja ob vsakem uvozu (tudi nove kosovnice in osnutki v Generiranju), dokler ga ne izklopiš.
//
// Obseg: klasifikat (110/111 tudi pri 100), vse izbrane oznake v nazivu (REFRESH, WT ...), osnovna šifra (100-601),
// samo aktivne. Tabela fp_kos_pravila (migracija 050); izklop = visible false.

import { getSupabase } from "./supabase";
import { jeAktiven, primerljivKlasifikat, steblo, type Baza } from "./razvojKosovnice";
import { PRAVILA, oznake, type KodaPravila, type Ugotovitev } from "./razvojAnaliza";
import { formatNum } from "./stevila";

export type TipPravila = "kolicina" | "ne_sme";

export type ObsegPravila = {
  komponenta: string;
  tip: TipPravila;
  /** Pričakovana količina (tip kolicina). */
  kolicina: number | null;
  /** Kosovnica brez komponente je tudi napaka (mora jo imeti). Pri "ne_sme" se ne uporablja. */
  obvezna: boolean;
  /** Klasifikat kosovnic (null = vsi). */
  klasifikat: string | null;
  /** Vse oznake morajo biti v nazivu kosovnice (velike črke). */
  oznake: string[];
  /** Osnovna šifra (npr. 100-601) - samo njene različice. */
  osnova: string | null;
  samo_aktivne: boolean;
  /** Pri "ne_sme": s čim jo zamenjati (neobvezno, samo za seznam popravkov). */
  zamenjava: string | null;
};

export type PraviloRazvoja = ObsegPravila & {
  id: number;
  komponenta_naziv: string | null;
  opomba: string;
  /** Kosovnica, iz katere je pravilo nastalo. */
  vir: string | null;
  avtor: string | null;
  created_at: string;
};

export type StanjeKosovnice = "ustreza" | "popraviti" | "drugje";

export type KosovnicaVObsegu = {
  sifra: string;
  naziv: string;
  klasifikat: string | null;
  aktivna: boolean;
  /** Količina komponente neposredno v kosovnici (null = je ni). */
  zdaj: number | null;
  /** Nova količina (null = odstrani). */
  novo: number | null;
  stanje: StanjeKosovnice;
  /** Pojasnilo pri "drugje" (del iste vrste, v podsestavu). */
  opomba: string | null;
};

const STOLPCI = "id, komponenta, komponenta_naziv, tip, kolicina, obvezna, klasifikat, oznake, osnova, samo_aktivne, zamenjava, opomba, vir, avtor, created_at";

export async function naloziPravila(): Promise<PraviloRazvoja[]> {
  const { data, error } = await getSupabase().from("fp_kos_pravila").select(STOLPCI).eq("visible", true).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as PraviloRazvoja[]).map((p) => ({ ...p, kolicina: p.kolicina === null ? null : Number(p.kolicina), oznake: p.oznake ?? [] }));
}

export async function shraniPravilo(p: ObsegPravila & { komponenta_naziv: string | null; opomba: string; vir: string | null }): Promise<void> {
  const { error } = await getSupabase()
    .from("fp_kos_pravila")
    .insert({ ...p, kolicina: p.tip === "kolicina" ? p.kolicina : null, obvezna: p.tip === "kolicina" && p.obvezna, opomba: p.opomba.trim(), zamenjava: p.zamenjava?.trim() || null });
  if (error) throw new Error(error.message);
}

export async function izklopiPravilo(id: number): Promise<void> {
  const { error } = await getSupabase().from("fp_kos_pravila").update({ visible: false }).eq("id", id);
  if (error) throw new Error(error.message);
}

export const osnovnaSifra = (sifra: string) => sifra.split(".")[0];

const aktivna = (baza: Baza, sifra: string) => {
  const i = baza.identi.get(sifra);
  return !i || (jeAktiven(i.status) && !i.neaktiven);
};

/** Ali je šifra kjer koli pod sestavom (komponenta je lahko v podsestavu). */
function vDrevesu(baza: Baza, koren: string, iskana: string, videni = new Set<string>()): boolean {
  if (videni.has(koren)) return false;
  videni.add(koren);
  for (const p of baza.kosovnice.get(koren)?.komponente ?? []) {
    if (p.sifra === iskana) return true;
    if (baza.kosovnice.has(p.sifra) && vDrevesu(baza, p.sifra, iskana, videni)) return true;
  }
  return false;
}

type DefZaPravilo = { sifra: string; naziv: string; klasifikat: string | null; aktivna: boolean; komponente: { sifra: string; naziv: string; kolicina: number }[] };

/** Ali je kosovnica v obsegu pravila (brez pogleda na komponente). */
export function vObsegu(p: ObsegPravila, k: { sifra: string; naziv: string; klasifikat: string | null; aktivna: boolean }): boolean {
  if (k.sifra === p.komponenta) return false;
  if (p.klasifikat && !primerljivKlasifikat(k.klasifikat, p.klasifikat)) return false;
  if (p.osnova && osnovnaSifra(k.sifra) !== p.osnova) return false;
  if (p.samo_aktivne && !k.aktivna) return false;
  if (p.oznake.length) {
    const oz = oznake(k.naziv);
    if (!p.oznake.every((o) => oz.has(o))) return false;
  }
  return true;
}

/** Stanje ene kosovnice glede na pravilo (null = ni v obsegu ali komponente nima in je ne potrebuje). */
export function preveriPoPravilu(baza: Baza, p: ObsegPravila & { komponenta_naziv?: string | null }, k: DefZaPravilo): KosovnicaVObsegu | null {
  if (!vObsegu(p, k)) return null;
  const vrstice = k.komponente.filter((c) => c.sifra === p.komponenta);
  const zdaj = vrstice.length ? vrstice.reduce((v, c) => v + c.kolicina, 0) : null;
  const osnova = { sifra: k.sifra, naziv: k.naziv, klasifikat: k.klasifikat, aktivna: k.aktivna, zdaj, opomba: null };
  if (p.tip === "ne_sme") return zdaj === null ? null : { ...osnova, novo: null, stanje: "popraviti" };
  const x = p.kolicina ?? 0;
  if (zdaj !== null) return Math.abs(zdaj - x) < 1e-9 ? { ...osnova, novo: x, stanje: "ustreza" } : { ...osnova, novo: x, stanje: "popraviti" };
  if (!p.obvezna) return null;
  // Komponente ni: morda je v podsestavu ali je namesto nje del iste vrste
  const st = steblo(p.komponenta_naziv ?? baza.identi.get(p.komponenta)?.naziv ?? "");
  const nadomestek = st ? k.komponente.find((c) => steblo(c.naziv) === st) : undefined;
  if (nadomestek) return { ...osnova, novo: x, stanje: "drugje", opomba: `Ima del iste vrste: ${nadomestek.sifra} ${nadomestek.naziv} (${formatNum(nadomestek.kolicina)})` };
  if (baza.kosovnice.has(k.sifra) && vDrevesu(baza, k.sifra, p.komponenta)) return { ...osnova, novo: x, stanje: "drugje", opomba: "Komponenta je v podsestavu" };
  return { ...osnova, novo: x, stanje: "popraviti" };
}

/** Vse kosovnice v obsegu pravila, s stanjem (za predogled in seznam popravkov). */
export function kosovniceVObsegu(baza: Baza, p: ObsegPravila & { komponenta_naziv?: string | null }): KosovnicaVObsegu[] {
  const out: KosovnicaVObsegu[] = [];
  for (const k of baza.kosovnice.values()) {
    const r = preveriPoPravilu(baza, p, { sifra: k.sifra, naziv: k.naziv, klasifikat: k.klasifikat, aktivna: aktivna(baza, k.sifra), komponente: k.komponente });
    if (r) out.push(r);
  }
  return out;
}

export const opisPravila = (p: ObsegPravila) =>
  [
    p.tip === "kolicina" ? `${p.komponenta} mora biti ${formatNum(p.kolicina ?? 0)}×${p.obvezna ? "" : " (kjer je)"}` : `${p.komponenta} ne sme biti${p.zamenjava ? ` (zamenjaj z ${p.zamenjava})` : ""}`,
    p.klasifikat ? `klasifikat ${p.klasifikat}` : "vsi klasifikati",
    p.osnova ? `osnova ${p.osnova}` : null,
    p.oznake.length ? `naziv z »${p.oznake.join("« in »")}«` : null,
    p.samo_aktivne ? "aktivne" : null,
  ]
    .filter(Boolean)
    .join(" · ");

/** Ugotovitev za kosovnico, ki krši pravilo. */
function ugotovitev(p: PraviloRazvoja, r: KosovnicaVObsegu, predpona = ""): Ugotovitev {
  return {
    id: `${predpona}${r.sifra}|RAZVOJ_PRAVILO|${p.id}`,
    koda: "RAZVOJ_PRAVILO",
    resnost: PRAVILA.RAZVOJ_PRAVILO.resnost,
    kosovnica: r.sifra,
    komponenta: p.komponenta,
    komponentaNaziv: p.komponenta_naziv,
    opis:
      p.tip === "ne_sme"
        ? `Komponenta ne sme biti v tej kosovnici (${formatNum(r.zdaj ?? 0)}×)${p.zamenjava ? ` - zamenjaj z ${p.zamenjava}` : ""}.`
        : r.zdaj === null
          ? `Komponente ni, mora biti ${formatNum(p.kolicina ?? 0)}×.`
          : `Količina ${formatNum(r.zdaj)}, mora biti ${formatNum(p.kolicina ?? 0)}.`,
    pojasnilo: `Pravilo razvoja: ${opisPravila(p)}. ${p.opomba}${p.avtor ? ` (${p.avtor})` : ""}`,
    pravilo: p.id,
  };
}

/** Kode, ki jih pravilo razvoja nadomesti (o isti komponenti v kosovnici v obsegu odloča pravilo, ne analiza). */
const NADOMESTI_KOLICINA = new Set<KodaPravila>(["SOR_MANJKA", "SOR_KOLICINA", "SOR_OZNAKA", "SPREM_MANJKA", "SPREM_KOLICINA", "PORABA_VEC", "PORABA_MANJ", "PORABA_PREVERI", "PORABA_NAMIG"]);
const NADOMESTI_NE_SME = new Set<KodaPravila>(["DRUZINA", "STATUS_NEAKTIVEN", "STATUS_NEPOTRJEN"]);

/**
 * Ugotovitve vseh pravil + ugotovitve analize, ki jih pravila nadomestijo (ista kosovnica in komponenta v obsegu
 * pravila - tudi kadar kosovnica pravilu ustreza: o tej količini je razvoj že odločil).
 */
export function uporabiPravila(baza: Baza, pravila: PraviloRazvoja[], ugotovitve: Ugotovitev[]): Ugotovitev[] {
  if (!pravila.length) return ugotovitve;
  const nadomescene = new Map<string, Set<KodaPravila>>();
  const out: Ugotovitev[] = [];
  for (const p of pravila) {
    const kode = p.tip === "kolicina" ? NADOMESTI_KOLICINA : NADOMESTI_NE_SME;
    for (const r of kosovniceVObsegu(baza, p)) {
      const kljuc = `${r.sifra}|${p.komponenta}`;
      // "Preveri" (del iste vrste, v podsestavu): pravilo ne odloči - ugotovitve analize ostanejo
      if (r.stanje !== "drugje") nadomescene.set(kljuc, new Set([...(nadomescene.get(kljuc) ?? []), ...kode]));
      if (r.stanje === "popraviti") out.push(ugotovitev(p, r));
    }
  }
  return [...ugotovitve.filter((u) => !(u.komponenta && nadomescene.get(`${u.kosovnica}|${u.komponenta}`)?.has(u.koda))), ...out];
}

/** Osnutek v Generiranju: kršitve pravil razvoja. */
export function preveriOsnutekPoPravilih(baza: Baza, pravila: PraviloRazvoja[], def: DefZaPravilo, predpona: string): Ugotovitev[] {
  const out: Ugotovitev[] = [];
  for (const p of pravila) {
    const r = preveriPoPravilu(baza, p, def);
    if (r?.stanje === "popraviti") out.push(ugotovitev(p, r, predpona));
  }
  return out;
}
