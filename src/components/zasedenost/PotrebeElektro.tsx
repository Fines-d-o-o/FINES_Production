"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangle, Check, Clock, Search, X } from "lucide-react";
import { formatShort, type IsoDate } from "@/lib/dates";
import { ddmm, krovniKljuc } from "@/lib/plan";
import {
  jePokrito,
  RANG_POTREBE,
  type DelPokritja,
  type Potreba,
  type PotrebaIdenta,
  type PotrebeElektro as Potrebe,
  type StatusPotrebe,
} from "@/lib/potrebeElektro";
import type { NastavitvePotreb } from "@/lib/potrebeElektroPodatki";
import { formatNum } from "@/lib/stevila";
import type { NalogIzracun } from "@/lib/zasedenost";
import { FilterCheckbox } from "@/components/ui/Filtri";
import { Modal } from "@/components/ui/Modal";
import { Loading, WarningText } from "@/components/ui/Notice";
import { SortTh, TabelaDrsnik, useRazvrscanje } from "@/components/ui/Tabela";

type Filter = "odprti" | "vsi" | "minimum";
type Stolpec = "status" | "datum" | "artikel" | "kos" | "krovni";

const OPIS: Record<StatusPotrebe, string> = {
  manjka: "Ni dovolj zaloge in nalogov: odpri delovni nalog",
  pozno: "Na planu, vendar konec po roku potrebe",
  ni_na_planu: "Nalog je odprt, ni pa (v celoti) na planu elektra",
  plan: "Na planu elektra pravočasno",
  zaloga: "Pokrito z zalogo",
};
const razlika = (p: PotrebaIdenta) =>
  p.potrebaErp - (p.material?.planirano_proizvodnja ?? 0);

