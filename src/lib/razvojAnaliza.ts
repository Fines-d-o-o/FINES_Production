// RAZVOJ → Analiza kosovnic: pravila, ki iščejo verjetne napake v enonivojskih kosovnicah.
//
// Vsaka ugotovitev je pri kosovnici (sestavu), v kateri je - sestav, uporabljen v 300 pečeh, se pokaže enkrat
// (z "uporabljen v N izdelkih"), ne 300-krat. Pravila so umerjena na podatkih iz ERP (3. 12. 2026):
//   sestav brez kosovnice 19, polizdelek 096 brez materiala 1.733 (sistemsko - privzeto skrito), status
//   komponente ~330, dolžina razreza ~10, manjka glede na sorodne ~100, količina drugačna od sorodnih ~70.
// Pravila so hevristike - zato ima vsaka ugotovitev pojasnilo, zakaj je bila najdena.

import type { PraviloPara } from "./razvojSpremljevalci";
import {
  jeAktiven,
  kodeModela,
  razvijDoKosov,
  steblo,
  type Baza,
  type IdentR,
  type Sorodna,
} from "./razvojKosovnice";
import { formatNum } from "./stevila";

export type Resnost = "napaka" | "opozorilo" | "namig";
export type Skupina = "struktura" | "kolicine" | "status" | "sorodni" | "spremljevalci" | "proizvodnja" | "pravila";

export type KodaPravila =
  | "SESTAV_BREZ"
  | "POLIZDELEK_BREZ"
  | "PODVOJENA"
  | "BREZ_SIFRE"
  | "VRSTA"
  | "IDENT_NI"
  | "CIKEL"
  | "KOL_NIC"
  | "DOLZINA_MALO"
  | "DOLZINA_VEC"
  | "STATUS_NEAKTIVEN"
  | "STATUS_NEPOTRJEN"
  | "DRUZINA"
  | "SOR_MANJKA"
  | "SOR_KOLICINA"
  | "SOR_FAKTOR"
  | "PORABA_VEC"
  | "PORABA_MANJ"
  | "SOR_OZNAKA"
  | "SPREM_MANJKA"
  | "SPREM_KOLICINA"
  | "PORABA_PREVERI"
  | "PORABA_NAMIG"
  | "RAZVOJ_PRAVILO";

export type Pravilo = {
  naslov: string;
  skupina: Skupina;
  resnost: Resnost;
  /** Kaj pravilo preveri (za pojasnilo "i" in izvoz). */
  opis: string;
  /** Privzeto prikazano. */
  privzeto: boolean;
};

