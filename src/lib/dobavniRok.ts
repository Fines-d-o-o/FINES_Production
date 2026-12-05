// Dobavni rok (Pripravljenost materiala -> zavihek Dobavni rok): ali je material za dodatno naročilo izdelka
// (ident + kosi) na voljo, ne da bi ga vzeli krovnim nalogom v delovnem planu, in kdaj bo kompleten.
//
// 1. Rezervacije: izračun Pripravljenosti (vse skupine materiala, tudi polizdelki) razdeli zalogo in odprta naročila
//    nalogom po vrstnem redu plana. Rezervirano je, kar dobijo nalogi V DELOVNEM PLANU; vse ostalo je prosto
//    (tudi naročilo, vpisano na aktiven nalog, ki ni v planu).
// 2. Novo naročilo pride v vrsto ZA vse naloge v planu: dobi samo prosto zalogo in proste dele naročil (po roku).
// 3. Kosovnica se razbije po nivojih (najprej neposredne komponente): sestav (polizdelek) najprej pokrije prosta
//    zaloga, naprej se razbije samo del, ki ga je treba izdelati. Isti ident v več vejah si deli isto prosto zalogo.
// 4. Kupljen material: prosta zaloga, nato proste dobave po roku, ostanek ni naročen. Skupine "Ne štej materiala"
//    se ne preverjajo (sestavi se vedno razbijejo).
// 4a. Polizdelki (096 / 097 / 099, vrsta P): izdela jih proizvodnja - na svojem nalogu ali direktno na krovnem
//    nalogu izdelka. Prosta zaloga je zaloga - večja od rezervacije za plan in ERP "Planirana količina (proizvodnja)"
//    (material na vseh odprtih nalogih, tudi tistih, ki niso v planu in niso v izvozu izdaj). Kar manjka, je
//    "potrebna proizvodnja" (ne "ni naročeno"); odprti nalogi za polizdelek so prikazani informativno.
// 5. Kraja: če prosta zaloga ne pokrije potrebe, a je na zalogi material, rezerviran za plan, se izračuna, katerim
//    nalogom bi ga vzeli, če ga vzameš takoj - najprej nalogom, ki so v planu najkasneje.
import type { IsoDate } from "./dates";
import type { Dobava, VrstaRoka } from "./dobave";
import type { IzdajaVrstica } from "./doizdaja";
import type { Vozlisce } from "./kosovnice";
import type { Material } from "./material";
import { slabse, type DelDobave, type Pripravljenost, type StanjeMateriala, type VrsticaPotrebe } from "./pripravljenost";
import type { Postavitev } from "./plan";
import { jePolizdelek } from "./pripravljenost";
import type { Nalog } from "./zasedenost";

const EPS = 1e-6;
const maxDatum = (a: IsoDate | null, b: IsoDate | null) => (a === null ? b : b === null ? a : a > b ? a : b);
const kljucDobave = (stevilka: string, rok: IsoDate | null) => `${stevilka}|${rok ?? ""}`;
const naKose = (em: string | null | undefined) => /^(kos|kom|pcs)$/i.test(em ?? "");

// =====================================================================
// PROSTI MATERIAL (po rezervacijah za plan)
// =====================================================================

/** Odprto naročilo (združeno po številki in roku) in koliko ga ni rezerviranega za plan. */
export type ProstaDobava = {
  stevilka: string;
  dobavitelj: string | null;
  rok: IsoDate | null;
  vrsta_roka: VrstaRoka | null;
  odprto: number;
  prosto: number;
};

/** Nalog v planu, ki ima dodeljen ta material (zalogo ali dobavo). */
export type Drzitelj = {
  krovni: string;
  st_naloga: string;
  zacetek: IsoDate;
  izZaloge: number;
  naDobavi: number;
};

export type ProstoIdenta = {
  ident: string;
  /** Zaloga matičnega skladišča. */
  zaloga: number;
  /** Del zaloge, dodeljen nalogom v planu. */
  rezervirano: number;
  /** Zaloga - rezervirano (polizdelek: zaloga - večje od rezervirano in rezerviranoErp). */
  prostaZaloga: number;
  /** ERP "Planirana količina (proizvodnja)": material na vseh odprtih delovnih nalogih (ni razdeljen po nalogih). */
  rezerviranoErp: number;
  /** Prosta zaloga upošteva rezervacijo ERP (samo polizdelki). */
  poErp: boolean;
  /** Odprta naročila po roku (najprej najzgodnejša, brez roka zadnja). */
  dobave: ProstaDobava[];
  /** Nalogi v planu, ki imajo ta material (najkasnejši začetek prvi). */
  drzitelji: Drzitelj[];
};