/** Kontrola plana elektro: kupec je montaža. Vrstica je plošča ali ožičenje, kljukica se postavi sama. */
export function PotrebeElektro({
  potrebe,
  preklop,
  nastavitve,
  onNastavitve,
  planKos,
  konecNaloga,
  oznacen,
  onKrovni,
}: {
  /** null = podatki se še nalagajo. */
  potrebe: Potrebe | null;
  preklop: ReactNode;
  nastavitve: NastavitvePotreb;
  onNastavitve: (n: NastavitvePotreb) => void;
  planKos: (st: string) => number;
  konecNaloga: (st: string) => IsoDate | null;
  oznacen: string | null;
  onKrovni: (kljuc: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>("odprti");
  const [iskanje, setIskanje] = useState("");
  const [odprt, setOdprt] = useState<string | null>(null);
  const sort = useRazvrscanje<PotrebaIdenta, Stolpec>({
    status: (p) => RANG_POTREBE[p.status],
    datum: (p) => p.datum,
    artikel: (p) => p.ident,
    kos: (p) => (filter === "minimum" ? (p.material?.zaloga ?? 0) : p.potreba),
    krovni: (p) => (p.nalogi[0] ? krovniKljuc(p.nalogi[0]) : null),
  });

  const vsi = potrebe?.identi ?? [];
  const sPotrebo = vsi.filter(
    (p) =>
      p.potreba > 0 ||
      p.potrebaErp > 0 ||
      (p.material?.planirano_proizvodnja ?? 0) > 0,
  );
  const odprti = sPotrebo.filter((p) => !jePokrito(p.status));
  const podMin = vsi.filter((p) => p.podMinimumom);
  const FILTRI: {
    v: Filter;
    label: string;
    hint: string;
    seznam: PotrebaIdenta[];
  }[] = [
    {
      v: "odprti",
      label: "Odprti",
      hint: "Ni pokrito z zalogo ali pravočasnim planom",
      seznam: odprti,
    },
    {
      v: "vsi",
      label: "Vsi",
      hint: "Vse plošče in ožičenja s potrebo",
      seznam: sPotrebo,
    },
    {
      v: "minimum",
      label: "Pod minimumom",
      hint: "Zaloga pod minimalno zalogo iz uvoza Material",
      seznam: podMin,
    },
  ];
  const q = iskanje.trim().toLowerCase();
  const prikazani = FILTRI.find((f) => f.v === filter)!.seznam.filter(
    (p) =>
      !q ||
      [
        p.ident,
        p.naziv,
        ...p.nalogi.flatMap((n) => [n.st_naloga, n.krovni_dn]),
        ...p.potrebe.flatMap((x) => [x.nalog.st_naloga, x.nalog.krovni_dn]),
      ].some((x) =>
        String(x ?? "")
          .toLowerCase()
          .includes(q),
      ),
  );
  const izbran = vsi.find((p) => p.ident === odprt);

  const rezerva = (
    polje: "montaza" | "elektro",
    label: string,
    hint: string,
  ) => (
    <label
      className="flex items-center gap-1.5 text-xs text-ink-600"
      title={hint}
    >
      {label}
      <input
        type="number"
        min={0}
        max={60}
        value={nastavitve[polje]}
        onChange={(e) =>
          onNastavitve({
            ...nastavitve,
            [polje]: Math.min(
              60,
              Math.max(0, Math.round(Number(e.target.value) || 0)),
            ),
          })
        }
        className="h-10 w-14 rounded-lg border border-ink-200 px-2 text-right text-sm tabular-nums focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100"
      />
      dni
    </label>
  );

  return (
    <div className="fp-card flex min-h-0 flex-col gap-3 p-3 sm:p-4 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-7rem)]">
      <div>
        <h3 className="text-lg font-bold text-ink-900">Kontrola plana</h3>
        <p className="text-xs text-ink-500">
          Plošče in ožičenja za montažo · kljukica = na zalogi ali pravočasno na
          planu elektra
        </p>
      </div>
      {preklop}

      {potrebe === null ? (
        <Loading />
      ) : (
        <>
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter kontrole plana"
          >
            {FILTRI.map((f) => (
              <button
                key={f.v}
                type="button"
                aria-pressed={filter === f.v}
                title={f.hint}
                onClick={() => setFilter(f.v)}
                className={`h-8 rounded-full border px-3 text-xs font-semibold transition-colors ${
                  filter === f.v
                    ? "border-fines-500 bg-fines-500 text-white"
                    : "border-ink-200 bg-white text-ink-600 hover:border-fines-500 hover:text-fines-500"
                }`}
              >
                {f.label} {f.seznam.length}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {rezerva(
              "montaza",
              "Pred montažo",
              "Delovni dnevi med koncem plošče in začetkom montaže",
            )}
            {rezerva(
              "elektro",
              "Pred ploščo",
              "Delovni dnevi med koncem ožičenja in začetkom plošče",
            )}
            <FilterCheckbox
              label="Samo plan"
              hint="Skrij potrebe nalogov, ki niso na planu"
              checked={nastavitve.samoPlan}
              onChange={(samoPlan) => onNastavitve({ ...nastavitve, samoPlan })}
            />
          </div>
          {potrebe.brezKosovnice.length > 0 && (
            <WarningText>
              Brez kosovnice, potreba ni vidna:{" "}
              {potrebe.brezKosovnice.map((n) => n.st_naloga).join(", ")}
            </WarningText>
          )}

          <label className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-3 h-4 w-4 text-ink-400"
              aria-hidden
            />
            <input
              value={iskanje}
              onChange={(e) => setIskanje(e.target.value)}
              placeholder="Išči ident, naziv, nalog, krovni ..."
              title="Išči med ploščami, ožičenji in nalogi montaže"
              className="h-10 w-full rounded-lg border border-ink-200 pl-8 pr-2 text-sm focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100"
            />
          </label>

          <div
            className="-mx-1 min-h-0 overflow-y-auto px-1 max-xl:max-h-[70vh] xl:flex-1"
            style={{ ["--fp-thead-top" as string]: "0px" }}
          >
            {prikazani.length === 0 ? (
              <p className="p-4 text-center text-sm text-ink-500">
                {filter === "odprti" && !q
                  ? "Vse potrebe so pokrite."
                  : "Ni šifer za izbrane filtre."}
              </p>
            ) : (
              <table className="w-full text-xs">
                <thead className="fp-thead">
                  <tr>
                    <SortTh
                      sort={sort}
                      kljuc="status"
                      className="w-8 !px-1.5"
                      hint="Razvrsti po stanju pokritja"
                    >
                      {" "}
                    </SortTh>
                    <SortTh
                      sort={sort}
                      kljuc="datum"
                      hint="Prvi datum, ko mora biti narejeno"
                    >
                      Do
                    </SortTh>
                    <SortTh sort={sort} kljuc="artikel" referenca>
                      Artikel
                    </SortTh>
                    <SortTh sort={sort} kljuc="kos" desno>
                      {filter === "minimum" ? "Zal./min" : "Kos"}
                    </SortTh>
                    <SortTh
                      sort={sort}
                      kljuc="krovni"
                      hint="Krovni nalogi elektra za to šifro"
                    >
                      Krovni
                    </SortTh>
                  </tr>
                </thead>
                <tbody>
                  {sort.razvrsti(prikazani).map((p) => (
                    <tr
                      key={p.ident}
                      className={`border-b border-ink-100 align-top ${jePokrito(p.status) && filter !== "minimum" ? "text-ink-400" : "text-ink-800"}`}
                    >
                      <td className="px-1.5 py-1.5">
                        <Stanje status={p.status} />
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">
                        <div
                          className={jePokrito(p.status) ? "" : "font-semibold"}
                        >
                          {p.datum ? ddmm(p.datum) : "–"}
                        </div>
                        {p.ocena && p.datum && (
                          <div
                            className="text-[10px] text-ink-500"
                            title="Nalog ni na planu, datum je iz ERP"
                          >
                            ocena
                          </div>
                        )}
                      </td>
                      <td className="max-w-0 px-2 py-1.5">
                        <button
                          type="button"
                          title={`${p.naziv ?? p.ident} · klik: potrebe, zaloga in nalogi`}
                          onClick={() => setOdprt(p.ident)}
                          className="block w-full text-left hover:text-fines-600"
                        >
                          <div className="truncate font-mono text-[11px] underline decoration-dotted underline-offset-2">
                            {p.ident}
                          </div>
                          <div className="truncate">{p.naziv}</div>
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                        {filter === "minimum" ? (
                          <span className="font-semibold text-warn-700">
                            {formatNum(p.material?.zaloga ?? 0)}/
                            {formatNum(p.minimum)}
                          </span>
                        ) : (
                          <>
                            <div title="Potreba vseh nalogov">
                              {formatNum(p.potreba)}
                            </div>
                            {p.manjka > 0 && (
                              <div className="text-[10px] font-semibold text-nok-600">
                                manjka {formatNum(p.manjka)}
                              </div>
                            )}
                            {p.niNaPlanu > 0 && (
                              <div className="text-[10px] font-semibold text-warn-700">
                                ni na planu {formatNum(p.niNaPlanu)}
                              </div>
                            )}
                            {Math.abs(razlika(p)) > 1e-6 && (
                              <div
                                className="text-[10px] text-warn-700"
                                title="Potreba iz kosovnic se razlikuje od planirane porabe v ERP (klik na ident)"
                              >
                                ERP{" "}
                                {formatNum(
                                  p.material?.planirano_proizvodnja ?? 0,
                                )}
                              </div>
                            )}
                            {p.podMinimumom && (
                              <div
                                className="text-[10px] text-warn-700"
                                title="Zaloga je pod minimalno zalogo"
                              >
                                pod min. {formatNum(p.minimum)}
                              </div>
                            )}
                          </>
                        )}
                      </td>
                      <td className="px-2 py-1.5">
                        <div className="flex flex-col items-start gap-0.5">
                          {[...new Set(p.nalogi.map(krovniKljuc))].map((k) => (
                            <button
                              key={k}
                              type="button"
                              title="Pokaži krovni na planu; če še ni na planu, ga izberi za postavitev s klikom na dan"
                              onClick={() => onKrovni(k)}
                              className={`rounded px-1 font-mono text-[11px] transition-colors ${
                                oznacen === k
                                  ? "bg-ink-800 text-white"
                                  : "hover:bg-fines-50 hover:text-fines-600"
                              }`}
                            >
                              {k}
                            </button>
                          ))}
                          {p.nalogi.length === 0 && (
                            <span className="text-ink-400">ni naloga</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {izbran && (
        <Podrobnosti
          p={izbran}
          planKos={planKos}
          konecNaloga={konecNaloga}
          onZapri={() => setOdprt(null)}
        />
      )}
    </div>
  );
}

function Stanje({ status }: { status: StatusPotrebe }) {
  const osnova = "flex h-5 w-5 items-center justify-center rounded border-2";
  const [cls, Ikona] =
    status === "manjka"
      ? ["border-nok-500 bg-nok-50 text-nok-600", X]
      : status === "pozno"
        ? ["border-nok-500 bg-nok-50 text-nok-600", Clock]
        : status === "ni_na_planu"
          ? ["border-warn-400 bg-warn-50 text-warn-700", AlertTriangle]
          : ["border-ok-500 bg-ok-500 text-white", Check];
  return (
    <span
      role="img"
      aria-label={OPIS[status]}
      title={OPIS[status]}
      className={`${osnova} ${cls}`}
    >
      <Ikona className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
    </span>
  );
}

// =====================================================================
// PODROBNOSTI ŠIFRE
// =====================================================================

function Podrobnosti({
  p,
  planKos,
  konecNaloga,
  onZapri,
}: {
  p: PotrebaIdenta;
  planKos: (st: string) => number;
  konecNaloga: (st: string) => IsoDate | null;
  onZapri: () => void;
}) {
  const sortP = useRazvrscanje<
    Potreba,
    | "status"
    | "do"
    | "zacetek"
    | "nalog"
    | "krovni"
    | "izdelek"
    | "kos"
    | "pokritje"
  >({
    status: (x) => RANG_POTREBE[x.status],
    pokritje: (x) => x.deli.map((d) => d.vir).join(", "),
    do: (x) => x.potrebnoDo,
    zacetek: (x) => x.zacetek,
    nalog: (x) => x.nalog.st_naloga,
    krovni: (x) => x.nalog.krovni_dn,
    izdelek: (x) => x.nalog.naziv_artikla,
    kos: (x) => x.kos,
  });
  const sortN = useRazvrscanje<
    NalogIzracun,
    "nalog" | "krovni" | "odprto" | "plan" | "konec" | "rok"
  >({
    nalog: (n) => n.st_naloga,
    krovni: (n) => n.krovni_dn,
    odprto: (n) => n.preostala,
    plan: (n) => planKos(n.st_naloga),
    konec: (n) => konecNaloga(n.st_naloga),
    rok: (n) => n.rok_izdelave,
  });
  const erp = p.material?.planirano_proizvodnja ?? 0;
  const PLOSCICE = [
    ["Potreba", p.potreba, "Odprti nalogi × kosovnica − že izdano"],
    ["Zaloga", p.material?.zaloga ?? 0, "Zaloga matičnega skladišča"],
    ["Minimum", p.minimum, "Minimalna zaloga iz uvoza Material"],
    ["Na planu", p.naPlanu, "Kosi potrebe, ki jih pokrije plan elektra"],
    ["Ni na planu", p.niNaPlanu, "Kosi potrebe na nalogih izven plana"],
    ["Manjka", p.manjka, "Ni zaloge in ni naloga"],
  ] as const;

  return (
    <Modal
      open
      title={`${p.ident} · ${p.naziv ?? ""}`}
      onClose={onZapri}
      sirina="max-w-5xl"
    >
      <div className="flex flex-col gap-4 text-sm">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
          {PLOSCICE.map(([label, v, hint]) => (
            <div
              key={label}
              title={hint}
              className="rounded-lg bg-ink-50 px-2 py-2 text-center"
            >
              <div
                className={`text-lg font-bold tabular-nums ${label === "Manjka" && v > 0 ? "text-nok-600" : "text-ink-800"}`}
              >
                {formatNum(v)}
              </div>
              <div className="text-xs text-ink-500">{label}</div>
            </div>
          ))}
        </div>
        {Math.abs(razlika(p)) > 1e-6 && (
          <WarningText>
            ERP ima planirano porabo {formatNum(erp)}, izračun iz kosovnic{" "}
            {formatNum(p.potrebaErp)}. Preveri kosovnico naloga ali čas izvozov.
          </WarningText>
        )}

        <div>
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-500">
            Kdo potrebuje ({p.potrebe.length})
          </div>
          {p.potrebe.length === 0 ? (
            <p className="text-ink-500">Ni potrebe odprtih nalogov.</p>
          ) : (
            <TabelaDrsnik
              className="max-h-[45vh] overflow-auto rounded-lg"
              style={{ ["--fp-thead-top" as string]: "0px" }}
            >
              <table className="w-full text-xs">
                <thead className="fp-thead">
                  <tr>
                    <SortTh
                      sort={sortP}
                      kljuc="status"
                      className="w-8 !px-1.5"
                      hint="Razvrsti po stanju pokritja"
                    >
                      {" "}
                    </SortTh>
                    <SortTh sort={sortP} kljuc="do">
                      Potrebno do
                    </SortTh>
                    <SortTh sort={sortP} kljuc="zacetek">
                      Začetek
                    </SortTh>
                    <SortTh sort={sortP} kljuc="nalog" referenca>
                      Nalog
                    </SortTh>
                    <SortTh sort={sortP} kljuc="krovni">
                      Krovni
                    </SortTh>
                    <SortTh sort={sortP} kljuc="izdelek">
                      Izdelek
                    </SortTh>
                    <SortTh sort={sortP} kljuc="kos" desno>
                      Kos
                    </SortTh>
                    <SortTh sort={sortP} kljuc="pokritje">
                      Pokritje
                    </SortTh>
                  </tr>
                </thead>
                <tbody>
                  {sortP.razvrsti(p.potrebe).map((x) => (
                    <tr
                      key={x.nalog.st_naloga}
                      className="border-b border-ink-100 align-top"
                    >
                      <td className="px-1.5 py-1.5">
                        <Stanje status={x.status} />
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 font-semibold tabular-nums">
                        {x.potrebnoDo ? formatShort(x.potrebnoDo) : "–"}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">
                        {x.zacetek ? formatShort(x.zacetek) : "–"}
                        {x.poPlosci ? (
                          <div
                            className="text-[10px] text-ink-500"
                            title="Plošča ni na planu elektra: začetek = rok plošče (krovni - rezerva) minus čas izdelave plošče (ure elektra / privzeta dnevna kapaciteta)"
                          >
                            rok plošče {formatShort(x.poPlosci.rok)} −{" "}
                            {x.poPlosci.dni} dni{x.ocena ? ", ocena" : ""}
                          </div>
                        ) : (
                          x.ocena && (
                            <div
                              className="text-[10px] text-ink-500"
                              title="Nalog ni na planu, datum je iz ERP"
                            >
                              ocena (ERP)
                            </div>
                          )
                        )}
                      </td>
                      <td className="px-2 py-1.5 font-mono">
                        {x.nalog.st_naloga}
                      </td>
                      <td className="px-2 py-1.5 font-mono">
                        {x.nalog.krovni_dn ?? "–"}
                      </td>
                      <td className="px-2 py-1.5">
                        <div className="font-mono text-[11px]">
                          {x.nalog.koda_artikla}
                        </div>
                        {x.nalog.naziv_artikla}
                      </td>
                      <td className="px-2 py-1.5 text-right font-semibold tabular-nums">
                        {formatNum(x.kos)}
                      </td>
                      <td className="px-2 py-1.5">
                        <div className="flex flex-wrap gap-1">
                          {x.deli.map((d, i) => (
                            <Del key={i} d={d} />
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TabelaDrsnik>
          )}
        </div>

        <div>
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-500">
            Odprti nalogi elektra ({p.nalogi.length})
          </div>
          {p.nalogi.length === 0 ? (
            <p className="text-ink-500">
              Ni odprtega naloga (Predviden se ne šteje).
            </p>
          ) : (
            <TabelaDrsnik className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="fp-thead">
                  <tr>
                    <SortTh sort={sortN} kljuc="nalog">
                      Nalog
                    </SortTh>
                    <SortTh sort={sortN} kljuc="krovni">
                      Krovni
                    </SortTh>
                    <SortTh sort={sortN} kljuc="odprto" desno>
                      Odprto
                    </SortTh>
                    <SortTh sort={sortN} kljuc="plan" desno>
                      Na planu
                    </SortTh>
                    <SortTh sort={sortN} kljuc="konec">
                      Konec plana
                    </SortTh>
                    <SortTh sort={sortN} kljuc="rok">
                      Rok ERP
                    </SortTh>
                  </tr>
                </thead>
                <tbody>
                  {sortN.razvrsti(p.nalogi).map((n) => {
                    const konec = konecNaloga(n.st_naloga);
                    return (
                      <tr key={n.st_naloga} className="border-b border-ink-100">
                        <td className="px-2 py-1.5 font-mono">{n.st_naloga}</td>
                        <td className="px-2 py-1.5 font-mono">
                          {n.krovni_dn ?? "–"}
                        </td>
                        <td className="px-2 py-1.5 text-right font-semibold tabular-nums">
                          {formatNum(n.preostala)}
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums">
                          {formatNum(planKos(n.st_naloga))}
                        </td>
                        <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">
                          {konec ? formatShort(konec) : "–"}
                        </td>
                        <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">
                          {n.rok_izdelave ? formatShort(n.rok_izdelave) : "–"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TabelaDrsnik>
          )}
        </div>
      </div>
    </Modal>
  );
}

/** Od kod pride del potrebe (barvno). */
function Del({ d }: { d: DelPokritja }) {
  const [besedilo, cls] =
    d.vir === "zaloga"
      ? [`${formatNum(d.kos)} zaloga`, "bg-ok-50 text-ok-600"]
      : d.vir === "plan"
        ? [
            `${formatNum(d.kos)} plan ${d.nalog.st_naloga}${d.konec ? ` do ${ddmm(d.konec)}` : " brez kapacitete"}`,
            d.pozno ? "bg-nok-50 text-nok-600" : "bg-ok-50 text-ok-600",
          ]
        : d.vir === "nalog"
          ? [
              `${formatNum(d.kos)} nalog ${d.nalog.st_naloga}, ni na planu`,
              "bg-warn-50 text-warn-700",
            ]
          : [`${formatNum(d.kos)} manjka`, "bg-nok-50 text-nok-600"];
  return (
    <span
      className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold ${cls}`}
    >
      {besedilo}
    </span>
  );
}
