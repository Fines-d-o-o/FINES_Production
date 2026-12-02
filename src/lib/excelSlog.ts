import type { Alignment, Borders, Cell, Fill, Font, Workbook, Worksheet } from "exceljs";
import { prenesiDatoteko } from "./prenos";

/** Oblikovan Excel za tisk (ExcelJS, naloži se šele ob izvozu). Barve sledijo aplikaciji:
 * temna glava razdelka, oranžna črta pod glavo tabele, sestavi svetlo sivi, ukrepi v barvi. */
export const BARVA = {
  temna: "FF353B45", oranzna: "FFCA5010", siva: "FFEEEEF0", svetla: "FFF7F7F8", crta: "FFDCDCDF", besedilo: "FF1C1C1F", sivoBesedilo: "FF6B6B72",
  okOzadje: "FFECFDF3", ok: "FF15803D", nokOzadje: "FFFEF2F2", nok: "FFB91C1C", syncOzadje: "FFEFF6FF", sync: "FF1D4ED8", warnOzadje: "FFFFFBEB", warn: "FFB45309",
} as const;
export type Poudarek = { ozadje: string; barva: string };
const PISAVA = "Calibri";
const polnilo = (argb: string): Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const crta = { style: "thin" as const, color: { argb: BARVA.crta } };

export async function novExcel(): Promise<Workbook> {
  const m = await import("exceljs");
  const ExcelJS = (m as unknown as { default?: typeof m }).default ?? m;
  const wb = new ExcelJS.Workbook();
  wb.creator = "FINES Production";
  wb.created = new Date();
  return wb;
}

export async function prenesiExcel(wb: Workbook, ime: string) {
  const buf = await wb.xlsx.writeBuffer();
  prenesiDatoteko(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), ime);
}