/** Prosti material po identu: zaloga in dobave, ki jih ne dobijo nalogi v delovnem planu. */
export function prostiMaterial({
  rezultat,
  material,
  izdaje,
  dobave,
}: {
  /** Izračun Pripravljenosti brez izločenih skupin (vsa potreba nalogov). */
  rezultat: Pripravljenost;
  material: Map<string, Material>;
  izdaje: IzdajaVrstica[];
  dobave: Dobava[];
}): (ident: string) => ProstoIdenta {
  const zalogaIzIzdaj = new Map<string, number>();
  for (const v of izdaje) zalogaIzIzdaj.set(v.ident, Math.max(zalogaIzIzdaj.get(v.ident) ?? 0, v.zaloga));
  const dobavePoIdentu = new Map<string, Dobava[]>();
  for (const d of dobave) dobavePoIdentu.set(d.ident, [...(dobavePoIdentu.get(d.ident) ?? []), d]);
  const vPlanu = new Map<string, VrsticaPotrebe[]>();
  for (const k of rezultat.krovni)
    for (const v of k.vrstice) if (v.zacetek !== null) vPlanu.set(v.ident, [...(vPlanu.get(v.ident) ?? []), v]);

  const cache = new Map<string, ProstoIdenta>();
  return (ident) => {
    const c = cache.get(ident);
    if (c) return c;
    const m = material.get(ident);
    const zaloga = Math.max(0, m ? m.zaloga : (zalogaIzIzdaj.get(ident) ?? 0));
    const vrstice = vPlanu.get(ident) ?? [];
    const rezervirano = Math.min(
      zaloga,
      vrstice.reduce((s, v) => s + v.izZaloge, 0),
    );
    const porabljeno = new Map<string, number>();
    for (const v of vrstice)
      for (const d of v.dobave)
        porabljeno.set(kljucDobave(d.stevilka, d.rok), (porabljeno.get(kljucDobave(d.stevilka, d.rok)) ?? 0) + d.kolicina);
    const zdruzene = new Map<string, ProstaDobava>();
    for (const d of dobavePoIdentu.get(ident) ?? []) {
      const k = kljucDobave(d.stevilka, d.rok);
      const o = zdruzene.get(k);
      if (o) o.odprto += d.odprto;
      else
        zdruzene.set(k, {
          stevilka: d.stevilka,
          dobavitelj: d.naziv_dobavitelja,
          rok: d.rok,
          vrsta_roka: d.vrsta_roka,
          odprto: d.odprto,
          prosto: 0,
        });
    }
    for (const [k, d] of zdruzene) d.prosto = Math.max(0, d.odprto - (porabljeno.get(k) ?? 0));
    const r: ProstoIdenta = {
      ident,
      zaloga,
      rezervirano,
      prostaZaloga: Math.max(0, zaloga - rezervirano),
      rezerviranoErp: Math.max(0, m?.planirano_proizvodnja ?? 0),
      poErp: false,
      dobave: [...zdruzene.values()].sort(
        (a, b) => (a.rok ?? "9999").localeCompare(b.rok ?? "9999") || a.stevilka.localeCompare(b.stevilka, "sl", { numeric: true }),
      ),
      drzitelji: vrstice
        .map((v) => ({
          krovni: v.krovni,
          st_naloga: v.st_naloga,
          zacetek: v.zacetek!,
          izZaloge: v.izZaloge,
          naDobavi: v.dobave.reduce((s, d) => s + d.kolicina, 0),
        }))
        .filter((d) => d.izZaloge > EPS || d.naDobavi > EPS)
        .sort((a, b) => b.zacetek.localeCompare(a.zacetek) || b.st_naloga.localeCompare(a.st_naloga, "sl", { numeric: true })),
    };
    cache.set(ident, r);
    return r;
  };
}

