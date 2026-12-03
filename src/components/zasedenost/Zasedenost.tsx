"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronLeft, ChevronRight, Download, Settings, Users } from "lucide-react";
import { addDays, formatDayMonth, formatShort, isoWeek, mondayOf, toIso, type IsoDate } from "@/lib/dates";
import { ODDELKI_NORMATIVA, naloziNormative, type Normativ, type OddelekKoda } from "@/lib/normativi";
import { useNeshranjeno } from "@/lib/neshranjeno";
import { formatNum, formatUre, formatVnos, parseNum } from "@/lib/stevila";
import { supabaseConfigured } from "@/lib/supabase";
import {
  KODE,
  izracunajNaloge,
  izvoziNalogeXlsx,
  naloziKapacitete,
  naloziZadnjiUvoz,
  naloziZasOddelke,
  razpolozljivo,
  shraniKapacitete,
  shraniPrivzeteOddelka,
  tedniOd,
  type Kapaciteta,
  type Nalog,
  type NalogIzracun,
  type Teden,
  type Uvoz,
  type ZasOddelek,
} from "@/lib/zasedenost";
import { Button, IconButton } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { ConfigMissing, Loading } from "@/components/ui/Notice";
import { useToast } from "@/components/ui/Toast";
import { SaveBar } from "@/components/rutina/SaveBar";
import { FilterIskanje, FilterPolje, FilterPreklopnik, FilterVrstica } from "@/components/ui/Filtri";
import { SortTh, TabelaOkvir, useRazvrscanje, TabelaDrsnik } from "@/components/ui/Tabela";
import { PodatkiVir } from "@/components/PodatkiVir";
import { usePoSyncu } from "@/components/SyncProvider";
import {
  LegendaObremenitve,
  ObremenitevVsebina,
  PrikazOddelkov,
  SkupajVrstica,
  TedenGlava,
  useSkritiOddelki,
  ZapadloCelica,
} from "./Obremenitev";

const STEVILO_TEDNOV = 8;

type Izbor =
  | { tip: "teden"; teden: IsoDate }
  | { tip: "zapadlo" }
  | { tip: "brez_roka" }
  | { tip: "vsi" };

type NormativFilter = "vsi" | "brez" | "z";

export function Zasedenost() {
  if (!supabaseConfigured) return <ConfigMissing />;
  return <ZasedenostInner />;
}

