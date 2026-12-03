"use client";

// RAZVOJ → Analiza kosovnic: napredek popravkov. Kartica v glavi strani (ob »Podatki iz ERP«) pokaže, koliko kosovnic
// ima ugotovitve, spremembo v zadnjih 7 dneh in mini graf; klik odpre okno z grafom po dnevih in statistiko.
// Številka je vedno s PRIVZETIMI filtri (aktivne, privzeta pravila, odprte) - ne sledi filtrom na strani, da je
// graf primerljiv iz dneva v dan. Posnetek dneva zapiše stran sama, ko so vsi podatki naloženi (zadnji zapis dneva velja).

import { useEffect, useMemo, useRef, useState } from "react";
import { TrendingDown } from "lucide-react";
import { SKUPINE, type Skupina } from "@/lib/razvojAnaliza";
import { enakaMetrika, naloziKosovniceDne, naloziZgodovino, zapisiPosnetek, type Metrika, type Posnetek } from "@/lib/razvojNapredek";
import { addDays, formatDatumUra, formatDayMonth, toIso } from "@/lib/dates";
import { formatNum } from "@/lib/stevila";
import { Button } from "@/components/ui/Button";
import { FilterPreklopnik } from "@/components/ui/Filtri";
import { BARVE_SERIJ, GrafLinija } from "@/components/ui/GrafLinija";
import { Modal } from "@/components/ui/Modal";
import { WarningText } from "@/components/ui/Notice";
import { TabelaOkvir } from "@/components/ui/Tabela";
import { TABELA } from "./skupno";

type Obdobje = "30" | "90" | "vse";

/** Današnji posnetek: živa metrika (če je izračunana) ali zadnji shranjeni. */
type Danes = Pick<Metrika, "kosovnic" | "kos_napake" | "ugotovitev" | "napake" | "opozorila" | "namigi" | "ni_napaka" | "aktivnih" | "po_skupinah">;

const danes = () => toIso(new Date());

/** Razlika z barvo: manj kosovnic z ugotovitvami = dobro (zeleno). */
function Razlika({ d, enota = "" }: { d: number | null; enota?: string }) {
  if (d === null) return <span className="text-ink-400">—</span>;
  const cls = d < 0 ? "text-ok-600" : d > 0 ? "text-nok-600" : "text-ink-500";
  return (
    <span className={`font-bold tabular-nums ${cls}`}>
      {d > 0 ? "+" : d < 0 ? "−" : "±"}
      {formatNum(Math.abs(d))}
      {enota}
    </span>
  );
}

function MiniGraf({ vrednosti }: { vrednosti: number[] }) {
  if (vrednosti.length < 2) return null;
  const S = 84;
  const V = 26;
  const max = Math.max(...vrednosti);
  const min = Math.min(...vrednosti);
  const y = (v: number) => 3 + (max === min ? (V - 6) / 2 : ((max - v) / (max - min)) * (V - 6));
  const t = vrednosti.map((v, i) => `${(i / (vrednosti.length - 1)) * (S - 4) + 2},${y(v)}`).join(" ");
  const zadnja = vrednosti[vrednosti.length - 1];
  const barva = zadnja < vrednosti[0] ? "#16a34a" : zadnja > vrednosti[0] ? "#be123c" : "#8a8a92";
  return (
    <svg width={S} height={V} className="shrink-0" aria-hidden>
      <polyline points={t} fill="none" stroke={barva} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={S - 2} cy={y(zadnja)} r={2.5} fill={barva} />
    </svg>
  );
}

