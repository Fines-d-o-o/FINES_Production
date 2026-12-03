// RAZVOJ → Analiza kosovnic → Plan popravkov: kosovnice z ugotovitvami, ki so v nalogih na delovnem planu
// (proizvodnja, montaža, elektro montaža, testiranje). Rok popravka = najzgodnejši začetek naloga na planu
// v katerem koli oddelku (nalogi, ki še niso na planu: rok izdelave). Razvoj tako ve, kaj mora urediti do kdaj.

import type { IsoDate } from "./dates";
import { getSupabase } from "./supabase";
import { krovniKljuc, naloziPostavitve } from "./plan";
import { naloziZadnjiUvoz } from "./zasedenost";
import type { Baza } from "./razvojKosovnice";
import type { Ugotovitev } from "./razvojAnaliza";

export type NalogPlana = {
  st: string;
  krovni: string;
  artikel: string;
  naziv: string | null;
  preostalo: number;
  rokIzdelave: IsoDate | null;
  /** Najzgodnejši začetek na delovnem planu (null = ni na planu). */
  zacetek: IsoDate | null;
  oddelek: string | null;
  narocnik: string | null;
};

/** Rok, do katerega mora biti kosovnica naloga urejena. */
export const rokNaloga = (n: NalogPlana) => n.zacetek ?? n.rokIzdelave;

export async function naloziNalogePlana(): Promise<{ nalogi: NalogPlana[]; uvoz: string | null }> {
  const [{ uvoz, nalogi }, postavitve, oddelki] = await Promise.all([
    naloziZadnjiUvoz(),
    naloziPostavitve(),
    getSupabase().from("fp_oddelki").select("id, naziv").eq("visible", true),
  ]);
  if (oddelki.error) throw oddelki.error;
  const imeOddelka = new Map((oddelki.data ?? []).map((o) => [o.id as number, o.naziv as string]));
  const poKrovnem = new Map<string, string[]>();
  for (const n of nalogi) poKrovnem.set(krovniKljuc(n), [...(poKrovnem.get(krovniKljuc(n)) ?? []), n.st_naloga]);
  // nalog -> najzgodnejša postavitev na planu
  const naPlanu = new Map<string, { datum: IsoDate; oddelek: string }>();
  for (const p of postavitve) {
    if (p.prosta) continue;
    for (const st of p.nalogi ?? poKrovnem.get(p.krovni_dn) ?? []) {
      const e = naPlanu.get(st);
      if (!e || p.datum_zacetka < e.datum) naPlanu.set(st, { datum: p.datum_zacetka, oddelek: imeOddelka.get(p.oddelek_id) ?? "" });
    }
  }
  return {
    uvoz: uvoz?.created_at ?? null,
    nalogi: nalogi
      .filter((n) => n.razpisana_kolicina - n.izdelana_kolicina > 0 && n.koda_artikla)
      .map((n) => ({
        st: n.st_naloga,
        krovni: krovniKljuc(n),
        artikel: n.koda_artikla,
        naziv: n.naziv_artikla,
        preostalo: n.razpisana_kolicina - n.izdelana_kolicina,
        rokIzdelave: n.rok_izdelave,
        zacetek: naPlanu.get(n.st_naloga)?.datum ?? null,
        oddelek: naPlanu.get(n.st_naloga)?.oddelek ?? null,
        narocnik: n.narocnik,
      })),
  };
}

export type PostavkaPopravka = {
  /** Kosovnica (izdelek ali sestav v njem), ki ima ugotovitve. */
  kosovnica: string;
  ugotovitve: Ugotovitev[];
  /** Nalogi, v katerih je kosovnica (neposredno ali kot sestav). */
  nalogi: NalogPlana[];
  /** Najzgodnejši rok med nalogi in nalog, ki ga določa. */
  rok: IsoDate | null;
  prvi: NalogPlana;
  naPlanu: boolean;
};

/** Vsi sestavi (s kosovnico) pod izdelkom, vključno z njim. */
function obsegIzdelka(baza: Baza, sifra: string, out = new Set<string>()): Set<string> {
  if (out.has(sifra) || !baza.kosovnice.has(sifra)) return out;
  out.add(sifra);
  for (const p of baza.kosovnice.get(sifra)!.komponente) obsegIzdelka(baza, p.sifra, out);
  return out;
}

/** Seznam popravkov: ena vrstica na kosovnico z ugotovitvami, razvrščeno po roku. */
export function planPopravkov(baza: Baza, nalogi: NalogPlana[], poKosovnici: Map<string, Ugotovitev[]>, zSestavi: boolean): PostavkaPopravka[] {
  const m = new Map<string, NalogPlana[]>();
  const obsegi = new Map<string, Set<string>>();
  for (const n of nalogi) {
    let o = obsegi.get(n.artikel);
    if (!o) obsegi.set(n.artikel, (o = zSestavi ? obsegIzdelka(baza, n.artikel) : new Set(baza.kosovnice.has(n.artikel) ? [n.artikel] : [])));
    for (const s of o) if (poKosovnici.has(s)) m.set(s, [...(m.get(s) ?? []), n]);
  }
  const out: PostavkaPopravka[] = [];
  for (const [kosovnica, nl] of m) {
    const urejeni = [...nl].sort((a, b) => (rokNaloga(a) ?? "9999").localeCompare(rokNaloga(b) ?? "9999"));
    out.push({ kosovnica, ugotovitve: poKosovnici.get(kosovnica)!, nalogi: urejeni, rok: rokNaloga(urejeni[0]), prvi: urejeni[0], naPlanu: nl.some((n) => n.zacetek) });
  }
  return out.sort((a, b) => (a.rok ?? "9999").localeCompare(b.rok ?? "9999") || b.ugotovitve.length - a.ugotovitve.length);
}