function ZasedenostInner() {
  const notify = useToast();
  const danes = toIso(new Date());

  const [oddelki, setOddelki] = useState<ZasOddelek[] | null>(null);
  const [uvoz, setUvoz] = useState<Uvoz | null>(null);
  const [nalogi, setNalogi] = useState<Nalog[]>([]);
  const [normativi, setNormativi] = useState<Normativ[]>([]);
  const [kapacitete, setKapacitete] = useState<Kapaciteta[]>([]);
  const [tedni, setTedni] = useState<Teden[]>([]);

  const [zacetek, setZacetek] = useState<IsoDate>(() => mondayOf(toIso(new Date())));
  const [izbor, setIzbor] = useState<Izbor>(() => ({ tip: "teden", teden: mondayOf(toIso(new Date())) }));

  // Neshranjene spremembe kapacitet
  const [kapEdits, setKapEdits] = useState<Record<string, number>>({});
  const [dniEdits, setDniEdits] = useState<Record<IsoDate, number>>({});
  const [verzija, setVerzija] = useState(0);
  const [shranjujem, setShranjujem] = useState(false);

  const [nastavitveOdprte, setNastavitveOdprte] = useState(false);
  // Filtri tabele nalogov (ostanejo ob menjavi tedna)
  const [filterOddelkov, setFilterOddelkov] = useState<OddelekKoda[]>([]);
  /** Vrstice oddelkov, skrite v tedenskem pregledu (zapomni si brskalnik). */
  const [skritiOddelki, setSkritiOddelki] = useSkritiOddelki("zasedenost");
  const [iskanje, setIskanje] = useState("");
  const [filterNormativ, setFilterNormativ] = useState<NormativFilter>("vsi");

  const steviloSprememb = Object.keys(kapEdits).length + Object.keys(dniEdits).length;
  useNeshranjeno(steviloSprememb > 0);

  async function naloziVse() {
    const od = addDays(mondayOf(toIso(new Date())), -7 * 52);
    const doo = addDays(mondayOf(toIso(new Date())), 7 * 104);
    const [o, u, n, k] = await Promise.all([
      naloziZasOddelke(),
      naloziZadnjiUvoz(),
      naloziNormative(true),
      naloziKapacitete(od, doo),
    ]);
    setOddelki(o);
    setUvoz(u.uvoz);
    setNalogi(u.nalogi);
    setNormativi(n);
    setKapacitete(k.kapacitete);
    setTedni(k.tedni);
  }

  useEffect(() => {
    let preklic = false;
    const od = addDays(mondayOf(toIso(new Date())), -7 * 52);
    const doo = addDays(mondayOf(toIso(new Date())), 7 * 104);
    Promise.all([naloziZasOddelke(), naloziZadnjiUvoz(), naloziNormative(true), naloziKapacitete(od, doo)])
      .then(([o, u, n, k]) => {
        if (preklic) return;
        setOddelki(o);
        setUvoz(u.uvoz);
        setNalogi(u.nalogi);
        setNormativi(n);
        setKapacitete(k.kapacitete);
        setTedni(k.tedni);
      })
      .catch((e) => notify("error", `Napaka pri nalaganju zasedenosti: ${e.message}`));
    return () => {
      preklic = true;
    };
  }, [notify]);

  // Po syncu podatkov iz ERP (glava ali stran Podatki) znova naloži naloge
  usePoSyncu(() => {
    naloziVse().catch((e) => notify("error", `Napaka pri nalaganju zasedenosti: ${(e as Error).message}`));
  });

  const izracun = useMemo(() => izracunajNaloge(nalogi, normativi), [nalogi, normativi]);
  const prikazaniTedni = useMemo(() => tedniOd(zacetek, STEVILO_TEDNOV), [zacetek]);
  const brezNormativa = izracun.filter((n) => !n.normativ);
  const brezRoka = izracun.filter((n) => !n.teden);

  // Potrebne ure po oddelku in tednu (+ zapadlo = pred prvim prikazanim tednom)
  const potrebno = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of izracun) {
      if (!n.teden) continue;
      const kljuc = n.teden < zacetek ? "zapadlo" : n.teden;
      for (const k of KODE) m.set(`${k}|${kljuc}`, (m.get(`${k}|${kljuc}`) ?? 0) + n.ure[k]);
    }
    return m;
  }, [izracun, zacetek]);

  const steviloNalogov = (kljuc: string) =>
    izracun.filter((n) => n.teden && (kljuc === "zapadlo" ? n.teden < zacetek : n.teden === kljuc)).length;

  function kapaciteta(o: ZasOddelek, teden: IsoDate) {
    const osnova = razpolozljivo(o, teden, kapacitete, tedni);
    const zaposlenih = kapEdits[`${o.id}|${teden}`] ?? osnova.zaposlenih;
    const dni = dniEdits[teden] ?? osnova.dni;
    return { ...osnova, zaposlenih, dni, ure: zaposlenih * osnova.ureNaDan * dni };
  }

  async function shrani() {
    if (!oddelki) return;
    setShranjujem(true);
    try {
      await shraniKapacitete(
        Object.entries(kapEdits).map(([kljuc, st_zaposlenih]) => {
          const [id, teden_od] = kljuc.split("|");
          const obst = kapacitete.find((k) => k.oddelek_id === Number(id) && k.teden_od === teden_od);
          return { oddelek_id: Number(id), teden_od, st_zaposlenih, ure_na_dan: obst?.ure_na_dan ?? null };
        }),
        Object.entries(dniEdits).map(([teden_od, delovnih_dni]) => ({ teden_od, delovnih_dni })),
      );
      setKapEdits({});
      setDniEdits({});
      setVerzija((v) => v + 1);
      notify("success", "Razpoložljivost je shranjena.");
      await naloziVse();
    } catch (e) {
      notify("error", `Napaka pri shranjevanju: ${(e as Error).message}`, 10000);
    } finally {
      setShranjujem(false);
    }
  }

  if (!oddelki) return <Loading />;

  const jeTaTeden = zacetek === mondayOf(danes);
  const prikazaniOddelki = oddelki.filter((o) => !skritiOddelki.has(o.koda));

  return (
    <div className="flex flex-col gap-4">
      {/* ============ GLAVA + UVOZ ============ */}
      <div className="flex flex-wrap items-start gap-3">
        <div className="mr-auto">
          <h2 className="text-xl font-bold text-ink-900">Zasedenost po delovnih tednih</h2>
          <p className="text-sm text-ink-500">Tedni od ponedeljka do nedelje · nalogi razvrščeni po roku izdelave</p>
        </div>
        <PodatkiVir kljuci={["nalogi"]} />
      </div>

      {!uvoz ? (
        <div className="fp-card p-8 text-center text-ink-600">
          Ni uvoženih nalogov. Uvozi delovne naloge z gumbom Sync v glavi ali na strani Podatki.
        </div>
      ) : (
        <>
          {brezNormativa.length > 0 && (
            <button
              type="button"
              title="Prikaži naloge brez normativa"
              onClick={() => {
                setIzbor({ tip: "vsi" });
                setFilterNormativ("brez");
              }}
              className="flex items-center gap-2 self-start rounded-lg bg-warn-50 px-3 py-2 text-left text-sm font-medium text-warn-700 hover:underline"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
              {brezNormativa.length} nalogov nima normativa - njihove ure niso upoštevane.
            </button>
          )}

          {/* ============ TEDENSKI PREGLED ============ */}
          <div className="fp-card p-3 sm:p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <IconButton hint="Premakni pregled en teden nazaj" variant="neutral" icon={ChevronLeft} onClick={() => setZacetek(addDays(zacetek, -7))} />
              <IconButton hint="Premakni pregled en teden naprej" variant="neutral" icon={ChevronRight} onClick={() => setZacetek(addDays(zacetek, 7))} />
              <Button
                hint="Začni pregled s tekočim tednom"
                variant="neutral"
                disabled={jeTaTeden}
                onClick={() => setZacetek(mondayOf(danes))}
              >
                Ta teden
              </Button>
              <PrikazOddelkov oddelki={oddelki} skriti={skritiOddelki} onSkriti={setSkritiOddelki} />
              <span className="ml-auto flex items-center gap-1 text-xs text-ink-500">
                <Users className="h-4 w-4" aria-hidden />
                Število zaposlenih vpiši za vsak teden posebej
              </span>
              <IconButton
                hint="Nastavi privzeto število zaposlenih in ure na dan"
                variant="neutral"
                icon={Settings}
                onClick={() => setNastavitveOdprte(true)}
              />
            </div>

            <TabelaDrsnik className="overflow-x-auto">
              <table className="w-full min-w-[960px] border-separate border-spacing-1 text-sm">
                <thead>
                  <tr>
                    <th className="w-32" />
                    <th className="align-bottom">
                      <TedenGlava
                        naslov={jeTaTeden ? "Zapadlo" : "Prej"}
                        podnaslov={`pred ${formatDayMonth(zacetek)}`}
                        stevilo={`${steviloNalogov("zapadlo")} nalogov`}
                        izbran={izbor.tip === "zapadlo"}
                        onClick={() => setIzbor({ tip: "zapadlo" })}
                        rdeca={jeTaTeden}
                      />
                    </th>
                    {prikazaniTedni.map((t) => (
                      <th key={t} className="align-bottom">
                        <TedenGlava
                          naslov={`${isoWeek(t)}. teden`}
                          podnaslov={`${formatDayMonth(t)} – ${formatDayMonth(addDays(t, 6))}`}
                          stevilo={`${steviloNalogov(t)} nalogov`}
                          izbran={izbor.tip === "teden" && izbor.teden === t}
                          trenutni={t === mondayOf(danes)}
                          onClick={() => setIzbor({ tip: "teden", teden: t })}
                        />
                      </th>
                    ))}
                  </tr>
                  <tr>
                    <td className="pr-2 text-right text-xs font-semibold text-ink-500">Delovni dnevi</td>
                    <td />
                    {prikazaniTedni.map((t) => {
                      const dni = dniEdits[t] ?? tedni.find((x) => x.teden_od === t)?.delovnih_dni ?? 5;
                      return (
                        <td key={t} className="text-center">
                          <SteviloInput
                            key={`dni-${t}-${verzija}`}
                            value={dni}
                            max={7}
                            hint={`Število delovnih dni v ${isoWeek(t)}. tednu (prazniki)`}
                            spremenjeno={dniEdits[t] !== undefined}
                            onCommit={(v) => setDniEdits((d) => ({ ...d, [t]: v }))}
                          />
                        </td>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {prikazaniOddelki.map((o) => {
                    const zap = potrebno.get(`${o.koda}|zapadlo`) ?? 0;
                    return (
                      <tr key={o.id}>
                        <th className="pr-2 text-right align-middle">
                          <div className="text-sm font-bold text-ink-800">{o.naziv}</div>
                          <div className="text-[11px] font-normal text-ink-500">{formatNum(o.ure_na_dan)} h/dan na osebo</div>
                        </th>
                        <ZapadloCelica ure={zap} rdeca={jeTaTeden} />
                        {prikazaniTedni.map((t) => {
                          const kap = kapaciteta(o, t);
                          const pot = potrebno.get(`${o.koda}|${t}`) ?? 0;
                          const kljuc = `${o.id}|${t}`;
                          return (
                            <td key={t} className="rounded-lg border border-ink-200 bg-white p-2 align-top">
                              <div className="flex items-center justify-between gap-1">
                                <SteviloInput
                                  key={`${kljuc}-${verzija}`}
                                  value={kap.zaposlenih}
                                  hint={`Število zaposlenih: ${o.naziv}, ${isoWeek(t)}. teden`}
                                  spremenjeno={kapEdits[kljuc] !== undefined}
                                  onCommit={(v) => setKapEdits((k) => ({ ...k, [kljuc]: v }))}
                                />
                                <span className="text-[11px] text-ink-500">oseb</span>
                              </div>
                              <ObremenitevVsebina potrebno={pot} naVoljo={kap.ure} />
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                  <SkupajVrstica
                    oddelki={prikazaniOddelki}
                    tedni={prikazaniTedni}
                    potrebno={potrebno}
                    kapaciteta={kapaciteta}
                  />
                </tbody>
              </table>
            </TabelaDrsnik>

            <LegendaObremenitve />
          </div>

          {/* ============ NALOGI ============ */}
          <NalogiTabela
            izracun={izracun}
            izbor={izbor}
            zacetek={zacetek}
            brezRoka={brezRoka.length}
            onIzbor={setIzbor}
            filterOddelkov={filterOddelkov}
            onFilterOddelkov={setFilterOddelkov}
            iskanje={iskanje}
            onIskanje={setIskanje}
            normativ={filterNormativ}
            onNormativ={setFilterNormativ}
          />
        </>
      )}

      <SaveBar
        steviloSprememb={steviloSprememb}
        shranjujem={shranjujem}
        onSave={shrani}
        onReset={() => {
          setKapEdits({});
          setDniEdits({});
          setVerzija((v) => v + 1);
        }}
        shraniLabel="Shrani razpoložljivost"
        shraniHint="Shrani število zaposlenih in delovne dni"
      />

      <Modal open={nastavitveOdprte} title="Privzeta razpoložljivost oddelkov" onClose={() => setNastavitveOdprte(false)}>
        <OddelkiNastavitve
          oddelki={oddelki}
          onShranjeno={async () => {
            setNastavitveOdprte(false);
            notify("success", "Privzete vrednosti so shranjene.");
            await naloziVse();
          }}
          onNapaka={(m) => notify("error", m)}
        />
      </Modal>
    </div>
  );
}

// =====================================================================
// POMOŽNE KOMPONENTE
// =====================================================================

function SteviloInput({
  value,
  onCommit,
  hint,
  spremenjeno,
  max,
}: {
  value: number;
  onCommit: (v: number) => void;
  hint: string;
  spremenjeno: boolean;
  max?: number;
}) {
  return (
    <input
      defaultValue={formatVnos(value)}
      inputMode="decimal"
      title={hint}
      aria-label={hint}
      onFocus={(e) => e.target.select()}
      onBlur={(e) => {
        const n = parseNum(e.target.value);
        if (n === null || n < 0 || (max !== undefined && n > max)) {
          e.target.value = formatVnos(value);
          return;
        }
        if (n !== value) onCommit(n);
      }}
      className={`h-8 w-14 rounded-md border px-1 text-center text-sm font-semibold tabular-nums focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100 ${
        spremenjeno ? "border-warn-400 bg-warn-50" : "border-ink-200 bg-white"
      }`}
    />
  );
}

// =====================================================================
// TABELA NALOGOV IZBRANEGA TEDNA
// =====================================================================

type NalogKljuc = "nalog" | "krovni" | "skupina" | "koda" | "naziv" | "rok" | "preostala" | OddelekKoda | "skupaj";

const NALOG_VREDNOSTI: Record<NalogKljuc, (n: NalogIzracun) => string | number | null> = {
  nalog: (n) => n.st_naloga,
  krovni: (n) => n.krovni_dn,
  skupina: (n) => n.skupina_dn,
  koda: (n) => n.koda_artikla,
  naziv: (n) => n.naziv_artikla,
  rok: (n) => n.rok_izdelave,
  preostala: (n) => n.preostala,
  P: (n) => n.ure.P,
  M: (n) => n.ure.M,
  E: (n) => n.ure.E,
  T: (n) => n.ure.T,
  skupaj: (n) => (n.normativ ? n.ureSkupaj : null),
};

function NalogiTabela({
  izracun,
  izbor,
  zacetek,
  brezRoka,
  onIzbor,
  filterOddelkov,
  onFilterOddelkov,
  iskanje,
  onIskanje,
  normativ,
  onNormativ,
}: {
  izracun: NalogIzracun[];
  izbor: Izbor;
  zacetek: IsoDate;
  brezRoka: number;
  onIzbor: (i: Izbor) => void;
  filterOddelkov: OddelekKoda[];
  onFilterOddelkov: (k: OddelekKoda[]) => void;
  iskanje: string;
  onIskanje: (q: string) => void;
  normativ: NormativFilter;
  onNormativ: (n: NormativFilter) => void;
}) {
  const naslov =
    izbor.tip === "teden"
      ? `${isoWeek(izbor.teden)}. teden (${formatShort(izbor.teden)} – ${formatShort(addDays(izbor.teden, 6))})`
      : izbor.tip === "zapadlo"
        ? `Rok pred ${formatShort(zacetek)}`
        : izbor.tip === "brez_roka"
          ? "Nalogi brez roka izdelave"
          : "Vsi nalogi";

  const q = iskanje.trim().toLowerCase();
  const sort = useRazvrscanje(NALOG_VREDNOSTI);
  const osnova = izracun
    .filter((n) =>
      izbor.tip === "teden"
        ? n.teden === izbor.teden
        : izbor.tip === "zapadlo"
          ? n.teden !== null && n.teden < zacetek
          : izbor.tip === "brez_roka"
            ? n.teden === null
            : true,
    )
    // Oddelki: nalog ima normativ > 0 v vsaj enem izbranem oddelku. Nalogi brez normativa ostanejo (skrije jih preklopnik Normativ).
    .filter(
      (n) =>
        filterOddelkov.length === 0 ||
        !n.normativ ||
        ODDELKI_NORMATIVA.some((o) => filterOddelkov.includes(o.koda) && n.normativ![o.polje] > 0),
    )
    .filter(
      (n) =>
        !q ||
        [n.st_naloga, n.koda_artikla, n.naziv_artikla, n.skupina_dn, n.krovni_dn, n.narocnik].some((v) =>
          String(v ?? "").toLowerCase().includes(q),
        ),
    );
  const brezSt = osnova.filter((n) => !n.normativ).length;
  const filtrirane = osnova
    .filter((n) => (normativ === "brez" ? !n.normativ : normativ === "z" ? !!n.normativ : true))
    .sort((a, b) => (a.rok_izdelave ?? "9999").localeCompare(b.rok_izdelave ?? "9999") || a.st_naloga.localeCompare(b.st_naloga));
  const vrstice = sort.razvrsti(filtrirane);

  const vsota = (k: OddelekKoda | "skupaj") =>
    vrstice.reduce((s, n) => s + (k === "skupaj" ? n.ureSkupaj : n.ure[k]), 0);

  return (
    <div className="fp-card flex flex-col gap-3 p-3 sm:p-4">
      <div className="flex flex-wrap items-start gap-3">
        <h3 className="mr-auto text-lg font-bold text-ink-900">
          {naslov} <span className="text-sm font-normal text-ink-500">· {vrstice.length} nalogov</span>
        </h3>
        <Button
          hint="Izvozi prikazane naloge v Excel"
          variant="primary"
          icon={Download}
          disabled={vrstice.length === 0}
          onClick={() =>
            izvoziNalogeXlsx(
              vrstice,
              `zasedenost_${izbor.tip === "teden" ? `teden_${isoWeek(izbor.teden)}_${izbor.teden}` : izbor.tip}.xlsx`,
            )
          }
        >
          Izvoz
        </Button>
      </div>

      <FilterVrstica>
        <FilterIskanje
          value={iskanje}
          onChange={onIskanje}
          placeholder="Nalog, koda, naziv, skupina ..."
          hint="Išči med prikazanimi nalogi"
        />
        <FilterPolje label="Prikaz">
          <div className="flex flex-wrap gap-2">
            <Button
              hint="Ponastavi filtre na privzete"
              variant="neutral"
              onClick={() => {
                onIskanje("");
                onIzbor({ tip: "teden", teden: mondayOf(toIso(new Date())) });
                onFilterOddelkov([]);
                onNormativ("vsi");
              }}
            >
              Ponastavi filtre
            </Button>
            <div className="flex gap-1">
              <Button
                hint="Prikaži vse uvožene naloge"
                variant={izbor.tip === "vsi" ? "primary" : "neutral"}
                onClick={() => onIzbor({ tip: "vsi" })}
              >
                Vsi
              </Button>
              {brezRoka > 0 && (
                <Button
                  hint="Prikaži naloge brez roka izdelave"
                  variant={izbor.tip === "brez_roka" ? "primary" : "neutral"}
                  onClick={() => onIzbor({ tip: "brez_roka" })}
                >
                  Brez roka ({brezRoka})
                </Button>
              )}
            </div>
          </div>
        </FilterPolje>
        <FilterPolje label="Oddelki (normativ > 0)">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter po oddelkih">
            {ODDELKI_NORMATIVA.map((o) => {
              const aktiven = filterOddelkov.includes(o.koda);
              return (
                <button
                  key={o.koda}
                  type="button"
                  aria-pressed={aktiven}
                  title={`${aktiven ? "Odstrani filter" : "Prikaži naloge z normativom"}: ${o.label}`}
                  onClick={() =>
                    onFilterOddelkov(aktiven ? filterOddelkov.filter((k) => k !== o.koda) : [...filterOddelkov, o.koda])
                  }
                  className={`h-10 rounded-full border px-3 text-sm font-semibold transition-colors ${
                    aktiven
                      ? "border-fines-500 bg-fines-500 text-white"
                      : "border-ink-200 bg-white text-ink-600 hover:border-fines-500 hover:text-fines-500"
                  }`}
                >
                  {o.label}
                </button>
              );
            })}
            {filterOddelkov.length > 0 && (
              <button
                type="button"
                title="Počisti filter oddelkov"
                onClick={() => onFilterOddelkov([])}
                className="h-10 px-2 text-xs font-semibold text-ink-500 hover:underline"
              >
                Počisti
              </button>
            )}
          </div>
        </FilterPolje>
        <FilterPreklopnik
          label="Normativ"
          value={normativ}
          onChange={onNormativ}
          options={[
            { value: "vsi", label: "Vsi", hint: "Prikaži naloge z normativom in brez" },
            { value: "brez", label: "Brez normativa", hint: "Prikaži samo naloge brez normativa", stevilo: brezSt },
            { value: "z", label: "Z normativom", hint: "Skrij naloge brez normativa" },
          ]}
        />
      </FilterVrstica>

      <TabelaOkvir>
        <table className="w-full min-w-[1000px] text-sm">
          <thead className="fp-thead">
            <tr>
              <SortTh sort={sort} kljuc="nalog">Nalog</SortTh>
              <SortTh sort={sort} kljuc="krovni">Krovni</SortTh>
              <SortTh sort={sort} kljuc="skupina">Skupina DN</SortTh>
              <SortTh sort={sort} kljuc="koda">Koda</SortTh>
              <SortTh sort={sort} kljuc="naziv">Naziv artikla</SortTh>
              <SortTh sort={sort} kljuc="rok">Rok</SortTh>
              <SortTh sort={sort} kljuc="preostala" desno>Preost.</SortTh>
              {KODE.map((k) => (
                <SortTh key={k} sort={sort} kljuc={k} desno>
                  {k} h
                </SortTh>
              ))}
              <SortTh sort={sort} kljuc="skupaj" desno>Skupaj h</SortTh>
            </tr>
          </thead>
          <tbody>
            {vrstice.map((n) => (
              <tr key={n.st_naloga} className={`border-b border-ink-100 ${n.normativ ? "hover:bg-ink-50" : "bg-warn-50"}`}>
                <td className="px-2 py-1.5 font-mono">{n.st_naloga}</td>
                <td className="px-2 py-1.5">{n.krovni_dn}</td>
                <td className="px-2 py-1.5">{n.skupina_dn}</td>
                <td className="px-2 py-1.5 font-mono">
                  {n.normativ ? (
                    n.koda_artikla
                  ) : (
                    <Link
                      href={`/proizvodnja/normativi?nov=${encodeURIComponent(n.koda_artikla)}&naziv=${encodeURIComponent(n.naziv_artikla ?? "")}`}
                      title="Ni normativa - dodaj nov normativ za ta artikel"
                      className="inline-flex items-center gap-1 font-semibold text-warn-700 hover:underline"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                      {n.koda_artikla}
                    </Link>
                  )}
                </td>
                <td className="max-w-80 truncate px-2 py-1.5" title={n.naziv_artikla ?? ""}>
                  {n.naziv_artikla}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5">{n.rok_izdelave ? formatShort(n.rok_izdelave) : "–"}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{formatNum(n.preostala)}</td>
                {KODE.map((k) => (
                  <td key={k} className="px-2 py-1.5 text-right tabular-nums text-ink-600">
                    {n.ure[k] ? formatUre(n.ure[k]) : ""}
                  </td>
                ))}
                <td className="px-2 py-1.5 text-right font-semibold tabular-nums">
                  {n.normativ ? formatUre(n.ureSkupaj) : <span className="text-xs font-normal text-warn-700">ni normativa</span>}
                </td>
              </tr>
            ))}
            {vrstice.length === 0 && (
              <tr>
                <td colSpan={12} className="px-3 py-8 text-center text-ink-500">
                  Ni nalogov.
                </td>
              </tr>
            )}
          </tbody>
          {vrstice.length > 0 && (
            <tfoot className="font-bold">
              <tr className="border-t-2 border-ink-300">
                <td colSpan={7} className="px-2 py-2 text-right">
                  Skupaj
                </td>
                {KODE.map((k) => (
                  <td key={k} className="px-2 py-2 text-right tabular-nums">
                    {formatUre(vsota(k))}
                  </td>
                ))}
                <td className="px-2 py-2 text-right tabular-nums">{formatUre(vsota("skupaj"))}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </TabelaOkvir>
    </div>
  );
}

// =====================================================================
// MODALI
// =====================================================================

function OddelkiNastavitve({
  oddelki,
  onShranjeno,
  onNapaka,
}: {
  oddelki: ZasOddelek[];
  onShranjeno: () => void;
  onNapaka: (m: string) => void;
}) {
  const [vrednosti, setVrednosti] = useState(
    Object.fromEntries(oddelki.map((o) => [o.id, { zap: formatVnos(o.privzeto_zaposlenih), ure: formatVnos(o.ure_na_dan) }])),
  );
  const [shranjujem, setShranjujem] = useState(false);

  async function shrani() {
    setShranjujem(true);
    try {
      for (const o of oddelki) {
        const zap = parseNum(vrednosti[o.id].zap);
        const ure = parseNum(vrednosti[o.id].ure);
        if (zap === null || ure === null || zap < 0 || ure < 0 || ure > 24) {
          throw new Error(`Neveljavna vrednost pri oddelku ${o.naziv}.`);
        }
        if (zap !== o.privzeto_zaposlenih || ure !== o.ure_na_dan) await shraniPrivzeteOddelka(o.id, zap, ure);
      }
      onShranjeno();
    } catch (e) {
      onNapaka((e as Error).message);
    } finally {
      setShranjujem(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-ink-600">
        Privzete vrednosti veljajo za vse tedne, kjer število zaposlenih ni vpisano posebej.
      </p>
      <table className="w-full">
        <thead className="fp-thead">
          <tr>
            <th className="px-2">Oddelek</th>
            <th className="px-2">Zaposlenih</th>
            <th className="px-2">Ure na dan / osebo</th>
          </tr>
        </thead>
        <tbody>
          {oddelki.map((o) => (
            <tr key={o.id} className="border-b border-ink-100">
              <td className="px-2 py-2 font-semibold">{o.naziv}</td>
              {(["zap", "ure"] as const).map((polje) => (
                <td key={polje} className="px-2 py-2">
                  <input
                    value={vrednosti[o.id][polje]}
                    inputMode="decimal"
                    title={polje === "zap" ? `Privzeto število zaposlenih: ${o.naziv}` : `Delovne ure na dan: ${o.naziv}`}
                    onChange={(e) => setVrednosti((v) => ({ ...v, [o.id]: { ...v[o.id], [polje]: e.target.value } }))}
                    className="h-9 w-24 rounded-md border border-ink-200 px-2 text-right focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100"
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <Button hint="Shrani privzete vrednosti oddelkov" variant="success" disabled={shranjujem} onClick={shrani} className="self-end">
        {shranjujem ? "Shranjujem ..." : "Shrani"}
      </Button>
    </div>
  );
}
