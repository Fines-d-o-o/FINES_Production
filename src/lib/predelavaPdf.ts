// PDF "Predelava" - dokument za proizvodnjo, ki se priloži delovnemu nalogu predelave.
// Samo podatki za izvedbo: kaj potrebujem (z ukrepom), kaj odmontiram in vrnem, kaj gre na barvanje.
// Vsebina je trenutno stanje predelave na zaslonu (izbira, odkljukane vrstice, cel / po delih).
// Skupna oblika: porociloPdf.ts (Pisec - glava, razdelki, tabele, noga).
import { asciiIme, CRTA, prenesiDatoteko, Pisec, type Stolpec, type Vrstica } from "./porociloPdf";
import type { Predelava, PredelavaVrstica, VrniVrstica } from "./predelava";
import { formatNum } from "./stevila";

/** Zamik hierarhije v nazivu (tabela PDF nima zamika celic). */
const zamik = (globina: number, t: string) => `${"› ".repeat(Math.max(0, globina))}${t}`;

/** Ukrep potrebe z razdelitvijo, če je del na zalogi (brez podvajanja vrstic). */
function ukrep(r: PredelavaVrstica) {
  const ostalo = r.sestavi + r.manjka;
  const glavni = r.ukrep === "proizvodnja" ? "PN" : r.ukrep === "nabava" ? (r.sifra.startsWith("098") ? "Naroči (kooperacija)" : "Naroči") : r.ukrep === "barvanje" ? "Nov kos + barvanje" : "Iz skladišča";
  if (r.ukrep === "skladisce" || r.prevzem < 1e-9) return glavni;
  return `${formatNum(r.prevzem)} iz skladišča, ${formatNum(ostalo)} ${glavni === "PN" ? "PN" : glavni.toLowerCase()}`;
}

function vrnitev(r: VrniVrstica) {
  if (r.vSestavu) return "v sestavu";
  if (r.celota) return "Vrni cel sestav";
  return { vrni: "Vrni", barvan: "Vrni (barvan kos)", presodi: "Presodi", izkljuceno: "Ne vračaj (izključeno)" }[r.vrsta];
}

/** Hierarhija je samo v zamiku naziva (nivo kosovnice): sestav je krepka vrstica, ne skupina,
 * da je jasno, kje se sestav konča (npr. črpalka na 1. nivoju za razstavljenimi vrati). */
function potrebe(p: Predelava): Vrstica[] {
  const imaOtroke = new Set(p.vrstice.map(r => r.stars));
  return p.vrstice.filter(r => r.ukrep !== "sestav" || imaOtroke.has(r.id)).map(r => r.ukrep === "sestav"
    ? { celice: [r.sifra, zamik(r.nivo - 1, r.naziv), "", "", "Sestav ostane, zamenjaj spodnje dele"], poudari: [1, 4] }
    : { celice: [r.sifra, zamik(r.nivo - 1, r.naziv), formatNum(r.potreba), r.zaloga?.em ?? "", ukrep(r)], poudari: r.sestav || r.ukrep === "proizvodnja" ? [1, 4] : [4] });
}

function vracilo(p: Predelava): Vrstica[] {
  return p.vrni.map(r => r.sestav
    ? { celice: [r.sifra, zamik(r.nivo - 1, r.naziv), "", "Razstavi, vrni spodnje dele"], poudari: [1, 3] }
    : { celice: [r.sifra, zamik(r.nivo - 1, r.naziv), formatNum(r.kolicina), vrnitev(r)], poudari: r.vSestavu ? [] : r.celota ? [1, 3] : [3] });
}

/** Številka naloga dobi oznako DN, kratek tekst ostane, kot je. */
const oznakaNaloga = (nalog: string) => (/^\d+$/.test(nalog) ? `DN ${nalog}` : nalog);

