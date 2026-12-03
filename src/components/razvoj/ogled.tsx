"use client";

// RAZVOJ → Analiza kosovnic: kje je uporabnik ostal. Zadnja odprta kosovnica (in ugotovitev) je v seznamih
// poudarjena, ogledane v tej seji imajo oznako - po zaprtju okna ali menjavi zavihka je takoj jasno, kje si bil.

import { createContext, useContext } from "react";
import { Eye } from "lucide-react";

export type Ogled = { zadnja: { sifra: string; ugotovitev?: string } | null; ogledane: Set<string> };

export const OgledCtx = createContext<Ogled>({ zadnja: null, ogledane: new Set() });
export const useOgled = () => useContext(OgledCtx);

const ZADNJA = "!bg-fines-50 outline outline-2 -outline-offset-2 outline-fines-500";

/** Atributi vrstice seznama: poudarek zadnje odprte + data-zadnja (za pomik do nje po zaprtju okna). */
export function useVrsticaOgleda() {
  const { zadnja } = useOgled();
  return (sifra: string, ugotovitev?: string) => {
    const je = !!zadnja && zadnja.sifra === sifra && (!ugotovitev || !zadnja.ugotovitev || zadnja.ugotovitev === ugotovitev);
    return { razred: je ? ZADNJA : "", atributi: je ? { "data-zadnja": "1" } : {} };
  };
}

/** Oznaka pred šifro: ogledana v tej seji (zadnja ima poudarjeno vrstico). */
export function OznakaOgleda({ sifra }: { sifra: string }) {
  const { zadnja, ogledane } = useOgled();
  if (!ogledane.has(sifra)) return null;
  const zadnjaJe = zadnja?.sifra === sifra;
  return (
    <span title={zadnjaJe ? "Nazadnje odprta kosovnica" : "Že ogledana v tej seji"} className={`mr-1 inline-flex align-middle ${zadnjaJe ? "text-fines-600" : "text-ink-400"}`}>
      <Eye className="h-3.5 w-3.5" aria-hidden />
    </span>
  );
}