export function NapredekKosovnic({ metrika }: { metrika: Metrika | null }) {
  const [zgodovina, setZgodovina] = useState<Posnetek[] | null>(null);
  const [napaka, setNapaka] = useState<string | null>(null);
  const [odprto, setOdprto] = useState(false);
  const zapisana = useRef<Metrika | null>(null);

  useEffect(() => {
    naloziZgodovino()
      .then(setZgodovina)
      .catch((e: Error) => setNapaka(/fp_kos_napredek/.test(e.message) ? "Tabela za napredek še ne obstaja - zaženi migracijo 051_razvoj_napredek.sql." : e.message));
  }, []);

  // Posnetek dneva: zapiše se samo, ko je metrika popolna in drugačna od današnjega zapisa
  useEffect(() => {
    if (!metrika || !zgodovina || zapisana.current === metrika) return;
    zapisana.current = metrika;
    const dan = danes();
    if (enakaMetrika(metrika, zgodovina.find((p) => p.datum === dan))) return;
    zapisiPosnetek(metrika)
      .then((p) => p && setZgodovina((z) => [...(z ?? []).filter((x) => x.datum !== p.datum), p].sort((a, b) => a.datum.localeCompare(b.datum))))
      .catch((e: Error) => setNapaka(`Posnetek napredka ni shranjen: ${e.message}`));
  }, [metrika, zgodovina]);

  const zadnji = zgodovina?.[zgodovina.length - 1];
  const zdaj: Danes | null = metrika ?? zadnji ?? null;
  // Primerjava s stanjem pred 7 dnevi (zadnji posnetek na ali pred tem dnem), sicer s prvim
  const teden = useMemo(() => {
    if (!zgodovina?.length || !zdaj) return null;
    const meja = addDays(danes(), -7);
    const prej = [...zgodovina].reverse().find((p) => p.datum <= meja);
    const osnova = prej ?? zgodovina[0];
    if (osnova.datum === danes()) return null;
    return { d: zdaj.kosovnic - osnova.kosovnic, od: osnova.datum, celTeden: !!prej };
  }, [zgodovina, zdaj]);
  const mini = useMemo(() => {
    const z = (zgodovina ?? []).filter((p) => p.datum >= addDays(danes(), -29) && p.datum !== danes()).map((p) => p.kosovnic);
    return zdaj ? [...z, zdaj.kosovnic] : z;
  }, [zgodovina, zdaj]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOdprto(true)}
        title="Odpri graf napredka popravkov kosovnic"
        className="fp-card flex w-full min-w-0 flex-1 flex-col gap-1 px-3 py-2 text-left text-xs transition-colors hover:border-ink-400 hover:bg-ink-50 sm:w-60 sm:flex-none"
      >
        <span className="flex items-center gap-1.5 font-semibold text-ink-600">
          <TrendingDown className="h-3.5 w-3.5 text-fines-500" aria-hidden />
          Napredek popravkov
        </span>
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-bold leading-tight tabular-nums text-ink-900">{zdaj ? formatNum(zdaj.kosovnic) : "…"}</span>
            <span className="block text-ink-500">kosovnic z ugotovitvami</span>
          </span>
          <MiniGraf vrednosti={mini} />
        </span>
        <span className="text-ink-500">
          {napaka ? (
            <span className="text-warn-700">ni shranjeno - klikni za podrobnosti</span>
          ) : teden ? (
            <>
              <Razlika d={teden.d} /> {teden.celTeden ? "v 7 dneh" : `od ${formatDayMonth(teden.od)}`}
            </>
          ) : (
            "spremljanje se začne danes"
          )}
        </span>
      </button>
      {odprto && <OknoNapredka zgodovina={zgodovina ?? []} metrika={metrika} zdaj={zdaj} napaka={napaka} zapri={() => setOdprto(false)} />}
    </>
  );
}