export const PRAVILA: Record<KodaPravila, Pravilo> = {
  SESTAV_BREZ: { naslov: "Sestav brez kosovnice", skupina: "struktura", resnost: "napaka", privzeto: true, opis: "Komponenta je sestav ali zvarjenec (097 / 099), a pod njim ni nobene komponente." },
  POLIZDELEK_BREZ: { naslov: "Polizdelek 096 brez materiala", skupina: "struktura", resnost: "namig", privzeto: false, opis: "Polizdelek 096 nima materiala (pločevina, cev ...). Pri pločevinastih delih je to pogosto namerno, zato privzeto skrito." },
  PODVOJENA: { naslov: "Podvojena postavka", skupina: "struktura", resnost: "opozorilo", privzeto: true, opis: "Isti ident je v isti kosovnici večkrat - združi v eno postavko s skupno količino." },
  BREZ_SIFRE: { naslov: "Brez proizvodne šifre", skupina: "struktura", resnost: "napaka", privzeto: true, opis: "Postavka v izvozu nima proizvodne šifre (samo RISP šifro)." },
  VRSTA: { naslov: "Nenavadna vrsta", skupina: "struktura", resnost: "opozorilo", privzeto: true, opis: "Vrsta postavke ni P (polizdelek), M (material) ali I (izdelek)." },
  IDENT_NI: { naslov: "Ident ni v šifrantu", skupina: "struktura", resnost: "opozorilo", privzeto: true, opis: "Komponente ni v izvozu identov (Identi.xlsx)." },
  CIKEL: { naslov: "Krožna kosovnica", skupina: "struktura", resnost: "napaka", privzeto: true, opis: "Sestav posredno vsebuje samega sebe." },
  KOL_NIC: { naslov: "Količina 0", skupina: "kolicine", resnost: "napaka", privzeto: true, opis: "Komponenta ima količino 0." },
  DOLZINA_MALO: { naslov: "Premalo materiala za razrez", skupina: "kolicine", resnost: "napaka", privzeto: true, opis: "Naziv polizdelka ima dolžino razreza (l=...), poraba materiala v metrih pa je manjša od nje." },
  DOLZINA_VEC: { naslov: "Preveč materiala za razrez", skupina: "kolicine", resnost: "opozorilo", privzeto: true, opis: "Poraba materiala v metrih je več kot dvakrat večja od dolžine razreza v nazivu (+5 cm)." },
  STATUS_NEAKTIVEN: { naslov: "Neaktivna komponenta", skupina: "status", resnost: "napaka", privzeto: true, opis: "Aktiven sestav vsebuje ident s statusom NEAKTIVEN, IZLOČEN, ZASTARAN ali NE OBSTAJA." },
  STATUS_NEPOTRJEN: { naslov: "Nepotrjena komponenta", skupina: "status", resnost: "opozorilo", privzeto: true, opis: "Aktiven sestav vsebuje ident s statusom V ČAKANJU, VZORČEN, NEDEFINIRAN ali brez statusa." },
  DRUZINA: { naslov: "Del za drug model", skupina: "struktura", resnost: "opozorilo", privzeto: true, opis: "Naziv komponente ima isto kratico kot kosovnica, a drugo družino (npr. OC-A v kosovnici OC-B)." },
  SOR_MANJKA: { naslov: "Manjka glede na sorodne", skupina: "sorodni", resnost: "opozorilo", privzeto: true, opis: "Komponento ima vsaj 80 % sorodnih kosovnic (vsaj 3, z ≥ 60 % skupnih komponent), ta pa nima niti nje niti dela iste vrste." },
  SOR_KOLICINA: { naslov: "Količina drugačna od sorodnih", skupina: "sorodni", resnost: "opozorilo", privzeto: true, opis: "Vsaj 4 sorodne kosovnice imajo komponento in vsaj 80 % od njih enako količino, ta pa drugačno." },
  SOR_OZNAKA: { naslov: "Drugače od sorodnih z isto oznako", skupina: "sorodni", resnost: "opozorilo", privzeto: true, opis: "Vse sorodne kosovnice (vsaj 2) z isto oznako v nazivu (npr. »Refresh«, »WT«, »L«) imajo komponento v drugi količini ali jo imajo, ta pa ne - sorodne brez te oznake pa večinoma ne. Oznaka razloži razliko, ki je večina sorodnih ne pokaže (npr. vse peči Refresh imajo 2 o-ringa, ostale 1)." },
  SPREM_MANJKA: { naslov: "Manjka spremljevalec", skupina: "spremljevalci", resnost: "opozorilo", privzeto: true, opis: "Kosovnica ima del, ki je v vseh drugih sestavih vedno v paru z drugim delom (uvodnica + matica uvodnice, podložka + matica, LED trak + profil), tega para pa nima - niti v podsestavu niti dela iste vrste. Par je potrjen, ko je količina vezana: vedno isto razmerje pri vsaj 3 različnih količinah, v vsaj 5 različnih sestavih." },
  SPREM_KOLICINA: { naslov: "Spremljevalec v drugi količini", skupina: "spremljevalci", resnost: "opozorilo", privzeto: true, opis: "Kosovnica ima oba dela para, a ne v razmerju, kot ga imajo vsi drugi sestavi (npr. 3 uvodnice in 4 matice uvodnice, drugod vedno 1 : 1)." },
  PORABA_VEC: { naslov: "Doizdano v proizvodnji", skupina: "proizvodnja", resnost: "napaka", privzeto: true, opis: "Material v kosih: na VSEH (vsaj 2) zaključenih nalogih je bilo na kos izdelka izdanih enako več celih kosov, kot jih določa kosovnica - v kosovnici jih je premalo. Vir: Izdaje v proizvodnjo." },
  PORABA_MANJ: { naslov: "Izdano manj kot v kosovnici", skupina: "proizvodnja", resnost: "napaka", privzeto: true, opis: "Material v kosih: na VSEH (vsaj 2) zaključenih nalogih je bilo na kos izdelka izdanih enako manj celih kosov, kot jih določa kosovnica - v kosovnici jih je preveč. Vir: Izdaje v proizvodnjo." },
  PORABA_PREVERI: { naslov: "Preveri porabo", skupina: "proizvodnja", resnost: "namig", privzeto: true, opis: "Poraba je odstopala od kosovnice na vsaj 2 nalogih, a ne dovolj enotno za potrditev (merjen material - metri, m2, kg; različna razlika po nalogih; ni na vseh nalogih). Lahko napaka v kosovnici ali v beleženju izdaj." },
  RAZVOJ_PRAVILO: { naslov: "Pravilo razvoja", skupina: "pravila", resnost: "napaka", privzeto: true, opis: "Kosovnica krši pravilo, ki ga je razvoj shranil s »Popravi povsod« (npr. vse peči Refresh 100 imajo 2× o-ring 003-10016, del za HV-B ne sme biti v HV-C). Pravilo velja za vse obstoječe in nove kosovnice v svojem obsegu, dokler ga ne izklopiš." },
  PORABA_NAMIG: { naslov: "Odstopanje porabe (posamezno)", skupina: "proizvodnja", resnost: "namig", privzeto: false, opis: "Poraba je odstopala od kosovnice samo na enem nalogu - lahko izmet ali napaka pri izdaji." },
  SOR_FAKTOR: { naslov: "Vse količine večkratnik sorodnih", skupina: "sorodni", resnost: "namig", privzeto: true, opis: "Več komponent ima količino v istem razmerju do sorodnih (npr. vse 2×) - verjetno večkratni sklop; preveri, ali je namerno." },
};