// =====================================================================
// RAZBITJE KOSOVNICE
// =====================================================================

export type VozelDR = {
  /** Unikaten ključ v drevesu (vrstica kosovnice). */
  kljuc: string;
  sifra: string;
  naziv: string;
  nivo: number;
  vrsta: string | null;
  em: string | null;
  skupina: string | null;
  /** Količina na en kos nadrejenega. */
  naKos: number;
  /** Ima komponente v kosovnici (sestav / polizdelek). */
  sestav: boolean;
  /** Skupina je med "Ne štej materiala" - se ne preverja. */
  izloceno: boolean;
  /** Potrebna količina za vpisane kose (pri sestavu samo del, ki ga zahteva nadrejeni). */
  potrebno: number;
  /** Pokrije prosta zaloga. */
  izZaloge: number;
  /** Pokrijejo proste dobave. */
  dobave: DelDobave[];
  /** Kupljen material: ni pokrito; sestav: treba izdelati (razbije se naprej). */
  manjka: number;
  /** Prost material identa (pred to analizo). */
  prosto: ProstoIdenta;
  /** Kdaj je material (z vsemi komponentami) v hiši; null = ni znano / ni naročeno. */
  kompleten: IsoDate | null;
  /** Najkasnejši rok dobav (lahko že mimo). */
  rokDobave: IsoDate | null;
  /** Nepotrjen rok je že mimo. */
  rokNeznan: boolean;
  stanje: StanjeMateriala;
  /** Polizdelek (096 / 097 / 099, vrsta P) - izdela ga proizvodnja. */
  polizdelek: boolean;
  /** Odprti delovni nalogi, ki ta polizdelek / sestav izdelujejo (informativno, ne štejejo v zalogo). */
  vIzdelavi: NalogIzdelave[];
  otroci: VozelDR[];
};

/**
 * Material, ki bi ga vzeli nalogom v planu: rezervirano zalogo, če ga vzameš takoj, in rezervirana naročila za del,
 * ki sploh ni naročen.
 */
export type Kraja = {
  ident: string;
  naziv: string;
  em: string | null;
  /** Potreba, ki je prosta zaloga ne pokrije. */
  primanjkljaj: number;
  prostaZaloga: number;
  /** Zaloga, rezervirana za naloge v planu. */
  rezervirano: number;
  /** Koliko bi vzeli iz rezervirane zaloge. */
  vzeto: number;
  /** Koliko bi vzeli iz naročil, rezerviranih za naloge v planu (samo za del, ki ni naročen). */
  vzetoDobave: number;
  /** Nalogi, ki bi ostali brez (najkasneje v planu prvi). */
  prizadeti: (Drzitelj & { vzeto: number; vzetoDobave: number })[];
};

/** Odprt delovni nalog za polizdelek. */
export type NalogIzdelave = {
  st_naloga: string;
  krovni: string;
  /** Še ni izdelano (razpisano - izdelano). */
  kos: number;
  status: string | null;
  /** Rok izdelave iz ERP (samo okviren). */
  rok: IsoDate | null;
  /** Najzgodnejši začetek v delovnem planu; null = ni v planu. */
  zacetek: IsoDate | null;
};

export type DobavniRok = {
  koren: VozelDR;
  kos: number;
  /** Ves material v hiši; null = ni znano ali ni naročeno. */
  kompleten: IsoDate | null;
  stanje: StanjeMateriala;
  /** Kupljenega materiala ni na zalogi in ni naročenega. */
  niNarocenih: number;
  /** Polizdelkov (brez sestavov, ki se razbijejo), ki jih ni na prosti zalogi - potrebna proizvodnja. */
  zaIzdelavo: number;
  kraje: Kraja[];
  danes: IsoDate;
};

/** Začetek naloga v planu (kot v Pripravljenosti: postavitev brez izbire nalogov vključuje vse naloge krovnega). */
export function zacetkiNalogov(postavitve: Postavitev[], nalogi: Nalog[]): Map<string, IsoDate> {
  const zacetek = new Map<string, IsoDate>();
  for (const p of postavitve) {
    if (p.prosta) continue;
    const vkljuceni = p.nalogi ?? nalogi.filter((n) => (n.krovni_dn ?? n.st_naloga) === p.krovni_dn).map((n) => n.st_naloga);
    for (const st of vkljuceni) {
      const z = zacetek.get(st);
      if (!z || p.datum_zacetka < z) zacetek.set(st, p.datum_zacetka);
    }
  }
  return zacetek;
}

