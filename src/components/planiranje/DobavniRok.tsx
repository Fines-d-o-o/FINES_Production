"use client";

// Zavihek "Dobavni rok" v Pripravljenosti materiala: vpišeš ident izdelka in število kosov, naloži se kosovnica
// s statusom materiala (prosta zaloga, proste dobave, ni naročeno) in opozorilo, če bi material vzel krovnim
// nalogom v delovnem planu. Izračun je v src/lib/dobavniRok.ts.
import { Fragment, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight, Info, ShieldAlert } from "lucide-react";
import { formatShort, type IsoDate } from "@/lib/dates";
import { skupinaSKlasifikatom } from "@/lib/doizdaja";
import {
  izracunajDobavniRok,
  kompletenDR,
  primerjavaZNalogom,
  prostiMaterial,
  vsaVozlisca,
  type DobavniRok as Rezultat,
  type Kraja,
  type ProstaDobava,
  type VozelDR,
  type Drzitelj,
} from "@/lib/dobavniRok";
import { naloziIdente, naloziKosovnico, type Ident, type Vozlisce } from "@/lib/kosovnice";
import { OPIS_STANJA_MAT, resnost, type StanjeMateriala } from "@/lib/pripravljenost";
import { prenesiTxt, prenesiXlsx } from "@/lib/pripravljenostIzvoz";
import { izracunaj, type PodatkiPripravljenosti } from "@/lib/pripravljenostPodatki";
import { parseNum } from "@/lib/stevila";
import { Button } from "@/components/ui/Button";
import { FilterPolje, FilterVrstica } from "@/components/ui/Filtri";
import { IzbiraIskanje, type Moznost } from "@/components/ui/IzbiraIskanje";
import { Izvoz, type IzvozFormat } from "@/components/ui/Izvoz";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { usePoSyncu } from "@/components/SyncProvider";
import { ErrorText, Loading, WarningText } from "@/components/ui/Notice";
import { SortTh, TabelaOkvir, useRazvrscanje, type Razvrscanje, TabelaDrsnik } from "@/components/ui/Tabela";
import { BARVA, VrstaRokaZnak, Znacka, datumTxt, kol } from "./pripravljenostZnacke";

const SHRAMBA = "pripravljenost-dobavni-rok";
const EPS = 1e-6;

type Vnos = { ident: string; kos: string };
function preberiVnos(): Vnos {
  try {
    const s = JSON.parse(localStorage.getItem(SHRAMBA) ?? "null") as Partial<Vnos> | null;
    return {
      ident: typeof s?.ident === "string" ? s.ident : "",
      kos: typeof s?.kos === "string" ? s.kos : "1",
    };
  } catch {
    return { ident: "", kos: "1" };
  }
}

/** Kdaj pride material vrstice (besedilo za zaslon in izvoz). */
function prideTxt(n: VozelDR, danes: IsoDate) {
  if (n.izloceno) return "ne šteje se";
  if (n.sestav) return n.manjka > EPS ? (n.kompleten ? `komponente ${formatShort(n.kompleten)}` : "komponente: ni znano") : "na zalogi";
  if (n.stanje === "zaloga") return "na zalogi";
  if (n.manjka > EPS) return "ni naročeno";
  if (n.rokNeznan) return "ni znano (nepotrjen rok je mimo)";
  if (!n.rokDobave) return "brez roka";
  if (n.rokDobave < danes) return `zamuja (rok ${formatShort(n.rokDobave)})`;
  return formatShort(n.rokDobave);
}