export const SKUPINE: Record<Skupina, { naslov: string; opis: string }> = {
  struktura: { naslov: "Struktura", opis: "Sestavi brez kosovnice, podvojene postavke, šifre, deli za drug model" },
  kolicine: { naslov: "Količine", opis: "Količina 0, dolžina razreza proti porabi materiala" },
  status: { naslov: "Status identov", opis: "Neaktivne ali nepotrjene komponente v aktivnih sestavih" },
  sorodni: { naslov: "Odstopanje od sorodnih", opis: "Kar ima večina podobnih kosovnic, ta pa ne (ali drugače)" },
  spremljevalci: { naslov: "Spremljevalci", opis: "Deli, ki so vedno v paru (uvodnica + matica, podložka + matica) - kje par manjka ali je v drugi količini" },
  pravila: { naslov: "Pravila razvoja", opis: "Kosovnice, ki kršijo pravila, shranjena s »Popravi povsod« - veljajo tudi za nove kosovnice" },
  proizvodnja: { naslov: "Poraba v proizvodnji", opis: "Dejanska poraba na zaključenih nalogih drugačna od kosovnice: napaka = enako na vseh nalogih (celi kosi), namig = preveri" },
};

export const RESNOST: Record<Resnost, { naslov: string; cls: string; hint: string; red: number }> = {
  napaka: { naslov: "Napaka", cls: "bg-nok-500 text-white", hint: "Skoraj gotovo napaka v kosovnici", red: 0 },
  opozorilo: { naslov: "Opozorilo", cls: "bg-warn-400 text-ink-900", hint: "Verjetna napaka - preveri", red: 1 },
  namig: { naslov: "Namig", cls: "bg-ink-300 text-ink-800", hint: "Morda namerno - preveri, če je smiselno", red: 2 },
};

export type Ugotovitev = {
  id: string;
  koda: KodaPravila;
  resnost: Resnost;
  /** Šifra kosovnice (sestava), v kateri je ugotovitev. */
  kosovnica: string;
  komponenta: string | null;
  komponentaNaziv: string | null;
  /** Kaj je narobe - kratko, z vrednostmi. */
  opis: string;
  /** Zakaj tako mislimo (npr. "24 od 27 sorodnih"). */
  pojasnilo: string | null;
  /** Sorodne kosovnice, ki podpirajo ugotovitev. */
  sorodne?: string[];
  /** Vse sorodne kosovnice s količino te komponente (null = je nimajo) - za pregled, ali je ugotovitev upravičena. */
  dokazi?: Dokaz[];
  /** Ugotovitve iz porabe: zaključeni nalogi s planirano in dejansko porabo. */
  nalogi?: { st: string; kosov: number; planirano: number; porabljeno: number; rok: string | null }[];
  /** Ugotovitve spremljevalcev: naučen par in sestavi, kjer sta dela skupaj. */
  par?: PraviloPara;
  /** Kakšna bi morala biti kosovnica - za »Popravi povsod« (količina komponente ali »ne sme biti«). */
  predlog?: Predlog;
  /** Ugotovitve pravil razvoja: id pravila. */
  pravilo?: number;
};

/** Pričakovano stanje komponente: količina (in oznake naziva, ki jo razložijo) ali komponenta ne sme biti. */
export type Predlog = { tip: "kolicina"; kolicina: number; oznake?: string[] } | { tip: "ne_sme"; oznake?: string[] };

export type Dokaz = {
  sifra: string;
  naziv: string;
  podobnost: number | null;
  /** Količina neposredno v kosovnici (null = je ni na tem nivoju). */
  kolicina: number | null;
  /** Skupaj v celem drevesu, s podsestavi (null = je ni nikjer; undefined = ni podatka, npr. osnutek). */
  vDrevesu?: number | null;
};

/** Skupne količine kosov v celem drevesu kosovnice (s podsestavi). */
export type Drevo = (sifra: string) => Map<string, number>;