export function izracunajDobavniRok({
  koren,
  kos,
  prosto,
  izlocena,
  skupinaIdenta,
  em,
  nalogi,
  postavitve = [],
  danes,
}: {
  koren: Vozlisce;
  kos: number;
  prosto: (ident: string) => ProstoIdenta;
  /** Ali je skupina izločena (Ne štej materiala). */
  izlocena: (skupina: string | null) => boolean;
  skupinaIdenta: (ident: string) => string | null;
  em: (ident: string) => string | null;
  nalogi: Nalog[];
  postavitve?: Postavitev[];
  danes: IsoDate;
}): DobavniRok {
  // Skupni ostanek proste zaloge in dobav (isti ident v več vejah se ne šteje dvakrat)
  const ostanek = new Map<string, { zaloga: number; dobave: number[] }>();
  const pool = (n: VozelDR) => {
    let o = ostanek.get(n.sifra);
    if (!o) {
      o = { zaloga: n.prosto.prostaZaloga, dobave: n.prosto.dobave.map((d) => d.prosto) };
      ostanek.set(n.sifra, o);
    }
    return o;
  };
  // Polizdelek: prosta zaloga upošteva tudi rezervacijo ERP na vseh odprtih nalogih
  const prostoPolizdelka = new Map<string, ProstoIdenta>();
  const prostoVozla = (sifra: string, polizdelek: boolean): ProstoIdenta => {
    const p = prosto(sifra);
    if (!polizdelek || p.rezerviranoErp <= p.rezervirano + EPS) return p;
    let x = prostoPolizdelka.get(sifra);
    if (!x) prostoPolizdelka.set(sifra, (x = { ...p, prostaZaloga: Math.max(0, p.zaloga - p.rezerviranoErp), poErp: true }));
    return x;
  };
  const zacetek = zacetkiNalogov(postavitve, nalogi);
  const vIzdelavi = new Map<string, NalogIzdelave[]>();
  for (const n of nalogi) {
    const odprto = n.razpisana_kolicina - n.izdelana_kolicina;
    if (!n.koda_artikla || odprto <= EPS) continue;
    vIzdelavi.set(n.koda_artikla, [
      ...(vIzdelavi.get(n.koda_artikla) ?? []),
      {
        st_naloga: n.st_naloga,
        krovni: n.krovni_dn ?? n.st_naloga,
        kos: odprto,
        status: n.status_naloga,
        rok: n.rok_izdelave,
        zacetek: zacetek.get(n.st_naloga) ?? null,
      },
    ]);
  }
  for (const xs of vIzdelavi.values())
    xs.sort((a, b) => (a.zacetek ?? "9999").localeCompare(b.zacetek ?? "9999") || (a.rok ?? "9999").localeCompare(b.rok ?? "9999"));

  const zgradi = (v: Vozlisce): VozelDR => {
    const skupina = skupinaIdenta(v.sifra);
    const sestav = v.otroci.length > 0;
    const polizdelek = jePolizdelek(v.sifra, null, v.vrsta);
    return {
      kljuc: String(v.vrstica),
      sifra: v.sifra,
      naziv: v.naziv,
      nivo: v.nivo,
      vrsta: v.vrsta,
      em: em(v.sifra),
      skupina,
      naKos: v.kolicina,
      sestav,
      // Polizdelki in sestavi se vedno preverjajo / razbijejo
      izloceno: !sestav && !polizdelek && izlocena(skupina),
      potrebno: 0,
      izZaloge: 0,
      dobave: [],
      manjka: 0,
      prosto: prostoVozla(v.sifra, polizdelek),
      kompleten: null,
      rokDobave: null,
      rokNeznan: false,
      stanje: "zaloga",
      polizdelek,
      vIzdelavi: sestav || polizdelek ? (vIzdelavi.get(v.sifra) ?? []) : [],
      otroci: v.otroci.map(zgradi),
    };
  };
  const izhod = zgradi(koren);
  izhod.naKos = 1;
  izhod.potrebno = kos;
  izhod.manjka = kos;

  // Širinsko po nivojih: neposredna potreba ima prednost pred globljimi sestavi
  let nivo: { n: VozelDR; qty: number }[] = izhod.otroci.map((n) => ({
    n,
    qty: kos * n.naKos,
  }));
  while (nivo.length) {
    const naslednji: typeof nivo = [];
    for (const { n, qty } of nivo) {
      if (qty <= EPS) continue;
      n.potrebno += qty;
      if (n.izloceno) continue;
      const o = pool(n);
      const naVoljo = naKose(n.em) ? Math.floor(o.zaloga + EPS) : o.zaloga;
      const iz = Math.max(0, Math.min(qty, naVoljo));
      o.zaloga -= iz;
      n.izZaloge += iz;
      let rest = qty - iz;
      if (n.sestav) {
        // Sestav: kar ni na zalogi, je treba izdelati - razbije se naprej
        if (rest > EPS) {
          n.manjka += rest;
          for (const c of n.otroci) naslednji.push({ n: c, qty: rest * c.naKos });
        }
        continue;
      }
      const p = n.prosto;
      for (let i = 0; i < p.dobave.length && rest > EPS; i++) {
        const q = Math.min(o.dobave[i], rest);
        if (q <= EPS) continue;
        o.dobave[i] -= q;
        rest -= q;
        const d = p.dobave[i];
        const x = n.dobave.find((y) => y.stevilka === d.stevilka && y.rok === d.rok);
        if (x) x.kolicina += q;
        else
          n.dobave.push({
            stevilka: d.stevilka,
            dobavitelj: d.dobavitelj,
            rok: d.rok,
            vrsta_roka: d.vrsta_roka,
            kolicina: q,
          });
      }
      if (rest > EPS) n.manjka += rest;
    }
    nivo = naslednji;
  }

  // Stanje in datum od listov navzgor
  const niNaroceni = new Set<string>();
  const zaIzdelavo = new Set<string>();
  const oceni = (n: VozelDR): { stanje: StanjeMateriala; kompleten: IsoDate | null } => {
    if (n.potrebno <= EPS || n.izloceno) {
      n.stanje = "zaloga";
      n.kompleten = danes;
      return { stanje: "zaloga", kompleten: danes };
    }
    if (n.sestav) {
      let stanje: StanjeMateriala = "zaloga";
      let kompleten: IsoDate | null = danes;
      let neznano = false;
      for (const c of n.otroci) {
        const r = oceni(c);
        if (c.potrebno <= EPS || c.izloceno) continue;
        stanje = slabse(stanje, r.stanje);
        if (r.kompleten === null) neznano = true;
        else kompleten = maxDatum(kompleten, r.kompleten);
        n.rokNeznan ||= c.rokNeznan;
        n.rokDobave = maxDatum(n.rokDobave, c.rokDobave);
      }
      n.stanje = stanje;
      n.kompleten = neznano ? null : kompleten;
      return { stanje, kompleten: n.kompleten };
    }
    const roki = n.dobave.map((d) => d.rok);
    const brezRoka = roki.some((r) => r === null);
    n.rokDobave = brezRoka ? null : roki.reduce<IsoDate | null>((a, r) => maxDatum(a, r), null);
    n.rokNeznan = n.dobave.some((d) => d.rok !== null && d.rok < danes && d.vrsta_roka !== "potrjen");
    if (n.manjka > EPS) {
      (n.polizdelek ? zaIzdelavo : niNaroceni).add(n.sifra);
      n.stanje = "ni_naroceno";
      n.kompleten = null;
    } else if (n.dobave.length === 0) {
      n.stanje = "zaloga";
      n.kompleten = danes;
    } else {
      const prihod = maxDatum(n.rokDobave, danes);
      n.kompleten = brezRoka || n.rokNeznan ? null : prihod;
      n.stanje = roki.some((r) => r !== null && r < danes) ? "zapadel" : "pride";
    }
    return { stanje: n.stanje, kompleten: n.kompleten };
  };
  const vrh = oceni(izhod);

  // Kraja: potreba, ki je prosta zaloga ne pokrije, iz rezervirane zaloge; kar ni naročeno, še iz rezerviranih
  // naročil (najkasneje planirani nalogi prvi)
  const primanjkljaj = new Map<string, { n: VozelDR; q: number; manjka: number }>();
  const obisci = (n: VozelDR) => {
    if (n !== izhod && !n.izloceno && n.potrebno > EPS) {
      const q = n.potrebno - n.izZaloge;
      const m = n.sestav ? 0 : n.manjka;
      const o = primanjkljaj.get(n.sifra);
      if (o) {
        o.q += q;
        o.manjka += m;
      } else primanjkljaj.set(n.sifra, { n, q, manjka: m });
    }
    n.otroci.forEach(obisci);
  };
  obisci(izhod);
  const kraje: Kraja[] = [];
  for (const { n, q, manjka } of primanjkljaj.values()) {
    const p = n.prosto;
    if (q <= EPS) continue;
    const prizadeti = new Map<string, Kraja["prizadeti"][number]>();
    const nalog = (d: Drzitelj) => {
      let x = prizadeti.get(d.st_naloga);
      if (!x) prizadeti.set(d.st_naloga, (x = { ...d, vzeto: 0, vzetoDobave: 0 }));
      return x;
    };
    let ostane = Math.min(q, p.rezervirano);
    const vzeto = ostane;
    for (const d of p.drzitelji) {
      if (ostane <= EPS) break;
      const x = Math.min(d.izZaloge, ostane);
      if (x <= EPS) continue;
      nalog(d).vzeto += x;
      ostane -= x;
    }
    // Rezervirana zaloga najprej pokrije del, ki ni naročen; ostanek bi vzeli iz rezerviranih naročil
    ostane = Math.max(0, manjka - vzeto);
    let vzetoDobave = 0;
    for (const d of p.drzitelji) {
      if (ostane <= EPS) break;
      const x = Math.min(d.naDobavi, ostane);
      if (x <= EPS) continue;
      nalog(d).vzetoDobave += x;
      vzetoDobave += x;
      ostane -= x;
    }
    if (vzeto + vzetoDobave <= EPS) continue;
    kraje.push({
      ident: n.sifra,
      naziv: n.naziv,
      em: n.em,
      primanjkljaj: q,
      prostaZaloga: p.prostaZaloga,
      rezervirano: p.rezervirano,
      vzeto,
      vzetoDobave,
      prizadeti: [...prizadeti.values()].sort(
        (a, b) => b.zacetek.localeCompare(a.zacetek) || b.st_naloga.localeCompare(a.st_naloga, "sl", { numeric: true }),
      ),
    });
  }
  kraje.sort((a, b) => a.ident.localeCompare(b.ident, "sl", { numeric: true }));

  return {
    koren: izhod,
    kos,
    kompleten: vrh.kompleten,
    stanje: vrh.stanje,
    niNarocenih: niNaroceni.size,
    zaIzdelavo: zaIzdelavo.size,
    kraje,
    danes,
  };
}