/** List za tisk: A4 (privzeto ležeče), prilagojen širini strani, brez mrežnih črt, noga s številko strani. */
export function novList(wb: Workbook, ime: string, o: { sirine: number[]; naslov: string; podnaslov: string; noga: string; pokoncno?: boolean }): Worksheet {
  const ws = wb.addWorksheet(ime, {
    views: [{ showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: o.pokoncno ? "portrait" : "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.25, footer: 0.3 } },
    headerFooter: { oddFooter: `&L&8&K6B6B72FINES d.o.o. | ${o.noga.replace(/&/g, "&&")}&R&8&K6B6B72Stran &P / &N` },
  });
  ws.columns = o.sirine.map(width => ({ width }));
  const n = ws.addRow([o.naslov]);
  n.height = 24;
  n.getCell(1).font = { name: PISAVA, size: 15, bold: true, color: { argb: BARVA.besedilo } };
  const p = ws.addRow([o.podnaslov]);
  p.getCell(1).font = { name: PISAVA, size: 9, color: { argb: BARVA.sivoBesedilo } };
  for (let c = 1; c <= o.sirine.length; c++) p.getCell(c).border = { bottom: { style: "medium", color: { argb: BARVA.oranzna } } };
  ws.addRow([]);
  return ws;
}

/** Temen trak z naslovom razdelka čez vse stolpce. */
export function razdelek(ws: Worksheet, naslov: string, desno = "") {
  const st = ws.columns?.length ?? ws.columnCount;
  const r = ws.addRow([naslov]);
  r.height = 20;
  ws.mergeCells(r.number, 1, r.number, Math.max(1, st - 1));
  r.getCell(st).value = desno;
  for (let c = 1; c <= st; c++) {
    const cell = r.getCell(c);
    cell.fill = polnilo(BARVA.temna);
    cell.font = { name: PISAVA, size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { vertical: "middle", horizontal: c === st ? "right" : "left", indent: c === 1 ? 1 : 0 };
  }
  return r;
}

/** Glava tabele: svetlo siva, krepko, oranžna črta spodaj. `desno` = indeksi številskih stolpcev (od 0). */
export function glavaTabele(ws: Worksheet, naslovi: string[], desno: number[] = []) {
  const r = ws.addRow(naslovi);
  r.height = 18;
  naslovi.forEach((_, i) => {
    const cell = r.getCell(i + 1);
    cell.fill = polnilo(BARVA.siva);
    cell.font = { name: PISAVA, size: 9.5, bold: true, color: { argb: BARVA.besedilo } };
    cell.alignment = { vertical: "middle", horizontal: desno.includes(i) ? "right" : "left", wrapText: true };
    cell.border = { bottom: { style: "medium", color: { argb: BARVA.oranzna } } };
  });
  return r;
}

export type Celica = string | number | null | undefined;
/** Vrstica tabele s tanko črto spodaj. `zamik` = zamik naziva v stolpcu `zamikStolpec` (hierarhija),
 * `sestav` = svetlo siva krepka vrstica, `poudarki` = barva posameznih celic (npr. ukrep). */
export function vrsticaTabele(ws: Worksheet, vrednosti: Celica[], o: { desno?: number[]; zamik?: number; zamikStolpec?: number; sestav?: boolean; sivo?: boolean; poudarki?: Record<number, Poudarek | undefined>; prelomi?: number[] } = {}) {
  const r = ws.addRow(vrednosti.map(v => v ?? null));
  vrednosti.forEach((v, i) => {
    const cell = r.getCell(i + 1), pou = o.poudarki?.[i];
    const font: Partial<Font> = { name: PISAVA, size: 9.5, bold: !!o.sestav, color: { argb: o.sivo ? BARVA.sivoBesedilo : BARVA.besedilo }, strike: false };
    const alignment: Partial<Alignment> = { vertical: "top", horizontal: o.desno?.includes(i) ? "right" : "left", wrapText: o.prelomi?.includes(i) ?? false };
    if (i === o.zamikStolpec && o.zamik) alignment.indent = Math.min(15, o.zamik);
    if (typeof v === "number") cell.numFmt = Number.isInteger(v) ? "#,##0" : "#,##0.0##";
    if (pou) { cell.fill = polnilo(pou.ozadje); font.color = { argb: pou.barva }; font.bold = true; }
    else if (o.sestav) cell.fill = polnilo(BARVA.svetla);
    cell.font = font;
    cell.alignment = alignment;
    cell.border = { bottom: crta } as Partial<Borders>;
  });
  return r;
}

/** Siva vrstica, ko razdelek nima postavk. */
export function prazno(ws: Worksheet, besedilo: string) {
  const r = ws.addRow([besedilo]);
  (r.getCell(1) as Cell).font = { name: PISAVA, size: 9.5, italic: true, color: { argb: BARVA.sivoBesedilo } };
  return r;
}

/** Glava tabele se ponovi na vsaki natisnjeni strani, ob drsenju ostane vidna, filter na glavi.
 * `natisni` = koliko stolpcev z leve gre na papir. */
export function tabelaNaListu(ws: Worksheet, glavaVrstica: number, stStolpcev: number, natisni?: number) {
  ws.pageSetup.printTitlesRow = `${glavaVrstica}:${glavaVrstica}`;
  ws.views = [{ state: "frozen", ySplit: glavaVrstica, showGridLines: false }];
  if (ws.rowCount > glavaVrstica) ws.autoFilter = { from: { row: glavaVrstica, column: 1 }, to: { row: ws.rowCount, column: stStolpcev } };
  // Dolge sledilne stolpce (npr. celotna pot) pustimo na zaslonu, na papirju pa ne zmanjšajo vsega.
  if (natisni && natisni < stStolpcev) ws.pageSetup.printArea = `A1:${ws.getColumn(natisni).letter}${ws.rowCount}`;
}

/** "1 postavka", "2 postavki", "3 postavke", "5 postavk". */
export function postavk(n: number) {
  const m = n % 100;
  return `${n} ${m === 1 ? "postavka" : m === 2 ? "postavki" : m === 3 || m === 4 ? "postavke" : "postavk"}`;
}
