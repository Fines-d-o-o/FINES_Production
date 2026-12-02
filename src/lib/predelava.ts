import type { Vozlisce, ZalogaKosa } from "./kosovnice";

const EPS = 1e-8;
export type PredelavaVrstica = {
  id: number; stars: number | null; nivo: number; pot: string; sifra: string; naziv: string;
  cilj: number; ponovno: number; potreba: number; prevzem: number; manjka: number;
  sestav: boolean; sestavi: number; zaloga: ZalogaKosa | null; opomba: string;
  /** Glavni ukrep za preostalo kolicino (prevzem iz zaloge je v stolpcu prevzem). */
  ukrep: Ukrep;
  /** Sifra proizvodnega naloga / barvanja, za katerega je vrstica material; null = montaza predelave. */
  za: string | null;
};
/** Kam gre vrstica v administrativnem sistemu. Klasifikacije do 095 so material
 * (skladisce), 098 kooperacija (skladisce), 096/097/099 se izdelajo v proizvodnji.
 * "sestav" = obstojeci sestav ostane, zamenjajo se samo deli pod njim (brez PN). */
export type Ukrep = "skladisce" | "nabava" | "proizvodnja" | "barvanje" | "sestav";
export const UKREP_OZNAKA: Record<Ukrep, string> = { skladisce: "Iz skladišča", nabava: "Naroči", proizvodnja: "Proizvodnja (PN)", barvanje: "Barvanje", sestav: "Sestav ostane" };
/** Kos iz obstojecega izdelka, ki ga v ciljnem ne potrebujemo. */
export type VrniVrstica = {
  id: number; stars: number | null; nivo: number; pot: string; sifra: string; naziv: string;
  kolicina: number; sestav: boolean; vrsta: "vrni" | "barvan" | "presodi" | "izkljuceno"; opomba: string;
  /** Nedotaknjen sestav: vrne se cel ali (po izbiri) po delih. Deli so v seznamu zaradi hierarhije. */
  celota: boolean;
  /** Del sestava, ki se vrne cel - ni posebej na vracilu. */
  vSestavu: boolean;
  /** Navodilo, ce se vrstica vraca sama (ne v sestavu). */
  opombaDela: string;
};
/** Nacin vracila nedotaknjenih sestavov: privzeto cel, `razstavi` = id-ji, ki se vrnejo po delih. */
export function razstaviVrni(vrni: VrniVrstica[], razstavi: ReadonlySet<number> = new Set()): VrniVrstica[] {
  const vCelem = new Set<number>();
  return vrni.map(r => {
    if (r.stars !== null && vCelem.has(r.stars)) { vCelem.add(r.id); return { ...r, vSestavu: true, sestav: false, opomba: "Vrne se v sestavu" }; }
    if (r.celota && !razstavi.has(r.id)) { vCelem.add(r.id); return { ...r, vSestavu: false, sestav: false, opomba: r.opombaDela }; }
    if (r.celota) return { ...r, vSestavu: false, sestav: true, opomba: "Razstavi - vrni posamezne dele spodaj" };
    return { ...r, vSestavu: false, opomba: r.opombaDela };
  });
}
/** Barvanje nebarvanega kosa ali celega izdelka (podstavki). Prebarvanje ni dovoljeno. */
export type BarvanjeVrstica = {
  sifra: string; naziv: string; osnova: string; osnovaNaziv: string; kolicina: number;
  vrsta: "kos" | "izdelek"; izvor: string; virPot: string; ciljPot: string;
};
export type Predelava = {
  vir: string; cilj: string; virNaziv: string; ciljNaziv: string; kolicina: number; polizdelkiCeli: boolean; vrstice: PredelavaVrstica[];
  uporabljeno: { sifra: string; naziv: string; kolicina: number; virPot: string; ciljPot: string }[];
  barvanje: BarvanjeVrstica[]; vrni: VrniVrstica[];
  /** Predlagani pari [id potrebe, id vrstice za vracilo]: istovrsten del v istem paru sestavov.
   * Ce potrebe ne potrebujes, njen par ostane v izdelku. */
  pari: [number, number][];
  /** [id ciljnega sestava, ki ostane, id obstojecega sestava v vracilu]: ce v sestavu kaj odkljukas,
   * se iz obstojecega vrnejo samo pari se potrebnih delov, ostali deli ostanejo v izdelku. */
  sestavPari: [number, number][];
  /** Kar je uporabnik izlocil iz izpisa (samo po izbiri v aplikaciji, ne shranjuje se). */
  izpusceno: { potrebe: PredelavaVrstica[]; vrni: (VrniVrstica & { namesto: string | null })[] };
};
type Del = { n: Vozlisce; stars: Del | null; otroci: Del[]; pot: string; podpis: string; teza: number; qty: number; ostanek: number; ponovno: number; barvanje: number };