/** Enonivojska kosovnica za preverjanje (iz baze ali osnutka v generatorju). */
export type DefKosovnice = {
  sifra: string;
  naziv: string;
  /** Status starša; null = nov (osnutek) - šteje kot aktiven. */
  aktiven: boolean;
  komponente: { sifra: string; naziv: string; klasifikat: string | null; vrsta: string | null; kolicina: number }[];
};

export type Kontekst = {
  identi: Map<string, IdentR>;
  /** Ali ima ident svojo kosovnico (komponente pod sabo). */
  imaKosovnico: (sifra: string) => boolean;
};

const NEAKTIVNI = /^(NEAKTIVEN|IZLO[ČC]EN|ZASTARAN|NE OBSTAJA)/i;

/** Dolžina razreza iz naziva v metrih: "Cev INOX 40x40x2 l=108,5mm" -> 0,1085. */
export function dolzinaIzNaziva(naziv: string): number | null {
  const m = /\b[lL]\s*=\s*(\d+(?:[,.]\d+)?)\s*(mm)?\b/.exec(naziv);
  if (!m) return null;
  const v = Number(m[1].replace(",", "."));
  return Number.isFinite(v) && v > 0 ? v / 1000 : null;
}

/** Kode modela izdelka: iz naziva in šifranta (kratica + družina). */
export const kodeIzdelka = (naziv: string, ident: IdentR | undefined) => {
  const k = kodeModela(naziv);
  if (ident?.kratica && ident?.druzina && /^[A-Z]{2}$/.test(ident.kratica) && /^[A-D]$/.test(ident.druzina)) {
    const s = k.get(ident.kratica) ?? new Set<string>();
    s.add(ident.druzina);
    k.set(ident.kratica, s);
  }
  return k;
};

/** Pravila, ki gledajo samo eno kosovnico (brez sorodnih). */
export function preveriKosovnico(def: DefKosovnice, ctx: Kontekst): Ugotovitev[] {
  const out: Ugotovitev[] = [];
  const dodaj = (koda: KodaPravila, p: DefKosovnice["komponente"][number] | null, opis: string, pojasnilo: string | null = null, predlog?: Predlog) =>
    out.push({
      id: `${def.sifra}|${koda}|${p?.sifra ?? ""}|${out.length}`,
      koda,
      resnost: PRAVILA[koda].resnost,
      kosovnica: def.sifra,
      komponenta: p?.sifra ?? null,
      komponentaNaziv: p?.naziv ?? null,
      opis,
      pojasnilo,
      ...(predlog ? { predlog } : {}),
    });

  const stevec = new Map<string, number>();
  for (const p of def.komponente) stevec.set(p.sifra, (stevec.get(p.sifra) ?? 0) + 1);
  const kodeStarsa = kodeIzdelka(def.naziv, ctx.identi.get(def.sifra));
  const dolzina = dolzinaIzNaziva(def.naziv);
  const metrski = def.komponente.filter((p) => (ctx.identi.get(p.sifra)?.em ?? "").toLowerCase() === "m");
  const podvojeneJavljene = new Set<string>();

  for (const p of def.komponente) {
    const ident = ctx.identi.get(p.sifra);
    const risp = p.sifra.startsWith("RISP:");
    // --- struktura
    if (risp) dodaj("BREZ_SIFRE", p, `Postavka ${p.sifra.slice(5)} v izvozu nima proizvodne šifre.`);
    else if (!ident) dodaj("IDENT_NI", p, `Ident ${p.sifra} ni v šifrantu identov.`);
    if (p.vrsta && !["P", "M", "I"].includes(p.vrsta)) dodaj("VRSTA", p, `Vrsta »${p.vrsta}« - pričakovano P, M ali I.`);
    if ((stevec.get(p.sifra) ?? 0) > 1 && !podvojeneJavljene.has(p.sifra)) {
      podvojeneJavljene.add(p.sifra);
      const vse = def.komponente.filter((x) => x.sifra === p.sifra);
      dodaj("PODVOJENA", p, `${vse.length}× v kosovnici (${vse.map((x) => formatNum(x.kolicina)).join(" + ")} = ${formatNum(vse.reduce((s, x) => s + x.kolicina, 0))}).`);
    }
    const kl = p.klasifikat ?? /^(\d{3})/.exec(p.sifra)?.[1] ?? null;
    if (!risp && !ctx.imaKosovnico(p.sifra)) {
      if (kl === "097" || kl === "099") dodaj("SESTAV_BREZ", p, `Sestav ${kl} nima komponent - kosovnica ni vnesena.`);
      else if (kl === "096") dodaj("POLIZDELEK_BREZ", p, "Polizdelek 096 nima materiala pod sabo.");
    }
    // --- družina / model
    if (kodeStarsa.size) {
      const kodeKomp = kodeModela(p.naziv);
      for (const [kr, druzine] of kodeKomp) {
        const starsa = kodeStarsa.get(kr);
        if (starsa && ![...druzine].some((d) => starsa.has(d))) {
          dodaj("DRUZINA", p, `Komponenta je za ${kr}-${[...druzine].join(",")}, kosovnica pa za ${kr}-${[...starsa].join(",")}.`, "Kratica in družina iz naziva komponente in kosovnice (oz. šifranta identov).", { tip: "ne_sme" });
          break;
        }
      }
    }
    // --- količine
    if (p.kolicina <= 0) dodaj("KOL_NIC", p, "Količina je 0.");
    if (dolzina && metrski.length === 1 && metrski[0] === p && p.kolicina > 0) {
      const mm = (m: number) => `${formatNum(Math.round(m * 10000) / 10)} mm`;
      if (p.kolicina < dolzina * 0.995) dodaj("DOLZINA_MALO", p, `Poraba ${formatNum(p.kolicina)} m, razrez l = ${mm(dolzina)}.`, "Za razrez je potrebno vsaj toliko materiala, kot je dolžina kosa.");
      else if (p.kolicina > dolzina * 2 + 0.05) dodaj("DOLZINA_VEC", p, `Poraba ${formatNum(p.kolicina)} m, razrez l = ${mm(dolzina)}.`, "Poraba je več kot 2× dolžina kosa + 5 cm.");
    }
    // --- status
    if (def.aktiven && !risp && ident) {
      if (ident.neaktiven || NEAKTIVNI.test(ident.status ?? "")) dodaj("STATUS_NEAKTIVEN", p, `Status komponente: ${ident.status ?? "neaktiven"}.`, null, { tip: "ne_sme" });
      else if (!jeAktiven(ident.status)) dodaj("STATUS_NEPOTRJEN", p, `Status komponente: ${ident.status ?? "ni statusa"}.`);
    }
  }
  return out;
}