function OknoNapredka({ zgodovina, metrika, zdaj, napaka, zapri }: { zgodovina: Posnetek[]; metrika: Metrika | null; zdaj: Danes | null; napaka: string | null; zapri: () => void }) {
  const [obdobje, setObdobje] = useState<Obdobje>("30");
  const dan = danes();
  const prvi = zgodovina[0]?.datum ?? dan;
  const zacetek = obdobje === "vse" ? prvi : [prvi, addDays(dan, -(Number(obdobje) - 1))].sort().at(-1)!;
  const vObdobju = zgodovina.filter((p) => p.datum >= zacetek);
  const poDnevu = new Map(vObdobju.map((p) => [p.datum, p]));
  const osnova = vObdobju[0] && vObdobju[0].datum !== dan ? vObdobju[0] : null;

  // Os x: vsak dan od začetka do danes; dan brez odprte analize nima točke (črta poveže sosednji točki)
  const dnevi: string[] = [];
  for (let d = zacetek; d <= dan; d = addDays(d, 1)) dnevi.push(d);
  const vrednost = (d: string, k: "kosovnic" | "kos_napake") => (d === dan && zdaj ? zdaj[k] : (poDnevu.get(d)?.[k] ?? null));
  const opisi = dnevi.map((d, i) => {
    const p = poDnevu.get(d);
    if (!p) return d === dan && zdaj ? "Danes (še ni shranjeno)" : "Ta dan analiza ni bila odprta";
    const prej = vObdobju.filter((x) => x.datum < d).at(-1);
    const deli = [p.uvoz_cas ? `Uvoz kosovnic ${formatDatumUra(p.uvoz_cas)}` : null, p.verzija ? `verzija ${p.verzija}` : null].filter(Boolean).join(" · ");
    const nova = prej && prej.verzija !== p.verzija ? " · nova verzija analize - sprememba je lahko zaradi pravil" : "";
    return `${deli}${nova}` || (i === 0 ? "Prvi posnetek" : "");
  });

  // Odpravljene / nove kosovnice od začetka obdobja (seznam kosovnic se naloži samo za ta dan)
  const [primerjava, setPrimerjava] = useState<{ id: number; odpravljene: number; nove: number } | null>(null);
  useEffect(() => {
    if (!osnova || !metrika) return;
    let zivo = true;
    naloziKosovniceDne(osnova.id)
      .then((prej) => {
        if (!zivo) return;
        const zdajK = metrika.kosovnice;
        setPrimerjava({
          id: osnova.id,
          odpravljene: Object.keys(prej).filter((s) => !zdajK[s]).length,
          nove: Object.keys(zdajK).filter((s) => !prej[s]).length,
        });
      })
      .catch(() => zivo && setPrimerjava(null));
    return () => {
      zivo = false;
    };
  }, [osnova, metrika]);
  const pr = primerjava && osnova && primerjava.id === osnova.id ? primerjava : null;

  const ploscica = (naslov: string, vsebina: React.ReactNode, pod: React.ReactNode, hint: string) => (
    <div className="rounded-lg border border-ink-200 bg-ink-50 px-3 py-2" title={hint}>
      <div className="text-xs font-semibold text-ink-600">{naslov}</div>
      <div className="text-xl font-bold tabular-nums text-ink-900">{vsebina}</div>
      <div className="text-xs text-ink-500">{pod}</div>
    </div>
  );

  return (
    <Modal
      open
      title="Napredek popravkov kosovnic"
      onClose={zapri}
      sirina="max-w-4xl"
      noga={
        <div className="flex justify-end">
          <Button variant="neutral" hint="Zapri okno z napredkom" onClick={zapri}>
            Zapri
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {napaka && <WarningText>{napaka}</WarningText>}
        <div className="flex flex-wrap items-end gap-3">
          <FilterPreklopnik
            label="Obdobje"
            value={obdobje}
            onChange={setObdobje}
            options={[
              { value: "30", label: "30 dni", hint: "Pokaži zadnjih 30 dni" },
              { value: "90", label: "90 dni", hint: "Pokaži zadnjih 90 dni" },
              { value: "vse", label: "Vse", hint: "Pokaži celotno spremljanje" },
            ]}
          />
          <p className="min-w-[min(100%,18rem)] flex-1 text-xs text-ink-500">
            Šteje kosovnice s <b>privzetimi filtri</b> (aktivne, privzeta pravila, brez »Ni napaka«) - ne glede na filtre na strani. Točka dneva nastane, ko nekdo odpre analizo; velja
            zadnje odprtje dneva. Spremljanje od {formatDayMonth(prvi)}.
          </p>
        </div>

        {zdaj && (
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {ploscica(
              "Kosovnice z ugotovitvami",
              formatNum(zdaj.kosovnic),
              zdaj.aktivnih ? `${formatNum(Math.round((zdaj.kosovnic / zdaj.aktivnih) * 1000) / 10)} % aktivnih kosovnic` : "",
              "Aktivne kosovnice z vsaj eno odprto ugotovitvijo",
            )}
            {ploscica(
              "Kosovnice z napakami",
              formatNum(zdaj.kos_napake),
              `${formatNum(zdaj.napake)} napak · ${formatNum(zdaj.opozorila)} opozoril · ${formatNum(zdaj.namigi)} namigov`,
              "Kosovnice z vsaj eno napako (rdeča resnost)",
            )}
            {ploscica(
              osnova ? `Sprememba od ${formatDayMonth(osnova.datum)}` : "Sprememba",
              <Razlika d={osnova ? zdaj.kosovnic - osnova.kosovnic : null} />,
              osnova ? (
                <>
                  napake: <Razlika d={zdaj.kos_napake - osnova.kos_napake} /> kosovnic
                </>
              ) : (
                "prvi dan spremljanja"
              ),
              "Razlika v številu kosovnic z ugotovitvami v izbranem obdobju",
            )}
            {ploscica(
              "Odpravljene / nove",
              pr ? (
                <>
                  <span className="text-ok-600">{formatNum(pr.odpravljene)}</span> / <span className="text-nok-600">{formatNum(pr.nove)}</span>
                </>
              ) : (
                <span className="text-ink-400">—</span>
              ),
              `»Ni napaka« označenih: ${formatNum(zdaj.ni_napaka)}`,
              "Kosovnice brez ugotovitev, ki so jih imele na začetku obdobja / nove z ugotovitvami",
            )}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {(
            [
              ["kosovnic", "Kosovnice z ugotovitvami", BARVE_SERIJ.oranzna],
              ["kos_napake", "Kosovnice z napakami", BARVE_SERIJ.rdeca],
            ] as const
          ).map(([k, naziv, barva]) => (
            <div key={k} className="flex min-w-0 flex-col gap-1">
              <h3 className="text-sm font-bold text-ink-800">{naziv}</h3>
              <GrafLinija
                naziv={`${naziv} po dnevih`}
                visina={220}
                xOznake={dnevi.map(formatDayMonth)}
                opisi={opisi}
                serije={[{ naziv, barva, vrednosti: dnevi.map((d) => vrednost(d, k)) }]}
                format={(v) => `${formatNum(v)} kosovnic`}
                prilagodiOs
              />
            </div>
          ))}
        </div>

        {zdaj && (
          <TabelaOkvir>
            <table className={TABELA}>
              <thead className="fp-thead">
                <tr>
                  <th className="px-2 text-left">Skupina</th>
                  <th className="px-2 text-right" title="Kosovnice z ugotovitvami te skupine na začetku obdobja">
                    {osnova ? formatDayMonth(osnova.datum) : "Začetek"}
                  </th>
                  <th className="px-2 text-right" title="Kosovnice z ugotovitvami te skupine danes">
                    Danes
                  </th>
                  <th className="px-2 text-right" title="Razlika v številu kosovnic">
                    Sprememba
                  </th>
                </tr>
              </thead>
              <tbody>
                {(Object.keys(SKUPINE) as Skupina[]).map((s) => {
                  const n = zdaj.po_skupinah[s]?.kosovnic ?? 0;
                  const p = osnova ? (osnova.po_skupinah[s]?.kosovnic ?? 0) : null;
                  return (
                    <tr key={s}>
                      <td className="font-semibold" title={SKUPINE[s].opis}>
                        {SKUPINE[s].naslov}
                      </td>
                      <td className="text-right tabular-nums text-ink-500">{p === null ? "—" : formatNum(p)}</td>
                      <td className="text-right tabular-nums">{formatNum(n)}</td>
                      <td className="text-right">
                        <Razlika d={p === null ? null : n - p} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TabelaOkvir>
        )}
      </div>
    </Modal>
  );
}
