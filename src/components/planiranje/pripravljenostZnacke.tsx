"use client";

// Skupne značke in pomožne funkcije Pripravljenosti materiala (Po nalogih, Po materialu, Dobavni rok).
import { formatShort, type IsoDate } from "@/lib/dates";
import { KRATKA_VRSTA_ROKA, OPIS_VRSTE_ROKA, type VrstaRoka } from "@/lib/dobave";
import { opisStanjaMat, type StanjeMateriala } from "@/lib/pripravljenost";
import { formatNum } from "@/lib/stevila";
import type { KarticaBarva } from "@/components/ui/FilterKartica";

export const BARVA: Record<StanjeMateriala, KarticaBarva & { znacka: string; besedilo: string }> = {
  ni_naroceno: {
    trak: "bg-nok-500",
    aktivna: "border-nok-500 bg-nok-50",
    ikona: "text-nok-500",
    znacka: "bg-nok-500 text-white",
    besedilo: "text-nok-600",
  },
  prepozno: {
    trak: "bg-fines-500",
    aktivna: "border-fines-500 bg-fines-50",
    ikona: "text-fines-500",
    znacka: "bg-fines-500 text-white",
    besedilo: "text-fines-600",
  },
  zapadel: {
    trak: "bg-warn-500",
    aktivna: "border-warn-500 bg-warn-50",
    ikona: "text-warn-500",
    znacka: "bg-warn-400 text-ink-900",
    besedilo: "text-warn-700",
  },
  pride: {
    trak: "bg-sync-500",
    aktivna: "border-sync-500 bg-sync-50",
    ikona: "text-sync-500",
    znacka: "bg-sync-500 text-white",
    besedilo: "text-sync-600",
  },
  zaloga: {
    trak: "bg-ok-500",
    aktivna: "border-ok-500 bg-ok-50",
    ikona: "text-ok-500",
    znacka: "bg-ok-500 text-white",
    besedilo: "text-ok-600",
  },
};

export const HINT_STANJA: Record<StanjeMateriala, string> = {
  ni_naroceno: "Del materiala ni na zalogi in ni naročen",
  prepozno: "Dobava pride po začetku v planu",
  zapadel: "Rok dobave je mimo, material še ni prevzet",
  pride: "Material pride pred začetkom v planu",
  zaloga: "Ves material je na zalogi",
};

export const datumTxt = (d: IsoDate | null) => (d ? formatShort(d) : "–");
export const kol = (n: number) => formatNum(Math.round(n * 1000) / 1000);

/** Značka stanja; `polizdelek` (096/097/099): namesto "Ni naročeno" "Potrebna proizvodnja". */
export function Znacka({ stanje, polizdelek = false }: { stanje: StanjeMateriala; polizdelek?: boolean }) {
  const proizvodnja = polizdelek && stanje === "ni_naroceno";
  return (
    <span
      title={proizvodnja ? "Polizdelka ni na prosti zalogi - izdela ga proizvodnja (svoj nalog ali na krovnem nalogu)" : HINT_STANJA[stanje]}
      className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold ${BARVA[stanje].znacka}`}
    >
      {opisStanjaMat(stanje, polizdelek)}
    </span>
  );
}

export function VrstaRokaZnak({ vrsta }: { vrsta: VrstaRoka | null }) {
  if (!vrsta) return <span className="text-xs text-nok-600">brez roka</span>;
  return (
    <span
      title={OPIS_VRSTE_ROKA[vrsta]}
      className={`rounded px-1 text-[11px] font-semibold ${vrsta === "potrjen" ? "bg-ok-50 text-ok-600" : "bg-ink-100 text-ink-600"}`}
    >
      {KRATKA_VRSTA_ROKA[vrsta]}
    </span>
  );
}