const klas = (n: Vozlisce) => n.klasifikat ?? n.sifra.split("-")[0];
/** Barvanje je v kosovnici zapisano kot 097 "... - barvanje ..." z enim otrokom:
 * nebarvanim kosom. Iz barvanega kosa ne moremo dobiti nebarvanega, zato je
 * ovoj barvanja vedno meja, ne glede na nastavitev polizdelkov. */
export const jeBarvanje = (n: Vozlisce) => klas(n) === "097" && n.otroci.length === 1 && /barvan/i.test(n.naziv);
/** Barva izdelka iz naziva: UP1, UP2, RAL ..., DB 703; prazno = nebarvan. */
export function barvaIzdelka(naziv: string): string {
  const m = naziv.match(/\bUP\s?\d?\b|\bRAL\s?\d{4}\b|\bDB[\s-]?\d{3}\b/i);
  return m ? m[0].replace(/[\s-]/g, "").toUpperCase() : "";
}
/** Barvan izdelek, ki v kosovnici vsebuje samo nebarvanega (npr. 100-330.000100 → 100-330). */
const ovojIzdelka = (barvan: Vozlisce, nebarvan: Vozlisce) => barvan.otroci.length === 1 && barvan.otroci[0].sifra === nebarvan.sifra;
/** Cel izdelek se barva: podstavki (kosovnica barvane in nebarvane izvedbe je enaka)
 * in izdelki, katerih barvana izvedba vsebuje samo nebarvano (ovoj izdelka). */
export const barvaCelIzdelek = (vir: Vozlisce, cilj: Vozlisce) => barvaIzdelka(vir.naziv) !== barvaIzdelka(cilj.naziv)
  && ((/^(unikat\s*-\s*)?podstavek/i.test(vir.naziv) && /^(unikat\s*-\s*)?podstavek/i.test(cilj.naziv)) || ovojIzdelka(vir, cilj) || ovojIzdelka(cilj, vir));

/** Skupne celotne sestave najprej ohranimo, sele nato iscemo skupne dele
 * razlicnih sestavov. Poraba sestava hkrati odstrani njegove otroke iz zaloge
 * za ponovno uporabo. Ujemanje ni vezano na imena ali pot sestava. Kar ostane
 * v obstojecem izdelku, je seznam za odmontiranje / vracilo. */
