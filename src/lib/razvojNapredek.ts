// RAZVOJ → Analiza kosovnic: napredek popravkov. Analiza se računa v brskalniku, zato stran ob vsakem odprtju
// (ko so vsi podatki naloženi) zapiše posnetek dneva v fp_kos_napredek (migracija 051) - zadnji zapis dneva velja.
// Posnetek je vedno s PRIVZETIMI filtri (aktivne, privzeta pravila, odprte), ne glede na filtre na strani.

import { getSupabase } from "./supabase";
import { PRAVILA, type KodaPravila, type Skupina, type Ugotovitev } from "./razvojAnaliza";

export type Metrika = {
  kosovnic: number;
  kos_napake: number;
  ugotovitev: number;
  napake: number;
  opozorila: number;
  namigi: number;
  ni_napaka: number;
  aktivnih: number;
  po_skupinah: Partial<Record<Skupina, { ugotovitev: number; kosovnic: number }>>;
  po_pravilih: Partial<Record<KodaPravila, number>>;
  /** sifra -> [napake, opozorila, namigi] */
  kosovnice: Record<string, [number, number, number]>;
  uvoz_id: number;
  uvoz_cas: string;
  verzija: string;
};

/** Vrstica zgodovine brez seznama kosovnic (ta se naloži samo za primerjavo dveh dni). */
export type Posnetek = Omit<Metrika, "kosovnice" | "uvoz_id" | "uvoz_cas" | "verzija"> & {
  id: number;
  datum: string;
  uvoz_id: number | null;
  uvoz_cas: string | null;
  verzija: string | null;
  updated_at: string;
};

const STOLPCI = "id, datum, kosovnic, kos_napake, ugotovitev, napake, opozorila, namigi, ni_napaka, aktivnih, po_skupinah, po_pravilih, uvoz_id, uvoz_cas, verzija, updated_at";

export function izracunajMetriko(
  ugotovitve: Ugotovitev[],
  niNapaka: number,
  aktivnih: number,
  uvoz: { uvozId: number; uvozCas: string },
  verzija: string,
): Metrika {
  const m: Metrika = {
    kosovnic: 0,
    kos_napake: 0,
    ugotovitev: ugotovitve.length,
    napake: 0,
    opozorila: 0,
    namigi: 0,
    ni_napaka: niNapaka,
    aktivnih,
    po_skupinah: {},
    po_pravilih: {},
    kosovnice: {},
    uvoz_id: uvoz.uvozId,
    uvoz_cas: uvoz.uvozCas,
    verzija,
  };
  const kosSkupine = new Map<Skupina, Set<string>>();
  for (const u of ugotovitve) {
    const k = (m.kosovnice[u.kosovnica] ??= [0, 0, 0]);
    const i = u.resnost === "napaka" ? 0 : u.resnost === "opozorilo" ? 1 : 2;
    k[i]++;
    if (i === 0) m.napake++;
    else if (i === 1) m.opozorila++;
    else m.namigi++;
    const s = PRAVILA[u.koda].skupina;
    const ps = (m.po_skupinah[s] ??= { ugotovitev: 0, kosovnic: 0 });
    ps.ugotovitev++;
    if (!kosSkupine.has(s)) kosSkupine.set(s, new Set());
    kosSkupine.get(s)!.add(u.kosovnica);
    m.po_pravilih[u.koda] = (m.po_pravilih[u.koda] ?? 0) + 1;
  }
  for (const [s, set] of kosSkupine) m.po_skupinah[s]!.kosovnic = set.size;
  const vse = Object.values(m.kosovnice);
  m.kosovnic = vse.length;
  m.kos_napake = vse.filter((k) => k[0] > 0).length;
  return m;
}

/** Ali se posnetek razlikuje od že shranjenega (brez seznama kosovnic - ta sledi iz števil in uvoza). */
export function enakaMetrika(m: Metrika, p: Posnetek | undefined): boolean {
  if (!p) return false;
  const kljuci = ["kosovnic", "kos_napake", "ugotovitev", "napake", "opozorila", "namigi", "ni_napaka", "aktivnih", "uvoz_id", "verzija"] as const;
  // jsonb iz baze ima ključe v drugem vrstnem redu - primerjaj urejeno
  const urejeno = (o: Record<string, unknown>) => JSON.stringify(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  return kljuci.every((k) => String(m[k] ?? "") === String(p[k] ?? "")) && urejeno(m.po_pravilih) === urejeno(p.po_pravilih ?? {});
}

export async function naloziZgodovino(): Promise<Posnetek[]> {
  const { data, error } = await getSupabase().from("fp_kos_napredek").select(STOLPCI).eq("visible", true).order("datum");
  if (error) throw new Error(error.message);
  return (data ?? []) as Posnetek[];
}

export async function naloziKosovniceDne(id: number): Promise<Metrika["kosovnice"]> {
  const { data, error } = await getSupabase().from("fp_kos_napredek").select("kosovnice").eq("id", id).single();
  if (error) throw new Error(error.message);
  return (data?.kosovnice ?? {}) as Metrika["kosovnice"];
}

/** null = ni zapisano, ker je današnji posnetek že z novejšega uvoza (star zavihek ga ne prepiše). */
export async function zapisiPosnetek(m: Metrika): Promise<Posnetek | null> {
  const { data, error } = await getSupabase().rpc("fp_kos_napredek_zapisi", { p: m });
  if (error) throw new Error(error.message);
  if (!data || (data as Posnetek).id === null) return null;
  const { kosovnice: _k, ...ostalo } = data as Metrika & Posnetek;
  void _k;
  return ostalo as Posnetek;
}
