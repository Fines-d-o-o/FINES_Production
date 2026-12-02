import type { Workbook } from "exceljs";
import { UKREP_OZNAKA, type Predelava, type PredelavaVrstica, type Ukrep, type VrniVrstica } from "./predelava";
import { BARVA, glavaTabele, novExcel, novList, postavk, prazno, prenesiExcel, razdelek, tabelaNaListu, vrsticaTabele, type Poudarek } from "./excelSlog";

export const UKREP_POUDAREK: Record<Ukrep, Poudarek> = {
  skladisce: { ozadje: BARVA.okOzadje, barva: BARVA.ok }, nabava: { ozadje: BARVA.nokOzadje, barva: BARVA.nok },
  proizvodnja: { ozadje: BARVA.syncOzadje, barva: BARVA.sync }, barvanje: { ozadje: BARVA.warnOzadje, barva: BARVA.warn }, sestav: { ozadje: BARVA.siva, barva: BARVA.sivoBesedilo },
};
const VRNI_OZNAKA: Record<VrniVrstica["vrsta"], string> = { vrni: "Vrni", barvan: "Barvan kos", presodi: "Presodi", izkljuceno: "Izključeno" };
const VRNI_POUDAREK: Partial<Record<VrniVrstica["vrsta"], Poudarek>> = { barvan: UKREP_POUDAREK.barvanje, presodi: UKREP_POUDAREK.barvanje, izkljuceno: UKREP_POUDAREK.nabava };
const preostalo = (r: PredelavaVrstica) => r.sestavi + r.manjka;
const zaPn = (r: { za: string | null }) => r.za ? `PN ${r.za}` : "Montaža predelave";
/** Vrsta vracila: razstavljen sestav, cel sestav, del celega sestava ali posamezen kos. */
const vrstaVrni = (r: VrniVrstica, razstavljen: string) => r.sestav ? razstavljen : r.vSestavu ? "V sestavu" : r.celota ? "Cel sestav" : VRNI_OZNAKA[r.vrsta];
const vrniSlog = (r: VrniVrstica) => ({ sestav: r.sestav || r.celota, sivo: r.vSestavu, poudarki: { 4: r.sestav || r.vSestavu ? undefined : VRNI_POUDAREK[r.vrsta] } });

/** Seštej enake šifre za isti namen (isti PN / montaža), vrstni red ostane po prvem pojavu. */
function sestej(vrstice: PredelavaVrstica[], kolicina: (r: PredelavaVrstica) => number) {
  const out = new Map<string, { r: PredelavaVrstica; kolicina: number }>();
  for (const r of vrstice) {
    const q = kolicina(r), k = `${r.sifra}|${r.za ?? ""}`;
    if (q < 1e-9) continue;
    const s = out.get(k);
    if (s) s.kolicina += q; else out.set(k, { r, kolicina: q });
  }
  return [...out.values()];
}

/** Izpis predelave: prvi list "Za izpis" je pripravljen za tisk in vnos v administrativni
 * sistem (PN, barvanje, izdaja, naročilo, vračilo), ostali listi so sledljive podrobnosti. */
