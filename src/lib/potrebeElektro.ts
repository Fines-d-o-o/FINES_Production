// =====================================================================
// KONTROLA PLANA ELEKTRO: KUPEC = MONTAŽA
// Potreba po ploščah in ožičenjih iz odprtih nalogov (kosovnica - že izdano), pokrita z zalogo in nalogi elektra.
// Čisti izračun (tests/potrebeElektro.test.cjs); nalaganje podatkov je v potrebeElektroPodatki.ts.
// =====================================================================
import { addDays, weekday, type IsoDate } from "./dates";
import type { Material } from "./material";
import type { NalogIzracun } from "./zasedenost";

const EPS = 1e-6;

export type VrsticaKosovnice = {
  vrstica: number;
  izdelek: string;
  nivo: number;
  sifra: string;
  kolicina: number;
};

export type DelPokritja =
  | { vir: "zaloga"; kos: number }
  | {
      vir: "plan";
      kos: number;
      nalog: NalogIzracun;
      konec: IsoDate | null;
      pozno: boolean;
    }
  | { vir: "nalog"; kos: number; nalog: NalogIzracun }
  | { vir: "manjka"; kos: number };

/** manjka = ni zaloge ne naloga, pozno = plan se konča prepozno, ni_na_planu = nalog je, ni na planu, plan / zaloga = pokrito. */
export type StatusPotrebe =
  "manjka" | "pozno" | "ni_na_planu" | "plan" | "zaloga";
export const RANG_POTREBE: Record<StatusPotrebe, number> = {
  manjka: 0,
  pozno: 1,
  ni_na_planu: 2,
  plan: 3,
  zaloga: 4,
};
export const jePokrito = (s: StatusPotrebe) => s === "plan" || s === "zaloga";

/** Potreba naloga po eni šifri elektra. */
export type Potreba = {
  ident: string;
  nalog: NalogIzracun;
  kos: number;
  /** Začetek naloga: plan montaže / elektra, sicer pričetek iz ERP. */
  zacetek: IsoDate | null;
  /** Začetek - rezerva (delovni dnevi). */
  potrebnoDo: IsoDate | null;
  /** Nalog ni na planu: datum je iz ERP. */
  ocena: boolean;
  /** Plošča izven plana elektra: rok ožičenja je rok plošče minus čas njene izdelave. */
  poPlosci?: { rok: IsoDate; dni: number };
  deli: DelPokritja[];
  status: StatusPotrebe;
};

export type PotrebaIdenta = {
  ident: string;
  naziv: string | null;
  material: Material | undefined;
  potrebe: Potreba[];
  potreba: number;
  izZaloge: number;
  naPlanu: number;
  niNaPlanu: number;
  manjka: number;
  status: StatusPotrebe;
  /** Najzgodnejši datum potrebe, ki ni pokrita pravočasno (sicer prve potrebe); ocena = datum iz ERP. */
  datum: IsoDate | null;
  ocena: boolean;
  /** Odprti nalogi elektra za to šifro. */
  nalogi: NalogIzracun[];
  minimum: number;
  podMinimumom: boolean;
  /** Potreba po vseh nalogih brez Predviden (za primerjavo z ERP "planirana proizvodnja"). */
  potrebaErp: number;
};

export type PotrebeElektro = {
  identi: PotrebaIdenta[];
  /** Nalogi montaže brez aktivne kosovnice: njihova potreba ni vidna. */
  brezKosovnice: NalogIzracun[];
};

/** `d` minus `n` delovnih dni (pon-pet). */
export function minusDelovni(d: IsoDate, n: number): IsoDate {
  let x = d;
  for (let i = n; i > 0;) {
    x = addDays(x, -1);
    if (weekday(x) <= 5) i--;
  }
  return x;
}

/**
 * Kosovnica do prvega polizdelka, ki se vodi na zalogi ali ima nalog (fantomski sestavi se razbijejo naprej).
 * Vrne količino na kos izdelka po vodenih šifrah.
 */
