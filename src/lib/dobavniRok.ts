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
// 5. Kraja: če prosta zaloga ne pokrije potrebe, a je na zalogi material, rezerviran za plan, se izračuna, katerim
//    nalogom bi ga vzeli, če ga vzameš takoj - najprej nalogom, ki so v planu najkasneje.
import type { IsoDate } from "./dates";
import type { Dobava, VrstaRoka } from "./dobave";
import type { IzdajaVrstica } from "./doizdaja";
import type { Vozlisce } from "./kosovnice";
import type { Material } from "./material";
import { slabse, type DelDobave, type Pripravljenost, type StanjeMateriala, type VrsticaPotrebe } from "./pripravljenost";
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
  /** Zaloga - rezervirano. */
  prostaZaloga: number;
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
  /** Odprti nalogi, ki ta sestav izdelujejo (informativno). */
  vIzdelavi: { st_naloga: string; kos: number }[];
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

export type DobavniRok = {
  koren: VozelDR;
  kos: number;
  /** Ves material v hiši; null = ni znano ali ni naročeno. */
  kompleten: IsoDate | null;
  stanje: StanjeMateriala;
  /** Kupljenega materiala ni na zalogi in ni naročenega. */
  niNarocenih: number;
  kraje: Kraja[];
  danes: IsoDate;
};

export function izracunajDobavniRok({
  koren,
  kos,
  prosto,
  izlocena,
  skupinaIdenta,
  em,
  nalogi,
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
  danes: IsoDate;
}): DobavniRok {
  // Skupni ostanek proste zaloge in dobav (isti ident v več vejah se ne šteje dvakrat)
  const ostanek = new Map<string, { zaloga: number; dobave: number[] }>();
  const pool = (ident: string) => {
    let o = ostanek.get(ident);
    if (!o) {
      const p = prosto(ident);
      o = { zaloga: p.prostaZaloga, dobave: p.dobave.map((d) => d.prosto) };
      ostanek.set(ident, o);
    }
    return o;
  };
  const vIzdelavi = new Map<string, { st_naloga: string; kos: number }[]>();
  for (const n of nalogi) {
    const odprto = n.razpisana_kolicina - n.izdelana_kolicina;
    if (!n.koda_artikla || odprto <= EPS) continue;
    vIzdelavi.set(n.koda_artikla, [...(vIzdelavi.get(n.koda_artikla) ?? []), { st_naloga: n.st_naloga, kos: odprto }]);
  }

  const zgradi = (v: Vozlisce): VozelDR => {
    const skupina = skupinaIdenta(v.sifra);
    const sestav = v.otroci.length > 0;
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
      izloceno: !sestav && v.vrsta !== "P" && izlocena(skupina),
      potrebno: 0,
      izZaloge: 0,
      dobave: [],
      manjka: 0,
      prosto: prosto(v.sifra),
      kompleten: null,
      rokDobave: null,
      rokNeznan: false,
      stanje: "zaloga",
      vIzdelavi: sestav || v.vrsta === "P" ? (vIzdelavi.get(v.sifra) ?? []) : [],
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
      const o = pool(n.sifra);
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
      niNaroceni.add(n.sifra);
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

/** "Material kompleten" - besedilo. */
export const kompletenDR = (r: DobavniRok, datum: (d: IsoDate) => string) =>
  r.stanje === "zaloga"
    ? "na zalogi"
    : r.stanje === "ni_naroceno"
      ? `ni mogoče - ${r.niNarocenih} ${r.niNarocenih === 1 ? "material ni naročen" : "materialov ni naročenih"}`
      : r.kompleten === null
        ? "ni znano"
        : r.stanje === "zapadel" && r.kompleten === r.danes
          ? "zamuja (rok dobave mimo)"
          : datum(r.kompleten);