export function izracunajPredelavo(vir: Vozlisce, cilj: Vozlisce, kolicina: number, zaloga: Map<string, ZalogaKosa>, izkljuci: string[] = [], polizdelkiCeli = true): Predelava {
  if (!Number.isSafeInteger(kolicina) || kolicina < 1 || kolicina > 10000) throw new Error("Količina predelave mora biti celo število od 1 do 10000.");
  const brezPonovne = new Set(izkljuci);
  // V tem ERP sta 096 obdelan del/pločevina in 097 zvarjenec. Različnega
  // zvarjenca ne moremo razstaviti nazaj v uporabno surovino. Nastavitev je izklopljiva.
  const meja = (n: Vozlisce) => jeBarvanje(n) || (polizdelkiCeli && ["096", "097"].includes(klas(n)));
  function pripravi(koren: Vozlisce) {
    const vsi: Del[] = [];
    function ustvari(n: Vozlisce, stars: Del | null, qty: number): Del {
      const d: Del = { n, stars, otroci: [], pot: stars ? `${stars.pot} / ${n.sifra}` : n.sifra, podpis: "", teza: 1, qty, ostanek: qty, ponovno: 0, barvanje: 0 };
      d.otroci = n.otroci.map(o => ustvari(o, d, qty * o.kolicina));
      const podpisOtrok = new Map<string, number>();
      for (const o of d.otroci) podpisOtrok.set(o.podpis, (podpisOtrok.get(o.podpis) ?? 0) + o.n.kolicina);
      // Izkljucitev otroka iz ponovne uporabe prepreči tudi ponovno uporabo celotnega starsa.
      const blokiran = brezPonovne.has(n.sifra) || d.otroci.some(o => !o.podpis);
      d.podpis = blokiran ? "" : JSON.stringify([n.sifra, [...podpisOtrok].sort(([a], [b]) => a.localeCompare(b)).map(([s, q]) => [s, Number(q.toPrecision(12))])]);
      d.teza += d.otroci.reduce((s, o) => s + o.teza, 0);
      vsi.push(d);
      return d;
    }
    const korenDel = ustvari(koren, null, kolicina);
    return { vsi: vsi.filter(d => {
      if (d === korenDel) return false;
      for (let p = d.stars; p && p !== korenDel; p = p.stars) if (meja(p.n)) return false;
      return true;
    }), koren: korenDel };
  }
  const a = pripravi(vir), b = pripravi(cilj);
  // Barvanega podstavka ne moremo uporabiti kot nebarvanega ali ga prebarvati:
  // ciljni se sestavi na novo, obstojeci gre cel na vracilo.
  const celIzdelek = barvaCelIzdelek(vir, cilj), virBarvan = celIzdelek && !!barvaIzdelka(vir.naziv);
  const podpisVir = new Map<string, Del[]>();
  // Obstojeci izdelek kot celota (ovoj izdelka: barvana izvedba vsebuje nebarvano).
  if (!virBarvan) for (const d of [a.koren, ...a.vsi]) if (d.podpis) podpisVir.set(d.podpis, [...(podpisVir.get(d.podpis) ?? []), d]);
  const uporabljeno: Predelava["uporabljeno"] = [];
  const barvanje: BarvanjeVrstica[] = [];
  // Kateri obstojeci sestav nadomesti ciljnega (po porabljenih skupnih delih).
  const protiStars = new Map<Del, Map<Del, number>>();
  function zabelezi(t: Del, s: Del) {
    if (!t.stars || !s.stars) return;
    const m = protiStars.get(t.stars) ?? new Map<Del, number>();
    m.set(s.stars, (m.get(s.stars) ?? 0) + 1); protiStars.set(t.stars, m);
  }
  function porabi(d: Del, qty: number) {
    d.ostanek = Math.max(0, d.ostanek - qty);
    for (const o of d.otroci) porabi(o, qty * o.n.kolicina);
  }
  // Vsak stars ima vecjo tezo od vseh svojih otrok, zato se po porabi
  // otroka noben njegov prednik ne more ponovno uporabiti kot celota.
  const poTezi = [...b.vsi].sort((x, y) => y.teza - x.teza || x.n.vrstica - y.n.vrstica);
  for (const d of poTezi) {
    if (!d.podpis || d.ostanek < EPS) continue;
    for (const s of podpisVir.get(d.podpis) ?? []) {
      const qty = Math.min(d.ostanek, s.ostanek);
      if (qty < EPS) continue;
      porabi(s, qty); porabi(d, qty); d.ponovno += qty; zabelezi(d, s);
      uporabljeno.push({ sifra: d.n.sifra, naziv: d.n.naziv, kolicina: qty, virPot: s.pot, ciljPot: d.pot });
      if (d.ostanek < EPS) break;
    }
  }
  // Barvani kos, ki ga ni v obstojecem izdelku: poiscemo enak nebarvan kos in
  // ga posljemo na barvanje. Prebarvanje drugace barvanega kosa ni dovoljeno.
  // Enaki nebarvani deli so ze porabljeni za nebarvane potrebe.
  // Kos, iz katerega so ze vzeli dele, ni vec cel - ne posljemo ga na barvanje.
  const izkljucenSpodaj = (d: Del): boolean => brezPonovne.has(d.n.sifra) || d.otroci.some(izkljucenSpodaj);
  const cel = (d: Del): boolean => d.otroci.every(o => Math.abs(o.ostanek - d.ostanek * o.n.kolicina) < 1e-6 && cel(o));
  for (const d of poTezi) {
    if (!jeBarvanje(d.n) || d.ostanek < EPS) continue;
    const osnova = d.otroci[0], k = osnova.n.kolicina;
    if (!osnova.podpis || k < EPS) continue;
    for (const s of podpisVir.get(osnova.podpis) ?? []) {
      if (!cel(s)) continue;
      const qty = Math.min(d.ostanek, s.ostanek / k);
      if (qty < EPS) continue;
      porabi(s, qty * k); porabi(d, qty); d.barvanje += qty; zabelezi(d, s);
      barvanje.push({ sifra: d.n.sifra, naziv: d.n.naziv, osnova: osnova.n.sifra, osnovaNaziv: osnova.n.naziv, kolicina: qty * k, vrsta: "kos", izvor: osnova.n.sifra, virPot: s.pot, ciljPot: d.pot });
      if (d.ostanek < EPS) break;
    }
  }
  if (celIzdelek && barvaIzdelka(cilj.naziv)) barvanje.push({ sifra: cilj.sifra, naziv: cilj.naziv, osnova: virBarvan ? "" : vir.sifra, osnovaNaziv: virBarvan ? "Na novo sestavljen podstavek" : vir.naziv, kolicina, vrsta: "izdelek", izvor: virBarvan ? "nov" : vir.sifra, virPot: vir.sifra, ciljPot: cilj.sifra });

  const naVoljo = new Map([...zaloga].map(([s, z]) => [s, Math.max(0, Math.min(z.zaloga, z.razpolozljiva))]));
  const vrstice: PredelavaVrstica[] = [];
  function vsebujePonovno(d: Del): boolean { return d.ponovno + d.barvanje > EPS || d.otroci.some(vsebujePonovno); }
  const proizvodnja = (d: Del) => d.otroci.length > 0 || ["096", "097", "099"].includes(klas(d.n));
  const potrebaDel = new Map<number, Del>();
  function obisk(d: Del, stars: number | null, nivo: number, faktor: number, za: string | null) {
    const qty = d.ostanek * faktor;
    if (qty < EPS) return;
    const z = zaloga.get(d.n.sifra) ?? null;
    let prosto = naVoljo.get(d.n.sifra) ?? 0;
    if (/^(kos|kom|pcs)$/i.test(z?.em ?? "")) prosto = Math.floor(prosto);
    // Ce bomo uporabili skupne otroke, ne narocimo hkrati novega celotnega
    // sestava. S tem obdrzimo veljavnost ze razporejene ponovne uporabe.
    const skupniOtroci = d.otroci.some(vsebujePonovno);
    const prevzem = skupniOtroci ? 0 : Math.min(qty, prosto);
    naVoljo.set(d.n.sifra, prosto - prevzem);
    const preostalo = Math.max(0, qty - prevzem);
    const sestav = d.otroci.length > 0 && !meja(d.n);
    const k = klas(d.n);
    const ukrep: Ukrep = sestav && skupniOtroci ? ["096", "097"].includes(k) ? "proizvodnja" : "sestav"
      : preostalo < EPS ? "skladisce" : jeBarvanje(d.n) ? "barvanje" : proizvodnja(d) ? "proizvodnja" : "nabava";
    const delnoIzZaloge = prevzem > EPS && preostalo > EPS ? `; ${Number(prevzem.toPrecision(6))} iz zaloge` : "";
    potrebaDel.set(d.n.vrstica, d);
    vrstice.push({ id: d.n.vrstica, stars, nivo, pot: d.pot, sifra: d.n.sifra, naziv: d.n.naziv, cilj: d.qty, ponovno: d.ponovno + d.barvanje, potreba: qty, prevzem, manjka: sestav ? 0 : preostalo, sestav, sestavi: sestav ? preostalo : 0, zaloga: z, ukrep, za,
      opomba: ukrep === "sestav" ? "Obstoječi sestav ostane; zamenjaj samo spodnje dele"
        : ukrep === "skladisce" ? d.otroci.length ? "Prevzemi celoten sestav / polizdelek iz skladišča" : "Prevzemi iz skladišča"
        : ukrep === "barvanje" ? `Pošlji ${d.otroci[0].n.sifra} na barvanje${delnoIzZaloge}`
        : ukrep === "proizvodnja" ? skupniOtroci ? "Predelaj polizdelek s skupnimi deli; spodaj manjkajoči deli" : `Odpri PN${d.otroci.length ? "; spodaj material in deli zanj" : ""}${delnoIzZaloge}`
        : `Manjka v skladišču - naroči${k === "098" ? " (kooperacija)" : ""}${delnoIzZaloge}` });
    const naprej = ukrep === "proizvodnja" || ukrep === "barvanje" ? d.n.sifra : za;
    // Tudi polizdelek ali barvan kos, ki ga ni na zalogi, razclenimo do materiala za PN.
    if (preostalo > EPS) for (const o of d.otroci) obisk(o, d.n.vrstica, nivo + 1, faktor * preostalo / qty, naprej);
  }
  for (const d of b.koren.otroci) obisk(d, null, 1, 1, null);

  // Ostanek obstojecega izdelka. Nedotaknjen sestav vrnemo kot celoto,
  // delno razstavljenega razvijemo do kosov, ki ostanejo.

  const vrniDel = new Map<number, Del>();
  function vrniObisk(d: Del, stars: number | null, nivo: number): VrniVrstica[] {
    if (d.ostanek < EPS) return [];
    vrniDel.set(d.n.vrstica, d);
    const nedotaknjen = cel(d) && !izkljucenSpodaj(d);
    // Delno razstavljenega zvarjenca / obdelanega dela ne razvijamo do surovin.
    const presodi = !nedotaknjen && !meja(d.n) && d.otroci.length > 0 && ["096", "097"].includes(klas(d.n));
    const razvij = d.otroci.length > 0 && !meja(d.n) && !nedotaknjen && !presodi;
    // Nedotaknjen sestav ima pod sabo svoje dele: vrne se cel ali po delih (izbira uporabnika).
    const celota = d.otroci.length > 0 && !meja(d.n) && nedotaknjen;
    const spodaj = razvij || celota ? d.otroci.flatMap(o => vrniObisk(o, d.n.vrstica, nivo + 1)) : [];
    // Sestav, ki so mu vzeli vse dele, je razstavljen - nima česa vrniti.
    if (razvij && !spodaj.length) return [];
    const vrsta: VrniVrstica["vrsta"] = brezPonovne.has(d.n.sifra) ? "izkljuceno" : !razvij && izkljucenSpodaj(d) ? "presodi" : jeBarvanje(d.n) ? "barvan" : presodi ? "presodi" : "vrni";
    const opomba = vrsta === "izkljuceno" ? "Izključeno iz ponovne uporabe (poškodovano / ostane) - ne vračaj v skladišče"
        : vrsta === "barvan" ? "Barvan kos - vrni; uporaben le za enako barvano izvedbo"
        : vrsta === "presodi" ? izkljucenSpodaj(d) && !presodi ? "Vsebuje izključen del - presodi, kaj je uporabno" : "Delno razstavljen polizdelek - presodi, kaj od ostanka je uporabno"
        : razvij ? "Delno razstavljen sestav - spodaj so deli, ki ostanejo" : d.otroci.length ? "Odmontiraj in vrni celoten sestav v skladišče" : "Odmontiraj in vrni v skladišče";
    return [{ id: d.n.vrstica, stars, nivo, pot: d.pot, sifra: d.n.sifra, naziv: d.n.naziv, kolicina: d.ostanek, sestav: razvij, vrsta, opomba, celota, vSestavu: false, opombaDela: opomba }, ...spodaj];
  }
  const vrni: VrniVrstica[] = virBarvan
    ? [{ id: vir.vrstica, stars: null, nivo: 1, pot: vir.sifra, sifra: vir.sifra, naziv: vir.naziv, kolicina, sestav: false, vrsta: "barvan", celota: false, vSestavu: false,
      opomba: "Barvan podstavek - vrni celega; ni ga mogoče uporabiti kot nebarvanega ali prebarvati", opombaDela: "Barvan podstavek - vrni celega; ni ga mogoče uporabiti kot nebarvanega ali prebarvati" }]
    : razstaviVrni(a.koren.otroci.flatMap(d => vrniObisk(d, null, 1)));
  return { vir: vir.sifra, cilj: cilj.sifra, virNaziv: vir.naziv, ciljNaziv: cilj.naziv, kolicina, polizdelkiCeli, vrstice, uporabljeno, barvanje, vrni,
    ...predlagajPare(vrstice, vrni, potrebaDel, vrniDel, protiStars, b.koren, a.koren), izpusceno: { potrebe: [], vrni: [] } };
}