/** Vsi identi v kosovnici (vsi nivoji, brez korena). */
export function identiKosovnice(koren: Vozlisce): Set<string> {
  const s = new Set<string>();
  const obisci = (v: Vozlisce) => v.otroci.forEach((o) => (s.add(o.sifra), obisci(o)));
  obisci(koren);
  return s;
}

/**
 * Namig za popolnost kosovnice: zadnji aktiven nalog za to kodo artikla (izvoz izdaj) in material na njem,
 * ki ga v kosovnici ni (na nobenem nivoju). null = ni aktivnega naloga za to kodo.
 */
export function primerjavaZNalogom(sifra: string, koren: Vozlisce, izdaje: IzdajaVrstica[]) {
  const poNalogu = new Map<string, IzdajaVrstica[]>();
  for (const v of izdaje) if (v.koda_artikla === sifra) poNalogu.set(v.st_naloga, [...(poNalogu.get(v.st_naloga) ?? []), v]);
  if (!poNalogu.size) return null;
  const st = [...poNalogu.keys()].sort((a, b) => b.localeCompare(a, "sl", { numeric: true }))[0];
  const vKosovnici = identiKosovnice(koren);
  const manjka = new Map<string, { ident: string; naziv: string | null; skupina: string | null }>();
  for (const v of poNalogu.get(st)!)
    if (!vKosovnici.has(v.ident) && v.ident !== sifra)
      manjka.set(v.ident, {
        ident: v.ident,
        naziv: v.naziv,
        skupina: v.skupina,
      });
  return {
    st_naloga: st,
    nalogov: poNalogu.size,
    identov: new Set(poNalogu.get(st)!.map((v) => v.ident)).size,
    manjka: [...manjka.values()].sort((a, b) => a.ident.localeCompare(b.ident, "sl", { numeric: true })),
  };
}

