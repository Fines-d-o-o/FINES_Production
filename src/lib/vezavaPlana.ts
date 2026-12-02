// Vezava elektro iz shranjenega plana montaže: branje izjem, plan montaže (isti izračun kot na Delovnem planu),
// razdelitev nalogov na vezavo in delo na zalogo.
import type { IsoDate } from "./dates";
import type { Normativ, OddelekKoda } from "./normativi";
import { jeDelovniDan, zdruziKrovne, type Celica, type Postavitev, type ZaposleniDan } from "./plan";
import { naloziNalogeKrovnih, type NalogKrovnega } from "./porocanoDelo";
import { izracunajPlanOddelka } from "./produktivnostPlana";
import { getSupabase } from "./supabase";
import { izracunajVezavo, vrstaElektro, type NalogVezave, type VezavaPostavitve, type VrstaElektro } from "./vezava";
import type { NalogIzracun, ZasOddelek } from "./zasedenost";

const ODDELEK_MONTAZE: OddelekKoda = "M";

export type PodatkiVezave = {
  izjeme: Map<string, VrstaElektro>;
  /** Tabela izjem obstaja (migracija 047). */
  imaTabelo: boolean;
  /** Nalogi krovnih iz vseh uvozov (zaključeni nalogi niso več v zadnjem uvozu). */
  zgodovina: NalogKrovnega[];
};

/** Izjeme po šifrah in zgodovina nalogov krovnih s plana montaže. */
export async function naloziPodatkeVezave(
  oddelki: ZasOddelek[],
  postavitve: Postavitev[],
  zgodovina?: NalogKrovnega[],
): Promise<PodatkiVezave> {
  const m = oddelki.find((o) => o.koda === ODDELEK_MONTAZE)?.id;
  const krovni = [...new Set(postavitve.filter((p) => p.oddelek_id === m && !p.prosta).map((p) => p.krovni_dn))];
  const [izj, zg] = await Promise.all([
    getSupabase().from("fp_elektro_izjeme").select("ident, vrsta").eq("visible", true),
    zgodovina ?? naloziNalogeKrovnih(krovni),
  ]);
  // 42P01 / PGRST205: tabele še ni (migracija 047 ni zagnana) - velja samo privzeto pravilo
  const niTabele = izj.error?.code === "42P01" || izj.error?.code === "PGRST205";
  if (izj.error && !niTabele) throw izj.error;
  return {
    izjeme: new Map((izj.data ?? []).map((r) => [r.ident as string, r.vrsta as VrstaElektro])),
    imaTabelo: !niTabele,
    zgodovina: zg,
  };
}

/** Shrani izjeme po šifrah; null = privzeto pravilo (zapis se skrije). */
export async function shraniIzjeme(spremembe: Map<string, VrstaElektro | null>) {
  const sb = getSupabase();
  const nastavi = [...spremembe].filter((x): x is [string, VrstaElektro] => x[1] !== null);
  const pocisti = [...spremembe].filter(([, v]) => v === null).map(([ident]) => ident);
  if (nastavi.length) {
    const { error } = await sb
      .from("fp_elektro_izjeme")
      .upsert(nastavi.map(([ident, vrsta]) => ({ ident, vrsta, visible: true })), { onConflict: "ident" });
    if (error) throw error;
  }
  if (pocisti.length) {
    const { error } = await sb.from("fp_elektro_izjeme").update({ visible: false }).in("ident", pocisti);
    if (error) throw error;
  }
}

/** Nalog z vezavo, katerega kosi niso (vsi) na planu montaže - vezava zanje ni planirana. */
export type BrezMontaze = { nalog: NalogIzracun; krovni: string; kos: number; ure: number };
/** Elektro šifra odprtih nalogov ali plana: privzeto pravilo in shranjena izjema. */
export type SifraElektro = { ident: string; naziv: string | null; pravilo: VrstaElektro; izjema: VrstaElektro | null };

