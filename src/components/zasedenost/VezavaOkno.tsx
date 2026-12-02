"use client";

import { useState } from "react";
import { AlertTriangle, CalendarRange, ChevronLeft, ChevronRight, ListChecks } from "lucide-react";
import { formatShort, type IsoDate } from "@/lib/dates";
import { formatNum, formatUre } from "@/lib/stevila";
import type { VrstaElektro, VezavaNaloga, VezavaPostavitve } from "@/lib/vezava";
import { shraniIzjeme, type BrezMontaze, type SifraElektro, type VezavaPlana } from "@/lib/vezavaPlana";
import { danInDatum, ddmm } from "@/lib/plan";
import { Button, IconButton } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { WarningText } from "@/components/ui/Notice";
import { SortTh, TabelaDrsnik, useRazvrscanje } from "@/components/ui/Tabela";
import { Zavihki } from "@/components/ui/Zavihki";

/** Elektro na en dan: kapaciteta in delo na zalogo (plošče, ožičenja). */
export type DanElektra = { kapaciteta: number; delo: { kljuc: string; krovni: string; naziv: string; ure: number }[] };

type Pogled = "krovni" | "brez" | "sifre";

const IME_VRSTE: Record<VrstaElektro, string> = { vezava: "Vezava", zaloga: "Na zalogo" };

