// Podatki za kontrolo plana elektro: kosovnice nalogov in že izdane količine. Rezerve so nastavitev brskalnika.
import type { VrsticaKosovnice } from "./potrebeElektro";
import { fetchAll, getSupabase, kosi } from "./supabase";
import type { NalogIzracun } from "./zasedenost";

export type PodatkiPotreb = { kosovnice: Map<string, VrsticaKosovnice[]>; porabljeno: Map<string, number> };

async function aktivniUvoz(tabela: string): Promise<number | null> {
  const { data, error } = await getSupabase()
    .from(tabela)
    .select("id")
    .eq("aktiven", true)
    .eq("visible", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.id ?? null;
}

/** Prebere po delih (dolg seznam v filtru) vzporedno. */
const poDelih = async <T,>(seznam: string[], velikost: number, beri: (del: string[]) => Promise<T[]>) =>
  (await Promise.all(kosi(seznam, velikost).map(beri))).flat();

/** Kosovnice po identu naloga (spl_kosovnice.izdelek je šifra RISP, ident je v vrstici z nivojem 1). */
async function naloziKosovnice(identi: string[]): Promise<Map<string, VrsticaKosovnice[]>> {
  const sb = getSupabase();
  const uvoz = await aktivniUvoz("spl_kosovnice_uvozi");
  const out = new Map<string, VrsticaKosovnice[]>();
  if (uvoz === null) return out;
  const koreni = await poDelih(identi, 80, (del) =>
    fetchAll<{ izdelek: string; sifra: string; vrstica: number }>((od, doo) =>
      sb
        .from("spl_kosovnice")
        .select("izdelek, sifra, vrstica")
        .eq("uvoz_id", uvoz)
        .eq("nivo", 1)
        .eq("visible", true)
        .in("sifra", del)
        .order("vrstica")
        .range(od, doo),
    ),
  );
  const izdelekIdenta = new Map<string, string>();
  for (const k of koreni.sort((a, b) => a.vrstica - b.vrstica))
    if (!izdelekIdenta.has(k.sifra)) izdelekIdenta.set(k.sifra, k.izdelek);
  const vrstice = await poDelih([...new Set(izdelekIdenta.values())], 10, (del) =>
    fetchAll<VrsticaKosovnice>((od, doo) =>
      sb
        .from("spl_kosovnice")
        .select("vrstica, izdelek, nivo, sifra, kolicina")
        .eq("uvoz_id", uvoz)
        .eq("visible", true)
        .in("izdelek", del)
        .order("vrstica")
        .range(od, doo),
    ),
  );
  const poIzdelku = new Map<string, VrsticaKosovnice[]>();
  for (const v of vrstice) {
    const l = poIzdelku.get(v.izdelek) ?? [];
    l.push({ ...v, kolicina: Number(v.kolicina) });
    poIzdelku.set(v.izdelek, l);
  }
  for (const [ident, izdelek] of izdelekIdenta) {
    const l = poIzdelku.get(izdelek);
    if (l) out.set(ident, l);
  }
  return out;
}

async function naloziPorabljeno(nalogi: string[]): Promise<Map<string, number>> {
  const sb = getSupabase();
  const uvoz = await aktivniUvoz("fp_doi_izdaje_uvozi");
  const out = new Map<string, number>();
  if (uvoz === null) return out;
  const vrstice = await poDelih(nalogi, 80, (del) =>
    fetchAll<{ st_naloga: string; ident: string; porabljeno: number }>((od, doo) =>
      sb
        .from("fp_doi_izdaje")
        .select("st_naloga, ident, porabljeno")
        .eq("uvoz_id", uvoz)
        .eq("visible", true)
        .gt("porabljeno", 0)
        .in("st_naloga", del)
        .order("id")
        .range(od, doo),
    ),
  );
  for (const v of vrstice) {
    const k = `${v.st_naloga}|${v.ident}`;
    out.set(k, (out.get(k) ?? 0) + Number(v.porabljeno));
  }
  return out;
}

export async function naloziPodatkePotreb(nalogi: NalogIzracun[]): Promise<PodatkiPotreb> {
  const odprti = nalogi.filter((n) => n.preostala > 0);
  const [kosovnice, porabljeno] = await Promise.all([
    naloziKosovnice([...new Set(odprti.map((n) => n.koda_artikla))]),
    naloziPorabljeno(odprti.map((n) => n.st_naloga)),
  ]);
  return { kosovnice, porabljeno };
}

const NASTAVITVE = "fp-kontrola-elektro";
/** Rezerva v delovnih dneh: plošča pred začetkom montaže in ožičenje pred začetkom plošče. */
export type NastavitvePotreb = { montaza: number; elektro: number; samoPlan: boolean };
const PRIVZETO: NastavitvePotreb = { montaza: 5, elektro: 1, samoPlan: false };

export function preberiNastavitvePotreb(): NastavitvePotreb {
  try {
    return { ...PRIVZETO, ...JSON.parse(localStorage.getItem(NASTAVITVE) ?? "{}") };
  } catch {
    return PRIVZETO;
  }
}

export function shraniNastavitvePotreb(n: NastavitvePotreb) {
  try {
    localStorage.setItem(NASTAVITVE, JSON.stringify(n));
  } catch {
    // brskalnik ne dovoli shranjevanja - velja do osvežitve
  }
}