export type VezavaPlana = {
  postavitve: VezavaPostavitve[];
  poDnevih: Map<IsoDate, number>;
  /** Odprti nalogi, ki so vezava (na planu elektro se ne postavljajo ročno). */
  nalogi: Set<string>;
  /** Preostali planirani kosi in konec montaže po nalogih vezave (kontrola plana). */
  kos: Map<string, number>;
  konec: Map<string, IsoDate>;
  /** Začetek montaže vseh odprtih nalogov na planu montaže (kontrola plana elektro). */
  zacetki: Map<string, IsoDate>;
  brezMontaze: BrezMontaze[];
  sifre: SifraElektro[];
};

const BREZ_IZJEM = new Map<string, VrstaElektro>();

export function izracunajVezavoPlana({
  oddelki,
  celice,
  postavitve,
  zaposleni,
  izracun,
  normativi,
  podatki,
}: {
  oddelki: ZasOddelek[];
  /** Celice in postavitve vseh oddelkov. */
  celice: Celica[];
  postavitve: Postavitev[];
  zaposleni: ZaposleniDan[];
  izracun: NalogIzracun[];
  normativi: Normativ[];
  podatki: PodatkiVezave;
}): VezavaPlana | null {
  const oddelek = oddelki.find((o) => o.koda === ODDELEK_MONTAZE);
  if (!oddelek) return null;
  const { izjeme, zgodovina } = podatki;
  const krovni = zdruziKrovne(izracun, ODDELEK_MONTAZE);
  const plan = izracunajPlanOddelka({
    oddelek,
    celice: celice.filter((c) => c.oddelek_id === oddelek.id),
    postavitve: postavitve.filter((p) => p.oddelek_id === oddelek.id),
    zaposleni,
    krovni,
  });

  const norme = new Map(normativi.filter((n) => n.visible).map((n) => [n.ident, { elektro: n.normativ_elektro, montaza: n.normativ_montaza }]));
  const znani = new Map<string, NalogVezave>();
  for (const n of zgodovina) if (n.koda_artikla) znani.set(n.st_naloga, { st_naloga: n.st_naloga, ident: n.koda_artikla, naziv: n.naziv_artikla });
  for (const n of izracun) znani.set(n.st_naloga, { st_naloga: n.st_naloga, ident: n.koda_artikla, naziv: n.naziv_artikla });

  // Elektro lahko dela druge dni kot montaža: vezava gre samo na dni, ko so na elektru vpisani ljudje
  const oddelekE = oddelki.find((o) => o.koda === "E");
  const celiceE = celice.filter((c) => c.oddelek_id === oddelekE?.id);
  const celicaE = celicaVezave(celiceE);
  const ljudje = new Map(zaposleni.filter((z) => z.delovno_mesto_id === celicaE).map((z) => [z.datum, z.st_zaposlenih]));
  const privzeto = celiceE.find((c) => c.id === celicaE)?.privzeto_zaposlenih ?? 0;
  const delaElektro = (d: IsoDate) => jeDelovniDan(d) && (ljudje.get(d) ?? privzeto) > 0;

  const vezava = izracunajVezavo({
    postavitve: plan.postavitve,
    razpored: plan.razpored,
    nalog: (st) => znani.get(st),
    normativ: (ident) => norme.get(ident),
    izjeme,
    elektroDela: (d) => celicaE === null || delaElektro(d),
  });

  // Nalogi na planu montaže: preostali planirani kosi in konec
  const zacetki = new Map<string, IsoDate>();
  const nastaviZacetek = (st: string, d: IsoDate | null | undefined) => {
    const prej = zacetki.get(st);
    if (d && (!prej || d < prej)) zacetki.set(st, d);
  };
  const poKrovnem = new Map(krovni.map((k) => [k.kljuc, k]));
  for (const p of plan.postavitve)
    if (!p.prosta && !p.nalogi)
      for (const n of poKrovnem.get(p.krovni_dn)?.nalogi ?? []) nastaviZacetek(n.st_naloga, plan.razpored.get(p.id)?.od);
  const planKos = new Map<string, number>();
  const konec = new Map<string, IsoDate>();
  for (const [id, m] of plan.kosiPostavitev) {
    const d = plan.razpored.get(id)?.do;
    for (const [st, kos] of m) {
      if (kos <= 0) continue;
      nastaviZacetek(st, plan.razpored.get(id)?.od);
      planKos.set(st, (planKos.get(st) ?? 0) + kos);
      const prej = konec.get(st);
      if (d && (!prej || d > prej)) konec.set(st, d);
    }
  }
  const naPlanu = new Set(plan.postavitve.flatMap((p) => p.nalogi ?? []));

  const nalogi = new Set<string>();
  const brezMontaze: BrezMontaze[] = [];
  const sifre = new Map<string, SifraElektro>();
  const dodajSifro = (ident: string, naziv: string | null, st: string) => {
    const pravilo = vrstaElektro(ident, norme.get(ident), naPlanu.has(st), BREZ_IZJEM);
    if (!pravilo) return;
    // Šifra z več nalogi: če je katerikoli na planu montaže, je pravilo vezava
    const prej = sifre.get(ident);
    const p = prej?.pravilo === "vezava" ? "vezava" : pravilo;
    sifre.set(ident, { ident, naziv: prej?.naziv ?? naziv, pravilo: p, izjema: izjeme.get(ident) ?? null });
  };
  for (const n of izracun) {
    dodajSifro(n.koda_artikla, n.naziv_artikla, n.st_naloga);
    const norma = norme.get(n.koda_artikla);
    if (vrstaElektro(n.koda_artikla, norma, naPlanu.has(n.st_naloga), izjeme) !== "vezava") continue;
    nalogi.add(n.st_naloga);
    const kos = n.preostala - (planKos.get(n.st_naloga) ?? 0);
    if (kos > 1e-6) brezMontaze.push({ nalog: n, krovni: n.krovni_dn ?? n.st_naloga, kos, ure: kos * norma!.elektro });
  }
  for (const v of vezava.postavitve) for (const n of v.nalogi) dodajSifro(n.ident, n.naziv, n.st_naloga);
  // Šifra z izjemo brez odprtega naloga ostane na seznamu, da se izjema lahko umakne
  for (const [ident, izjema] of izjeme) {
    if (sifre.has(ident)) continue;
    sifre.set(ident, {
      ident,
      naziv: normativi.find((n) => n.ident === ident)?.naziv ?? null,
      pravilo: vrstaElektro(ident, norme.get(ident), false, BREZ_IZJEM) ?? "zaloga",
      izjema,
    });
  }
  return {
    ...vezava,
    zacetki,
    nalogi,
    kos: new Map([...planKos].filter(([st]) => nalogi.has(st))),
    konec: new Map([...konec].filter(([st]) => nalogi.has(st))),
    brezMontaze: brezMontaze.sort((a, b) => (a.nalog.rok_izdelave ?? "9999").localeCompare(b.nalog.rok_izdelave ?? "9999")),
    sifre: [...sifre.values()].sort((a, b) => a.ident.localeCompare(b.ident)),
  };
}

/** Celica oddelka elektro, na kateri se dela vezava: prva celica, ki ni Dodatno delo. */
export const celicaVezave = (celice: Celica[]) => celice.find((c) => !c.dodatno_delo)?.id ?? null;

/** Ure vezave po celici in dnevu (zasedejo kapaciteto pred ročnimi postavitvami elektra). `celice` = celice oddelka. */
export function ureVezave(vezava: VezavaPlana | null, celice: Celica[]): (celicaId: number, d: IsoDate) => number {
  const celica = celicaVezave(celice);
  return (id, d) => (vezava && id === celica ? (vezava.poDnevih.get(d) ?? 0) : 0);
}