export async function predelavaExcel(p: Predelava, nalog = "", komentar = ""): Promise<Workbook> {
  const wb = await novExcel();
  const datum = new Date().toLocaleDateString("sl-SI");
  const naslov = `Predelava ${p.vir} → ${p.cilj}`;
  const podnaslov = `${nalog ? `Delovni nalog ${nalog} · ` : ""}Imam: ${p.vir} ${p.virNaziv} · Potrebujem: ${p.cilj} ${p.ciljNaziv} · ${p.kolicina} kos · izpis ${datum}`;
  const noga = `Predelava ${p.vir} v ${p.cilj}`;

  // ---------- Za izpis ----------
  const ws = novList(wb, "Za izpis", { sirine: [17, 56, 11, 8, 22, 46], naslov, podnaslov, noga });
  const GLAVA = ["Šifra", "Naziv", "Količina", "EM", "Za", "Opomba"], DESNO = [2];
  let st = 0;
  const odsek = (ime: string, n: number) => { if (st) ws.addRow([]); st++; razdelek(ws, `${st}  ${ime}`, postavk(n)); };

  const pn = p.vrstice.filter(r => r.ukrep === "proizvodnja" && preostalo(r) > 1e-9);
  odsek("Proizvodnja – odpri proizvodni nalog (PN)", pn.length);
  if (pn.length) {
    glavaTabele(ws, GLAVA, DESNO);
    for (const r of pn) vrsticaTabele(ws, [r.sifra, r.naziv, preostalo(r), r.zaloga?.em, zaPn(r), r.opomba], { desno: DESNO, prelomi: [1, 5], poudarki: { 0: UKREP_POUDAREK.proizvodnja } });
  } else prazno(ws, "Ni proizvodnih nalogov.");

  const barvaj = p.vrstice.filter(r => r.ukrep === "barvanje" && preostalo(r) > 1e-9);
  if (barvaj.length || p.barvanje.length) {
    odsek("Barvanje – naroči kooperacijo", barvaj.length + p.barvanje.length);
    glavaTabele(ws, ["Barvan kos", "Naziv", "Količina", "EM", "Pošlji kos", "Opomba"], DESNO);
    for (const r of barvaj) vrsticaTabele(ws, [r.sifra, r.naziv, preostalo(r), r.zaloga?.em, r.pot.split(" / ").length > 1 ? `Nov kos (${zaPn(r)})` : "Nov kos", r.opomba], { desno: DESNO, prelomi: [1, 5], poudarki: { 0: UKREP_POUDAREK.barvanje } });
    for (const b of p.barvanje) vrsticaTabele(ws, [b.sifra, b.naziv, b.kolicina, null, b.izvor === "nov" ? "Na novo sestavljen" : b.izvor, b.vrsta === "kos" ? `Nebarvan kos iz obstoječega izdelka: ${b.osnovaNaziv}` : "Barvanje celega izdelka"], { desno: DESNO, prelomi: [1, 5], poudarki: { 0: UKREP_POUDAREK.barvanje } });
  }

  const izdaja = sestej(p.vrstice.filter(r => r.ukrep !== "sestav"), r => r.prevzem);
  odsek("Izdaja iz skladišča", izdaja.length);
  if (izdaja.length) {
    glavaTabele(ws, GLAVA, DESNO);
    for (const { r, kolicina } of izdaja) vrsticaTabele(ws, [r.sifra, r.naziv, kolicina, r.zaloga?.em, zaPn(r), r.ukrep === "skladisce" ? "" : `Delno iz zaloge, ostanek: ${UKREP_OZNAKA[r.ukrep]}`], { desno: DESNO, prelomi: [1, 5], poudarki: { 0: UKREP_POUDAREK.skladisce } });
  } else prazno(ws, "Iz skladišča ni ničesar za izdati (ni na zalogi ali ni podatka o zalogi).");

  const naroci = sestej(p.vrstice.filter(r => r.ukrep === "nabava"), r => r.manjka);
  odsek("Naroči – manjka na zalogi", naroci.length);
  if (naroci.length) {
    glavaTabele(ws, GLAVA, DESNO);
    for (const { r, kolicina } of naroci) vrsticaTabele(ws, [r.sifra, r.naziv, kolicina, r.zaloga?.em, zaPn(r), r.sifra.startsWith("098") ? "Kooperacija" : ""], { desno: DESNO, prelomi: [1, 5], poudarki: { 0: UKREP_POUDAREK.nabava } });
  } else prazno(ws, "Ničesar ni treba naročiti.");

  odsek("Odmontiraj in vrni v skladišče", p.vrni.filter(r => !r.sestav && !r.vSestavu).length);
  if (p.vrni.length) {
    glavaTabele(ws, ["Šifra", "Naziv / hierarhija", "Količina", "", "Vrsta", "Opomba"], DESNO);
    for (const r of p.vrni) vrsticaTabele(ws, [r.sifra, r.naziv, r.sestav ? null : r.kolicina, null, vrstaVrni(r, "Razstavi"), r.opomba],
      { desno: DESNO, prelomi: [1, 5], zamik: r.nivo - 1, zamikStolpec: 1, ...vrniSlog(r) });
  } else prazno(ws, "Iz obstoječega izdelka ni treba nič odmontirati.");

  const ostane = p.izpusceno.vrni.filter(r => !r.sestav && !r.vSestavu), nePotrebujem = p.izpusceno.potrebe.filter(r => !p.izpusceno.potrebe.some(s => s.id === r.stars));
  if (ostane.length || nePotrebujem.length) {
    odsek("Po presoji ostane v izdelku (ni potrebno)", ostane.length + nePotrebujem.length);
    glavaTabele(ws, ["Šifra", "Naziv", "Količina", "", "Kaj", "Opomba"], DESNO);
    for (const r of ostane) vrsticaTabele(ws, [r.sifra, r.naziv, r.kolicina, null, "Ostane v izdelku", r.namesto ? `Namesto ${r.namesto}` : ""], { desno: DESNO, prelomi: [1], sivo: true });
    for (const r of nePotrebujem) vrsticaTabele(ws, [r.sifra, r.naziv, r.potreba, r.zaloga?.em, "Ne potrebujem", r.sestav ? "Z vsemi deli pod njim" : ""], { desno: DESNO, prelomi: [1], sivo: true });
  }

  if (komentar.trim()) {
    odsek("Komentar", 1);
    const r = ws.addRow([komentar.trim()]);
    ws.mergeCells(r.number, 1, r.number, 6);
    r.getCell(1).alignment = { wrapText: true, vertical: "top" };
    r.getCell(1).font = { name: "Calibri", size: 10 };
    r.height = Math.min(400, 15 * Math.max(2, Math.ceil(komentar.trim().length / 150) + komentar.split("\n").length - 1));
  }

  // ---------- Podrobnosti ----------
  const h = novList(wb, "Hierarhija", { sirine: [6, 17, 56, 17, 11, 6, 12, 11, 11, 18, 46, 70], naslov: `${naslov} – preostale potrebe po sestavih`, podnaslov, noga });
  const gH = glavaTabele(h, ["Nivo", "Šifra", "Naziv / hierarhija", "Ukrep", "Potrebujem", "EM", "Razpoložljiva", "Iz zaloge", "Preostalo", "Za", "Navodilo", "Celotna pot"], [4, 6, 7, 8]);
  for (const r of p.vrstice) {
    const v = vrsticaTabele(h, [r.nivo, r.sifra, r.naziv, UKREP_OZNAKA[r.ukrep], r.potreba, r.zaloga?.em, r.zaloga?.razpolozljiva ?? null, r.prevzem, preostalo(r), zaPn(r), r.opomba, r.pot],
      { desno: [4, 6, 7, 8], zamik: r.nivo - 1, zamikStolpec: 2, sestav: r.sestav, poudarki: { 3: UKREP_POUDAREK[r.ukrep] } });
    v.outlineLevel = Math.min(7, r.nivo - 1);
  }
  if (!p.vrstice.length) prazno(h, "Za predelavo ni dodatnih materialnih potreb.");
  h.properties.outlineLevelRow = Math.min(7, Math.max(0, ...p.vrstice.map(r => r.nivo - 1)));
  tabelaNaListu(h, gH.number, 12, 11);

  if (p.barvanje.length) {
    const b = novList(wb, "Za barvanje", { sirine: [17, 46, 17, 46, 11, 24, 17, 60, 60], naslov: `${naslov} – kosi iz obstoječega izdelka za barvanje`, podnaslov, noga });
    const g = glavaTabele(b, ["Barvan kos", "Naziv", "Osnovni kos", "Naziv osnove", "Količina", "Vrsta", "Pošlji kos", "Izvorna pot", "Ciljna pot"], [4]);
    for (const r of p.barvanje) vrsticaTabele(b, [r.sifra, r.naziv, r.osnova, r.osnovaNaziv, r.kolicina, r.vrsta === "kos" ? "Barvanje nebarvanega kosa" : "Barvanje celega izdelka", r.izvor, r.virPot, r.ciljPot], { desno: [4] });
    tabelaNaListu(b, g.number, 9, 7);
  }

  const v = novList(wb, "Odmontiraj in vrni", { sirine: [6, 17, 56, 11, 16, 50, 70], naslov: `${naslov} – ostanek obstoječega izdelka`, podnaslov, noga });
  const gV = glavaTabele(v, ["Nivo", "Šifra", "Naziv / hierarhija", "Količina", "Vrsta", "Navodilo", "Celotna pot"], [3]);
  for (const r of p.vrni) {
    const row = vrsticaTabele(v, [r.nivo, r.sifra, r.naziv, r.sestav ? null : r.kolicina, vrstaVrni(r, "Sestav (razstavljen)"), r.opomba, r.pot],
      { desno: [3], zamik: r.nivo - 1, zamikStolpec: 2, ...vrniSlog(r) });
    row.outlineLevel = Math.min(7, r.nivo - 1);
  }
  if (!p.vrni.length) prazno(v, "Iz obstoječega izdelka ni treba nič odmontirati.");
  v.properties.outlineLevelRow = Math.min(7, Math.max(0, ...p.vrni.map(r => r.nivo - 1)));
  tabelaNaListu(v, gV.number, 7, 6);

  const u = novList(wb, "Ponovna uporaba", { sirine: [17, 56, 11, 70, 70], naslov: `${naslov} – komponente iz obstoječega izdelka (ne naročaj ponovno)`, podnaslov, noga });
  const gU = glavaTabele(u, ["Šifra", "Naziv", "Količina", "Izvorna pot", "Ciljna pot"], [2]);
  for (const r of p.uporabljeno) vrsticaTabele(u, [r.sifra, r.naziv, r.kolicina, r.virPot, r.ciljPot], { desno: [2] });
  tabelaNaListu(u, gU.number, 5);

  const n = novList(wb, "Navodila", { sirine: [24, 120], naslov: "Navodila za branje izpisa", podnaslov, noga, pokoncno: true });
  glavaTabele(n, ["Področje", "Pojasnilo"]);
  for (const [k, t] of [
    ["Smer", `${p.vir} → ${p.cilj}, ${p.kolicina} kosov predelave (enaka količina izvornih in ciljnih izdelkov).`],
    ["Za izpis", "Pripravljeno za tisk in vnos v administrativni sistem: proizvodni nalogi, barvanje, izdaja iz skladišča, naročilo, vračilo. Postavke, ki jih je uporabnik v aplikaciji odkljukal, so na koncu pod »Po presoji ostane v izdelku«."],
    ["Ukrep", "Določen po klasifikaciji: do 095 je material in 098 kooperacija (iz skladišča, naroči, če manjka), 096/097/099 se izdelajo v proizvodnji (PN), če niso na zalogi. Pod PN so material in deli zanj (stolpec Za). Sestav, ki ostane, nima PN - zamenjajo se samo deli pod njim."],
    ["Hierarhija", "Ohranjeni so različni sestavi in njihove preostale potrebe. Enaki ponovno uporabni deli so odstranjeni; sled uporabe je na listu Ponovna uporaba."],
    ["Zaloga", "Prevzem omejimo na največ min(matična, razpoložljiva), najmanj 0. Isto zalogo v celotnem predlogu uporabimo samo enkrat. Izpis zaloge ne rezervira."],
    ["Ponovna uporaba", "Predpostavljamo uporabne in odstranljive skupne dele. Dele, ki jih ne želiš ponovno uporabiti, izključi v aplikaciji pred izvozom."],
    ["Barvanje", "Barvan kos je v kosovnici 097 \"- barvanje\" z enim otrokom (nebarvan kos). Če obstoječi izdelek vsebuje enak nebarvan kos, ga pošlješ na barvanje namesto novega. Prebarvanje ni dovoljeno - za drugo barvo se izdela nov kos. Podstavki se barvajo kot cel izdelek."],
    ["Odmontiraj in vrni", "Kar ostane od obstoječega izdelka. Nedotaknjen sestav se vrne kot celota, razstavljen sestav je razvit do delov, ki ostanejo. Barvanega kosa ni mogoče uporabiti kot nebarvanega."],
    ["Polizdelki 096/097", p.polizdelkiCeli ? "Ponovno se uporabijo samo kot celota. Iz različnih zvarjencev/obdelanih delov ne predpostavljamo ponovne uporabe surovine." : "Vključen je razvoj polizdelkov do nižjih nivojev. Možnost dejanske ponovne uporabe teh delov moraš preveriti."],
    ["Preverjanje", "Količine sledijo izvozu ERP, tudi če se ista šifra pojavi na več poteh. Surovine in zvarjene dele je treba presoditi glede možnosti ponovne uporabe."],
  ]) vrsticaTabele(n, [k, t], { prelomi: [1], sestav: false });
  return wb;
}

export async function prenesiPredelavoExcel(p: Predelava, ime: string, nalog = "", komentar = "") {
  await prenesiExcel(await predelavaExcel(p, nalog, komentar), ime);
}