const besede = (t: string) => new Set(t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z]+/)
  .filter(w => w.length >= 3 && !["barvanje", "sestav", "zvarjenec"].includes(w)));
/** Kateri ostanek obstojecega izdelka nadomesti ciljni del: v paru sestavov
 * (dolocen po porabljenih skupnih delih) istovrsten del (ista klasifikacija,
 * pri barvanju klasifikacija osnove) z najbolj podobnim nazivom. Vsak del najvec enkrat. */
function predlagajPare(vrstice: PredelavaVrstica[], vrni: VrniVrstica[], potrebaDel: Map<number, Del>, vrniDel: Map<number, Del>, protiStars: Map<Del, Map<Del, number>>, korenB: Del, korenA: Del): { pari: [number, number][]; sestavPari: [number, number][] } {
  const druzina = (d: Del) => klas(jeBarvanje(d.n) ? d.otroci[0].n : d.n);
  const par = (t: Del) => {
    const m = protiStars.get(t);
    if (!m) return t === korenB ? korenA : null;
    return [...m].sort((x, y) => y[1] - x[1])[0][0];
  };
  const kandidati: { n: number; v: number; ocena: number }[] = [];
  for (const r of vrstice) {
    const t = potrebaDel.get(r.id), sp = t?.stars ? par(t.stars) : null;
    if (!t || !sp) continue;
    const bt = besede(t.n.naziv);
    for (const v of vrni) {
      const s = vrniDel.get(v.id);
      if (!s || s.stars !== sp || druzina(s) !== druzina(t)) continue;
      const bs = besede(s.n.naziv), skupne = [...bt].filter(w => bs.has(w)).length;
      if (!skupne) continue;
      kandidati.push({ n: r.id, v: v.id, ocena: skupne / (bt.size + bs.size - skupne) + (Math.abs(v.kolicina - r.potreba) < 1e-6 ? 0.05 : 0) });
    }
  }
  const potrebe = new Set<number>(), vracila = new Set<number>(), out: [number, number][] = [];
  for (const k of kandidati.sort((x, y) => y.ocena - x.ocena)) {
    if (potrebe.has(k.n) || vracila.has(k.v)) continue;
    potrebe.add(k.n); vracila.add(k.v); out.push([k.n, k.v]);
  }
  const vVrnitvi = new Set(vrni.map(v => v.id)), sestavPari: [number, number][] = [];
  for (const r of vrstice) {
    const t = potrebaDel.get(r.id), sp = r.ukrep === "sestav" && t ? par(t) : null;
    if (sp && vVrnitvi.has(sp.n.vrstica)) sestavPari.push([r.id, sp.n.vrstica]);
  }
  return { pari: out, sestavPari };
}