/** Komentar je vedno zadnji razdelek: vpisano besedilo in prazne črte za ročni vpis. */
function komentar(w: Pisec, besedilo: string) {
  const RAZMIK = 20, NAJMANJ = 3, NAJVEC = 6, besediloH = besedilo ? 30 : 0;
  // Porabi prostor, ki ostane na strani (glava razdelka + noga ~ 95 pt); na novo stran šele, ko ni prostora za 3 črte.
  const prosto = Math.floor((w.y - 95 - besediloH) / RAZMIK);
  const crt = prosto >= NAJMANJ ? Math.min(NAJVEC, prosto) : NAJVEC;
  w.razdelek("Komentar", "zapisnik", besediloH + Math.min(crt, NAJMANJ) * RAZMIK);
  if (besedilo) w.besedilo(besedilo);
  for (let i = 0; i < crt; i++) {
    w.prostor(RAZMIK);
    w.y -= RAZMIK;
    w.stran.drawRectangle({ x: w.levo, y: w.y + 4, width: w.sirina, height: 0.6, color: CRTA });
  }
}

export async function predelavaPdf(p: Predelava, nalogVhod: string, komentarVhod = ""): Promise<Blob> {
  const nalog = nalogVhod.trim();
  const naslov = `Predelava ${p.vir} → ${p.cilj}`;
  const w = await Pisec.ustvari(naslov);
  w.glava(nalog ? `Predelava · ${oznakaNaloga(nalog)}` : "Predelava");
  w.naslov(naslov, `${p.virNaziv} → ${p.ciljNaziv}`);

  w.razdelek("Osnovni podatki", "podatki");
  w.pari([
    ["Delovni nalog", nalog || "________"], ["Količina", `${formatNum(p.kolicina)} kos`],
    ["Obstoječi izdelek", `${p.vir} ${p.virNaziv}`], ["Novi izdelek", `${p.cilj} ${p.ciljNaziv}`],
    ["Datum", new Date().toLocaleDateString("sl-SI")],
  ]);

  const sP: Stolpec[] = [{ naslov: "Šifra", sirina: 17 }, { naslov: "Naziv", sirina: 50 }, { naslov: "Kol.", sirina: 7, desno: true }, { naslov: "EM", sirina: 6 }, { naslov: "Ukrep", sirina: 28 }];
  const vP = potrebe(p);
  w.razdelek("1  Potrebujem", "paket", Math.min(w.visinaTabele(sP, vP.slice(0, 6)), 200), `${p.vrstice.filter(r => r.ukrep !== "sestav").length}`);
  if (vP.length) w.tabela(sP, vP); else w.besedilo("Za predelavo ni potrebnih novih delov.");

  const sV: Stolpec[] = [{ naslov: "Šifra", sirina: 17 }, { naslov: "Naziv", sirina: 56 }, { naslov: "Kol.", sirina: 7, desno: true }, { naslov: "Vrni", sirina: 26 }];
  const vV = vracilo(p);
  w.razdelek("2  Odmontiraj in vrni v skladišče", "akcije", Math.min(w.visinaTabele(sV, vV.slice(0, 6)), 200), `${p.vrni.filter(r => !r.sestav && !r.vSestavu).length}`);
  if (vV.length) w.tabela(sV, vV); else w.besedilo("Iz obstoječega izdelka ni treba nič odmontirati.");

  if (p.barvanje.length) {
    const sB: Stolpec[] = [{ naslov: "Barvan kos", sirina: 17 }, { naslov: "Naziv", sirina: 44 }, { naslov: "Kol.", sirina: 7, desno: true }, { naslov: "Pošlji na barvanje", sirina: 34 }];
    const vB: Vrstica[] = p.barvanje.map(b => ({ celice: [b.sifra, b.naziv, formatNum(b.kolicina), b.vrsta === "izdelek" ? (b.izvor === "nov" ? "Na novo sestavljen izdelek" : `Cel izdelek ${b.izvor}`) : `${b.osnova} ${b.osnovaNaziv}`] }));
    w.razdelek("3  Pošlji na barvanje", "slike", Math.min(w.visinaTabele(sB, vB.slice(0, 6)), 200), `${vB.length}`);
    w.tabela(sB, vB);
  }
  komentar(w, komentarVhod.trim());
  return w.koncaj(`FINES d.o.o. | Production | ${naslov}${nalog ? ` | ${oznakaNaloga(nalog)}` : ""}`);
}

export async function prenesiPredelavoPdf(p: Predelava, nalog: string, komentar = "") {
  prenesiDatoteko(await predelavaPdf(p, nalog, komentar), `${asciiIme(`Predelava_${p.vir}_v_${p.cilj}${nalog.trim() ? `_${oznakaNaloga(nalog.trim())}` : ""}`)}.pdf`);
}
