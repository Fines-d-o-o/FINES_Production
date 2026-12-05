"use client";

// Zavihek "Dobavni rok" v Pripravljenosti materiala: vpišeš ident izdelka in število kosov, naloži se kosovnica
// s statusom materiala (prosta zaloga, proste dobave, ni naročeno / potrebna proizvodnja) in opozorilo, če bi
// material vzel krovnim nalogom v delovnem planu. Iskanje in filter Material pokažeta seznam po identih
// (npr. samo kovinski deli 096 / 097 z odprtimi proizvodnimi nalogi). Izračun je v src/lib/dobavniRok.ts.
import { createContext, Fragment, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, Check, ChevronDown, ChevronRight, Factory, Info, ShieldAlert } from "lucide-react";
import { formatShort, type IsoDate } from "@/lib/dates";
import { skupinaSKlasifikatom } from "@/lib/doizdaja";
import {
  gibanjePolizdelka,
  izracunajDobavniRok,
  kompletenDR,
  zacetkiNalogov,
  type DogodekGibanja,
  primerjavaZNalogom,
  prostiMaterial,
  vsaVozlisca,
  type DobavniRok as Rezultat,
  type Kraja,
  type NalogIzdelave,
  type ProstaDobava,
  type VozelDR,
  type Drzitelj,
} from "@/lib/dobavniRok";
import { naloziIdente, naloziKosovnico, naloziUporabo, type Ident, type Vozlisce } from "@/lib/kosovnice";
import type { IzdajaVrstica } from "@/lib/doizdaja";
import type { Nalog } from "@/lib/zasedenost";
import { ujemaIskanje } from "@/lib/iskanje";
import { opisStanjaMat, resnost, slabse } from "@/lib/pripravljenost";
import { prenesiTxt, prenesiXlsx } from "@/lib/pripravljenostIzvoz";
import { izracunaj, type PodatkiPripravljenosti } from "@/lib/pripravljenostPodatki";
import { parseNum } from "@/lib/stevila";
import { Button } from "@/components/ui/Button";
import { FilterIskanje, FilterPolje, FilterPreklopnik, FilterVrstica } from "@/components/ui/Filtri";
import { IzbiraIskanje, type Moznost } from "@/components/ui/IzbiraIskanje";
import { Izvoz, type IzvozFormat } from "@/components/ui/Izvoz";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { usePoSyncu } from "@/components/SyncProvider";
import { ErrorText, Loading, WarningText } from "@/components/ui/Notice";
import { SortTh, TabelaOkvir, useRazvrscanje, type Razvrscanje, TabelaDrsnik } from "@/components/ui/Tabela";
import { BARVA, VrstaRokaZnak, Znacka, datumTxt, kol } from "./pripravljenostZnacke";

const SHRAMBA = "pripravljenost-dobavni-rok";
const EPS = 1e-6;

/** Podatki za Gibanje polizdelka v podrobnostih vrstice. */
const GibanjeKontekst = createContext<{ nalogi: Nalog[]; izdaje: IzdajaVrstica[]; zacetek: Map<string, IsoDate> } | null>(null);

/** Filter Material: katere vrstice kosovnice pokaže seznam. */
type VrstaMat = "vse" | "kovinski" | "sestavi" | "kupljen";
const VRSTE_MAT: VrstaMat[] = ["vse", "kovinski", "sestavi", "kupljen"];
const vVrsti = (n: VozelDR, v: VrstaMat) =>
  v === "vse" ||
  (v === "kovinski" && /^(096|097)-/.test(n.sifra)) ||
  (v === "sestavi" && /^099-/.test(n.sifra)) ||
  (v === "kupljen" && !n.polizdelek && !n.sestav);

/** Stanje materiala za značke v povzetku (in filter): polizdelek, ki manjka, je "proizvodnja". */
type KatStanja = "zaloga" | "pride" | "zapadel" | "ni_naroceno" | "proizvodnja";
const KAT_STANJ: KatStanja[] = ["zaloga", "pride", "zapadel", "proizvodnja", "ni_naroceno"];
/** Kategorija lista kosovnice; sestavi in izločeni nimajo kategorije. */
const katStanja = (n: VozelDR): KatStanja | null =>
  n.izloceno || n.sestav
    ? null
    : n.stanje === "ni_naroceno" && n.polizdelek
      ? "proizvodnja"
      : n.stanje === "prepozno"
        ? "zapadel"
        : n.stanje;
const OPIS_KAT: Record<KatStanja, string> = {
  zaloga: opisStanjaMat("zaloga"),
  pride: opisStanjaMat("pride"),
  zapadel: opisStanjaMat("zapadel"),
  ni_naroceno: opisStanjaMat("ni_naroceno"),
  proizvodnja: opisStanjaMat("ni_naroceno", true),
};
const BARVA_KAT = (k: KatStanja) => BARVA[k === "proizvodnja" ? "ni_naroceno" : k];

type Vnos = { ident: string; kos: string; vrsta: VrstaMat };
function preberiVnos(): Vnos {
  try {
    const s = JSON.parse(localStorage.getItem(SHRAMBA) ?? "null") as Partial<Vnos> | null;
    return {
      ident: typeof s?.ident === "string" ? s.ident : "",
      kos: typeof s?.kos === "string" ? s.kos : "1",
      vrsta: s?.vrsta && VRSTE_MAT.includes(s.vrsta) ? s.vrsta : "vse",
    };
  } catch {
    return { ident: "", kos: "1", vrsta: "vse" };
  }
}

/** Kdaj pride material vrstice (besedilo za zaslon in izvoz). */
function prideTxt(n: VozelDR, danes: IsoDate) {
  if (n.izloceno) return "ne šteje se";
  if (n.sestav) return n.manjka > EPS ? (n.kompleten ? `komponente ${formatShort(n.kompleten)}` : "komponente: ni znano") : "na zalogi";
  if (n.stanje === "zaloga") return "na zalogi";
  if (n.manjka > EPS) return n.polizdelek ? "potrebna proizvodnja" : "ni naročeno";
  if (n.rokNeznan) return "ni znano (nepotrjen rok je mimo)";
  if (!n.rokDobave) return "brez roka";
  if (n.rokDobave < danes) return `zamuja (rok ${formatShort(n.rokDobave)})`;
  return formatShort(n.rokDobave);
}

const naDobavi = (n: VozelDR) => n.dobave.reduce((s, d) => s + d.kolicina, 0);
const vidni = (n: VozelDR) => n.otroci.filter((c) => c.potrebno > EPS);

/** Proizvodnja polizdelka (besedilo za zaslon in izvoz). */
function proizvodnjaTxt(n: VozelDR) {
  if (!n.polizdelek && !n.sestav) return "";
  if (n.vIzdelavi.length)
    return n.vIzdelavi
      .map(
        (x) =>
          `${x.st_naloga} (krovni ${x.krovni}, ${kol(x.kos)} kos, ${x.status ?? "brez statusa"}, ${x.zacetek ? `plan ${formatShort(x.zacetek)}` : "ni v planu"})`,
      )
      .join("; ");
  return n.manjka > EPS ? "brez lastnega naloga - izdela se na krovnem nalogu" : "";
}

/** Vrstica seznama: isti ident iz vseh vej kosovnice (deli si isto prosto zalogo). */
function seznamPoIdentu(r: Rezultat, vrsta: VrstaMat, iskanje: string, stanja: KatStanja[]): VozelDR[] {
  const po = new Map<string, VozelDR>();
  for (const n of vsaVozlisca(r.koren).slice(1)) {
    if (!vVrsti(n, vrsta) || !ujemaIskanje(iskanje, [n.sifra, n.naziv])) continue;
    if (stanja.length) {
      const k = katStanja(n);
      if (!k || !stanja.includes(k)) continue;
    }
    const o = po.get(n.sifra);
    if (!o) {
      po.set(n.sifra, {
        ...n,
        kljuc: n.sifra,
        otroci: [],
        dobave: n.dobave.map((d) => ({ ...d })),
      });
      continue;
    }
    o.potrebno += n.potrebno;
    o.izZaloge += n.izZaloge;
    o.manjka += n.manjka;
    for (const d of n.dobave) {
      const x = o.dobave.find((y) => y.stevilka === d.stevilka && y.rok === d.rok);
      if (x) x.kolicina += d.kolicina;
      else o.dobave.push({ ...d });
    }
    o.stanje = slabse(o.stanje, n.stanje);
    o.kompleten = o.kompleten === null || n.kompleten === null ? null : o.kompleten > n.kompleten ? o.kompleten : n.kompleten;
    o.rokNeznan ||= n.rokNeznan;
  }
  return [...po.values()];
}