const naDobavi = (n: VozelDR) => n.dobave.reduce((s, d) => s + d.kolicina, 0);
const vidni = (n: VozelDR) => n.otroci.filter((c) => c.potrebno > EPS);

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
            danes,
          })
        : null,
    [koren, kos, kosOk, prosto, izlSet, skupinaIdenta, emIdenta, podatki, danes],
  );
  const primerjava = useMemo(
    () => (koren ? primerjavaZNalogom(vnos.ident, koren, podatki.izd.vrstice) : null),
    [koren, vnos.ident, podatki],
  );

  // ---- izvoz
  const ime = `Dobavni_rok_${vnos.ident}_${danes}`;
  const glava = (r: Rezultat): [string, string][] => [
    ["Izdelek", `${vnos.ident} · ${nazivIdenta}`],
    ["Kosov", kol(r.kos)],
    ["Material kompleten", kompletenDR(r, formatShort)],
    ["Rezerviran material (kraja)", r.kraje.length ? `${r.kraje.length} materialov` : "ne"],
  ];
  const vrsticeDrevesa = (r: Rezultat) =>
    vsaVozlisca(r.koren)
      .slice(1)
      .map((n) => ({
        Nivo: n.nivo,
        Ident: `${"  ".repeat(n.nivo - 2)}${n.sifra}`,
        Material: n.naziv,
        Vrsta: n.vrsta,
        "Na kos": n.naKos,
        EM: n.em,
        Potrebno: Math.round(n.potrebno * 1000) / 1000,
        Zaloga: Math.round(n.prosto.zaloga * 1000) / 1000,
        "Rezervirano za plan": Math.round(n.prosto.rezervirano * 1000) / 1000,
        "Prosta zaloga": Math.round(n.prosto.prostaZaloga * 1000) / 1000,
        "Pokrije zaloga": Math.round(n.izZaloge * 1000) / 1000,
        "Čaka dobavo": Math.round(naDobavi(n) * 1000) / 1000,
        "Izdelati / manjka": Math.round(n.manjka * 1000) / 1000,
        Naročila: n.dobave.map((d) => `${d.stevilka} (${kol(d.kolicina)}, ${datumTxt(d.rok)})`).join("; "),
        Pride: prideTxt(n, danes),
        Stanje: n.izloceno ? "ne šteje se" : OPIS_STANJA_MAT[n.stanje],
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
          <div className="w-full sm:w-64">
            <MultiSelect
              label="Ne štej materiala"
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
          <Izvoz key={vnos.ident} className="ml-auto" spomin="pripravljenost-dobavni" formati={formati} />
        </FilterVrstica>
        <p className="text-xs text-ink-500">
          Novo naročilo pride v vrsto za vsemi krovnimi nalogi v delovnem planu: dobi samo prosto zalogo matičnega skladišča in proste dele
          odprtih naročil (po roku dobave). Rezervirano je, kar po vrstnem redu plana dobijo nalogi v planu (enako kot v zavihku Po
          nalogih); aktivni nalogi, ki niso v planu, in naročila, vpisana nanje, se ne štejejo kot rezervirani. Kosovnica se razbije po
          nivojih - sestav najprej pokrije prosta zaloga, ostanek se razbije na komponente.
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
          <>
            <Povzetek r={rezultat} ident={vnos.ident} naziv={nazivIdenta || koren.naziv} />
            {primerjava && primerjava.manjka.length > 0 && <Popolnost p={primerjava} />}
            {rezultat.kraje.length > 0 && <Kraje kraje={rezultat.kraje} />}
            <DrevoDR r={rezultat} danes={danes} />
          </>
        )
      )}
    </>
  );
}

// =====================================================================
// POVZETEK
// =====================================================================

function Povzetek({ r, ident, naziv }: { r: Rezultat; ident: string; naziv: string }) {
  const listi = vsaVozlisca(r.koren).filter((n) => !n.sestav && !n.izloceno && n !== r.koren);
  const po = (s: StanjeMateriala) => new Set(listi.filter((n) => n.stanje === s).map((n) => n.sifra)).size;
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
      <div className="flex flex-wrap gap-2 text-sm">
        <span title="Različnih kupljenih materialov v kosovnici (brez izločenih skupin)" className="rounded-full bg-ink-100 px-2.5 py-1">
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
        {(["zaloga", "pride", "zapadel", "ni_naroceno"] as StanjeMateriala[])
          .filter((s) => po(s) > 0)
          .map((s) => (
            <span key={s} className={`rounded-full px-2.5 py-1 text-xs font-bold ${BARVA[s].znacka}`}>
              {OPIS_STANJA_MAT[s]}: {po(s)}
            </span>
          ))}
        {r.kraje.length > 0 && (
          <span
            className="rounded-full bg-warn-400 px-2.5 py-1 text-xs font-bold text-ink-900"
            title="Material, ki bi ga vzel nalogom v planu"
          >
            Rezervirano za plan: {r.kraje.length}
          </span>
        )}
      </div>
    </div>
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

function Kraje({ kraje }: { kraje: Kraja[] }) {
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
      <div className="flex items-start gap-2">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-warn-500" aria-hidden />
        <p className="text-sm text-ink-800">
          <b>Material je rezerviran za krovne naloge v planu.</b> Za {kraje.length}{" "}
          {kraje.length === 1 ? "material prosti material ne zadošča" : "materialov prosti material ne zadošča"}. Če ga vzameš z zaloge
          takoj (ali iz naročil, ki so oddana za plan, za del, ki ni naročen), ga zmanjka {krovnih}{" "}
          {krovnih === 1 ? "krovnemu nalogu" : "krovnim nalogom"} - spodaj so našteti, najprej tisti, ki so v planu najkasneje.
        </p>
      </div>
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
    </div>
  );
}

// =====================================================================
// DREVO KOSOVNICE
// =====================================================================

type KljucDrevesa = "ident" | "naziv" | "naKos" | "potrebno" | "zaloga" | "prosto" | "izZaloge" | "dobave" | "manjka" | "pride" | "stanje";