/** Pravila glede na sorodne kosovnice (podobna sestava). */
export function preveriSorodne(
  def: DefKosovnice,
  sorodne: { sifra: string; naziv?: string; podobnost?: number; komponente: DefKosovnice["komponente"] }[],
  drevo?: Drevo,
): Ugotovitev[] {
  const out: Ugotovitev[] = [];
  if (sorodne.length < 3) return out;
  const moje = new Map<string, number>();
  for (const p of def.komponente) moje.set(p.sifra, (moje.get(p.sifra) ?? 0) + p.kolicina);
  const mojaStebla = new Set(def.komponente.map((p) => steblo(p.naziv)).filter(Boolean));
  // komponenta -> količine v sorodnih
  const pri = new Map<string, { naziv: string; kolicine: Map<string, number> }>();
  for (const s of sorodne) {
    const vsote = new Map<string, number>();
    for (const p of s.komponente) vsote.set(p.sifra, (vsote.get(p.sifra) ?? 0) + p.kolicina);
    for (const [sifra, k] of vsote) {
      const e = pri.get(sifra) ?? { naziv: s.komponente.find((x) => x.sifra === sifra)?.naziv ?? sifra, kolicine: new Map() };
      e.kolicine.set(s.sifra, k);
      pri.set(sifra, e);
    }
  }
  const n = sorodne.length;
  const dokazi = (sifra: string): Dokaz[] =>
    sorodne.map((s) => ({
      sifra: s.sifra,
      naziv: s.naziv ?? "",
      podobnost: s.podobnost ?? null,
      kolicina: pri.get(sifra)?.kolicine.get(s.sifra) ?? null,
      ...(drevo ? { vDrevesu: drevo(s.sifra).get(sifra) ?? null } : {}),
    }));
  /**
   * Razlika mora obstajati tudi v celem drevesu (s podsestavi), ne samo na tem nivoju. Npr. ventilator 005-10022: vse peči
   * FB10 imajo 1 v plošči 099-10110 (osnova), nekatere še dodatnega neposredno - neposredna primerjava pokaže "nima", čeprav
   * ga imajo. null = ni mogoče preveriti (osnutek, komponenta je sestav), false = razlike v drevesu ni, sicer pojasnilo.
   */
  const potrdiVDrevesu = (sifra: string, podporne: string[], delez: number): string | null | false => {
    if (!drevo) return null;
    const moja = drevo(def.sifra).get(sifra) ?? null;
    const njihove = podporne.map((s) => drevo(s).get(sifra) ?? null);
    if (moja === null && njihove.every((x) => x === null)) return null;
    const z = njihove.filter((x): x is number => x !== null);
    if (!z.length) return false;
    const n = new Map<number, number>();
    for (const x of z) n.set(x, (n.get(x) ?? 0) + 1);
    const [moda, kolikokrat] = [...n].sort((a, b) => b[1] - a[1])[0];
    if (kolikokrat < podporne.length * delez || Math.abs((moja ?? 0) - moda) < 1e-9) return false;
    return `V celem drevesu (s podsestavi): ta ${formatNum(moja ?? 0)}, sorodne ${formatNum(moda)}.`;
  };
  const odstopanja: { u: Ugotovitev; razmerje: number }[] = [];
  for (const [sifra, e] of pri) {
    const imajo = e.kolicine.size;
    if (!moje.has(sifra)) {
      // V podsestavu (npr. ventilator v plošči) komponenta ne manjka
      const vMojemDrevesu = !!drevo && drevo(def.sifra).has(sifra);
      if (imajo >= Math.ceil(n * 0.8) && imajo >= 3 && !mojaStebla.has(steblo(e.naziv)) && !vMojemDrevesu) {
        out.push({
          id: `${def.sifra}|SOR_MANJKA|${sifra}`,
          koda: "SOR_MANJKA",
          resnost: PRAVILA.SOR_MANJKA.resnost,
          kosovnica: def.sifra,
          komponenta: sifra,
          komponentaNaziv: e.naziv,
          opis: "Komponente ni v kosovnici (niti dela iste vrste).",
          // Predlog samo za cele količine (kosi) - metri se med izvedbami razlikujejo po dolžini
          ...(Number.isInteger(najpogostejsa(e.kolicine)) ? { predlog: { tip: "kolicina" as const, kolicina: najpogostejsa(e.kolicine) } } : {}),
          pojasnilo: `Ima jo ${imajo} od ${n} sorodnih kosovnic.`,
          sorodne: [...e.kolicine.keys()],
          dokazi: dokazi(sifra),
        });
      }
      continue;
    }
    if (imajo < 4) continue;
    const pogostost = new Map<number, number>();
    for (const k of e.kolicine.values()) pogostost.set(k, (pogostost.get(k) ?? 0) + 1);
    const [moda, kolikokrat] = [...pogostost].sort((a, b) => b[1] - a[1])[0];
    const moja = moje.get(sifra)!;
    const vDrevesu = kolikokrat >= imajo * 0.8 && Math.abs(moja - moda) > 1e-9 && moda > 0 ? potrdiVDrevesu(sifra, sorodne.map((s) => s.sifra), 0.8) : false;
    if (vDrevesu !== false) {
      odstopanja.push({
        razmerje: Math.round((moja / moda) * 1000) / 1000,
        u: {
          id: `${def.sifra}|SOR_KOLICINA|${sifra}`,
          koda: "SOR_KOLICINA",
          resnost: PRAVILA.SOR_KOLICINA.resnost,
          kosovnica: def.sifra,
          komponenta: sifra,
          komponentaNaziv: e.naziv,
          opis: `Količina ${formatNum(moja)}, sorodne imajo ${formatNum(moda)}.`,
          pojasnilo: `${kolikokrat} od ${imajo} sorodnih kosovnic s to komponento ima ${formatNum(moda)}.${vDrevesu ? ` ${vDrevesu}` : ""}`,
          sorodne: [...e.kolicine.keys()].filter((s) => e.kolicine.get(s) === moda),
          ...(Number.isInteger(moda) && Number.isInteger(moja) ? { predlog: { tip: "kolicina" as const, kolicina: moda } } : {}),
          dokazi: dokazi(sifra),
        },
      });
    }
  }
  out.push(...poOznaki(def, sorodne, moje, mojaStebla, new Set(out.map((u) => u.komponenta ?? "")), dokazi, potrdiVDrevesu));
  // Isto razmerje pri 3+ komponentah = verjetno večkratni sklop -> ena ugotovitev
  const poRazmerju = new Map<number, typeof odstopanja>();
  for (const o of odstopanja) poRazmerju.set(o.razmerje, [...(poRazmerju.get(o.razmerje) ?? []), o]);
  for (const [razmerje, skupina] of poRazmerju) {
    if (skupina.length >= 3 && razmerje !== 1) {
      out.push({
        id: `${def.sifra}|SOR_FAKTOR|${razmerje}`,
        koda: "SOR_FAKTOR",
        resnost: PRAVILA.SOR_FAKTOR.resnost,
        kosovnica: def.sifra,
        komponenta: null,
        komponentaNaziv: null,
        opis: `${skupina.length} komponent ima ${formatNum(razmerje)}× količino sorodnih: ${skupina.map((o) => o.u.komponenta).join(", ")}.`,
        pojasnilo: "Enako razmerje pri več komponentah - verjetno večkratni sklop.",
        sorodne: [...new Set(skupina.flatMap((o) => o.u.sorodne ?? []))],
      });
    } else out.push(...skupina.map((o) => o.u));
  }
  return out;
}