/** Ploščat seznam vozlišč drevesa (za izvoz), v vrstnem redu kosovnice. */
export function vsaVozlisca(koren: VozelDR): VozelDR[] {
  const out: VozelDR[] = [];
  const obisci = (n: VozelDR) => {
    out.push(n);
    n.otroci.filter((c) => c.potrebno > EPS).forEach(obisci);
  };
  obisci(koren);
  return out;
}

const stMaterialov = (n: number) => `${n} ${n === 1 ? "material ni naročen" : n === 2 ? "materiala nista naročena" : n <= 4 ? "materiali niso naročeni" : "materialov ni naročenih"}`;
const stPolizdelkov = (n: number) => `${n} ${n === 1 ? "polizdelek" : n === 2 ? "polizdelka" : n <= 4 ? "polizdelki" : "polizdelkov"} za izdelavo`;

/** "Material kompleten" - besedilo. */
export const kompletenDR = (r: DobavniRok, datum: (d: IsoDate) => string) =>
  r.stanje === "zaloga"
    ? "na zalogi"
    : r.stanje === "ni_naroceno"
      ? r.niNarocenih > 0
        ? `ni mogoče - ${[stMaterialov(r.niNarocenih), r.zaIzdelavo > 0 && stPolizdelkov(r.zaIzdelavo)].filter(Boolean).join(", ")}`
        : `odvisno od proizvodnje - ${stPolizdelkov(r.zaIzdelavo)}`
      : r.kompleten === null
        ? "ni znano"
        : r.stanje === "zapadel" && r.kompleten === r.danes
          ? "zamuja (rok dobave mimo)"
          : datum(r.kompleten);