export function DobavniRok({
  podatki,
  danes,
  izlocene,
  skupine,
  klasifikati,
  onIzlocene,
}: {
  podatki: PodatkiPripravljenosti;
  danes: IsoDate;
  izlocene: string[];
  skupine: string[];
  klasifikati: Record<string, string>;
  onIzlocene: (v: string[] | null) => void;
}) {
  const [vnos, setVnos] = useState<Vnos>(() => preberiVnos());
  const [identi, setIdenti] = useState<Ident[] | null>(null);
  const [kosovnica, setKosovnica] = useState<{
    ident: string;
    koren: Vozlisce | null;
    napaka: string;
  } | null>(null);
  const [napakaIdentov, setNapakaIdentov] = useState("");
  const [iskanje, setIskanje] = useState("");
  const [stanja, setStanja] = useState<KatStanja[]>([]);
  const [krajeOdprte, setKrajeOdprte] = useState(false);

  function spremeni(n: Partial<Vnos>) {
    const nov = { ...vnos, ...n };
    setVnos(nov);
    try {
      localStorage.setItem(SHRAMBA, JSON.stringify(nov));
    } catch {
      // brez shrambe velja do osvežitve
    }
  }

  // Po syncu se znova naložijo identi in kosovnica
  const [osvezitev, setOsvezitev] = useState(0);
  usePoSyncu(() => setOsvezitev((x) => x + 1));

  // Identi se naložijo šele, ko je zavihek odprt
  useEffect(() => {
    let preklic = false;
    naloziIdente()
      .then((x) => !preklic && setIdenti(x))
      .catch((e) => !preklic && setNapakaIdentov((e as Error).message));
    return () => {
      preklic = true;
    };
  }, [osvezitev]);

  useEffect(() => {
    if (!vnos.ident) return;
    let preklic = false;
    naloziKosovnico(vnos.ident)
      .then((koren) => !preklic && setKosovnica({ ident: vnos.ident, koren, napaka: "" }))
      .catch(
        (e) =>
          !preklic &&
          setKosovnica({
            ident: vnos.ident,
            koren: null,
            napaka: (e as Error).message,
          }),
      );
    return () => {
      preklic = true;
    };
  }, [vnos.ident, osvezitev]);

  const moznosti = useMemo<Moznost[]>(
    () =>
      (identi ?? []).map((i) => ({
        kljuc: i.sifra,
        naslov: `${i.sifra} · ${i.naziv ?? ""}`,
        podnaslov: i.status ?? "Brez statusa",
        iskanje: [i.sifra, i.naziv, i.risp_sifra],
      })),
    [identi],
  );
  const nazivIdenta = identi?.find((i) => i.sifra === vnos.ident)?.naziv ?? "";

  // Rezervacije: vsa potreba nalogov (tudi izločene skupine in polizdelki), rezervirano = nalogi v planu
  const prosto = useMemo(
    () =>
      prostiMaterial({
        rezultat: izracunaj(podatki, [], danes),
        material: podatki.mat.material,
        izdaje: podatki.izd.vrstice,
        dobave: podatki.dob.dobave,
      }),
    [podatki, danes],
  );

  // Skupina materiala za ident iz kosovnice: iz izvoza izdaj, sicer po klasifikatu (številčna predpona šifre)
  const { skupinaIdenta, emIdenta } = useMemo(() => {
    const poIdentu = new Map<string, { skupina: string | null; em: string | null }>();
    for (const v of podatki.izd.vrstice) if (!poIdentu.has(v.ident)) poIdentu.set(v.ident, { skupina: v.skupina, em: v.em });
    const poKlasifikatu = new Map<string, string | null>();
    for (const [s, ks] of Object.entries(klasifikati))
      for (const k of ks.split(", ")) poKlasifikatu.set(k, poKlasifikatu.has(k) && poKlasifikatu.get(k) !== s ? null : s);
    const emIdentov = new Map((identi ?? []).map((i) => [i.sifra, i.em]));
    return {
      skupinaIdenta: (ident: string) => poIdentu.get(ident)?.skupina ?? poKlasifikatu.get(ident.match(/^(\d+)-/)?.[1] ?? "") ?? null,
      emIdenta: (ident: string) => podatki.mat.material.get(ident)?.em ?? poIdentu.get(ident)?.em ?? emIdentov.get(ident) ?? null,
    };
  }, [podatki, klasifikati, identi]);

  const kos = parseNum(vnos.kos);
  const kosOk = kos !== null && kos > 0;
  const koren = kosovnica?.ident === vnos.ident ? kosovnica.koren : null;
  const izlSet = useMemo(() => new Set(izlocene), [izlocene]);

  const rezultat = useMemo<Rezultat | null>(
    () =>
      koren && kosOk && koren.otroci.length
        ? izracunajDobavniRok({
            koren,
            kos: kos!,
            prosto,
            izlocena: (s) => izlSet.has(s ?? ""),
            skupinaIdenta,
            em: emIdenta,
            nalogi: podatki.nal.nalogi,
            postavitve: podatki.postavitve,
            danes,
          })
        : null,
    [koren, kos, kosOk, prosto, izlSet, skupinaIdenta, emIdenta, podatki, danes],
  );
  const gibanjeKontekst = useMemo(
    () => ({
      nalogi: podatki.nal.nalogi,
      izdaje: podatki.izd.vrstice,
      zacetek: zacetkiNalogov(podatki.postavitve, podatki.nal.nalogi),
    }),
    [podatki],
  );
  const primerjava = useMemo(
    () => (koren ? primerjavaZNalogom(vnos.ident, koren, podatki.izd.vrstice) : null),
    [koren, vnos.ident, podatki],
  );

  // ---- seznam (iskanje / filter Material) namesto drevesa
  const filtrirano = vnos.vrsta !== "vse" || iskanje.trim() !== "" || stanja.length > 0;
  const seznam = useMemo(
    () => (rezultat && filtrirano ? seznamPoIdentu(rezultat, vnos.vrsta, iskanje, stanja) : null),
    [rezultat, filtrirano, vnos.vrsta, iskanje, stanja],
  );
  const ponastavi = () => {
    setIskanje("");
    setStanja([]);
    spremeni({ vrsta: "vse" });
    onIzlocene(null);
  };
  const stVrste = (v: VrstaMat) =>
    rezultat
      ? new Set(
          vsaVozlisca(rezultat.koren)
            .slice(1)
            .filter((n) => vVrsti(n, v))
            .map((n) => n.sifra),
        ).size
      : undefined;

  // ---- izvoz
  const ime = `Dobavni_rok_${vnos.ident}_${danes}`;
  const glava = (r: Rezultat): [string, string][] => [
    ["Izdelek", `${vnos.ident} · ${nazivIdenta}`],
    ["Kosov", kol(r.kos)],
    ["Material kompleten", kompletenDR(r, formatShort)],
    ["Rezerviran material (kraja)", r.kraje.length ? `${r.kraje.length} materialov` : "ne"],
  ];
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  const vrsticaIzvoza = (n: VozelDR) => ({
    Ident: n.sifra,
    Material: n.naziv,
    Vrsta: n.vrsta,
    EM: n.em,
    Potrebno: r3(n.potrebno),
    Zaloga: r3(n.prosto.zaloga),
    "Rezervirano za plan": r3(n.prosto.rezervirano),
    "Rezervirano na nalogih (ERP)": n.polizdelek ? r3(n.prosto.rezerviranoErp) : "",
    "Prosta zaloga": r3(n.prosto.prostaZaloga),
    "Pokrije zaloga": r3(n.izZaloge),
    "Čaka dobavo": r3(naDobavi(n)),
    "Izdelati / manjka": r3(n.manjka),
    Naročila: n.dobave.map((d) => `${d.stevilka} (${kol(d.kolicina)}, ${datumTxt(d.rok)})`).join("; "),
    Pride: prideTxt(n, danes),
    "Proizvodni nalogi": proizvodnjaTxt(n),
    Stanje: n.izloceno ? "ne šteje se" : opisStanjaMat(n.stanje, n.polizdelek),
  });
  const vrsticeDrevesa = (r: Rezultat) =>
    seznam
      ? seznam.map(vrsticaIzvoza)
      : vsaVozlisca(r.koren)
          .slice(1)
          .map((n) => ({
            Nivo: n.nivo,
            ...vrsticaIzvoza(n),
            Ident: `${"  ".repeat(n.nivo - 2)}${n.sifra}`,
            "Na kos": n.naKos,
          }));
  const vrsticeKraj = (r: Rezultat) =>
    r.kraje.flatMap((k) =>
      k.prizadeti.map((p) => ({
        Ident: k.ident,
        Material: k.naziv,
        "Ne pokrije prosta zaloga": Math.round(k.primanjkljaj * 1000) / 1000,
        "Prosta zaloga": Math.round(k.prostaZaloga * 1000) / 1000,
        "Rezervirano za plan": Math.round(k.rezervirano * 1000) / 1000,
        Krovni: p.krovni,
        Nalog: p.st_naloga,
        "Začetek v planu": formatShort(p.zacetek),
        "Bi vzel z zaloge": Math.round(p.vzeto * 1000) / 1000,
        "Bi vzel iz naročil": Math.round(p.vzetoDobave * 1000) / 1000,
      })),
    );
  const formati: IzvozFormat[] = rezultat
    ? [
        {
          koda: "xlsx",
          label: "Excel (.xlsx)",
          hint: "Kosovnica s statusom materiala in rezerviran material",
          akcija: () =>
            prenesiXlsx(
              [
                {
                  ime: "Dobavni rok",
                  vrstice: glava(rezultat).map(([a, b]) => ({
                    Podatek: a,
                    Vrednost: b,
                  })),
                },
                { ime: "Kosovnica", vrstice: vrsticeDrevesa(rezultat) },
                { ime: "Rezerviran material", vrstice: vrsticeKraj(rezultat) },
              ],
              ime,
            ),
        },
        {
          koda: "txt",
          label: "Besedilo (.txt)",
          hint: "Kosovnica s statusom materiala kot poravnana tabela",
          akcija: () =>
            prenesiTxt(
              `Dobavni rok · ${vnos.ident} · ${formatShort(danes)}`,
              [
                { glava: glava(rezultat) },
                { naslov: "Kosovnica", vrstice: vrsticeDrevesa(rezultat) },
                ...(rezultat.kraje.length
                  ? [
                      {
                        naslov: "Rezerviran material za plan",
                        vrstice: vrsticeKraj(rezultat),
                      },
                    ]
                  : []),
              ],
              ime,
            ),
        },
      ]
    : [
        {
          koda: "xlsx",
          label: "Excel (.xlsx)",
          hint: "Kosovnica s statusom materiala",
          disabled: true,
          zakaj: "Najprej izberi izdelek in število kosov",
          akcija: () => undefined,
        },
      ];

  const orodja = (
    <FilterVrstica>
      <FilterIskanje
        value={iskanje}
        onChange={setIskanje}
        placeholder="Ident ali naziv v kosovnici ..."
        hint="Poišči material ali polizdelek v kosovnici"
      />
      <FilterPreklopnik
        label="Material"
        value={vnos.vrsta}
        onChange={(vrsta) => spremeni({ vrsta })}
        options={[
          {
            value: "vse",
            label: "Vse",
            hint: "Cela kosovnica po nivojih",
            stevilo: stVrste("vse"),
          },
          {
            value: "kovinski",
            label: "Kovinski deli 096 · 097",
            hint: "Polizdelki iz pločevine in zvarjenci - izdela proizvodnja",
            stevilo: stVrste("kovinski"),
          },
          {
            value: "sestavi",
            label: "Sestavi 099",
            hint: "Sestavi (elektro plošče, vrata ...) - izdela proizvodnja",
            stevilo: stVrste("sestavi"),
          },
          {
            value: "kupljen",
            label: "Kupljen material",
            hint: "Material, ki se naroča pri dobaviteljih",
            stevilo: stVrste("kupljen"),
          },
        ]}
      />
      <div className="w-full sm:w-64">
        <MultiSelect
          label="Ne štej materiala"
          prazno="Nobena - štejem vse"
          options={skupine}
          oznaka={(s) => skupinaSKlasifikatom(s, klasifikati)}
          value={izlocene}
          onChange={(v) => onIzlocene(v)}
          hint="Skupine materiala, ki se ne preverjajo"
          info={
            <>
              <b>Izbrane skupine</b> kupljenega materiala se ne preverjajo. Sestavi in polizdelki se vedno razbijejo po kosovnici.
              Rezervacije nalogov v planu vedno štejejo ves material.
            </>
          }
        />
      </div>
      <FilterPolje label="Prikaz">
        <Button hint="Ponastavi filtre na privzete (stanje, Iskanje, Material, Ne štej materiala)" variant="neutral" onClick={ponastavi}>
          Ponastavi filtre
        </Button>
      </FilterPolje>
      <Izvoz key={vnos.ident} className="ml-auto" spomin="pripravljenost-dobavni" formati={formati} />
    </FilterVrstica>
  );

  return (
    <>
      <div className="fp-card flex flex-col gap-3 rounded-tl-none p-3 sm:p-4">
        <FilterVrstica>
          {napakaIdentov ? (
            <ErrorText>Identov ni mogoče naložiti: {napakaIdentov}</ErrorText>
          ) : (
            <IzbiraIskanje
              label="Izdelek (ident ali naziv)"
              hint="Poišči izdelek po šifri ali nazivu"
              placeholder={identi ? "Poišči ident ali naziv ..." : "Nalagam idente ..."}
              value={vnos.ident}
              prikaz={`${vnos.ident} · ${nazivIdenta}`}
              moznosti={moznosti}
              onChange={(ident) => spremeni({ ident })}
              className="w-full sm:min-w-72 sm:flex-1 lg:max-w-xl"
            />
          )}
          <FilterPolje label="Kosov" className="w-28 shrink-0">
            <input
              inputMode="decimal"
              value={vnos.kos}
              onChange={(e) => spremeni({ kos: e.target.value })}
              placeholder="Kos"
              title="Vpiši število kosov izdelka"
              aria-label="Kosov"
              className={`h-11 w-full rounded-lg border bg-white px-3 text-right text-base tabular-nums focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100 sm:h-10 sm:text-sm ${kosOk ? "border-ink-200" : "border-nok-500"}`}
            />
          </FilterPolje>
        </FilterVrstica>
        <p className="text-xs text-ink-500">
          Novo naročilo pride v vrsto za vsemi krovnimi nalogi v delovnem planu: dobi samo prosto zalogo matičnega skladišča in proste dele
          odprtih naročil (po roku dobave). Rezervirano je, kar po vrstnem redu plana dobijo nalogi v planu (enako kot v zavihku Po
          nalogih); aktivni nalogi, ki niso v planu, in naročila, vpisana nanje, se ne štejejo kot rezervirani. Kosovnica se razbije po
          nivojih - sestav najprej pokrije prosta zaloga, ostanek se razbije na komponente. Polizdelki (096 / 097 / 099) se izdelajo v
          proizvodnji: njihova prosta zaloga upošteva tudi ERP »Planirana količina (proizvodnja)« (material na vseh odprtih nalogih, tudi
          tistih, ki niso v planu), kar manjka, je »potrebna proizvodnja«. Stolpec Proizvodnja pokaže odprte naloge za polizdelek.
        </p>
        <p className="text-xs text-ink-600">
          <b>Prestavljaš kos z obstoječega naloga</b> (npr. del krovnega na prej)? Ta izračun velja za <b>dodatno</b> naročilo - material
          obstoječega naloga je že med porabo, zato prosto pokaže premalo. Klikni vrstico polizdelka: <b>Gibanje po datumih</b> pokaže
          zalogo, kaj pride (naročila, izdelava) in katere naloge porabijo, s stanjem po vsakem dogodku.
        </p>
      </div>

      {!vnos.ident ? (
        <p className="fp-card p-6 text-center text-sm text-ink-500">Izberi izdelek in vpiši število kosov.</p>
      ) : !kosovnica || kosovnica.ident !== vnos.ident ? (
        <Loading />
      ) : kosovnica.napaka ? (
        <ErrorText>{kosovnica.napaka}</ErrorText>
      ) : !koren ? (
        <WarningText>
          Kosovnice za ident <b>{vnos.ident}</b> ni našlo. Preveri, ali je izdelek v uvozu Kosovnice (stran Podatki).
        </WarningText>
      ) : !koren.otroci.length ? (
        <WarningText>Kosovnica identa {vnos.ident} nima komponent.</WarningText>
      ) : !kosOk ? (
        <WarningText>Vpiši število kosov (večje od 0).</WarningText>
      ) : (
        rezultat && (
          <GibanjeKontekst.Provider value={gibanjeKontekst}>
            <Povzetek
              r={rezultat}
              ident={vnos.ident}
              naziv={nazivIdenta || koren.naziv}
              stanja={stanja}
              onStanja={setStanja}
              onKraje={() => setKrajeOdprte(true)}
            />
            {primerjava && primerjava.manjka.length > 0 && <Popolnost p={primerjava} />}
            {rezultat.kraje.length > 0 && <Kraje kraje={rezultat.kraje} odprt={krajeOdprte} onOdprt={setKrajeOdprte} />}
            {seznam ? (
              <SeznamDR vrstice={seznam} kos={rezultat.kos} danes={danes} orodja={orodja} />
            ) : (
              <DrevoDR r={rezultat} danes={danes} orodja={orodja} />
            )}
          </GibanjeKontekst.Provider>
        )
      )}
    </>
  );
}

