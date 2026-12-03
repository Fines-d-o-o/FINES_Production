// RAZVOJ → Analiza kosovnic: "Kosovnica proti resničnosti" - primerjava kosovnice z dejansko porabo v proizvodnji.
//
// Vir: izvoz "Izdaje v proizvodnjo" (fp_vis_izdaje, zapisi se hranijo tudi po zaključku naloga - Višek materiala).
// Za vsak nalog in material: planirano = iz kosovnice ob odprtju DN, porabljeno = dejansko izdano.
//   porabljeno > planirano -> material je bil doizdan  -> v kosovnici ga je verjetno PREMALO
//   porabljeno < planirano -> izdano manj, kot je planirano -> v kosovnici ga je verjetno PREVEČ (ali ni potreben)
// En nalog je lahko izmet ali napaka pri izdaji; ko se odstopanje v isti smeri ponovi na več nalogih istega
// artikla, je to dokaz iz proizvodnje (ne statistika iz podobnih kosovnic).
// Preverjeno 3. 12. 2026: 30 tisoč vrstic z obema podatkoma, 561 odstopanj (zgodovina od 27. 11. 2026 - raste z vsakim syncem).

import { getSupabase } from "./supabase";
import { formatNum } from "./stevila";
import type { Baza } from "./razvojKosovnice";
import { PRAVILA, type KodaPravila, type Ugotovitev } from "./razvojAnaliza";

export type IzdajaNaloga = { st: string; artikel: string; ident: string; kosov: number; planirano: number; porabljeno: number; rok: string | null };

type VrsticaDb = { st_naloga: string; koda_artikla: string | null; ident: string; razpisana_kolicina: number | string; planirano: number | string | null; porabljeno: number | string | null; rok_izdelave: string | null };

/** Izdaje vseh nalogov, ki imajo planirano in porabljeno (vzporedno po 1000 vrstic). */
export async function naloziIzdaje(): Promise<IzdajaNaloga[]> {
  const sb = getSupabase();
  const osnova = () => sb.from("fp_vis_izdaje").select("st_naloga, koda_artikla, ident, razpisana_kolicina, planirano, porabljeno, rok_izdelave").eq("visible", true).not("planirano", "is", null).not("porabljeno", "is", null).gt("razpisana_kolicina", 0);
  const { count, error } = await sb.from("fp_vis_izdaje").select("id", { count: "exact", head: true }).eq("visible", true).not("planirano", "is", null).not("porabljeno", "is", null).gt("razpisana_kolicina", 0);
  if (error) throw new Error(error.message);
  const strani = Math.ceil((count ?? 0) / 1000);
  const rez: IzdajaNaloga[][] = new Array(strani);
  let naslednja = 0;
  async function delavec() {
    while (naslednja < strani) {
      const s = naslednja++;
      const { data, error: e } = await osnova().order("id").range(s * 1000, s * 1000 + 999);
      if (e) throw new Error(e.message);
      rez[s] = ((data ?? []) as VrsticaDb[])
        .filter((r) => r.koda_artikla)
        .map((r) => ({ st: r.st_naloga, artikel: r.koda_artikla!, ident: r.ident, kosov: Number(r.razpisana_kolicina), planirano: Number(r.planirano), porabljeno: Number(r.porabljeno), rok: r.rok_izdelave }));
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, strani) }, delavec));
  return rez.flat();
}

export type PorabaIdenta = {
  artikel: string;
  ident: string;
  nalogi: IzdajaNaloga[];
  /** Nalogi, kjer je bilo izdano več / manj kot planirano. */
  vec: number;
  manj: number;
  kosov: number;
  /** Planirano in porabljeno na kos izdelka (povprečje čez naloge). */
  planNaKos: number;
  porabaNaKos: number;
};

const ODSTOP = 1e-4;