// =====================================================================
// GIBANJE POLIZDELKA (prihodi in poraba po datumih)
// =====================================================================

/** Dogodek v gibanju: + prihod (zaloga, naročilo, izdelava), - poraba (odprt nalog izdelka po kosovnici). */
export type DogodekGibanja = {
  vrsta: "zaloga" | "narocilo" | "izdelava" | "poraba";
  /** Prihod: rok dobave / začetek v planu ali rok ERP; poraba: začetek v planu, sicer rok ERP. null = ni znano. */
  datum: IsoDate | null;
  izvorDatuma: "danes" | "rok" | "plan" | "rok ERP" | null;
  kolicina: number;
  stevilka: string | null;
  krovni: string | null;
  opis: string;
  /** Stanje po dogodku. */
  stanje: number;
};

export type Gibanje = {
  dogodki: DogodekGibanja[];
  prihodi: number;
  /** Poraba odprtih nalogov po kosovnici (ocena). */
  poraba: number;
  /** ERP "Planirana količina (proizvodnja)". */
  porabaErp: number;
  /** Stanje po vseh dogodkih. */
  konec: number;
  /** Prvi datum, ko stanje pade pod 0 (undefined = ne pade). */
  zmanjka: IsoDate | null | undefined;
  /** Ima naročilo in odprt nalog za izdelavo hkrati (lahko gre za iste kose - kooperacija). */
  dvojno: boolean;
};

/**
 * Gibanje polizdelka po datumih: zaloga danes, + odprta naročila (npr. kooperacija) in odprti nalogi, ki ga izdelujejo,
 * - poraba odprtih nalogov izdelkov, ki ga imajo v kosovnici (razpisano x količina na kos - že izdano na nalog).
 * Poraba je ocena po kosovnici: ERP "Planirana količina (proizvodnja)" ni razdeljena po nalogih.
 */