// =====================================================================
// POVZETEK
// =====================================================================

function Povzetek({
  r,
  ident,
  naziv,
  stanja,
  onStanja,
  onKraje,
}: {
  r: Rezultat;
  ident: string;
  naziv: string;
  stanja: KatStanja[];
  onStanja: (s: KatStanja[]) => void;
  onKraje: () => void;
}) {
  const listi = vsaVozlisca(r.koren).filter((n) => !n.sestav && !n.izloceno && n !== r.koren);
  const po = (k: KatStanja) => new Set(listi.filter((n) => katStanja(n) === k).map((n) => n.sifra)).size;
  const vsi = new Set(listi.map((n) => n.sifra)).size;
  const izlocenih = new Set(
    vsaVozlisca(r.koren)
      .filter((n) => n.izloceno)
      .map((n) => n.sifra),
  ).size;
  return (
    <div className={`fp-card flex flex-wrap items-center gap-x-6 gap-y-3 border-l-4 p-3 sm:p-4 ${BARVA[r.stanje].aktivna}`}>
      <div className="min-w-[min(100%,16rem)] flex-1">
        <p className="text-xs text-ink-500">Izdelek</p>
        <p className="font-bold text-ink-900">
          <span className="font-mono">{ident}</span> · {naziv}
        </p>
        <p className="text-sm text-ink-600">{kol(r.kos)} kos</p>
      </div>
      <div>
        <p className="text-xs text-ink-500">Material kompleten</p>
        <p className={`text-lg font-bold ${BARVA[r.stanje].besedilo}`}>{kompletenDR(r, formatShort)}</p>
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-xs text-ink-500">Stanje materiala - klik filtrira tabelo spodaj</p>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span
            title="Različnih materialov in polizdelkov brez komponent v kosovnici (brez izločenih skupin)"
            className="rounded-full bg-ink-100 px-2.5 py-1"
          >
            {vsi} materialov
          </span>
          {izlocenih > 0 && (
            <span
              title="Materiali iz skupin Ne štej materiala - niso preverjeni"
              className="rounded-full bg-ink-100 px-2.5 py-1 text-ink-500"
            >
              ne šteje se: {izlocenih}
            </span>
          )}
          {KAT_STANJ.filter((k) => po(k) > 0).map((k) => (
            <ZnackaFilter
              key={k}
              naslov={`${OPIS_KAT[k]}: ${po(k)}`}
              barva={BARVA_KAT(k).znacka}
              izbrana={stanja.includes(k)}
              kateraIzbrana={stanja.length > 0}
              onClick={() => onStanja(stanja.includes(k) ? stanja.filter((x) => x !== k) : [...stanja, k])}
            />
          ))}
          {r.kraje.length > 0 && (
            <button
              type="button"
              onClick={onKraje}
              className="rounded-full bg-warn-400 px-2.5 py-1 text-xs font-bold text-ink-900 hover:brightness-95"
              title="Pokaži material, ki bi ga vzel nalogom v planu"
            >
              Rezervirano za plan: {r.kraje.length}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Značka stanja, ki je tudi filter: brez izbora so vse polne; ob izboru so izbrane polne s kljukico, ostale bele. */
function ZnackaFilter({
  naslov,
  barva,
  izbrana,
  kateraIzbrana,
  onClick,
}: {
  naslov: string;
  barva: string;
  izbrana: boolean;
  kateraIzbrana: boolean;
  onClick: () => void;
}) {
  const polna = izbrana || !kateraIzbrana;
  return (
    <button
      type="button"
      aria-pressed={izbrana}
      title={izbrana ? `Odstrani filter: ${naslov}` : `Pokaži v tabeli samo: ${naslov} (več izbir hkrati)`}
      onClick={onClick}
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold transition ${
        polna ? `${barva} border-transparent hover:brightness-95` : "border-ink-300 bg-white text-ink-600 hover:bg-ink-100"
      } ${izbrana ? "ring-2 ring-ink-900/30 ring-offset-1" : ""}`}
    >
      {izbrana && <Check className="h-3.5 w-3.5" aria-hidden />}
      {naslov}
    </button>
  );
}

function Popolnost({ p }: { p: NonNullable<ReturnType<typeof primerjavaZNalogom>> }) {
  const [odprt, setOdprt] = useState(false);
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-sync-500 bg-sync-50 px-3 py-2 text-sm text-ink-800">
      <button
        type="button"
        title={odprt ? "Skrij material, ki ga ni v kosovnici" : "Pokaži material, ki ga ni v kosovnici"}
        className="flex items-start gap-2 text-left"
        onClick={() => setOdprt(!odprt)}
        aria-expanded={odprt}
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sync-500" aria-hidden />
        <span className="flex-1">
          Kosovnica morda ni popolna: na nalogu <b className="font-mono">{p.st_naloga}</b> za ta izdelek je <b>{p.manjka.length}</b>{" "}
          {p.manjka.length === 1 ? "material, ki ga" : "materialov, ki jih"} v kosovnici ni (od {p.identov} na nalogu). Niso všteti v
          izračun.
        </span>
        {odprt ? <ChevronDown className="h-4 w-4 shrink-0" aria-hidden /> : <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />}
      </button>
      {odprt && (
        <ul className="ml-6 columns-1 gap-6 text-xs sm:columns-2">
          {p.manjka.map((m) => (
            <li key={m.ident} className="break-inside-avoid py-0.5">
              <span className="font-mono font-semibold">{m.ident}</span> · {m.naziv}
              {m.skupina && <span className="text-ink-500"> ({m.skupina})</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// =====================================================================
// KRAJA REZERVIRANEGA MATERIALA
// =====================================================================

type KljucKraje = "ident" | "naziv" | "primanjkljaj" | "prosto" | "rezervirano" | "vzeto" | "nalogov";

function Kraje({ kraje, odprt, onOdprt }: { kraje: Kraja[]; odprt: boolean; onOdprt: (v: boolean) => void }) {
  const sort = useRazvrscanje<Kraja, KljucKraje>({
    ident: (k) => k.ident,
    naziv: (k) => k.naziv,
    primanjkljaj: (k) => k.primanjkljaj,
    prosto: (k) => k.prostaZaloga,
    rezervirano: (k) => k.rezervirano,
    vzeto: (k) => k.vzeto + k.vzetoDobave,
    nalogov: (k) => k.prizadeti.length,
  });
  const krovnih = new Set(kraje.flatMap((k) => k.prizadeti.map((p) => p.krovni))).size;
  return (
    <div className="fp-card flex flex-col gap-3 border-l-4 border-warn-500 p-3 sm:p-4">
      <button
        type="button"
        className="flex items-start gap-2 text-left"
        onClick={() => onOdprt(!odprt)}
        aria-expanded={odprt}
        title={odprt ? "Skrij material, rezerviran za plan" : "Pokaži material, rezerviran za plan, in prizadete naloge"}
      >
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-warn-500" aria-hidden />
        <span className="flex-1 text-sm text-ink-800">
          <b>Material je rezerviran za krovne naloge v planu.</b> Za {kraje.length}{" "}
          {kraje.length === 1 ? "material prosti material ne zadošča" : "materialov prosti material ne zadošča"}. Če ga vzameš z zaloge
          takoj (ali iz naročil, ki so oddana za plan, za del, ki ni naročen), ga zmanjka {krovnih}{" "}
          {krovnih === 1 ? "krovnemu nalogu" : "krovnim nalogom"}
          {odprt ? " - spodaj so našteti, najprej tisti, ki so v planu najkasneje." : "."}
        </span>
        {odprt ? (
          <ChevronDown className="h-5 w-5 shrink-0 text-ink-500" aria-hidden />
        ) : (
          <ChevronRight className="h-5 w-5 shrink-0 text-ink-500" aria-hidden />
        )}
      </button>
      {odprt && (
        <TabelaOkvir>
          <table className="w-full min-w-[860px] text-sm">
            <thead className="fp-thead">
              <tr className="text-left text-xs font-bold">
                <SortTh sort={sort} kljuc="ident">
                  Ident
                </SortTh>
                <SortTh sort={sort} kljuc="naziv">
                  Material
                </SortTh>
                <SortTh sort={sort} kljuc="primanjkljaj" desno hint="Potreba, ki je prosta zaloga ne pokrije">
                  Ne pokrije prosta
                </SortTh>
                <SortTh sort={sort} kljuc="prosto" desno hint="Zaloga, ki je nalogi v planu ne potrebujejo">
                  Prosta zaloga
                </SortTh>
                <SortTh sort={sort} kljuc="rezervirano" desno hint="Zaloga, dodeljena nalogom v planu">
                  Rezervirano
                </SortTh>
                <SortTh sort={sort} kljuc="vzeto" desno hint="Koliko bi vzel nalogom v planu (zaloga + naročila)">
                  Bi vzel
                </SortTh>
                <SortTh sort={sort} kljuc="nalogov" hint="Razvrsti po številu prizadetih nalogov">
                  Prizadeti nalogi (začetek v planu · bi vzel)
                </SortTh>
              </tr>
            </thead>
            <tbody>
              {sort.razvrsti(kraje).map((k) => (
                <tr key={k.ident} className="border-b border-ink-100 align-top">
                  <td className="px-2 py-1.5 font-mono font-semibold">{k.ident}</td>
                  <td className="max-w-64 truncate px-2 py-1.5" title={k.naziv}>
                    {k.naziv}
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums">
                    {kol(k.primanjkljaj)} <span className="text-xs text-ink-400">{k.em}</span>
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{kol(k.prostaZaloga)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{kol(k.rezervirano)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">
                    {k.vzeto > 0 && <b className="text-warn-700">{kol(k.vzeto)}</b>}
                    {k.vzetoDobave > 0 && (
                      <span className="block text-xs text-warn-700" title="Iz naročil, oddanih za naloge v planu (del, ki ni naročen)">
                        + {kol(k.vzetoDobave)} iz naročil
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-1.5">
                    <ul className="flex flex-col gap-0.5">
                      {k.prizadeti.map((p) => (
                        <li key={p.st_naloga} className="whitespace-nowrap text-xs">
                          <b className="font-mono">{p.krovni}</b>
                          {p.st_naloga !== p.krovni && <span className="font-mono text-ink-500"> / {p.st_naloga}</span>} ·{" "}
                          {formatShort(p.zacetek)} · {p.vzeto > 0 && <b className="text-warn-700">{kol(p.vzeto)} z zaloge</b>}
                          {p.vzeto > 0 && p.vzetoDobave > 0 && ", "}
                          {p.vzetoDobave > 0 && <b className="text-warn-700">{kol(p.vzetoDobave)} iz naročil</b>}
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TabelaOkvir>
      )}
    </div>
  );
}

// =====================================================================
// DREVO KOSOVNICE
// =====================================================================

type KljucDrevesa =
  "ident" | "naziv" | "naKos" | "potrebno" | "zaloga" | "prosto" | "izZaloge" | "dobave" | "manjka" | "pride" | "proizvodnja" | "stanje";

const STOLPCEV_DR = 12;

function useSortDR() {
  return useRazvrscanje<VozelDR, KljucDrevesa>({
    ident: (n) => n.sifra,
    naziv: (n) => n.naziv,
    naKos: (n) => n.naKos,
    potrebno: (n) => n.potrebno,
    zaloga: (n) => n.prosto.zaloga,
    prosto: (n) => n.prosto.prostaZaloga,
    izZaloge: (n) => n.izZaloge,
    dobave: (n) => naDobavi(n),
    manjka: (n) => n.manjka,
    pride: (n) => (n.izloceno ? null : n.kompleten),
    proizvodnja: (n) => n.vIzdelavi[0]?.zacetek ?? n.vIzdelavi[0]?.rok ?? (n.vIzdelavi.length ? "9999" : null),
    stanje: (n) => (n.izloceno ? 99 : -resnost(n.stanje)),
  });
}

function GlavaDR({ sort, naKos = true }: { sort: Razvrscanje<VozelDR, KljucDrevesa>; naKos?: boolean }) {
  return (
    <thead className="fp-thead">
      <tr className="text-left text-xs font-bold">
        <SortTh sort={sort} kljuc="ident" hint={naKos ? "Razvrsti komponente znotraj vsakega sestava" : "Razvrsti po identu"}>
          Ident
        </SortTh>
        <SortTh sort={sort} kljuc="naziv">
          Material
        </SortTh>
        {naKos && (
          <SortTh sort={sort} kljuc="naKos" desno hint="Količina na en kos nadrejenega sestava">
            Na kos
          </SortTh>
        )}
        <SortTh sort={sort} kljuc="potrebno" desno hint="Potrebna količina za vpisane kose">
          Potrebno
        </SortTh>
        <SortTh sort={sort} kljuc="zaloga" desno hint="Zaloga matičnega skladišča">
          Zaloga
        </SortTh>
        <SortTh
          sort={sort}
          kljuc="prosto"
          desno
          hint="Zaloga danes, ki je nalogi v planu (polizdelek: vsi odprti nalogi po ERP) ne potrebujejo - brez tega, kar pride"
        >
          Prosto
        </SortTh>
        <SortTh sort={sort} kljuc="izZaloge" desno hint="Del potrebe, ki ga pokrije prosta zaloga">
          Pokrije zaloga
        </SortTh>
        <SortTh sort={sort} kljuc="dobave" desno hint="Del potrebe, ki ga pokrijejo proste dobave">
          Čaka dobavo
        </SortTh>
        <SortTh sort={sort} kljuc="manjka" desno hint="Sestav / polizdelek: treba izdelati; material: ni naročeno">
          Izdelati / manjka
        </SortTh>
        <SortTh sort={sort} kljuc="pride">
          Pride
        </SortTh>
        <SortTh sort={sort} kljuc="proizvodnja" hint="Odprti delovni nalogi za polizdelek (razvrsti po začetku v planu)">
          Proizvodnja
        </SortTh>
        <SortTh sort={sort} kljuc="stanje">
          Stanje
        </SortTh>
      </tr>
    </thead>
  );
}

/** Seznam po identih (iskanje / filter Material): isti ident iz vseh vej v eni vrstici. */
function SeznamDR({ vrstice, kos, danes, orodja }: { vrstice: VozelDR[]; kos: number; danes: IsoDate; orodja: ReactNode }) {
  const [podrobno, setPodrobno] = useState<Set<string>>(new Set());
  const sort = useSortDR();
  const preklopi = (k: string) =>
    setPodrobno((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  return (
    <div className="fp-card flex flex-col gap-3 p-3 sm:p-4">
      {orodja}
      <p className="text-sm text-ink-600">
        {vrstice.length} {vrstice.length === 1 ? "ident" : "identov"} iz kosovnice za {kol(kos)} kos - isti ident iz več sestavov je seštet
        v eni vrstici. Klik na vrstico pokaže naročila, naloge v planu in proizvodne naloge.
      </p>
      <TabelaOkvir>
        <table className="w-full min-w-[1240px] text-sm">
          <GlavaDR sort={sort} naKos={false} />
          <tbody>
            {vrstice.length === 0 ? (
              <tr>
                <td colSpan={STOLPCEV_DR - 1} className="px-3 py-6 text-center text-sm text-ink-500">
                  Ni materiala za izbrane filtre.
                </td>
              </tr>
            ) : (
              sort
                .razvrsti(vrstice)
                .map((n) => (
                  <VrsticaDR
                    key={n.kljuc}
                    n={n}
                    danes={danes}
                    sort={sort}
                    zaprti={new Set()}
                    podrobno={podrobno}
                    seznam
                    preklopiZaprt={() => undefined}
                    preklopiPodrobno={preklopi}
                  />
                ))
            )}
          </tbody>
        </table>
      </TabelaOkvir>
    </div>
  );
}

function DrevoDR({ r, danes, orodja }: { r: Rezultat; danes: IsoDate; orodja: ReactNode }) {
  const [zaprti, setZaprti] = useState<Set<string>>(new Set());
  const [podrobno, setPodrobno] = useState<Set<string>>(new Set());
  const sort = useSortDR();
  const preklopi = (set: Set<string>, k: string, f: (s: Set<string>) => void) => {
    const n = new Set(set);
    if (n.has(k)) n.delete(k);
    else n.add(k);
    f(n);
  };
  const sestavi = vsaVozlisca(r.koren).filter((n) => n.sestav && n !== r.koren && vidni(n).length);
  const vsiOdprti = zaprti.size === 0;

  return (
    <div className="fp-card flex flex-col gap-3 p-3 sm:p-4">
      {orodja}
      <div className="flex flex-wrap items-start gap-3">
        <p className="min-w-[min(100%,18rem)] flex-1 text-sm text-ink-600">
          Kosovnica za {kol(r.kos)} kos. <b>Prosto</b> je zaloga, ki je nalogi v planu ne potrebujejo (polizdelek: tudi ostali odprti nalogi
          po ERP); <b>Izdelati / manjka</b> pri sestavu in polizdelku pomeni količino, ki jo je treba izdelati, pri materialu pa količino,
          ki ni naročena. <b>Proizvodnja</b> pokaže odprte naloge za polizdelek. Klik na vrstico materiala pokaže naročila, naloge v planu
          in proizvodne naloge.
        </p>
        <Button
          hint={vsiOdprti ? "Zloži vse sestave v kosovnici" : "Razpri vse sestave v kosovnici"}
          variant="neutral"
          icon={vsiOdprti ? ChevronDown : ChevronRight}
          disabled={!sestavi.length}
          onClick={() => setZaprti(vsiOdprti ? new Set(sestavi.map((n) => n.kljuc)) : new Set())}
        >
          {vsiOdprti ? "Zloži vse" : "Razpri vse"}
        </Button>
      </div>
      <TabelaOkvir>
        <table className="w-full min-w-[1320px] text-sm">
          <GlavaDR sort={sort} />
          <tbody>
            {sort.razvrsti(vidni(r.koren)).map((n) => (
              <VrsticaDR
                key={n.kljuc}
                n={n}
                danes={danes}
                sort={sort}
                zaprti={zaprti}
                podrobno={podrobno}
                preklopiZaprt={(k) => preklopi(zaprti, k, setZaprti)}
                preklopiPodrobno={(k) => preklopi(podrobno, k, setPodrobno)}
              />
            ))}
          </tbody>
        </table>
      </TabelaOkvir>
    </div>
  );
}

function VrsticaDR({
  n,
  danes,
  sort,
  zaprti,
  podrobno,
  preklopiZaprt,
  preklopiPodrobno,
  seznam = false,
}: {
  n: VozelDR;
  danes: IsoDate;
  sort: Razvrscanje<VozelDR, KljucDrevesa>;
  zaprti: Set<string>;
  podrobno: Set<string>;
  preklopiZaprt: (k: string) => void;
  preklopiPodrobno: (k: string) => void;
  /** Vrstica seznama po identih (brez zamika in stolpca Na kos). */
  seznam?: boolean;
}) {
  const otroci = seznam ? [] : vidni(n);
  const odprt = !zaprti.has(n.kljuc);
  const imaPodrobnosti =
    !n.izloceno &&
    (n.polizdelek || n.prosto.dobave.length > 0 || n.prosto.drzitelji.length > 0 || n.vIzdelavi.length > 0 || n.prosto.poErp);
  const razprt = podrobno.has(n.kljuc);
  const klik = () => (otroci.length ? preklopiZaprt(n.kljuc) : imaPodrobnosti && preklopiPodrobno(n.kljuc));
  const rezervirano = n.prosto.rezervirano > EPS;
  const pride = prideTxt(n, danes);
  return (
    <Fragment>
      <tr
        className={`border-b border-ink-100 ${otroci.length || imaPodrobnosti ? "cursor-pointer hover:bg-ink-50" : ""} ${n.sestav ? "bg-ink-50 font-semibold" : ""} ${n.izloceno ? "text-ink-400" : ""}`}
        onClick={klik}
        title={
          otroci.length
            ? odprt
              ? "Zloži komponente sestava"
              : "Pokaži komponente sestava"
            : imaPodrobnosti
              ? "Pokaži naročila, naloge v planu in proizvodne naloge"
              : undefined
        }
        aria-expanded={otroci.length ? odprt : imaPodrobnosti ? razprt : undefined}
      >
        <td className="whitespace-nowrap px-2 py-1.5 font-mono" style={{ paddingLeft: `${0.5 + (seznam ? 0 : n.nivo - 2) * 1.1}rem` }}>
          <span className="mr-1 inline-block w-4 align-middle text-ink-500">
            {otroci.length || imaPodrobnosti ? (
              (otroci.length ? odprt : razprt) ? (
                <ChevronDown className="h-4 w-4" aria-hidden />
              ) : (
                <ChevronRight className="h-4 w-4" aria-hidden />
              )
            ) : null}
          </span>
          {n.sifra}
          {n.vrsta === "P" && (
            <span
              title="Polizdelek (lastna proizvodnja)"
              className="ml-1.5 rounded bg-sync-50 px-1 font-sans text-[10px] font-bold text-sync-600"
            >
              P
            </span>
          )}
        </td>
        <td className="max-w-72 truncate px-2 py-1.5" title={n.naziv}>
          {n.naziv}
        </td>
        {!seznam && (
          <td className="px-2 py-1.5 text-right tabular-nums">
            {kol(n.naKos)} <span className="text-xs font-normal text-ink-400">{n.em}</span>
          </td>
        )}
        <td className="px-2 py-1.5 text-right tabular-nums">{kol(n.potrebno)}</td>
        <td className="px-2 py-1.5 text-right tabular-nums">{kol(n.prosto.zaloga)}</td>
        <td className="px-2 py-1.5 text-right tabular-nums">
          {(rezervirano || n.prosto.poErp) && !n.izloceno && (
            <span
              title={[
                rezervirano && `${kol(n.prosto.rezervirano)} rezervirano za naloge v planu`,
                n.prosto.poErp &&
                  `Zaloga ${kol(n.prosto.zaloga)} - porabijo odprti nalogi po ERP ${kol(n.prosto.rezerviranoErp)} = prosto ${kol(n.prosto.prostaZaloga)} (kar je v izdelavi ali naročeno, tu ni prišteto - klikni vrstico za Gibanje po datumih)`,
              ]
                .filter(Boolean)
                .join("; ")}
            >
              <AlertTriangle className="mr-1 inline h-3.5 w-3.5 text-warn-500" aria-label="Del zaloge je rezerviran" />
            </span>
          )}
          {kol(n.prosto.prostaZaloga)}
        </td>
        <td className="px-2 py-1.5 text-right tabular-nums">{n.izloceno ? "" : kol(n.izZaloge)}</td>
        <td className="px-2 py-1.5 text-right tabular-nums">{n.izloceno || n.sestav ? "" : kol(naDobavi(n))}</td>
        <td className="px-2 py-1.5 text-right tabular-nums">
          {n.izloceno ? (
            ""
          ) : n.manjka > EPS ? (
            <b className={n.sestav ? "text-sync-600" : "text-nok-600"}>{kol(n.manjka)}</b>
          ) : (
            <span className="text-ink-300">0</span>
          )}
        </td>
        <td
          className={`whitespace-nowrap px-2 py-1.5 tabular-nums ${/zamuja|ni znano|ni naročeno|potrebna proizvodnja/.test(pride) ? "text-nok-600" : ""}`}
        >
          {pride}
        </td>
        <td className="px-2 py-1.5 font-normal">
          <ProizvodnjaCelica n={n} />
        </td>
        <td className="px-2 py-1.5">
          {n.izloceno ? (
            <span
              className="whitespace-nowrap rounded-full bg-ink-100 px-2 py-0.5 text-xs text-ink-500"
              title="Skupina je med Ne štej materiala"
            >
              ne šteje se
            </span>
          ) : (
            <Znacka stanje={n.stanje} polizdelek={n.polizdelek} />
          )}
        </td>
      </tr>
      {razprt && !otroci.length && (
        <tr className="border-b border-ink-200 bg-ink-100">
          <td colSpan={seznam ? STOLPCEV_DR - 1 : STOLPCEV_DR} className="px-3 py-3 sm:pl-10">
            <PodrobnostiDR n={n} danes={danes} />
          </td>
        </tr>
      )}
      {odprt &&
        sort
          .razvrsti(otroci)
          .map((c) => (
            <VrsticaDR
              key={c.kljuc}
              n={c}
              danes={danes}
              sort={sort}
              zaprti={zaprti}
              podrobno={podrobno}
              preklopiZaprt={preklopiZaprt}
              preklopiPodrobno={preklopiPodrobno}
            />
          ))}
    </Fragment>
  );
}

/** Stolpec Proizvodnja: odprti nalogi za polizdelek ali "na krovnem", če lastnega naloga ni. */
function ProizvodnjaCelica({ n }: { n: VozelDR }) {
  if (n.izloceno || (!n.polizdelek && !n.sestav)) return null;
  if (!n.vIzdelavi.length)
    return n.manjka > EPS ? (
      <span
        className="whitespace-nowrap text-xs text-ink-500"
        title="Polizdelek nima odprtega lastnega naloga - izdela se direktno na krovnem nalogu izdelka"
      >
        na krovnem nalogu
      </span>
    ) : null;
  const x = n.vIzdelavi[0];
  return (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap text-xs"
      title={n.vIzdelavi
        .map(
          (y) =>
            `${y.st_naloga} · krovni ${y.krovni} · ${kol(y.kos)} kos · ${y.status ?? "brez statusa"} · ${y.zacetek ? `plan ${formatShort(y.zacetek)}` : "ni v planu"}${y.rok ? ` · rok ERP ${formatShort(y.rok)}` : ""}`,
        )
        .join("\n")}
    >
      <Factory className="h-3.5 w-3.5 shrink-0 text-sync-500" aria-hidden />
      <b className="font-mono">{x.st_naloga}</b> · {kol(x.kos)} kos ·{" "}
      {x.zacetek ? (
        <span className="font-semibold text-sync-600">plan {formatShort(x.zacetek)}</span>
      ) : (
        <span className="text-warn-700">ni v planu</span>
      )}
      {n.vIzdelavi.length > 1 && <span className="text-ink-500"> +{n.vIzdelavi.length - 1}</span>}
    </span>
  );
}

type KljucNalogaIzdelave = "nalog" | "krovni" | "kos" | "status" | "zacetek" | "rok";

function NalogiIzdelave({ n }: { n: VozelDR }) {
  const sort = useRazvrscanje<NalogIzdelave, KljucNalogaIzdelave>({
    nalog: (x) => x.st_naloga,
    krovni: (x) => x.krovni,
    kos: (x) => x.kos,
    status: (x) => x.status,
    zacetek: (x) => x.zacetek,
    rok: (x) => x.rok,
  });
  const p = n.prosto;
  return (
    <div className="flex flex-col gap-1 xl:col-span-2">
      <p className="text-xs font-semibold text-ink-700">Proizvodni nalogi za polizdelek ({n.vIzdelavi.length})</p>
      {p.poErp && (
        <p className="text-xs text-ink-600">
          Zaloga {kol(p.zaloga)} - na odprtih nalogih po ERP (Planirana količina proizvodnja) {kol(p.rezerviranoErp)} = prosto{" "}
          <b>{kol(p.prostaZaloga)}</b>. Na katerih nalogih je ta količina, izvoz ne pove.
        </p>
      )}
      {n.vIzdelavi.length === 0 ? (
        <p className="rounded-xl bg-white px-3 py-2 text-sm text-ink-500">
          Ni odprtega lastnega naloga
          {n.manjka > EPS ? " - polizdelek se izdela direktno na krovnem nalogu izdelka." : "."}
        </p>
      ) : (
        <TabelaDrsnik className="overflow-x-auto rounded-xl bg-white">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="fp-thead" style={{ position: "static" }}>
              <tr className="text-left text-xs font-bold">
                <SortTh sort={sort} kljuc="nalog">
                  Nalog
                </SortTh>
                <SortTh sort={sort} kljuc="krovni">
                  Krovni
                </SortTh>
                <SortTh sort={sort} kljuc="kos" desno hint="Razpisano - izdelano">
                  Še izdelati
                </SortTh>
                <SortTh sort={sort} kljuc="status">
                  Status
                </SortTh>
                <SortTh sort={sort} kljuc="zacetek" hint="Najzgodnejši začetek krovnega v delovnem planu">
                  Začetek v planu
                </SortTh>
                <SortTh sort={sort} kljuc="rok" hint="Rok izdelave iz ERP - samo okviren">
                  Rok ERP
                </SortTh>
              </tr>
            </thead>
            <tbody>
              {sort.razvrsti(n.vIzdelavi).map((x) => (
                <tr key={x.st_naloga} className="border-b border-ink-100 last:border-0">
                  <td className="px-2 py-1.5 font-mono font-semibold">{x.st_naloga}</td>
                  <td className="px-2 py-1.5 font-mono text-ink-600">{x.krovni}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{kol(x.kos)}</td>
                  <td className="px-2 py-1.5">{x.status ?? "–"}</td>
                  <td className="px-2 py-1.5 tabular-nums">
                    {x.zacetek ? formatShort(x.zacetek) : <span className="text-warn-700">ni v planu</span>}
                  </td>
                  <td className="px-2 py-1.5 tabular-nums text-ink-500">{datumTxt(x.rok)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TabelaDrsnik>
      )}
    </div>
  );
}

type KljucGibanja = "datum" | "vrsta" | "stevilka" | "krovni" | "opis" | "kolicina" | "stanje";
const VRSTA_GIBANJA: Record<DogodekGibanja["vrsta"], string> = {
  zaloga: "Zaloga",
  narocilo: "Pride - naročilo",
  izdelava: "Pride - izdelava",
  poraba: "Porabi nalog",
};

/** Gibanje polizdelka po datumih: zaloga, kaj pride in kateri odprti nalogi ga porabijo, s stanjem po vsakem dogodku. */
function GibanjeDR({ n, danes }: { n: VozelDR; danes: IsoDate }) {
  const ctx = useContext(GibanjeKontekst);
  const [uporaba, setUporaba] = useState<{ sifra: string; m: Map<string, number> | null; napaka: string } | null>(null);
  const izdelki = useMemo(
    () =>
      new Set(
        (ctx?.nalogi ?? []).filter((x) => x.razpisana_kolicina - x.izdelana_kolicina > EPS).map((x) => x.koda_artikla),
      ),
    [ctx],
  );
  useEffect(() => {
    let preklic = false;
    naloziUporabo(n.sifra, izdelki)
      .then((m) => !preklic && setUporaba({ sifra: n.sifra, m, napaka: "" }))
      .catch((e) => !preklic && setUporaba({ sifra: n.sifra, m: null, napaka: (e as Error).message }));
    return () => {
      preklic = true;
    };
  }, [n.sifra, izdelki]);
  const g = useMemo(
    () =>
      ctx && uporaba?.sifra === n.sifra && uporaba.m
        ? gibanjePolizdelka({ n, uporaba: uporaba.m, nalogi: ctx.nalogi, izdaje: ctx.izdaje, zacetek: ctx.zacetek, danes })
        : null,
    [ctx, uporaba, n, danes],
  );
  const sort = useRazvrscanje<DogodekGibanja, KljucGibanja>({
    datum: (d) => d.datum ?? "9999",
    vrsta: (d) => VRSTA_GIBANJA[d.vrsta],
    stevilka: (d) => d.stevilka,
    krovni: (d) => d.krovni,
    opis: (d) => d.opis,
    kolicina: (d) => (d.vrsta === "poraba" ? -d.kolicina : d.kolicina),
    stanje: (d) => d.stanje,
  });
  return (
    <div className="flex flex-col gap-1.5 xl:col-span-2">
      <p className="text-xs font-semibold text-ink-700">Gibanje po datumih - kaj imam, kaj pride in kdo porabi</p>
      {!uporaba || uporaba.sifra !== n.sifra ? (
        <Loading />
      ) : uporaba.napaka ? (
        <ErrorText>Kosovnic za porabo ni mogoče naložiti: {uporaba.napaka}</ErrorText>
      ) : (
        g && (
          <>
            <p className="rounded-xl bg-white px-3 py-2 text-sm text-ink-700">
              Na zalogi <b>{kol(n.prosto.zaloga)}</b> + pride <b>{kol(g.prihodi - n.prosto.zaloga)}</b> − porabijo odprti nalogi{" "}
              <b>{kol(g.poraba)}</b> = ostane{" "}
              <b className={g.konec < -EPS ? "text-nok-600" : "text-ok-600"}>{kol(g.konec)}</b>
              {g.zmanjka !== undefined ? (
                <span className="text-nok-600">
                  {" "}
                  · zmanjka {g.zmanjka ? formatShort(g.zmanjka) : "(nalog brez datuma)"} - vmes manjka material, poglej stolpec Stanje
                </span>
              ) : (
                <span className="text-ok-600"> · ves čas dovolj</span>
              )}
              .
            </p>
            {Math.abs(g.poraba - g.porabaErp) > EPS && (
              <WarningText>
                Poraba je ocena po kosovnici (razpisano × na kos − že izdano): {kol(g.poraba)}. ERP »Planirana količina (proizvodnja)« vodi{" "}
                {kol(g.porabaErp)} - razlika {kol(g.poraba - g.porabaErp)} je lahko na nalogu, kjer ERP nima vrstice ali je kos zamenjan.
                Preveri naloge v tabeli.
              </WarningText>
            )}
            {g.dvojno && (
              <WarningText>
                Ident ima odprto naročilo in odprt nalog za izdelavo. Če je naročilo kooperacija za isti nalog (npr. varjenje), so to isti
                kosi in je prihod štet dvakrat.
              </WarningText>
            )}
            <TabelaDrsnik className="overflow-x-auto rounded-xl bg-white">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="fp-thead" style={{ position: "static" }}>
                  <tr className="text-left text-xs font-bold">
                    <SortTh sort={sort} kljuc="datum" hint="Prihod: rok dobave / začetek v planu ali rok ERP; poraba: začetek v planu, sicer rok ERP">
                      Datum
                    </SortTh>
                    <SortTh sort={sort} kljuc="vrsta">
                      Kaj
                    </SortTh>
                    <SortTh sort={sort} kljuc="stevilka">
                      Nalog / naročilo
                    </SortTh>
                    <SortTh sort={sort} kljuc="krovni">
                      Krovni
                    </SortTh>
                    <SortTh sort={sort} kljuc="opis">
                      Opis
                    </SortTh>
                    <SortTh sort={sort} kljuc="kolicina" desno hint="+ pride, − porabi">
                      + / −
                    </SortTh>
                    <SortTh sort={sort} kljuc="stanje" desno hint="Stanje po dogodku (vrstni red po datumu)">
                      Stanje
                    </SortTh>
                  </tr>
                </thead>
                <tbody>
                  {sort.razvrsti(g.dogodki).map((d, i) => (
                    <tr key={`${d.vrsta}-${d.stevilka ?? ""}-${i}`} className="border-b border-ink-100 last:border-0">
                      <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">
                        <span className={d.datum && d.datum < danes ? "font-semibold text-warn-700" : ""}>{datumTxt(d.datum)}</span>
                        {d.izvorDatuma && d.izvorDatuma !== "danes" && d.izvorDatuma !== "rok" && (
                          <span className={`ml-1 text-xs ${d.izvorDatuma === "plan" ? "text-sync-600" : "text-ink-500"}`}>
                            {d.izvorDatuma}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5">{VRSTA_GIBANJA[d.vrsta]}</td>
                      <td className="px-2 py-1.5 font-mono font-semibold">{d.stevilka ?? "–"}</td>
                      <td className="px-2 py-1.5 font-mono text-ink-600">{d.krovni ?? "–"}</td>
                      <td className="max-w-96 truncate px-2 py-1.5 text-ink-600" title={d.opis}>
                        {d.opis}
                      </td>
                      <td
                        className={`whitespace-nowrap px-2 py-1.5 text-right font-semibold tabular-nums ${d.vrsta === "poraba" ? "text-nok-600" : "text-ok-600"}`}
                      >
                        {d.vrsta === "poraba" ? "−" : "+"}
                        {kol(d.kolicina)}
                      </td>
                      <td className={`px-2 py-1.5 text-right font-bold tabular-nums ${d.stanje < -EPS ? "text-nok-600" : ""}`}>
                        {kol(d.stanje)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TabelaDrsnik>
          </>
        )
      )}
    </div>
  );
}

type KljucProsteDobave = "stevilka" | "dobavitelj" | "odprto" | "prosto" | "rok";
type KljucDrzitelja = "krovni" | "nalog" | "zacetek" | "zaloge" | "dobave";

function PodrobnostiDR({ n, danes }: { n: VozelDR; danes: IsoDate }) {
  const sortD = useRazvrscanje<ProstaDobava, KljucProsteDobave>({
    stevilka: (d) => d.stevilka,
    dobavitelj: (d) => d.dobavitelj,
    odprto: (d) => d.odprto,
    prosto: (d) => d.prosto,
    rok: (d) => d.rok,
  });
  const sortN = useRazvrscanje<Drzitelj, KljucDrzitelja>({
    krovni: (d) => d.krovni,
    nalog: (d) => d.st_naloga,
    zacetek: (d) => d.zacetek,
    zaloge: (d) => d.izZaloge,
    dobave: (d) => d.naDobavi,
  });
  const p = n.prosto;
  return (
    <div className="grid gap-3 xl:grid-cols-2">
      {n.polizdelek ? <GibanjeDR n={n} danes={danes} /> : n.vIzdelavi.length > 0 && <NalogiIzdelave n={n} />}
      <div className="flex flex-col gap-1">
        <p className="text-xs font-semibold text-ink-700">Odprta naročila ({p.dobave.length})</p>
        {p.dobave.length === 0 ? (
          <p className="rounded-xl bg-white px-3 py-2 text-sm text-ink-500">Ni odprtih naročil.</p>
        ) : (
          <TabelaDrsnik className="overflow-x-auto rounded-xl bg-white">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="fp-thead" style={{ position: "static" }}>
                <tr className="text-left text-xs font-bold">
                  <SortTh sort={sortD} kljuc="stevilka">
                    Naročilo
                  </SortTh>
                  <SortTh sort={sortD} kljuc="dobavitelj">
                    Dobavitelj
                  </SortTh>
                  <SortTh sort={sortD} kljuc="odprto" desno>
                    Odprto
                  </SortTh>
                  <SortTh sort={sortD} kljuc="prosto" desno hint="Del naročila, ki ga nalogi v planu ne potrebujejo">
                    Prosto
                  </SortTh>
                  <SortTh sort={sortD} kljuc="rok">
                    Rok dobave
                  </SortTh>
                </tr>
              </thead>
              <tbody>
                {sortD.razvrsti(p.dobave).map((d) => (
                  <tr key={`${d.stevilka}-${d.rok}`} className="border-b border-ink-100 last:border-0">
                    <td className="px-2 py-1.5 font-mono">{d.stevilka}</td>
                    <td className="max-w-48 truncate px-2 py-1.5" title={d.dobavitelj ?? ""}>
                      {d.dobavitelj}
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{kol(d.odprto)}</td>
                    <td className={`px-2 py-1.5 text-right tabular-nums ${d.prosto <= EPS ? "text-ink-400" : "font-semibold"}`}>
                      {kol(d.prosto)}
                    </td>
                    <td className={`px-2 py-1.5 tabular-nums ${d.rok && d.rok < danes ? "font-semibold text-warn-700" : ""}`}>
                      {datumTxt(d.rok)} <VrstaRokaZnak vrsta={d.vrsta_roka} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TabelaDrsnik>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-xs font-semibold text-ink-700">Nalogi v planu, ki imajo ta material ({p.drzitelji.length})</p>
        {p.drzitelji.length === 0 ? (
          <p className="rounded-xl bg-white px-3 py-2 text-sm text-ink-500">Material ni rezerviran za noben nalog v planu.</p>
        ) : (
          <TabelaDrsnik className="overflow-x-auto rounded-xl bg-white">
            <table className="w-full min-w-[440px] text-sm">
              <thead className="fp-thead" style={{ position: "static" }}>
                <tr className="text-left text-xs font-bold">
                  <SortTh sort={sortN} kljuc="krovni">
                    Krovni
                  </SortTh>
                  <SortTh sort={sortN} kljuc="nalog">
                    Nalog
                  </SortTh>
                  <SortTh sort={sortN} kljuc="zacetek">
                    Začetek v planu
                  </SortTh>
                  <SortTh sort={sortN} kljuc="zaloge" desno hint="Del zaloge, rezerviran za nalog">
                    Iz zaloge
                  </SortTh>
                  <SortTh sort={sortN} kljuc="dobave" desno hint="Del naročil, rezerviran za nalog">
                    Iz naročil
                  </SortTh>
                </tr>
              </thead>
              <tbody>
                {sortN.razvrsti(p.drzitelji).map((d) => (
                  <tr key={d.st_naloga} className="border-b border-ink-100 last:border-0">
                    <td className="px-2 py-1.5 font-mono font-semibold">{d.krovni}</td>
                    <td className="px-2 py-1.5 font-mono text-ink-600">{d.st_naloga}</td>
                    <td className="px-2 py-1.5 tabular-nums">{formatShort(d.zacetek)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{kol(d.izZaloge)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{kol(d.naDobavi)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TabelaDrsnik>
        )}
      </div>
    </div>
  );
}