/** Najpogostejša količina. */
function najpogostejsa(kolicine: Map<string, number>): number {
  const n = new Map<number, number>();
  for (const k of kolicine.values()) n.set(k, (n.get(k) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 1;
}

/** Vsaj toliko sorodnih mora imeti oznako (npr. 3 peči Refresh). */
const MIN_Z_OZNAKO = 3;

/** Oznake naziva (besede, velike črke, brez ločil) - za primerjavo s sorodnimi z isto oznako. */
export const oznake = (naziv: string | null | undefined) =>
  new Set(
    (naziv ?? "")
      .toUpperCase()
      .split(/[\s,()/]+/)
      .map((w) => w.replace(/^[-.]+|[-.]+$/g, ""))
      // številke (5, 2, 3) niso oznake izvedbe
      .filter((w) => w.length > 0 && !/^[\d.,/-]+$/.test(w)),
  );

/**
 * Sorodne z isto oznako v nazivu: vse (≥ 2) imajo komponento v isti količini X (ali jo imajo, ta pa ne), sorodne brez
 * oznake pa večinoma ne (< 50 % ima X). Večina vseh sorodnih tega ne pokaže - npr. 100-601.1012 FB5 Refresh ima 1
 * o-ring, vse Refresh 2, ostale FB5 1. Izbere se oznaka z največ sorodnimi.
 */
function poOznaki(
  def: DefKosovnice,
  sorodne: { sifra: string; naziv?: string; podobnost?: number; komponente: DefKosovnice["komponente"] }[],
  moje: Map<string, number>,
  mojaStebla: Set<string>,
  zeNajdene: Set<string>,
  dokazi: (sifra: string) => Dokaz[],
  potrdiVDrevesu: (sifra: string, podporne: string[], delez: number) => string | null | false,
): (Ugotovitev & { oznaka?: string })[] {
  const mojeOznake = oznake(def.naziv);
  if (!mojeOznake.size || sorodne.some((s) => s.naziv === undefined)) return [];
  const z = sorodne.map((s) => ({ s, oz: oznake(s.naziv), q: (() => { const m = new Map<string, number>(); for (const p of s.komponente) m.set(p.sifra, (m.get(p.sifra) ?? 0) + p.kolicina); return m; })() }));
  const nazivKomp = new Map<string, string>();
  for (const s of sorodne) for (const p of s.komponente) if (!nazivKomp.has(p.sifra)) nazivKomp.set(p.sifra, p.naziv);
  const out: (Ugotovitev & { oznaka?: string })[] = [];
  const vseKomp = new Set([...moje.keys(), ...nazivKomp.keys()]);
  for (const sifra of vseKomp) {
    if (zeNajdene.has(sifra)) continue;
    const moja = moje.get(sifra) ?? null;
    // Samo cele količine (kosi) - metri cevi, kablov ipd. se med izvedbami razlikujejo po dolžini
    if (moja !== null && !Number.isInteger(moja)) continue;
    const kandidati: { oznaka: string; x: number; z: number; brez: number; brezX: number; nosilci: string }[] = [];
    for (const o of mojeOznake) {
      const z1 = z.filter((x) => x.oz.has(o));
      const z0 = z.filter((x) => !x.oz.has(o));
      if (z1.length < MIN_Z_OZNAKO || z0.length < 2) continue;
      const x = z1[0].q.get(sifra);
      if (x === undefined || !Number.isInteger(x) || !z1.every((y) => y.q.get(sifra) === x)) continue;
      if (moja !== null && Math.abs(moja - x) < 1e-9) continue;
      const brezX = z0.filter((y) => y.q.get(sifra) === x).length;
      if (brezX > z0.length * 0.25) continue;
      kandidati.push({ oznaka: o, x, z: z1.length, brez: z0.length, brezX, nosilci: z1.map((y) => y.s.sifra).join() });
    }
    if (!kandidati.length) continue;
    // Oznaka z največ sorodnimi; oznake z istimi sorodnimi (npr. PA in REFRESH) razložijo enako - navedemo vse
    const najboljsa = kandidati.sort((a, b) => b.z - a.z || a.brezX - b.brezX)[0];
    const enake = kandidati.filter((k) => k.nosilci === najboljsa.nosilci && k.x === najboljsa.x).map((k) => k.oznaka);
    const naziv = nazivKomp.get(sifra) ?? def.komponente.find((p) => p.sifra === sifra)?.naziv ?? sifra;
    // Komponente ni: morda je zamenjana z delom iste vrste
    if (moja === null && mojaStebla.has(steblo(naziv))) continue;
    const { x } = najboljsa;
    // Vse sorodne z oznako morajo imeti enako tudi v celem drevesu, ta pa drugače
    const vDrevesu = potrdiVDrevesu(sifra, najboljsa.nosilci.split(","), 1);
    if (vDrevesu === false) continue;
    const oznaka = enake.join("«, »");
    out.push({
      id: `${def.sifra}|SOR_OZNAKA|${sifra}`,
      koda: "SOR_OZNAKA",
      resnost: PRAVILA.SOR_OZNAKA.resnost,
      kosovnica: def.sifra,
      komponenta: sifra,
      komponentaNaziv: naziv,
      opis: moja === null ? `Komponente ni, vse sorodne z oznako »${oznaka}« jo imajo (${formatNum(x)}).` : `Količina ${formatNum(moja)}, vse sorodne z oznako »${oznaka}« imajo ${formatNum(x)}.`,
      pojasnilo: `Vseh ${najboljsa.z} sorodnih z »${oznaka}« v nazivu ima ${formatNum(x)}; od ${najboljsa.brez} sorodnih brez »${oznaka}« jih ima toliko samo ${najboljsa.brezX} - oznaka razloži razliko.${vDrevesu ? ` ${vDrevesu}` : ""}`,
      sorodne: najboljsa.nosilci.split(","),
      dokazi: dokazi(sifra),
      predlog: { tip: "kolicina", kolicina: x, oznake: enake },
      oznaka,
    });
  }
  // Več kot 2 odstopanji z isto oznako = sorodne z oznako so drug model / velikost (FB10 proti FB5), ne napaka
  const n = new Map<string, number>();
  for (const u of out) n.set(u.oznaka!, (n.get(u.oznaka!) ?? 0) + 1);
  return out.filter((u) => n.get(u.oznaka!)! <= 2);
}

/** Ciklične kosovnice (sestav posredno vsebuje sebe). */
function cikli(baza: Baza): Set<string> {
  const stanje = new Map<string, 1 | 2>();
  const vCiklu = new Set<string>();
  function obisk(s: string, pot: string[]) {
    const st = stanje.get(s);
    if (st === 2) return;
    if (st === 1) {
      for (const x of pot.slice(pot.indexOf(s))) vCiklu.add(x);
      return;
    }
    stanje.set(s, 1);
    for (const p of baza.kosovnice.get(s)?.komponente ?? []) if (baza.kosovnice.has(p.sifra)) obisk(p.sifra, [...pot, s]);
    stanje.set(s, 2);
  }
  for (const s of baza.kosovnice.keys()) obisk(s, []);
  return vCiklu;
}

export function defIzBaze(baza: Baza, sifra: string): DefKosovnice | null {
  const k = baza.kosovnice.get(sifra);
  if (!k) return null;
  const ident = baza.identi.get(sifra);
  return {
    sifra,
    naziv: k.naziv,
    aktiven: ident ? jeAktiven(ident.status) && !ident.neaktiven : true,
    komponente: k.komponente,
  };
}

/** Celotna analiza vseh kosovnic iz baze. */
export function analizirajVse(baza: Baza, sorodne: Map<string, Sorodna[]>): Ugotovitev[] {
  const ctx: Kontekst = { identi: baza.identi, imaKosovnico: (s) => baza.kosovnice.has(s) };
  const out: Ugotovitev[] = [];
  const razvite = new Map<string, Map<string, number>>();
  const drevo: Drevo = (s) => {
    let m = razvite.get(s);
    if (!m) razvite.set(s, (m = razvijDoKosov(baza, s)));
    return m;
  };
  for (const sifra of baza.kosovnice.keys()) {
    const def = defIzBaze(baza, sifra)!;
    out.push(...preveriKosovnico(def, ctx));
    const sor = (sorodne.get(sifra) ?? []).map((s) => ({ sifra: s.sifra, naziv: baza.kosovnice.get(s.sifra)?.naziv ?? "", podobnost: s.podobnost, komponente: baza.kosovnice.get(s.sifra)?.komponente ?? [] }));
    out.push(...preveriSorodne(def, sor, drevo));
  }
  for (const s of cikli(baza))
    out.push({ id: `${s}|CIKEL`, koda: "CIKEL", resnost: "napaka", kosovnica: s, komponenta: null, komponentaNaziv: null, opis: "Sestav posredno vsebuje samega sebe.", pojasnilo: null });
  return out;
}