export function gibanjePolizdelka({
  n,
  uporaba,
  nalogi,
  izdaje,
  zacetek,
  danes,
}: {
  n: VozelDR;
  /** Izdelek -> količina identa na en kos izdelka. */
  uporaba: Map<string, number>;
  nalogi: Nalog[];
  izdaje: IzdajaVrstica[];
  zacetek: Map<string, IsoDate>;
  danes: IsoDate;
}): Gibanje {
  const p = n.prosto;
  const izdano = new Map<string, number>();
  for (const v of izdaje) if (v.ident === n.sifra) izdano.set(v.st_naloga, Math.max(izdano.get(v.st_naloga) ?? 0, v.porabljeno));
  const dogodki: Omit<DogodekGibanja, "stanje">[] = [
    { vrsta: "zaloga", datum: danes, izvorDatuma: "danes", kolicina: p.zaloga, stevilka: null, krovni: null, opis: "Na zalogi (matično skladišče)" },
  ];
  for (const d of p.dobave)
    dogodki.push({
      vrsta: "narocilo",
      datum: d.rok,
      izvorDatuma: d.rok ? "rok" : null,
      kolicina: d.odprto,
      stevilka: d.stevilka,
      krovni: null,
      opis: `Naročilo${d.dobavitelj ? ` · ${d.dobavitelj}` : ""}`,
    });
  for (const x of n.vIzdelavi)
    dogodki.push({
      vrsta: "izdelava",
      datum: x.zacetek ?? x.rok,
      izvorDatuma: x.zacetek ? "plan" : x.rok ? "rok ERP" : null,
      kolicina: x.kos,
      stevilka: x.st_naloga,
      krovni: x.krovni,
      opis: `Izdelava · ${x.status ?? "brez statusa"}`,
    });
  for (const nl of nalogi) {
    const naKos = uporaba.get(nl.koda_artikla);
    if (!naKos || nl.razpisana_kolicina - nl.izdelana_kolicina <= EPS) continue;
    const iz = izdano.get(nl.st_naloga) ?? 0;
    const q = nl.razpisana_kolicina * naKos - iz;
    if (q <= EPS) continue;
    const z = zacetek.get(nl.st_naloga) ?? null;
    dogodki.push({
      vrsta: "poraba",
      datum: z ?? nl.rok_izdelave,
      izvorDatuma: z ? "plan" : nl.rok_izdelave ? "rok ERP" : null,
      kolicina: q,
      stevilka: nl.st_naloga,
      krovni: nl.krovni_dn ?? nl.st_naloga,
      opis: `${nl.naziv_artikla ?? nl.koda_artikla} · ${kolTxt(nl.razpisana_kolicina)} kos × ${kolTxt(naKos)}${iz > EPS ? `, že izdano ${kolTxt(iz)}` : ""} · ${nl.status_naloga ?? "brez statusa"}`,
    });
  }
  // Po datumu (pretekli datumi štejejo kot danes, brez datuma zadnji); isti dan najprej prihodi
  const kdaj = (d: IsoDate | null) => (d === null ? "9999" : d < danes ? danes : d);
  dogodki.sort(
    (a, b) =>
      kdaj(a.datum).localeCompare(kdaj(b.datum)) ||
      Number(a.vrsta === "poraba") - Number(b.vrsta === "poraba") ||
      (a.stevilka ?? "").localeCompare(b.stevilka ?? "", "sl", { numeric: true }),
  );
  let stanje = 0;
  let zmanjka: IsoDate | null | undefined = undefined;
  const out = dogodki.map((d) => {
    stanje += d.vrsta === "poraba" ? -d.kolicina : d.kolicina;
    if (stanje < -EPS && zmanjka === undefined) zmanjka = d.datum;
    return { ...d, stanje };
  });
  const vsota = (v: DogodekGibanja["vrsta"][]) => out.filter((d) => v.includes(d.vrsta)).reduce((s, d) => s + d.kolicina, 0);
  return {
    dogodki: out,
    prihodi: vsota(["zaloga", "narocilo", "izdelava"]),
    poraba: vsota(["poraba"]),
    porabaErp: p.rezerviranoErp,
    konec: stanje,
    zmanjka,
    dvojno: p.dobave.length > 0 && n.vIzdelavi.length > 0,
  };
}

const kolTxt = (x: number) => String(Math.round(x * 1000) / 1000).replace(".", ",");