export function razbijKosovnico(
  vrstice: VrsticaKosovnice[],
  voden: (sifra: string) => boolean,
): Map<string, number> {
  const out = new Map<string, number>();
  const faktor: number[] = [];
  let zaprto = Infinity; // nivo vodenega polizdelka: vse globlje je njegova vsebina
  for (const r of vrstice) {
    if (r.nivo === 1) {
      faktor[1] = 1;
      zaprto = Infinity;
      continue;
    }
    if (r.nivo > zaprto) continue;
    zaprto = Infinity;
    const q = (faktor[r.nivo - 1] ?? 1) * r.kolicina;
    faktor[r.nivo] = q;
    if (!voden(r.sifra)) continue;
    out.set(r.sifra, (out.get(r.sifra) ?? 0) + q);
    zaprto = r.nivo;
  }
  return out;
}

export function izracunajPotrebe({
  nalogi,
  kosovnice,
  porabljeno,
  material,
  jeElektro,
  naPlanu,
  planE,
  zacetkiMontaze,
  rezervaMontaza,
  rezervaElektro,
  dniIzdelave,
  danes,
  samoPlan = false,
}: {
  /** Nalogi zadnjega uvoza. */
  nalogi: NalogIzracun[];
  /** Vrstice kosovnice po identu naloga (urejene). */
  kosovnice: Map<string, VrsticaKosovnice[]>;
  /** Že izdano: `nalog|ident` -> kos. */
  porabljeno: Map<string, number>;
  material: Map<string, Material>;
  /** Šifra je delo na zalogo elektra (plošča, ožičenje). */
  jeElektro: (ident: string) => boolean;
  /** Nalog je na planu (tudi Predviden se takrat šteje). */
  naPlanu: (st: string) => boolean;
  /** Plan elektra po nalogih: planirani kosi, začetek in konec. */
  planE: {
    kos: Map<string, number>;
    zacetek: Map<string, IsoDate>;
    konec: Map<string, IsoDate>;
  };
  zacetkiMontaze: Map<string, IsoDate>;
  rezervaMontaza: number;
  rezervaElektro: number;
  /** Delovni dnevi izdelave naloga elektra (plošče) za rok ožičenja. */
  dniIzdelave: (n: NalogIzracun) => number;
  danes: IsoDate;
  /** Samo nalogi na planu (brez ocen po ERP). */
  samoPlan?: boolean;
}): PotrebeElektro {
  // Predviden (status 1) ERP ne šteje v potrebo
  const predviden = (n: NalogIzracun) =>
    n.status === "1" && !naPlanu(n.st_naloga);
  const odprti = nalogi.filter((n) => n.preostala > EPS && !predviden(n));
  const zNalogom = new Set(odprti.map((n) => n.koda_artikla));
  const voden = (sifra: string) => {
    const m = material.get(sifra);
    return (
      zNalogom.has(sifra) ||
      (!!m && (m.zaloga > 0 || m.min_zaloga > 0 || m.planirano_proizvodnja > 0))
    );
  };

  // Dva prehoda: rok plošče (krovni - rezerva) določi rok njenega ožičenja (rok - čas izdelave plošče)
  const izracun = (
    rokPlosce: Map<string, { rok: IsoDate; ocena: boolean }>,
  ) => {
    const poIdentu = new Map<string, Potreba[]>();
    const brezKosovnice: NalogIzracun[] = [];
    const potrebaErp = new Map<string, number>();
    const razbito = new Map<string, Map<string, number>>();
    for (const n of odprti) {
      const vrstice = kosovnice.get(n.koda_artikla);
      if (!vrstice?.length) {
        if (
          (n.normativ?.normativ_montaza ?? 0) > 0 ||
          zacetkiMontaze.has(n.st_naloga)
        )
          brezKosovnice.push(n);
        continue;
      }
      let na = razbito.get(n.koda_artikla);
      if (!na)
        razbito.set(n.koda_artikla, (na = razbijKosovnico(vrstice, voden)));
      for (const [ident, kolicina] of na) {
        if (!jeElektro(ident)) continue;
        const kos =
          n.razpisana_kolicina * kolicina -
          (porabljeno.get(`${n.st_naloga}|${ident}`) ?? 0);
        if (kos <= EPS) continue;
        const zaElektro = jeElektro(n.koda_artikla);
        const plan = zaElektro
          ? planE.zacetek.get(n.st_naloga)
          : zacetkiMontaze.get(n.st_naloga);
        // Plošča izven plana elektra, ki pokriva potrebo montaže: začne se čas izdelave pred svojim rokom
        const rok = zaElektro && !plan ? rokPlosce.get(n.st_naloga) : undefined;
        const dni = rok ? dniIzdelave(n) : 0;
        const zacetek =
          plan ??
          (rok
            ? minusDelovni(rok.rok, dni)
            : (n.datum_pricetka ?? n.rok_izdelave));
        const ocena = plan ? false : rok ? rok.ocena : true;
        if (n.status !== "1")
          potrebaErp.set(ident, (potrebaErp.get(ident) ?? 0) + kos);
        if (samoPlan && ocena) continue;
        const p: Potreba = {
          ident,
          nalog: n,
          kos,
          zacetek,
          potrebnoDo: zacetek
            ? minusDelovni(zacetek, zaElektro ? rezervaElektro : rezervaMontaza)
            : null,
          ocena,
          ...(rok ? { poPlosci: { rok: rok.rok, dni } } : {}),
          deli: [],
          status: "zaloga",
        };
        poIdentu.set(ident, [...(poIdentu.get(ident) ?? []), p]);
      }
    }

    const vsi = new Set(poIdentu.keys());
    // Tudi šifre pod minimumom in šifre, ki jih potrebuje samo ERP (razlika do izračuna mora biti vidna)
    for (const [ident, m] of material)
      if (
        ((m.min_zaloga > 0 && m.zaloga < m.min_zaloga) ||
          m.planirano_proizvodnja > 0) &&
        jeElektro(ident)
      )
        vsi.add(ident);

    const identi = [...vsi].map((ident): PotrebaIdenta => {
      const m = material.get(ident);
      const nalogiIdenta = odprti.filter((n) => n.koda_artikla === ident);
      // Ponudba: zaloga, nalogi na planu po koncu, nalogi izven plana po roku
      let zaloga = Math.max(0, m?.zaloga ?? 0);
      const planirano = (n: NalogIzracun) =>
        Math.min(n.preostala, planE.kos.get(n.st_naloga) ?? 0);
      const planirani = nalogiIdenta
        .map((n) => ({
          n,
          kos: planirano(n),
          konec: planE.konec.get(n.st_naloga) ?? null,
        }))
        .filter((x) => x.kos > EPS)
        .sort((a, b) => (a.konec ?? "9999").localeCompare(b.konec ?? "9999"));
      const prosti = nalogiIdenta
        .map((n) => ({ n, kos: n.preostala - planirano(n) }))
        .filter((x) => x.kos > EPS)
        .sort((a, b) =>
          (a.n.rok_izdelave ?? "9999").localeCompare(
            b.n.rok_izdelave ?? "9999",
          ),
        );
      // Najprej nalogi na planu, nato ocene po ERP - stara ocena ne sme vzeti zaloge planirani montaži
      const potrebe = (poIdentu.get(ident) ?? []).sort(
        (a, b) =>
          Number(a.ocena) - Number(b.ocena) ||
          (a.potrebnoDo ?? "9999").localeCompare(b.potrebnoDo ?? "9999"),
      );
      const r = { izZaloge: 0, naPlanu: 0, niNaPlanu: 0, manjka: 0 };
      for (const p of potrebe) {
        let ostane = p.kos;
        const z = Math.min(ostane, zaloga);
        if (z > EPS) {
          zaloga -= z;
          ostane -= z;
          r.izZaloge += z;
          p.deli.push({ vir: "zaloga", kos: z });
        }
        for (const x of planirani) {
          const q = Math.min(ostane, x.kos);
          if (q <= EPS) continue;
          x.kos -= q;
          ostane -= q;
          r.naPlanu += q;
          // Zapadla ocena iz ERP ni merilo za zamudo: naloga montaže ni na planu
          const meri = !!p.potrebnoDo && (!p.ocena || p.potrebnoDo >= danes);
          p.deli.push({
            vir: "plan",
            kos: q,
            nalog: x.n,
            konec: x.konec,
            pozno: !x.konec || (meri && x.konec > p.potrebnoDo!),
          });
        }
        for (const x of prosti) {
          const q = Math.min(ostane, x.kos);
          if (q <= EPS) continue;
          x.kos -= q;
          ostane -= q;
          r.niNaPlanu += q;
          p.deli.push({ vir: "nalog", kos: q, nalog: x.n });
        }
        if (ostane > EPS) {
          r.manjka += ostane;
          p.deli.push({ vir: "manjka", kos: ostane });
        }
        for (const d of p.deli) {
          const s: StatusPotrebe =
            d.vir === "nalog"
              ? "ni_na_planu"
              : d.vir === "plan" && d.pozno
                ? "pozno"
                : d.vir;
          if (RANG_POTREBE[s] < RANG_POTREBE[p.status]) p.status = s;
        }
      }
      const status = potrebe.reduce<StatusPotrebe>(
        (s, p) => (RANG_POTREBE[p.status] < RANG_POTREBE[s] ? p.status : s),
        "zaloga",
      );
      const odprte = potrebe.filter((p) => !jePokrito(p.status));
      const prva = [...(odprte.length ? odprte : potrebe)].sort((a, b) =>
        (a.potrebnoDo ?? "9999").localeCompare(b.potrebnoDo ?? "9999"),
      )[0];
      const minimum = m?.min_zaloga ?? 0;
      return {
        ident,
        naziv: m?.naziv ?? nalogiIdenta[0]?.naziv_artikla ?? null,
        material: m,
        potrebe,
        potreba: potrebe.reduce((s, p) => s + p.kos, 0),
        ...r,
        status,
        datum: prva?.potrebnoDo ?? null,
        ocena: prva?.ocena ?? false,
        nalogi: nalogiIdenta,
        minimum,
        podMinimumom: minimum > 0 && (m?.zaloga ?? 0) < minimum,
        potrebaErp: potrebaErp.get(ident) ?? 0,
      };
    });
    return { identi, brezKosovnice };
  };

  // Rok naloga plošče = najzgodnejši rok potrebe montaže, ki jo pokriva (na planu montaže ima prednost pred oceno)
  const rokPlosce = new Map<string, { rok: IsoDate; ocena: boolean }>();
  for (const x of izracun(new Map()).identi)
    for (const p of x.potrebe) {
      if (!p.potrebnoDo || jeElektro(p.nalog.koda_artikla)) continue;
      for (const d of p.deli) {
        if (d.vir !== "plan" && d.vir !== "nalog") continue;
        const prej = rokPlosce.get(d.nalog.st_naloga);
        if (
          !prej ||
          Number(p.ocena) < Number(prej.ocena) ||
          (p.ocena === prej.ocena && p.potrebnoDo < prej.rok)
        )
          rokPlosce.set(d.nalog.st_naloga, {
            rok: p.potrebnoDo,
            ocena: p.ocena,
          });
      }
    }
  const { identi, brezKosovnice } = izracun(rokPlosce);
  return {
    identi: identi.sort(
      (a, b) =>
        RANG_POTREBE[a.status] - RANG_POTREBE[b.status] ||
        (a.datum ?? "9999").localeCompare(b.datum ?? "9999") ||
        a.ident.localeCompare(b.ident),
    ),
    brezKosovnice,
  };
}
