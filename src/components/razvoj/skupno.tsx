"use client";

import { RESNOST, PRAVILA, type Resnost, type Ugotovitev } from "@/lib/razvojAnaliza";
import { asciiIme } from "@/lib/prenos";

/** Tabela v modulu Razvoj (obroba, glava in razvrščanje so standardni - fp-thead + SortTh). */
export const TABELA =
  "w-full text-sm [&_th]:whitespace-nowrap [&_td]:px-2 [&_td]:py-1.5 [&_tbody_tr]:border-b [&_tbody_tr]:border-ink-100 [&_tbody_tr:hover]:bg-ink-50";

export function ZnackaResnosti({ resnost }: { resnost: Resnost }) {
  const r = RESNOST[resnost];
  return (
    <span title={r.hint} className={`inline-block shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${r.cls}`}>
      {r.naslov}
    </span>
  );
}

/** Kratek povzetek ugotovitev po resnosti: "2 napaki · 1 opozorilo". */
export function PovzetekUgotovitev({ ugotovitve }: { ugotovitve: Ugotovitev[] }) {
  const n = (r: Resnost) => ugotovitve.filter((u) => u.resnost === r).length;
  const deli = (["napaka", "opozorilo", "namig"] as Resnost[]).filter((r) => n(r) > 0);
  if (!deli.length) return <span className="text-xs text-ok-600">brez ugotovitev</span>;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {deli.map((r) => (
        <span key={r} title={`${RESNOST[r].naslov}: ${n(r)}`} className={`rounded-full px-1.5 py-0.5 text-xs font-bold tabular-nums ${RESNOST[r].cls}`}>
          {n(r)}
        </span>
      ))}
    </span>
  );
}

export const opisPravila = (u: Ugotovitev) => PRAVILA[u.koda].naslov;

export type ListExcel = { ime: string; vrstice: (string | number | null)[][]; sirine?: number[] };

/** Excel z več listi (SheetJS se naloži šele ob kliku). Prva vrstica lista je glava. */
export async function prenesiExcel(listi: ListExcel[], ime: string) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  for (const l of listi) {
    const ws = XLSX.utils.aoa_to_sheet(l.vrstice.length > 1 ? l.vrstice : [["Ni vrstic za izbrane filtre."]]);
    if (l.sirine) ws["!cols"] = l.sirine.map((w) => ({ wch: w }));
    if (l.vrstice.length > 1) ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: l.vrstice.length - 1, c: l.vrstice[0].length - 1 } }) };
    XLSX.utils.book_append_sheet(wb, ws, l.ime.replace(/[\\/?*[\]:]/g, " ").slice(0, 31));
  }
  XLSX.writeFile(wb, `${asciiIme(ime)}.xlsx`);
}