function DrevoDR({ r, danes }: { r: Rezultat; danes: IsoDate }) {
  const [zaprti, setZaprti] = useState<Set<string>>(new Set());
  const [podrobno, setPodrobno] = useState<Set<string>>(new Set());
  const sort = useRazvrscanje<VozelDR, KljucDrevesa>({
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
    stanje: (n) => (n.izloceno ? 99 : -resnost(n.stanje)),
  });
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
      <div className="flex flex-wrap items-start gap-3">
        <p className="min-w-[min(100%,18rem)] flex-1 text-sm text-ink-600">
          Kosovnica za {kol(r.kos)} kos. <b>Prosto</b> je zaloga, ki je nalogi v planu ne potrebujejo; <b>Izdelati / manjka</b> pri sestavu
          pomeni količino, ki jo je treba izdelati (razbita na komponente), pri materialu pa količino, ki ni naročena. Klik na vrstico
          materiala pokaže naročila in naloge v planu, ki ta material že imajo.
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
        <table className="w-full min-w-[1180px] text-sm">
          <thead className="fp-thead">
            <tr className="text-left text-xs font-bold">
              <SortTh sort={sort} kljuc="ident" hint="Razvrsti komponente znotraj vsakega sestava">
                Ident
              </SortTh>
              <SortTh sort={sort} kljuc="naziv">
                Material
              </SortTh>
              <SortTh sort={sort} kljuc="naKos" desno hint="Količina na en kos nadrejenega sestava">
                Na kos
              </SortTh>
              <SortTh sort={sort} kljuc="potrebno" desno hint="Potrebna količina za vpisane kose">
                Potrebno
              </SortTh>
              <SortTh sort={sort} kljuc="zaloga" desno hint="Zaloga matičnega skladišča">
                Zaloga
              </SortTh>
              <SortTh sort={sort} kljuc="prosto" desno hint="Zaloga, ki je nalogi v planu ne potrebujejo">
                Prosto
              </SortTh>
              <SortTh sort={sort} kljuc="izZaloge" desno hint="Del potrebe, ki ga pokrije prosta zaloga">
                Pokrije zaloga
              </SortTh>
              <SortTh sort={sort} kljuc="dobave" desno hint="Del potrebe, ki ga pokrijejo proste dobave">
                Čaka dobavo
              </SortTh>
              <SortTh sort={sort} kljuc="manjka" desno hint="Sestav: treba izdelati; material: ni naročeno">
                Izdelati / manjka
              </SortTh>
              <SortTh sort={sort} kljuc="pride">
                Pride
              </SortTh>
              <SortTh sort={sort} kljuc="stanje">
                Stanje
              </SortTh>
            </tr>
          </thead>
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
}: {
  n: VozelDR;
  danes: IsoDate;
  sort: Razvrscanje<VozelDR, KljucDrevesa>;
  zaprti: Set<string>;
  podrobno: Set<string>;
  preklopiZaprt: (k: string) => void;
  preklopiPodrobno: (k: string) => void;
}) {
  const otroci = vidni(n);
  const odprt = !zaprti.has(n.kljuc);
  const imaPodrobnosti = !n.izloceno && (n.prosto.dobave.length > 0 || n.prosto.drzitelji.length > 0);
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
              ? "Pokaži naročila in naloge v planu"
              : undefined
        }
        aria-expanded={otroci.length ? odprt : imaPodrobnosti ? razprt : undefined}
      >
        <td className="whitespace-nowrap px-2 py-1.5 font-mono" style={{ paddingLeft: `${0.5 + (n.nivo - 2) * 1.1}rem` }}>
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
          {n.vIzdelavi.length > 0 && (
            <span
              className="ml-1.5 whitespace-nowrap rounded bg-sync-50 px-1 text-[10px] font-semibold text-sync-600"
              title={`Odprti nalogi za ta sestav: ${n.vIzdelavi.map((x) => `${x.st_naloga} (${kol(x.kos)} kos)`).join(", ")} - niso všteti v zalogo`}
            >
              v izdelavi
            </span>
          )}
        </td>
        <td className="px-2 py-1.5 text-right tabular-nums">
          {kol(n.naKos)} <span className="text-xs font-normal text-ink-400">{n.em}</span>
        </td>
        <td className="px-2 py-1.5 text-right tabular-nums">{kol(n.potrebno)}</td>
        <td className="px-2 py-1.5 text-right tabular-nums">{kol(n.prosto.zaloga)}</td>
        <td className="px-2 py-1.5 text-right tabular-nums">
          {rezervirano && !n.izloceno && (
            <span title={`${kol(n.prosto.rezervirano)} rezervirano za naloge v planu`}>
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
        <td className={`whitespace-nowrap px-2 py-1.5 tabular-nums ${/zamuja|ni znano|ni naročeno/.test(pride) ? "text-nok-600" : ""}`}>
          {pride}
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
            <Znacka stanje={n.stanje} />
          )}
        </td>
      </tr>
      {razprt && !otroci.length && (
        <tr className="border-b border-ink-200 bg-ink-100">
          <td colSpan={11} className="px-3 py-3 sm:pl-10">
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