/** Izbira v aplikaciji (ne shranjuje se): vrstice potreb, ki jih ne potrebujes
 * (z vsemi spodnjimi), in rocni popravki vracila (true = ostane v izdelku).
 * Par izlocene potrebe samodejno ostane v izdelku. Vrne izpis brez izpuscenega.
 * Vracilo brez izbranih prednikov ni mogoce (UI ob vkljucitvi odpre prednike). */
export function izberiPredelavo(p: Predelava, brez: ReadonlySet<number>, rocno: ReadonlyMap<number, boolean> = new Map(), razstavi: ReadonlySet<number> = new Set()): Predelava & { ostane: Set<number>; izloceno: Set<number> } {
  p = { ...p, vrni: razstaviVrni(p.vrni, razstavi) };
  const izloceno = new Set<number>();
  for (const r of p.vrstice) if (brez.has(r.id) || (r.stars !== null && izloceno.has(r.stars))) izloceno.add(r.id);
  const sifra = new Map(p.vrstice.map(r => [r.id, r.sifra])), namesto = new Map<number, string>();
  for (const [n, v] of p.pari) if (izloceno.has(n)) namesto.set(v, sifra.get(n) ?? "");
  // Ce v sestavu, ki ostane, kaj odkljukas, ves bolje od kosovnice: iz obstojecega sestava
  // se vrnejo samo pari se potrebnih delov, deli brez para ostanejo v izdelku.
  const vracaPar = new Set(p.pari.filter(([n]) => !izloceno.has(n)).map(([, v]) => v)), brezPara = new Set<number>();
  for (const [t, sv] of p.sestavPari) if (!izloceno.has(t) && p.vrstice.some(r => r.stars === t && izloceno.has(r.id)))
    for (const r of p.vrni) if (r.stars === sv && !vracaPar.has(r.id)) brezPara.add(r.id);
  const ostane = new Set<number>();
  for (const r of p.vrni) if (rocno.get(r.id) ?? (namesto.has(r.id) || brezPara.has(r.id) || (r.stars !== null && ostane.has(r.stars)))) ostane.add(r.id);
  // Razstavljen sestav, katerega vsi preostali deli ostanejo, ni vec na seznamu za vracilo.
  for (const r of [...p.vrni].reverse()) {
    const otroci = p.vrni.filter(o => o.stars === r.id);
    if (r.sestav && !rocno.has(r.id) && otroci.length && otroci.every(o => ostane.has(o.id))) ostane.add(r.id);
  }
  return { ...p, ostane, izloceno,
    vrstice: p.vrstice.filter(r => !izloceno.has(r.id)), vrni: p.vrni.filter(r => !ostane.has(r.id)),
    izpusceno: { potrebe: p.vrstice.filter(r => izloceno.has(r.id)), vrni: p.vrni.filter(r => ostane.has(r.id)).map(r => ({ ...r, namesto: namesto.get(r.id) ?? null })) } };
}