/** Razčlenitev vezave: po krovnih montaže, nalogi brez plana montaže in izjeme po šifrah. */
export function VezavaOkno({
  vezava,
  imaTabelo,
  dnevi,
  zacetniDan,
  podatkiDneva,
  onShranjeno,
  onNapaka,
  onZapri,
}: {
  vezava: VezavaPlana;
  /** Tabela izjem obstaja (migracija 047). */
  imaTabelo: boolean;
  /** Prikazani dnevi plana. */
  dnevi: IsoDate[];
  /** Kliknjeni dan; null = celotno prikazano obdobje. */
  zacetniDan: IsoDate | null;
  podatkiDneva: (d: IsoDate) => DanElektra;
  onShranjeno: () => Promise<void>;
  onNapaka: (m: string) => void;
  onZapri: () => void;
}) {
  const [pogled, setPogled] = useState<Pogled>("krovni");
  const [dan, setDan] = useState(zacetniDan);
  const od = dnevi[0];
  const doo = dnevi[dnevi.length - 1];
  const [izjeme, setIzjeme] = useState<Map<string, VrstaElektro | null>>(new Map());
  const [shranjujem, setShranjujem] = useState(false);

  const ureObdobja = (v: VezavaPostavitve) => [...v.dnevi].reduce((s, [d, u]) => (d >= od && d <= doo ? s + u : s), 0);
  // Postavitev brez dneva (montaža brez kapacitete) ostane vidna
  const vObdobju = vezava.postavitve.filter((v) => v.dnevi.size === 0 || ureObdobja(v) > 0);
  const brezDneva = vezava.postavitve.filter((v) => v.dnevi.size === 0).reduce((s, v) => s + v.ure, 0);
  const ureBrez = vezava.brezMontaze.reduce((s, b) => s + b.ure, 0);

  const sortB = useRazvrscanje<BrezMontaze, "nalog" | "krovni" | "ident" | "naziv" | "kos" | "rok" | "ure">({
    nalog: (b) => b.nalog.st_naloga,
    krovni: (b) => b.krovni,
    ident: (b) => b.nalog.koda_artikla,
    naziv: (b) => b.nalog.naziv_artikla,
    kos: (b) => b.kos,
    rok: (b) => b.nalog.rok_izdelave,
    ure: (b) => b.ure,
  });
  const sortS = useRazvrscanje<SifraElektro, "ident" | "naziv" | "pravilo">({
    ident: (s) => s.ident,
    naziv: (s) => s.naziv,
    pravilo: (s) => IME_VRSTE[s.pravilo],
  });

  /** Neshranjena sprememba ali shranjena izjema šifre; "" = po pravilu. */
  const izbira = (s: SifraElektro): VrstaElektro | "" => {
    const v = izjeme.has(s.ident) ? izjeme.get(s.ident) : s.izjema;
    return v ?? "";
  };
  function nastavi(s: SifraElektro, v: VrstaElektro | "") {
    setIzjeme((m) => new Map(m).set(s.ident, v === "" ? null : v));
  }

  async function shrani() {
    setShranjujem(true);
    try {
      await shraniIzjeme(izjeme);
      setIzjeme(new Map());
      await onShranjeno();
    } catch (e) {
      onNapaka((e as Error).message);
    } finally {
      setShranjujem(false);
    }
  }

  return (
    <Modal
      open
      title={dan ? `Elektro montaža: ${danInDatum(dan)}` : "Vezava iz plana montaže"}
      onClose={onZapri}
      sirina="max-w-5xl"
      noga={
        <div className="flex justify-end gap-2">
          <Button hint="Zapri okno brez shranjevanja izjem" variant="neutral" onClick={onZapri}>
            {izjeme.size > 0 ? "Prekliči" : "Zapri"}
          </Button>
          {pogled === "sifre" && (
            <Button
              hint={imaTabelo ? "Shrani izjeme po šifrah" : "Najprej je treba zagnati migracijo 047"}
              variant="success"
              disabled={shranjujem || izjeme.size === 0 || !imaTabelo}
              onClick={shrani}
            >
              {shranjujem ? "Shranjujem ..." : "Shrani"}
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col text-sm">
        <Zavihki<Pogled>
          label="Pogled vezave"
          value={pogled}
          onChange={setPogled}
          zavihki={[
            { koda: "krovni", label: dan ? "Dan" : `Po krovnih (${vObdobju.length})`, hint: dan ? "Vezava in delo na zalogo izbranega dneva" : "Vezava v prikazanih tednih po krovnih montaže", icon: CalendarRange },
            { koda: "brez", label: `Ni na planu montaže (${vezava.brezMontaze.length})`, hint: "Nalogi z vezavo, ki niso na planu montaže", icon: AlertTriangle },
            { koda: "sifre", label: "Vezava / zaloga", hint: "Pravilo in izjeme po šifrah", icon: ListChecks },
          ]}
        />
        <div className="flex flex-col gap-3 rounded-b-xl rounded-tr-xl border border-ink-200 p-3">
          {pogled === "krovni" && (
            <>
              {brezDneva > 0 && (
                <WarningText>
                  {formatUre(brezDneva)} h vezave nima dneva: na dnevih montaže na elektru ni vpisanih ljudi (ali montaža nima kapacitete).
                </WarningText>
              )}
              {dan ? (
                <VezavaDneva dan={dan} vezava={vezava} dnevi={dnevi} podatki={podatkiDneva(dan)} onDan={setDan} />
              ) : (
                <VezavaObdobja vrstice={vObdobju} ureObdobja={ureObdobja} />
              )}
            </>
          )}

          {pogled === "brez" && (
            <>
              {vezava.brezMontaze.length > 0 && (
                <WarningText>
                  {formatUre(ureBrez)} h vezave nima datuma, ker kosi niso na planu montaže. Na planu elektro se pokaže, ko montaža postavi
                  krovni.
                </WarningText>
              )}
              <TabelaDrsnik className="overflow-x-auto pb-3">
                <table className="w-full text-sm">
                  <thead className="fp-thead">
                    <tr>
                      <SortTh sort={sortB} kljuc="nalog">Nalog</SortTh>
                      <SortTh sort={sortB} kljuc="krovni">Krovni</SortTh>
                      <SortTh sort={sortB} kljuc="ident">Ident</SortTh>
                      <SortTh sort={sortB} kljuc="naziv">Naziv</SortTh>
                      <SortTh sort={sortB} kljuc="kos" desno>Kos brez plana</SortTh>
                      <SortTh sort={sortB} kljuc="rok">Rok</SortTh>
                      <SortTh sort={sortB} kljuc="ure" desno>Vezava</SortTh>
                    </tr>
                  </thead>
                  <tbody>
                    {vezava.brezMontaze.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-2 py-4 text-center text-ink-500">Ni nalogov z vezavo izven plana montaže.</td>
                      </tr>
                    )}
                    {sortB.razvrsti(vezava.brezMontaze).map((b) => (
                      <tr key={b.nalog.st_naloga} className="border-b border-ink-100 hover:bg-ink-50">
                        <td className="px-2 py-1.5 font-mono">{b.nalog.st_naloga}</td>
                        <td className="px-2 py-1.5 font-mono">{b.krovni}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 font-mono">{b.nalog.koda_artikla}</td>
                        <td className="px-2 py-1.5">{b.nalog.naziv_artikla}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{formatNum(b.kos)}</td>
                        <td className="whitespace-nowrap px-2 py-1.5">{b.nalog.rok_izdelave ? formatShort(b.nalog.rok_izdelave) : "–"}</td>
                        <td className="px-2 py-1.5 text-right font-semibold tabular-nums">{formatUre(b.ure)} h</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TabelaDrsnik>
            </>
          )}

          {pogled === "sifre" && (
            <>
              <p className="text-ink-600">
                Pravilo: nalog na planu montaže ali z montažnim normativom = vezava, samo elektro normativ = na zalogo (ročno na planu
                elektro). Izjema velja za vse naloge šifre.
              </p>
              {!imaTabelo && <WarningText>Izjem še ni mogoče shraniti: zaženi migracijo 047_elektro_izjeme.sql.</WarningText>}
              <TabelaDrsnik className="overflow-x-auto pb-3">
                <table className="w-full text-sm">
                  <thead className="fp-thead">
                    <tr>
                      <SortTh sort={sortS} kljuc="ident">Ident</SortTh>
                      <SortTh sort={sortS} kljuc="naziv">Naziv</SortTh>
                      <SortTh sort={sortS} kljuc="pravilo">Pravilo</SortTh>
                      <th className="px-2 py-2 text-left">Izbira</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vezava.sifre.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-2 py-4 text-center text-ink-500">Ni šifer z elektro delom.</td>
                      </tr>
                    )}
                    {sortS.razvrsti(vezava.sifre).map((s) => {
                      const v = izbira(s);
                      return (
                        <tr key={s.ident} className={`border-b border-ink-100 ${v ? "bg-fines-50" : "hover:bg-ink-50"}`}>
                          <td className="whitespace-nowrap px-2 py-1.5 font-mono">{s.ident}</td>
                          <td className="px-2 py-1.5">{s.naziv}</td>
                          <td className="whitespace-nowrap px-2 py-1.5">{IME_VRSTE[s.pravilo]}</td>
                          <td className="px-2 py-1">
                            <select
                              value={v}
                              disabled={!imaTabelo}
                              title={`Vezava ali delo na zalogo: ${s.ident}`}
                              onChange={(e) => nastavi(s, e.target.value as VrstaElektro | "")}
                              className="h-10 rounded-lg border border-ink-200 bg-white px-2 text-sm focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100 disabled:bg-ink-50 disabled:text-ink-400"
                            >
                              <option value="">Po pravilu</option>
                              {(["vezava", "zaloga"] as const)
                                .map((x) => (
                                  <option key={x} value={x}>
                                    Izjema: {IME_VRSTE[x].toLowerCase()}
                                  </option>
                                ))}
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TabelaDrsnik>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

// =====================================================================
// DAN: kaj se ta dan dogaja na elektru
// =====================================================================

type NalogDneva = VezavaNaloga & { krovni: string; danes: number };

function VezavaDneva({
  dan,
  vezava,
  dnevi,
  podatki,
  onDan,
}: {
  dan: IsoDate;
  vezava: VezavaPlana;
  dnevi: IsoDate[];
  podatki: DanElektra;
  onDan: (d: IsoDate | null) => void;
}) {
  const sort = useRazvrscanje<NalogDneva, "nalog" | "ident" | "naziv" | "kos" | "ure" | "danes">({
    nalog: (n) => n.st_naloga,
    ident: (n) => n.ident,
    naziv: (n) => n.naziv,
    kos: (n) => n.kos,
    ure: (n) => n.ure,
    danes: (n) => n.danes,
  });
  const sortD = useRazvrscanje<DanElektra["delo"][number], "krovni" | "naziv" | "ure">({
    krovni: (x) => x.krovni,
    naziv: (x) => x.naziv,
    ure: (x) => x.ure,
  });
  const i = dnevi.indexOf(dan);
  const naDan = vezava.postavitve.filter((v) => (v.dnevi.get(dan) ?? 0) > 1e-6);
  const urVezave = vezava.poDnevih.get(dan) ?? 0;
  const urDela = podatki.delo.reduce((s, x) => s + x.ure, 0);
  const prosto = podatki.kapaciteta - urVezave - urDela;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <IconButton hint="Prejšnji dan prikazanega plana" icon={ChevronLeft} variant="neutral" disabled={i <= 0} onClick={() => onDan(dnevi[i - 1])} />
        <IconButton hint="Naslednji dan prikazanega plana" icon={ChevronRight} variant="neutral" disabled={i < 0 || i >= dnevi.length - 1} onClick={() => onDan(dnevi[i + 1])} />
        <Button hint="Pokaži vezavo vseh prikazanih tednov po krovnih" variant="neutral" onClick={() => onDan(null)}>
          Vsi prikazani tedni
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Ploscica label="Kapaciteta" ure={podatki.kapaciteta} hint="Zaposleni × ure na dan" />
        <Ploscica label="Vezava" ure={urVezave} hint="Iz plana montaže" />
        <Ploscica label="Delo na zalogo" ure={urDela} hint="Plošče in ožičenja na planu elektra" />
        <Ploscica label={prosto < -1e-6 ? "Presežek" : "Prosto"} ure={Math.abs(prosto)} hint="Kapaciteta − vezava − delo na zalogo" opozorilo={prosto < -1e-6} />
      </div>

      <h4 className="text-base font-bold text-ink-900">Vezava</h4>
      {naDan.length === 0 && <p className="text-ink-500">Ta dan ni vezave.</p>}
      {naDan.map((v) => {
        const ure = v.dnevi.get(dan)!;
        const montaza = [...v.montaza.values()].reduce((s, u) => s + u, 0);
        const nalogi = v.nalogi.map((n): NalogDneva => ({ ...n, krovni: v.krovni, danes: (n.ure / v.ure) * ure }));
        // Dnevi montaže brez ljudi na elektru: njihov delež je na ostalih dnevih
        const premaknjeno = [...v.montaza.keys()].filter((d) => !v.dnevi.has(d));
        return (
          <section key={v.postavitevId} className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-l-4 border-fines-500 bg-fines-100 px-2 py-1.5">
              <span className="text-base font-bold">
                Krovni <span className="font-mono">{v.krovni}</span>
              </span>
              <span>
                ta dan <strong>{formatUre(ure)} h</strong> od {formatUre(v.ure)} h vezave
              </span>
              <span className="text-ink-600">
                montaža {v.od ? ddmm(v.od) : "–"} – {v.do ? ddmm(v.do) : "–"} · ta dan {formatUre(v.montaza.get(dan) ?? 0)} h od {formatUre(montaza)} h
              </span>
              {premaknjeno.length > 0 && (
                <span className="text-warn-700" title="Na teh dnevih montaže na elektru ni ljudi, vezava je na ostalih dnevih krovnega">
                  elektro ne dela: {premaknjeno.map(ddmm).join(", ")}
                </span>
              )}
            </div>
            <TabelaDrsnik className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="fp-thead">
                  <tr>
                    <SortTh sort={sort} kljuc="nalog">Nalog</SortTh>
                    <SortTh sort={sort} kljuc="ident">Ident</SortTh>
                    <SortTh sort={sort} kljuc="naziv">Naziv</SortTh>
                    <SortTh sort={sort} kljuc="kos" desno hint="Planirani kosi naloga za celotno montažo">Kos skupaj</SortTh>
                    <SortTh sort={sort} kljuc="ure" desno>Vezava skupaj</SortTh>
                    <SortTh sort={sort} kljuc="danes" desno>Ta dan</SortTh>
                  </tr>
                </thead>
                <tbody>
                  {sort.razvrsti(nalogi).map((n) => (
                    <tr key={n.st_naloga} className="border-b border-ink-100 hover:bg-ink-50">
                      <td className="px-2 py-1.5 font-mono">{n.st_naloga}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 font-mono">{n.ident}</td>
                      <td className="px-2 py-1.5">{n.naziv}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{formatNum(n.kos)}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">{formatUre(n.ure)} h</td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right font-semibold tabular-nums">{formatUre(n.danes)} h</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TabelaDrsnik>
          </section>
        );
      })}

      <h4 className="text-base font-bold text-ink-900">Delo na zalogo</h4>
      {podatki.delo.length === 0 ? (
        <p className="text-ink-500">Ta dan ni plošč in ožičenj na planu.</p>
      ) : (
        <TabelaDrsnik className="overflow-x-auto pb-1">
          <table className="w-full text-sm">
            <thead className="fp-thead">
              <tr>
                <SortTh sort={sortD} kljuc="krovni">Krovni</SortTh>
                <SortTh sort={sortD} kljuc="naziv">Vsebina</SortTh>
                <SortTh sort={sortD} kljuc="ure" desno>Ta dan</SortTh>
              </tr>
            </thead>
            <tbody>
              {sortD.razvrsti(podatki.delo).map((x) => (
                <tr key={x.kljuc} className="border-b border-ink-100 hover:bg-ink-50">
                  <td className="px-2 py-1.5 font-mono font-semibold">{x.krovni}</td>
                  <td className="px-2 py-1.5">{x.naziv}</td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right font-semibold tabular-nums">{formatUre(x.ure)} h</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TabelaDrsnik>
      )}
    </div>
  );
}

function Ploscica({ label, ure, hint, opozorilo = false }: { label: string; ure: number; hint: string; opozorilo?: boolean }) {
  return (
    <div className={`rounded-lg px-2 py-2 text-center ${opozorilo ? "bg-nok-50 text-nok-600" : "bg-ink-50 text-ink-800"}`} title={hint}>
      <div className="text-lg font-bold tabular-nums">{formatUre(ure)} h</div>
      <div className="text-xs text-ink-500">{label}</div>
    </div>
  );
}

// =====================================================================
// OBDOBJE: ena vrstica na krovni
// =====================================================================

function VezavaObdobja({ vrstice, ureObdobja }: { vrstice: VezavaPostavitve[]; ureObdobja: (v: VezavaPostavitve) => number }) {
  const kos = (v: VezavaPostavitve) => v.nalogi.reduce((s, n) => s + n.kos, 0);
  const sort = useRazvrscanje<VezavaPostavitve, "krovni" | "nalogov" | "kos" | "od" | "do" | "ure" | "obdobje">({
    krovni: (v) => v.krovni,
    nalogov: (v) => v.nalogi.length,
    kos,
    od: (v) => v.od,
    do: (v) => v.do,
    ure: (v) => v.ure,
    obdobje: ureObdobja,
  });
  return (
    <>
      <p className="text-ink-600">Nalogi in ure posameznega dneva: klik na vezavo tega dneva na planu.</p>
      <TabelaDrsnik className="overflow-x-auto pb-3">
        <table className="w-full text-sm">
          <thead className="fp-thead">
            <tr>
              <SortTh sort={sort} kljuc="krovni">Krovni</SortTh>
              <SortTh sort={sort} kljuc="nalogov" desno>Nalogov</SortTh>
              <SortTh sort={sort} kljuc="kos" desno>Kos</SortTh>
              <SortTh sort={sort} kljuc="od">Montaža od</SortTh>
              <SortTh sort={sort} kljuc="do">Montaža do</SortTh>
              <SortTh sort={sort} kljuc="ure" desno>Vezava skupaj</SortTh>
              <SortTh sort={sort} kljuc="obdobje" desno>V prikazanih tednih</SortTh>
            </tr>
          </thead>
          <tbody>
            {vrstice.length === 0 && (
              <tr>
                <td colSpan={7} className="px-2 py-4 text-center text-ink-500">Ni vezave v prikazanih tednih.</td>
              </tr>
            )}
            {sort.razvrsti(vrstice).map((v) => (
              <tr key={v.postavitevId} className="border-b border-ink-100 hover:bg-ink-50">
                <td className="px-2 py-1.5 font-mono font-semibold">{v.krovni}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{v.nalogi.length}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{formatNum(kos(v))}</td>
                <td className="whitespace-nowrap px-2 py-1.5">{v.od ? formatShort(v.od) : "ni kapacitete"}</td>
                <td className="whitespace-nowrap px-2 py-1.5">{v.do ? formatShort(v.do) : "–"}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{formatUre(v.ure)} h</td>
                <td className="px-2 py-1.5 text-right font-semibold tabular-nums">{v.dnevi.size ? `${formatUre(ureObdobja(v))} h` : "brez dneva"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TabelaDrsnik>
    </>
  );
}
