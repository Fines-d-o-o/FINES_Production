import type { IsoDate } from "./dates";
import type { Postavitev, Razpored } from "./plan";

// =====================================================================
// VEZAVA (elektro delo na nalogu izdelka, med montažo)
// Izračuna se iz plana montaže in se ne shranjuje: premik, skrajšanje ali odstranitev postavitve montaže
// premakne vezavo. Ure = planirani kosi × normativ elektro, po dnevih v razmerju montažnih ur postavitve.
// V uvozih so samo tipi - datoteko neposredno naloži test (tests/vezava.test.cjs).
// =====================================================================

export type VrstaElektro = "vezava" | "zaloga";

/** Podatki naloga za vezavo (odprt nalog iz uvoza ali zaključen iz starejših uvozov). */
export type NalogVezave = { st_naloga: string; ident: string; naziv: string | null };
export type NormativVezave = { elektro: number; montaza: number };

/**
 * Vezava ali delo na zalogo: ročna izjema šifre, sicer nalog na planu montaže ali z montažnim normativom = vezava,
 * samo elektro normativ = delo na zalogo (plošče, ožičenja). null = ni elektro dela.
 */
export function vrstaElektro(
  ident: string,
  normativ: NormativVezave | null | undefined,
  naPlanuMontaze: boolean,
  izjeme: Map<string, VrstaElektro>,
): VrstaElektro | null {
  if (!normativ || normativ.elektro <= 0) return null;
  return izjeme.get(ident) ?? (naPlanuMontaze || normativ.montaza > 0 ? "vezava" : "zaloga");
}

/** Vezava enega naloga v eni postavitvi montaže. */
export type VezavaNaloga = NalogVezave & { kos: number; ure: number };
export type VezavaPostavitve = {
  postavitevId: number;
  krovni: string;
  od: IsoDate | null;
  do: IsoDate | null;
  ure: number;
  /** Ure vezave po dnevih; prazno = ni dneva, ko delata montaža in elektro (ure nimajo datuma). */
  dnevi: Map<IsoDate, number>;
  /** Ure montaže po dnevih (razmerje za vezavo). */
  montaza: Map<IsoDate, number>;
  nalogi: VezavaNaloga[];
};

/**
 * Razdeli ure po dnevih v razmerju montažnih ur (10 kosov × 0,5 h na 5 enakih dni = 1 h/dan).
 * Dnevi, ko elektro ne dela, odpadejo; njihov delež gre na ostale dni iste postavitve.
 */
export function razdeliPoMontazi(
  ure: number,
  vsaMontaza: Map<IsoDate, number>,
  elektroDela: (d: IsoDate) => boolean = () => true,
): Map<IsoDate, number> {
  const montaza = [...vsaMontaza].filter(([d]) => elektroDela(d));
  const vsota = montaza.reduce((s, [, u]) => s + u, 0);
  if (vsota <= 0) return new Map();
  return new Map(montaza.map(([d, u]) => [d, (ure * u) / vsota]));
}

/** Vezava po postavitvah montaže in skupaj po dnevih. */
export function izracunajVezavo({
  postavitve,
  razpored,
  nalog,
  normativ,
  izjeme,
  elektroDela,
}: {
  /** Postavitve montaže (efektivne, zaklenjene). */
  postavitve: Postavitev[];
  razpored: Map<number, Razpored>;
  nalog: (st: string) => NalogVezave | undefined;
  normativ: (ident: string) => NormativVezave | undefined;
  izjeme: Map<string, VrstaElektro>;
  /** Ali elektro ta dan dela (vpisani zaposleni); brez = vsak dan. */
  elektroDela?: (d: IsoDate) => boolean;
}): { postavitve: VezavaPostavitve[]; poDnevih: Map<IsoDate, number> } {
  const out: VezavaPostavitve[] = [];
  const poDnevih = new Map<IsoDate, number>();
  for (const p of postavitve) {
    if (p.prosta || !p.nalogi || !p.kosi) continue; // prosta naloga ali razporejanje po urah: kosi niso znani
    const nalogi: VezavaNaloga[] = [];
    for (const st of p.nalogi) {
      // Planirani kosi (ne preostali): tudi trak montaže je zaklenjen na planirane kose
      const kos = p.kosi[st]?.kos ?? 0;
      const n = nalog(st);
      const norma = n && normativ(n.ident);
      if (!n || !norma || kos <= 0 || vrstaElektro(n.ident, norma, true, izjeme) !== "vezava") continue;
      nalogi.push({ ...n, kos, ure: kos * norma.elektro });
    }
    const ure = nalogi.reduce((s, n) => s + n.ure, 0);
    if (ure <= 0) continue;
    const r = razpored.get(p.id);
    const montaza = r?.dnevi ?? new Map<IsoDate, number>();
    const dnevi = razdeliPoMontazi(ure, montaza, elektroDela);
    for (const [d, u] of dnevi) poDnevih.set(d, (poDnevih.get(d) ?? 0) + u);
    out.push({ postavitevId: p.id, krovni: p.krovni_dn, od: r?.od ?? null, do: r?.do ?? null, ure, dnevi, montaza, nalogi });
  }
  return { postavitve: out, poDnevih };
}