/** Opozorila, ki jih iz kosovnic lahko zaznamo: zelo kratka kosovnica
 * (nepopoln izvoz ERP) in razlicna barva v nazivu brez barvanja v kosovnici. */
export function opozorilaPredelave(ident1: Vozlisce, ident2: Vozlisce): string[] {
  const vsi = (n: Vozlisce): Vozlisce[] => [n, ...n.otroci.flatMap(vsi)];
  const v1 = vsi(ident1), v2 = vsi(ident2), out: string[] = [];
  const [manj, vec] = v1.length <= v2.length ? [[ident1, v1], [ident2, v2]] as const : [[ident2, v2], [ident1, v1]] as const;
  if (manj[1].length - 1 < 10 && vec[1].length > 5 * manj[1].length) out.push(`Kosovnica ${manj[0].sifra} ima samo ${manj[1].length - 1} postavk (${vec[0].sifra}: ${vec[1].length - 1}). Verjetno je v ERP nepopolna, zato načrt predelave ni zanesljiv.`);
  const barva = (n: Vozlisce) => barvaIzdelka(n.naziv) || "nebarvana";
  const ovoji = (v: Vozlisce[]) => [...new Set(v.filter(jeBarvanje).map(n => n.sifra))].sort().join();
  if (barva(ident1) !== barva(ident2) && ovoji(v1) === ovoji(v2) && !barvaCelIzdelek(ident1, ident2)) out.push(`Izvedbi se razlikujeta po barvi (${barva(ident1)} / ${barva(ident2)}), kosovnici pa ne vsebujeta razlike v barvanju (097 "- barvanje"). Barvani kosi iz kosovnice niso razvidni - preveri jih ročno ali dopolni kosovnico v ERP.`);
  return out;
}