/** Poraba po artiklu in materialu (samo pari z vsaj enim odstopanjem). */
export function porabaPoIdentih(izdaje: IzdajaNaloga[]): PorabaIdenta[] {
  const m = new Map<string, IzdajaNaloga[]>();
  for (const i of izdaje) {
    const k = `${i.artikel}|${i.ident}`;
    const l = m.get(k);
    if (l) l.push(i);
    else m.set(k, [i]);
  }
  const out: PorabaIdenta[] = [];
  for (const nalogi of m.values()) {
    const vec = nalogi.filter((n) => n.porabljeno > n.planirano + ODSTOP).length;
    const manj = nalogi.filter((n) => n.porabljeno < n.planirano - ODSTOP).length;
    if (!vec && !manj) continue;
    const kosov = nalogi.reduce((s, n) => s + n.kosov, 0);
    out.push({
      artikel: nalogi[0].artikel,
      ident: nalogi[0].ident,
      nalogi: [...nalogi].sort((a, b) => (b.rok ?? "").localeCompare(a.rok ?? "")),
      vec,
      manj,
      kosov,
      planNaKos: nalogi.reduce((s, n) => s + n.planirano, 0) / kosov,
      porabaNaKos: nalogi.reduce((s, n) => s + n.porabljeno, 0) / kosov,
    });
  }
  return out;
}

/** Sestav v drevesu artikla, v katerem je material neposredno (en sam) - tam se kosovnica popravi; sicer artikel. */
function kjeVDrevesu(baza: Baza, artikel: string, ident: string): string {
  const starsi = new Set<string>();
  const videni = new Set<string>();
  const sklad = [artikel];
  while (sklad.length) {
    const s = sklad.pop()!;
    if (videni.has(s)) continue;
    videni.add(s);
    for (const p of baza.kosovnice.get(s)?.komponente ?? []) {
      if (p.sifra === ident) starsi.add(s);
      if (baza.kosovnice.has(p.sifra)) sklad.push(p.sifra);
    }
  }
  return starsi.size === 1 ? [...starsi][0] : artikel;
}

/** Trenutna količina materiala na kos artikla po celem drevesu kosovnice (null = artikel nima kosovnice). */
function kolicinaVDrevesu(baza: Baza, artikel: string, ident: string): number | null {
  if (!baza.kosovnice.has(artikel)) return null;
  const pomni = new Map<string, number>();
  const pot = new Set<string>();
  function k(s: string): number {
    const p = pomni.get(s);
    if (p !== undefined) return p;
    if (pot.has(s)) return 0;
    pot.add(s);
    let v = 0;
    for (const c of baza.kosovnice.get(s)?.komponente ?? []) {
      if (c.sifra === ident) v += c.kolicina;
      else if (baza.kosovnice.has(c.sifra)) v += c.kolicina * k(c.sifra);
    }
    pot.delete(s);
    pomni.set(s, v);
    return v;
  }
  return k(artikel);
}

/** Količina komponente neposredno v kosovnici. */
const neposredno = (baza: Baza, sifra: string, ident: string) => (baza.kosovnice.get(sifra)?.komponente ?? []).filter((c) => c.sifra === ident).reduce((v, c) => v + c.kolicina, 0);

/**
 * Pričakovana količina iz potrjene porabe: material je v enem sestavu (ali neposredno v artiklu), sestav je v artiklu
 * enkrat - razlika na kos izdelka je razlika v tem sestavu. Če je material v več sestavih, ni jasno, kje popraviti.
 */
function predlogPorabe(baza: Baza, artikel: string, ident: string, kosovnica: string, potrjeno: boolean, razlika: number): Pick<Ugotovitev, "predlog"> {
  if (!potrjeno) return {};
  if (kosovnica !== artikel && kolicinaVDrevesu(baza, artikel, kosovnica) !== 1) return {};
  if (kosovnica === artikel && neposredno(baza, artikel, ident) !== kolicinaVDrevesu(baza, artikel, ident)) return {};
  const zdaj = neposredno(baza, kosovnica, ident);
  const novo = Math.round(zdaj + razlika);
  return zdaj > 0 && novo > 0 ? { predlog: { tip: "kolicina", kolicina: novo } } : {};
}

const r3 = (x: number) => formatNum(Math.round(x * 1000) / 1000);
const enakaSt = (a: number, b: number) => Math.abs(a - b) <= ODSTOP;

/**
 * Ugotovitve iz porabe (pravila potrdil razvoj 3. 12. 2026):
 * - Potrjeno (PORABA_VEC / PORABA_MANJ) samo za material v kosih (KOS, KPL), ko je na VSEH (vsaj 2) nalogih artikla
 *   ista razlika na kos izdelka in je to celo število kosov (npr. vedno +1 uvodnica na napo). Metri cevi, pločevina ipd.
 *   se ne potrjujejo - poraba se meri, izmet in odpis sta prepogosta.
 * - Preveri (PORABA_PREVERI): odstopanje na vsaj 2 nalogih, ki ne izpolnjuje pogojev za potrditev (merjeno, različna
 *   razlika po nalogih, ni na vseh nalogih) - lahko kosovnica, lahko beleženje.
 * - Posamezno (PORABA_NAMIG): odstopanje na enem nalogu.
 */
export function ugotovitvePorabe(baza: Baza, poraba: PorabaIdenta[]): Ugotovitev[] {
  const out: Ugotovitev[] = [];
  for (const p of poraba) {
    if (!baza.kosovnice.has(p.artikel)) continue;
    // Kosovnica je medtem že popravljena: trenutna količina ustreza dejanski porabi
    const trenutno = kolicinaVDrevesu(baza, p.artikel, p.ident);
    const spremenjena = trenutno !== null && !enakaSt(trenutno, p.planNaKos);
    if (spremenjena && Math.abs(trenutno! - p.porabaNaKos) <= Math.max(ODSTOP, p.porabaNaKos * 0.02)) continue;

    const ident = baza.identi.get(p.ident);
    const em = (ident?.em ?? "").toUpperCase();
    const vKosih = em === "KOS" || em === "KPL";
    const razlike = p.nalogi.map((n) => (n.porabljeno - n.planirano) / n.kosov);
    const odstopa = razlike.filter((d) => !enakaSt(d, 0)).length;
    const d0 = razlike[0];
    const enaka = razlike.every((d) => enakaSt(d, d0));
    const celo = enakaSt(d0, Math.round(d0));
    const potrjeno = vKosih && p.nalogi.length >= 2 && odstopa === p.nalogi.length && enaka && celo;

    const koda: KodaPravila = potrjeno ? (d0 > 0 ? "PORABA_VEC" : "PORABA_MANJ") : odstopa >= 2 ? "PORABA_PREVERI" : "PORABA_NAMIG";
    const kosovnica = kjeVDrevesu(baza, p.artikel, p.ident);
    const razlika = p.porabaNaKos - p.planNaKos;
    const zakaj = potrjeno
      ? `Na vseh ${p.nalogi.length} zaključenih nalogih ${p.artikel} enako: ${d0 > 0 ? "+" : ""}${r3(d0)} ${em.toLowerCase()} na kos.`
      : [
          `Odstopa ${odstopa} od ${p.nalogi.length} zaključenih nalogov ${p.artikel}`,
          !vKosih ? `material se meri (${ident?.em ?? "brez enote"}) - lahko izmet ali odpis` : null,
          vKosih && odstopa >= 2 && !enaka ? "razlika na kos ni enaka na vseh nalogih" : null,
          vKosih && odstopa >= 2 && enaka && !celo ? "razlika ni celo število kosov" : null,
          odstopa < p.nalogi.length && odstopa >= 2 ? "ni na vseh nalogih" : null,
        ]
          .filter(Boolean)
          .join("; ") + ". Lahko kosovnica, lahko beleženje izdaj - preveri.";
    out.push({
      id: `${p.artikel}|PORABA|${p.ident}`,
      koda,
      resnost: PRAVILA[koda].resnost,
      kosovnica,
      komponenta: p.ident,
      komponentaNaziv: ident?.naziv ?? null,
      opis: `${razlika >= 0 ? "Porabljeno več" : "Porabljeno manj"}: ${r3(p.porabaNaKos)} na kos izdelka, v kosovnici ${r3(p.planNaKos)} (${razlika >= 0 ? "+" : ""}${r3(razlika)}).`,
      pojasnilo: `${spremenjena ? `Kosovnica je bila medtem spremenjena (zdaj ${r3(trenutno!)} na kos). ` : ""}${zakaj}${kosovnica !== p.artikel ? ` Material je v sestavu ${kosovnica}.` : ""}`,
      nalogi: p.nalogi.map((x) => ({ st: x.st, kosov: x.kosov, planirano: x.planirano, porabljeno: x.porabljeno, rok: x.rok })),
      // Potrjeno in material neposredno v kosovnici artikla: pričakovana količina = zdaj + razlika na kos
      ...predlogPorabe(baza, p.artikel, p.ident, kosovnica, potrjeno && !spremenjena, d0),
    });
  }
  return out;
}
